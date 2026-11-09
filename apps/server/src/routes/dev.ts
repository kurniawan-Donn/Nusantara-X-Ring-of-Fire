import { randomBytes } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import {
  addResources,
  BUILDING_KEYS,
  BUILDINGS,
  devCreateOpponentRequestSchema,
  devHqLevelRequestSchema,
  devImpersonateRequestSchema,
  devMoveCityRequestSchema,
  devResourcesRequestSchema,
  devShieldRequestSchema,
  devWoundedRequestSchema,
  FACTION_KEYS,
  findCitySpot,
  isValidCitySpot,
  mergeStacks,
  scaleDuration,
  usernameKey,
  zoneAt,
  type DevOpponent,
  type FactionKey,
  type ZoneKey,
} from '@nusantarax/shared';
import { hashPassword } from '../auth/password';
import { requirePlayer, setSessionCookie } from '../auth/session';
import { addWounded } from '../city/military';
import { clearShield, setShield } from '../city/shield';
import { parseInput, sendError } from '../http';
import { ME_INCLUDE, toMeResponse } from '../players/view';
import { loadOccupancy, putCityAt } from '../world/cities';
import { revealCircle } from '../world/fog';
import { createCityHandler, refused, type CityRouteDeps } from './cityMutation';

/** Radius revealed for me around a new test opponent's city (so it can be attacked right away). */
const OPPONENT_REVEAL_RADIUS = 4;

/**
 * Developer shortcuts. Registered ONLY when NODE_ENV=development (see buildApp `devTools`);
 * in any other mode these paths simply do not exist (404).
 */
