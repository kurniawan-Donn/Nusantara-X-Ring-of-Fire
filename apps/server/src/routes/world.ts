import type { FastifyInstance } from 'fastify';
import {
  encodeFog,
  FACTION_KEYS,
  isRevealed,
  RESOURCE_KEYS,
  ZONE_KEYS,
  type FactionKey,
  type ResourceKey,
  type World,
  type WorldResponse,
  type ZoneKey,
} from '@nusantarax/shared';
import type { PrismaClient } from '../generated/prisma/client';
import { requirePlayer } from '../auth/session';
import { loadFog } from '../world/fog';

const isZone = (v: string): v is ZoneKey => (ZONE_KEYS as readonly string[]).includes(v);
const isResource = (v: string): v is ResourceKey => (RESOURCE_KEYS as readonly string[]).includes(v);
const isFaction = (v: string | null): v is FactionKey => v !== null && (FACTION_KEYS as readonly string[]).includes(v);

export function registerWorldRoutes(app: FastifyInstance, deps: { prisma: PrismaClient; world: World }): void {
  const { prisma, world } = deps;

  /**
   * Fog + dynamic objects for the requesting player. The server does the filtering: an object is
   * only sent when its tile is revealed for this player. Terrain is never sent (seed is enough).
   */
  app.get('/api/world', async (request, reply) => {
    const player = await requirePlayer(prisma, request, reply);
    if (!player) return reply;

    const [fog, cities, nodes, fortresses] = await Promise.all([
      loadFog(prisma, player.id, world),
      prisma.city.findMany({
        where: { x: { not: null }, y: { not: null } },
        select: { id: true, x: true, y: true, zone: true, player: { select: { id: true, username: true, faction: true, isBot: true } } },
      }),
      prisma.resourceNode.findMany(),
      prisma.fortress.findMany(),
    ]);
    const visible = (p: { x: number; y: number }) => isRevealed(fog, world, p.x, p.y);
    const mine = cities.find((c) => c.player.id === player.id);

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
        })),
      resourceNodes: nodes
        .filter((n) => visible(n) && isResource(n.resource))
        .map((n) => ({ id: n.id, x: n.x, y: n.y, resource: n.resource as ResourceKey, level: n.level, amount: n.amount, maxAmount: n.maxAmount })),
      fortresses: fortresses
        .filter((f) => visible(f) && isZone(f.zone))
        .map((f) => ({ id: f.id, x: f.x, y: f.y, zone: f.zone as ZoneKey, ownerAllianceId: f.ownerAllianceId })),
    };
    return reply.send(body);
  });
}
