import type { FastifyInstance } from 'fastify';
import {
  encodeFog,
  FACTION_KEYS,
  isRevealed,
  isShielded,
  FORTRESS,
  unitCount,
  RESOURCE_KEYS,
  ZONE_KEYS,
  type FactionKey,
  type ResourceKey,
  type Rng,
  type World,
  type WorldMarch,
  type WorldResourceNode,
  type WorldResponse,
  type ZoneKey,
} from '@nusantarax/shared';
import type { PrismaClient } from '../generated/prisma/client';
import { requirePlayer } from '../auth/session';
import { buildNotices, sendNotices } from '../march/notify';
import { parseMarch, parseStacks } from '../march/store';
import { loadVisibleFog } from '../world/fog';
import { catchUpWorld } from './cityMutation';
import { alliedPlayerIds, membershipOf } from '../alliance/store';
import { npcGarrisonAt } from '../world/fortress';

const isZone = (v: string): v is ZoneKey => (ZONE_KEYS as readonly string[]).includes(v);
const isResource = (v: string): v is ResourceKey => (RESOURCE_KEYS as readonly string[]).includes(v);
const isFaction = (v: string | null): v is FactionKey => v !== null && (FACTION_KEYS as readonly string[]).includes(v);

export interface WorldRouteDeps {
  prisma: PrismaClient;
  world: World;
  timeScale: number;
  now: () => Date;
  rng: Rng;
}