export function registerDevRoutes(app: FastifyInstance, deps: CityRouteDeps): void {
  const handle = createCityHandler(app, deps);
  const { prisma, world } = deps;

  /** Adds wounded through the same hospital rules battles use. Response: { city, died }. */
  app.post('/api/dev/wounded', async (request, reply) => {
    const body = parseInput(devWoundedRequestSchema, request.body, reply);
    if (!body) return reply;
    return handle(request, reply, async ({ tx, cityId }) => {
      const { died } = await addWounded(tx, cityId, [body]);
      return { ok: true, extra: { died } };
    });
  });

  /** Adds resources; may exceed warehouse capacity. */
  app.post('/api/dev/resources', async (request, reply) => {
    const body = parseInput(devResourcesRequestSchema, request.body, reply);
    if (!body) return reply;
    return handle(request, reply, async ({ tx, cityId, state }) => {
      await tx.resources.update({ where: { cityId }, data: addResources(state.resources, body) });
      return { ok: true };
    });
  });

  /**
   * Moves my city to a tile (any zone, placement rules still apply) or to a random valid tile of a
   * zone. Refused while I have marches out (their paths start at the old position).
   */
  app.post('/api/dev/city/move', async (request, reply) => {
    const body = parseInput(devMoveCityRequestSchema, request.body, reply);
    if (!body) return reply;
    return handle(request, reply, async ({ tx, playerId, cityId, march }) => {
      if ((await tx.march.count({ where: { playerId } })) > 0) return refused(409, { error: 'marches_active' });
      const occupancy = await loadOccupancy(tx, cityId);
      let spot: { x: number; y: number } | null;
      if ('zone' in body) spot = findCitySpot(world, occupancy, march.rng, [body.zone]);
      else {
        const valid = isValidCitySpot(world, body, occupancy, [zoneAt(world, body.x, body.y)]);
        spot = valid ? { x: body.x, y: body.y } : null;
      }
      if (!spot) return refused(409, { error: 'placement_failed' });
      await putCityAt(tx, cityId, spot, world);
      return { ok: true };
    });
  });

  /** Sets my city's HQ level directly (an HQ upgrade in progress is cancelled without refund). */
  app.post('/api/dev/city/hq', async (request, reply) => {
    const body = parseInput(devHqLevelRequestSchema, request.body, reply);
    if (!body) return reply;
    return handle(request, reply, async ({ tx, cityId }) => {
      await tx.building.update({ where: { cityId_key: { cityId, key: 'hq' } }, data: { level: body.level } });
      await tx.buildingUpgrade.deleteMany({ where: { cityId, buildingKey: 'hq' } });
      return { ok: true };
    });
  });

  /** Test opponents (bot accounts) with their cities. */
  app.get('/api/dev/opponents', async (request, reply) => {
    const player = await requirePlayer(prisma, request, reply);
    if (!player) return reply;
    const bots = await prisma.player.findMany({ where: { isBot: true }, include: { city: true }, orderBy: { createdAt: 'asc' } });
    const now = deps.now();
    const opponents: DevOpponent[] = bots
      .filter((b) => b.city)
      .map((b) => ({
        username: b.username,
        faction: (FACTION_KEYS as readonly string[]).includes(b.faction ?? '') ? (b.faction as FactionKey) : null,
        x: b.city?.x ?? null,
        y: b.city?.y ?? null,
        zone: b.city?.zone as ZoneKey,
        shieldUntil: b.city?.shieldUntil && b.city.shieldUntil > now ? b.city.shieldUntil.toISOString() : null,
      }));
    return reply.send({ opponents });
  });

  /**
   * Creates a test opponent: a bot account (isBot = true, random unusable password) with a city on
   * a random valid tile of `zone`, the given healthy troops and resources, and no shield.
   */
  app.post('/api/dev/opponents', async (request, reply) => {
    const body = parseInput(devCreateOpponentRequestSchema, request.body, reply);
    if (!body) return reply;
    const me = await requirePlayer(prisma, request, reply);
    if (!me) return reply;

    let username = body.username;
    if (!username) {
      do username = `lawan_${randomBytes(3).toString('hex')}`;
      while (await prisma.player.findUnique({ where: { usernameKey: usernameKey(username) }, select: { id: true } }));
    } else if (await prisma.player.findUnique({ where: { usernameKey: usernameKey(username) }, select: { id: true } })) {
      return sendError(reply, 409, 'username_taken');
    }
    const faction = body.faction ?? FACTION_KEYS[Math.floor(deps.rng() * FACTION_KEYS.length)] ?? 'ember_clan';
    const passwordHash = await hashPassword(randomBytes(24).toString('hex'));
    const at = deps.now();

    const created = await prisma.$transaction(async (tx) => {
      const spot = findCitySpot(world, await loadOccupancy(tx), deps.rng, [body.zone]);
      if (!spot) return null;
      const bot = await tx.player.create({
        data: { username: username as string, usernameKey: usernameKey(username as string), passwordHash, faction, isBot: true },
      });
      const city = await tx.city.create({
        data: {
          playerId: bot.id,
          zone: body.zone,
          resources: { create: { ...body.resources, lastUpdatedAt: at } },
          buildings: { create: BUILDING_KEYS.map((key) => ({ key, level: BUILDINGS[key].startingLevel })) },
          troops: { create: mergeStacks(body.troops.filter((t) => t.count > 0)).map((t) => ({ unitType: t.unitType, tier: t.tier, count: t.count })) },
        },
      });
      const position = await putCityAt(tx, city.id, spot, world);
      const revealed = body.reveal ? await revealCircle(tx, me.id, spot, OPPONENT_REVEAL_RADIUS, world) : [];
      return { position, revealed };
    });
    if (!created) return sendError(reply, 409, 'placement_failed');
    if (created.revealed.length > 0) app.notifyFog(me.id, created.revealed);
    const opponent: DevOpponent = { username, faction, ...created.position, shieldUntil: null };
    return reply.code(201).send(opponent);
  });

  /** Sets (minutes of game time from now) or clears a shield — my city, or `username`'s city. */
  app.post('/api/dev/shield', async (request, reply) => {
    const body = parseInput(devShieldRequestSchema, request.body, reply);
    if (!body) return reply;
    return handle(request, reply, async ({ tx, cityId, at }) => {
      let targetCityId = cityId;
      if (body.username) {
        const target = await tx.player.findUnique({ where: { usernameKey: usernameKey(body.username) }, include: { city: true } });
        if (!target?.city) return refused(404, { error: 'not_found' });
        targetCityId = target.city.id;
      }
      if (body.minutes === null) await clearShield(tx, targetCityId);
      else await setShield(tx, targetCityId, new Date(at.getTime() + scaleDuration(body.minutes * 60_000, deps.timeScale)));
      const city = await tx.city.findUniqueOrThrow({ where: { id: targetCityId }, select: { shieldUntil: true } });
      return { ok: true, extra: { shieldUntil: city.shieldUntil?.toISOString() ?? null } };
    });
  });

  /**
   * Logs in as a BOT account (isBot = true) without its password, to look at a test opponent's
   * side. Refused for human accounts even in development.
   */
  app.post('/api/dev/impersonate', async (request, reply) => {
    const body = parseInput(devImpersonateRequestSchema, request.body, reply);
    if (!body) return reply;
    const me = await requirePlayer(prisma, request, reply);
    if (!me) return reply;
    const target = await prisma.player.findUnique({ where: { usernameKey: usernameKey(body.username) }, include: ME_INCLUDE });
    if (!target) return sendError(reply, 404, 'not_found');
    if (!target.isBot) return sendError(reply, 403, 'not_a_bot');
    setSessionCookie(app, reply, target);
    return reply.send(toMeResponse(target));
  });
}