export function registerWorldRoutes(app: FastifyInstance, deps: WorldRouteDeps): void {
  const { prisma, world } = deps;

  /**
   * Fog + dynamic objects for the requesting player. The server does the filtering: an object is
   * only sent when its tile is revealed for this player. Terrain is never sent (seed is enough).
   */
  app.get('/api/world', async (request, reply) => {
    const player = await requirePlayer(prisma, request, reply);
    if (!player) return reply;

    // Due march events (world-wide) and this player's moving marches first, so fog and objects are current.
    const at = deps.now();
    const notices = await prisma.$transaction(async (tx) => {
      const out = await catchUpWorld(tx, at, { world, timeScale: deps.timeScale, rng: deps.rng }, player.id);
      return buildNotices(tx, out, at, deps.timeScale);
    });
    sendNotices(app, notices);

    const [fog, cities, nodes, fortresses, marchRows, camps] = await Promise.all([
      loadVisibleFog(prisma, player.id, world),
      prisma.city.findMany({
        where: { x: { not: null }, y: { not: null } },
        select: {
          id: true,
          x: true,
          y: true,
          zone: true,
          shieldUntil: true,
          player: { select: { id: true, username: true, faction: true, isBot: true, allianceMember: { select: { alliance: { select: { tag: true } } } } } },
        },
      }),
      prisma.resourceNode.findMany(),
      prisma.fortress.findMany(),
      prisma.march.findMany({ include: { player: { select: { username: true, faction: true, isBot: true } } } }),
      prisma.ashCamp.findMany(),
    ]);
    const visible = (p: { x: number; y: number }) => isRevealed(fog, world, p.x, p.y);
    const allies = new Set(await alliedPlayerIds(prisma, player.id));
    allies.delete(player.id);
    const myAllianceId = (await membershipOf(prisma, player.id))?.allianceId ?? null;
    const ownerIds = [...new Set(fortresses.map((f) => f.ownerAllianceId).filter((id): id is string => id !== null))];
    const ownerRows = await prisma.alliance.findMany({ where: { id: { in: ownerIds } }, select: { id: true, name: true, tag: true } });
    const ownerById = new Map(ownerRows.map((a) => [a.id, a]));
    const fortressViews: WorldResponse['fortresses'] = [];
    for (const f of fortresses) {
      if (!visible(f) || !isZone(f.zone)) continue;
      const owner = f.ownerAllianceId ? ownerById.get(f.ownerAllianceId) : undefined;
      const mineFort = f.ownerAllianceId !== null && f.ownerAllianceId === myAllianceId;
      // The garrison is only shown to the owning alliance; others need a scout.
      const garrison = mineFort
        ? marchRows
            .filter((r) => r.targetKind === 'fortress' && r.targetId === f.id && (r.status === 'garrison' || (r.kind === 'garrison' && r.status === 'outbound')))
            .map((r) => ({ marchId: r.id, playerId: r.playerId, username: r.player.username, isMine: r.playerId === player.id, units: unitCount(parseStacks(r.troops)), status: r.status }))
        : null;
      fortressViews.push({
        id: f.id,
        x: f.x,
        y: f.y,
        zone: f.zone as ZoneKey,
        ownerAllianceId: f.ownerAllianceId,
        owner: owner ? { name: owner.name, tag: owner.tag, isMine: mineFort } : null,
        npcPresent: npcGarrisonAt(f, at, deps.timeScale).length > 0,
        garrison,
        garrisonUnits: garrison ? garrison.reduce((sum, g) => sum + g.units, 0) : null,
        capacity: FORTRESS.garrisonCapacity,
      });
    }
    // Territory tint: every owned zone, visible or not (ownership is public).
    const territories = fortresses
      .filter((f) => f.ownerAllianceId && isZone(f.zone) && ownerById.has(f.ownerAllianceId))
      .map((f) => ({
        zone: f.zone as ZoneKey,
        allianceTag: ownerById.get(f.ownerAllianceId as string)!.tag,
        isMine: f.ownerAllianceId === myAllianceId,
        ...(f.capturedAt ? { since: f.capturedAt.toISOString() } : {}),
      }));
    // Who occupies each resource point (gather marches heading there or gathering).
    const occupants = new Map<string, NonNullable<WorldResourceNode['occupiedBy']>>();
    for (const row of marchRows) {
      if (row.kind !== 'gather' || !row.nodeId || (row.status !== 'outbound' && row.status !== 'gathering')) continue;
      occupants.set(row.nodeId, { username: row.player.username, isBot: row.player.isBot, isMine: row.playerId === player.id, isAlly: allies.has(row.playerId), gathering: row.status === 'gathering' });
    }
    const mine = cities.find((c) => c.player.id === player.id);

    // DESIGN-TODO (see TODO.md "Sebelum online"): other players' marches are sent with their full
    // path when any point touches a revealed tile; the client only draws revealed parts.
    const marches: WorldMarch[] = [];
    for (const row of marchRows) {
      if (!isFaction(row.player.faction)) continue;
      const m = parseMarch(row);
      const isMine = m.playerId === player.id;
      if (!isMine && !m.path.some((p) => visible({ x: Math.round(p.x), y: Math.round(p.y) }))) continue;
      marches.push({
        id: m.id,
        isMine,
        isAlly: allies.has(m.playerId),
        username: row.player.username,
        faction: row.player.faction,
        isBot: row.player.isBot,
        kind: m.kind,
        status: m.status,
        path: m.path,
        times: m.times,
        startsAt: m.startsAt.toISOString(),
        target: { x: m.targetX, y: m.targetY },
      });
    }

    const body: WorldResponse = {
      seed: world.seed,
      generatorVersion: world.generatorVersion,
      width: world.width,
      height: world.height,
      fog: encodeFog(fog),
      myCity: mine ? { x: mine.x as number, y: mine.y as number } : null,
      cities: cities
        .map((c) => ({ ...c, x: c.x as number, y: c.y as number }))
        .filter((c) => visible(c) && isZone(c.zone) && isFaction(c.player.faction))
        .map((c) => ({
          id: c.id,
          x: c.x,
          y: c.y,
          zone: c.zone as ZoneKey,
          username: c.player.username,
          faction: c.player.faction as FactionKey,
          isBot: c.player.isBot,
          isMine: c.player.id === player.id,
          shielded: isShielded(c.shieldUntil, at),
          allianceTag: c.player.allianceMember?.alliance.tag ?? null,
          isAlly: allies.has(c.player.id),
        })),
      resourceNodes: nodes
        .filter((n) => visible(n) && isResource(n.resource))
        .map((n) => ({ id: n.id, x: n.x, y: n.y, resource: n.resource as ResourceKey, level: n.level, amount: n.amount, maxAmount: n.maxAmount, occupiedBy: occupants.get(n.id) ?? null, material: n.expiresAt ? { expiresAt: n.expiresAt.toISOString() } : null })),
      fortresses: fortressViews,
      territories,
      camps: camps.filter((c) => visible(c) && isZone(c.zone)).map((c) => ({ id: c.id, x: c.x, y: c.y, zone: c.zone as ZoneKey, level: c.level })),
      marches,
    };
    return reply.send(body);
  });
}
