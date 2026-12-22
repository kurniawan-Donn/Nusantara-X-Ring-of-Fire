import { randomBytes } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import {
  addResources,
  CAMPS,
  campGarrison,
  chebyshev,
  devSpawnCampRequestSchema,
  devEruptionRequestSchema,
  eruptionTimeline,
  ERUPTION,
  inBounds,
  isValidCampSpot,
  type DevMetrics,
  allianceNameKey,
  buildTimeline,
  devCreateAllianceRequestSchema,
  devFortressRequestSchema,
  findPath,
  marchSpeedProfile,
  normalizeTag,
  devCreateOpponentRequestSchema,
  devHqLevelRequestSchema,
  devImpersonateRequestSchema,
  devMoveCityRequestSchema,
  devResourcesRequestSchema,
  devShieldRequestSchema,
  devStaminaRequestSchema,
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
  BUILDING_KEYS,
  devPlotLevelRequestSchema,
  devQueueRemainingRequestSchema,
  devSecondQueueRequestSchema,
  unlocksSecondQueue,
  plotById,
  plotHqLevel,
} from '@nusantarax/shared';
import { newCityLayout } from '../city/layout';
import { planNewCity } from '../survivors/store';
import { startQuestsForNewCity } from '../quests/engine';
import type { PasswordHasher } from '../auth/password';
import { requirePlayer, setSessionCookie } from '../auth/session';
import { catchUpCity } from '../city/engine';
import { addWounded } from '../city/military';
import { serverMetrics, TICK_PARTS } from '../metrics';
import { clearShield, setShield } from '../city/shield';
import { parseInput, sendError } from '../http';
import { ME_INCLUDE, toMeResponse } from '../players/view';
import { loadOccupancy, putCityAt } from '../world/cities';
import { revealCircle } from '../world/fog';
import { GARRISON_ENDS_AT, setFortressOwner } from '../world/fortress';
import { createEruption, readEruptionView } from '../world/eruption';
import { catchUpWorld, createCityHandler, refused, type CityRouteDeps } from './cityMutation';
import { registerDevItemRoutes } from '../items/devRoutes';

/** Radius revealed for me around a new test opponent's city (so it can be attacked right away). */
const OPPONENT_REVEAL_RADIUS = 4;

/**
 * Developer shortcuts. Registered ONLY when NODE_ENV=development (see buildApp `devTools`);
 * in any other mode these paths simply do not exist (404).
 */
export function registerDevRoutes(app: FastifyInstance, deps: CityRouteDeps & { passwords: PasswordHasher }): void {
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

  /**
   * Marks MY OWN account as a test bot (isBot = true). Used once by tools/bots right after a normal
   * registration; bots never call other dev endpoints to play (except resources with --boost).
   */
  app.post('/api/dev/mark-bot', async (request, reply) => {
    const player = await requirePlayer(prisma, request, reply);
    if (!player) return reply;
    await prisma.player.update({ where: { id: player.id }, data: { isBot: true } });
    return reply.send({ ok: true, isBot: true });
  });

  /**
   * Finishes every timer of my city now (building upgrade, training, healing). Marches are left
   * alone (they would jump across the map). DESIGN-TODO: queues only.
   */
  app.post('/api/dev/city/finish', (request, reply) =>
    handle(request, reply, async ({ tx, cityId, at, addCompleted }) => {
      const where = { cityId, endsAt: { gt: at } };
      const updated =
        (await tx.buildingUpgrade.updateMany({ where, data: { endsAt: at } })).count +
        (await tx.trainingQueue.updateMany({ where, data: { endsAt: at } })).count +
        (await tx.healingQueue.updateMany({ where, data: { endsAt: at } })).count;
      const { completed } = await catchUpCity(tx, cityId, at, deps.timeScale);
      addCompleted(completed);
      return { ok: true, extra: { finished: updated, completed } };
    }),
  );

  /**
   * Starts a Ring of Fire cycle now: the warning stage begins at once (or the eruption itself
   * with skipWarning). Refused while a warning or eruption is running. The scheduled cycle is
   * replaced; the next one follows `intervalMs` after this eruption's start. The scheduler
   * applies the stage changes (and broadcasts them) within a tick.
   */
  app.post('/api/dev/eruption', async (request, reply) => {
    const body = parseInput(devEruptionRequestSchema, request.body, reply);
    if (!body) return reply;
    return handle(request, reply, async ({ tx, at }) => {
      const view = await readEruptionView(tx, at);
      if (view.stage === 'warning' || view.stage === 'eruption') return refused(409, { error: 'eruption_active' });
      await tx.eruption.deleteMany({ where: { stage: 'scheduled' } });
      const startsAt = at.getTime() + (body.skipWarning ? 0 : scaleDuration(ERUPTION.warningMs, deps.timeScale));
      const times = eruptionTimeline(startsAt, deps.timeScale, body.skipWarning);
      await createEruption(tx, times);
      return { ok: true, extra: { eruption: await readEruptionView(tx, at) } };
    });
  });

  /** Spawns an Ash Walker camp on a tile: same tile rules and spacing as seeded camps. */
  app.post('/api/dev/camps', async (request, reply) => {
    const body = parseInput(devSpawnCampRequestSchema, request.body, reply);
    if (!body) return reply;
    const me = await requirePlayer(prisma, request, reply);
    if (!me) return reply;
    const tile = { x: body.x, y: body.y };
    const outcome = await prisma.$transaction(async (tx) => {
      if (!inBounds(world, tile.x, tile.y)) return null;
      const zone = zoneAt(world, tile.x, tile.y);
      if (!isValidCampSpot(world, tile, zone)) return null;
      const [camps, nodes, cities] = await Promise.all([
        tx.ashCamp.findMany({ select: { x: true, y: true } }),
        tx.resourceNode.findMany({ select: { x: true, y: true } }),
        tx.city.findMany({ where: { x: { not: null }, y: { not: null } }, select: { x: true, y: true } }),
      ]);
      if ([...camps, ...nodes].some((p) => chebyshev(p, tile) < CAMPS.minSpacing)) return null;
      if (cities.some((c) => chebyshev({ x: c.x as number, y: c.y as number }, tile) < CAMPS.minDistanceToCity)) return null;
      const camp = await tx.ashCamp.create({ data: { ...tile, zone, level: body.level, garrison: JSON.stringify(campGarrison(body.level)) } });
      await revealCircle(tx, me.id, tile, 2, world);
      return camp;
    });
    if (!outcome) return sendError(reply, 409, 'placement_failed');
    return reply.code(201).send({ id: outcome.id, x: outcome.x, y: outcome.y, zone: outcome.zone, level: outcome.level });
  });

  /** Server metrics (requests, catch-up and scheduler tick durations, marches). */
  app.get('/api/dev/metrics', async (request, reply) => {
    const player = await requirePlayer(prisma, request, reply);
    if (!player) return reply;
    const [byStatus, bots, players] = await Promise.all([
      prisma.march.groupBy({ by: ['status'], _count: { _all: true } }),
      prisma.player.count({ where: { isBot: true } }),
      prisma.player.count(),
    ]);
    const marches: Record<string, number> = {};
    for (const row of byStatus) marches[row.status] = row._count._all;
    const body: DevMetrics = {
      uptimeSec: Math.round((Date.now() - serverMetrics.startedAt) / 1000),
      requestsPerMinute: serverMetrics.requestsPerMinute(),
      catchUp: { lastMinute: serverMetrics.catchUp.lastMinute(), total: serverMetrics.catchUp.total() },
      tick: { lastMinute: serverMetrics.tick.lastMinute(), total: serverMetrics.tick.total(), lastMs: Math.round(serverMetrics.tick.last * 10) / 10, slowTicks: serverMetrics.slowTicks },
      tickPhases: {
        marches: serverMetrics.phases.marches.lastMinute(),
        respawns: serverMetrics.phases.respawns.lastMinute(),
        cities: serverMetrics.phases.cities.lastMinute(),
      },
      tickParts: Object.fromEntries(TICK_PARTS.map((p) => [p, { lastMinute: serverMetrics.parts[p].lastMinute(), total: serverMetrics.parts[p].total() }])),
      questEval: { lastMinute: serverMetrics.questEval.lastMinute(), total: serverMetrics.questEval.total() },
      marches,
      activeMarches: Object.values(marches).reduce((a, b) => a + b, 0),
      bots,
      players,
    };
    return reply.send(body);
  });

  /** Sets my city's HQ level directly (an HQ upgrade in progress is cancelled without refund). */
  app.post('/api/dev/city/hq', async (request, reply) => {
    const body = parseInput(devHqLevelRequestSchema, request.body, reply);
    if (!body) return reply;
    return handle(request, reply, async ({ tx, cityId }) => {
      await tx.building.update({ where: { cityId_plotId: { cityId, plotId: 'hq' } }, data: { level: body.level } });
      await tx.buildingUpgrade.deleteMany({ where: { cityId, building: { plotId: 'hq' } } });
      // Same permanence as a real HQ upgrade (Phase 11B-2); never closes it.
      if (unlocksSecondQueue(body.level)) await tx.city.update({ where: { id: cityId }, data: { secondQueueUnlocked: true } });
      return { ok: true };
    });
  });

  /**
   * Sets the level of the instance on one plot of my city (Phase 11A-1); level 0 empties the plot.
   * A queued upgrade of that instance is dropped without refund. Unlock and HQ rules are not
   * checked (dev tool), but the plot must hold a building of this version.
   */
  app.post('/api/dev/city/building', async (request, reply) => {
    const body = parseInput(devPlotLevelRequestSchema, request.body, reply);
    if (!body) return reply;
    return handle(request, reply, async ({ tx, cityId }) => {
      const plot = plotById(body.plotId);
      const key = plot?.buildingType;
      if (!plot || plotHqLevel(plot) === null || !key || !(BUILDING_KEYS as readonly string[]).includes(key)) {
        return refused(409, { error: 'upgrade_blocked', reason: 'plot_unavailable' });
      }
      if (key === 'hq' && body.level === 0) return refused(409, { error: 'upgrade_blocked', reason: 'plot_unavailable' });
      await tx.buildingUpgrade.deleteMany({ where: { cityId, building: { plotId: body.plotId } } });
      if (body.level === 0) await tx.building.deleteMany({ where: { cityId, plotId: body.plotId } });
      else {
        await tx.building.upsert({
          where: { cityId_plotId: { cityId, plotId: body.plotId } },
          create: { cityId, plotId: body.plotId, key, level: body.level },
          update: { level: body.level },
        });
      }
      if (key === 'hq' && unlocksSecondQueue(body.level)) await tx.city.update({ where: { id: cityId }, data: { secondQueueUnlocked: true } });
      return { ok: true };
    });
  });

  /**
   * Phase 11B-2: sets the GAME time left on one of my queues (endsAt = now + scaleDuration).
   * 0 makes it due; the catch-up of this request does not see it, the next request finishes it.
   */
  app.post('/api/dev/city/queue-remaining', async (request, reply) => {
    const body = parseInput(devQueueRemainingRequestSchema, request.body, reply);
    if (!body) return reply;
    return handle(request, reply, async ({ tx, cityId, at }) => {
      const endsAt = new Date(at.getTime() + scaleDuration(body.remainingGameSeconds * 1000, deps.timeScale));
      const q = body.queue;
      const updated =
        q.kind === 'build'
          ? await tx.buildingUpgrade.updateMany({ where: { cityId, slot: q.slot }, data: { endsAt } })
          : q.kind === 'train'
            ? await tx.trainingQueue.updateMany({ where: { cityId }, data: { endsAt } })
            : await tx.healingQueue.updateMany({ where: { cityId }, data: { endsAt } });
      if (updated.count === 0) return refused(409, { error: 'queue_empty' });
      return { ok: true };
    });
  });

  /** Phase 11B-2: opens or closes my second build slot (a busy slot 2 keeps running when closed). */
  app.post('/api/dev/city/second-queue', async (request, reply) => {
    const body = parseInput(devSecondQueueRequestSchema, request.body, reply);
    if (!body) return reply;
    return handle(request, reply, async ({ tx, cityId }) => {
      await tx.city.update({ where: { id: cityId }, data: { secondQueueUnlocked: body.unlocked } });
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
    const passwordHash = await deps.passwords.hash(randomBytes(24).toString('hex'));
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
          ...newCityLayout(at),
          troops: { create: mergeStacks(body.troops.filter((t) => t.count > 0)).map((t) => ({ unitType: t.unitType, tier: t.tier, count: t.count })) },
        },
      });
      await planNewCity(tx, city.id);
      await startQuestsForNewCity(tx, bot.id, at);
      const position = await putCityAt(tx, city.id, spot, world);
      const revealed = body.reveal ? await revealCircle(tx, me.id, spot, OPPONENT_REVEAL_RADIUS, world) : [];
      return { position, revealed };
    });
    if (!created) return sendError(reply, 409, 'placement_failed');
    if (created.revealed.length > 0) app.notifyFog(me.id, created.revealed);
    const opponent: DevOpponent = { username, faction, ...created.position, shieldUntil: null };
    return reply.code(201).send(opponent);
  });

  /**
   * Bot alliance: N test opponents (isBot) with cities in `zone`, the first one leader, open to
   * join. Optionally it holds the fortress of `fortressZone` with `garrison` stationed by the first
   * member. Fog around the bot cities (and the fortress) opens for me.
   */
  app.post('/api/dev/alliances', async (request, reply) => {
    const body = parseInput(devCreateAllianceRequestSchema, request.body, reply);
    if (!body) return reply;
    const me = await requirePlayer(prisma, request, reply);
    if (!me) return reply;
    let tag = body.tag ? normalizeTag(body.tag) : '';
    if (!tag) {
      do tag = `B${randomBytes(2).toString('hex').toUpperCase().slice(0, 3)}`;
      while (await prisma.alliance.findUnique({ where: { tag } }));
    } else if (await prisma.alliance.findUnique({ where: { tag } })) return reply.code(409).send({ error: 'alliance_blocked', reason: 'tag_taken' });
    const name = body.name ?? `Bot ${tag}`;
    if (await prisma.alliance.findUnique({ where: { nameKey: allianceNameKey(name) } })) return reply.code(409).send({ error: 'alliance_blocked', reason: 'name_taken' });
    const passwordHash = await deps.passwords.hash(randomBytes(24).toString('hex'));
    const at = deps.now();
    const marchContext = { world, timeScale: deps.timeScale, rng: deps.rng };

    const created = await prisma.$transaction(
      async (tx) => {
        await catchUpWorld(tx, at, marchContext, me.id);
        const alliance = await tx.alliance.create({ data: { name, nameKey: allianceNameKey(name), tag, joinMode: 'open' } });
        const members: (DevOpponent & { playerId: string; home: { x: number; y: number } })[] = [];
        const revealed: { x: number; y: number }[] = [];
        for (let i = 0; i < body.members; i++) {
          let username = `${tag.toLowerCase()}_bot_${i + 1}`;
          while (await tx.player.findUnique({ where: { usernameKey: usernameKey(username) }, select: { id: true } })) username = `${tag.toLowerCase()}_${randomBytes(2).toString('hex')}`;
          const spot = findCitySpot(world, await loadOccupancy(tx), deps.rng, [body.zone]);
          if (!spot) return null;
          const faction = FACTION_KEYS[i % FACTION_KEYS.length] ?? 'ember_clan';
          const bot = await tx.player.create({ data: { username, usernameKey: usernameKey(username), passwordHash, faction, isBot: true } });
          const city = await tx.city.create({
            data: {
              playerId: bot.id,
              zone: body.zone,
              resources: { create: { ...body.resources, lastUpdatedAt: at } },
              ...newCityLayout(at),
              troops: { create: mergeStacks(body.troops.filter((t) => t.count > 0)).map((t) => ({ unitType: t.unitType, tier: t.tier, count: t.count })) },
            },
          });
          await planNewCity(tx, city.id);
          await startQuestsForNewCity(tx, bot.id, at);
          const position = await putCityAt(tx, city.id, spot, world);
          await tx.allianceMember.create({ data: { allianceId: alliance.id, playerId: bot.id, role: i === 0 ? 'leader' : 'member', joinedAt: at, chatReadAt: at } });
          revealed.push(...(await revealCircle(tx, me.id, spot, OPPONENT_REVEAL_RADIUS, world)));
          members.push({ username, faction, ...position, shieldUntil: null, playerId: bot.id, home: spot });
        }
        const leader = members[0];
        // Dev convenience: the bot alliance sees every fortress (to attack one right away).
        if (leader) for (const f of await tx.fortress.findMany()) await revealCircle(tx, leader.playerId, f, OPPONENT_REVEAL_RADIUS, world);
        if (body.fortressZone && leader) {
          const fort = await tx.fortress.findUnique({ where: { zone: body.fortressZone } });
          if (!fort) return null;
          await setFortressOwner(tx, fort, alliance.id, at, marchContext);
          revealed.push(...(await revealCircle(tx, me.id, fort, OPPONENT_REVEAL_RADIUS, world)));
          const garrison = mergeStacks(body.garrison.filter((t) => t.count > 0));
          if (garrison.length > 0) {
            const leaderCity = await tx.city.findUniqueOrThrow({ where: { playerId: leader.playerId } });
            const path = findPath(world, leader.home, fort, marchSpeedProfile(garrison, null)) ?? [leader.home, { x: fort.x, y: fort.y }];
            const times = buildTimeline(world, path, marchSpeedProfile(garrison, null), deps.timeScale);
            await tx.march.create({
              data: {
                playerId: leader.playerId,
                cityId: leaderCity.id,
                kind: 'garrison',
                status: 'garrison',
                troops: JSON.stringify(garrison),
                path: JSON.stringify(path),
                times: JSON.stringify(times.length === path.length ? times : path.map((_, j) => j * 1000)),
                startsAt: at,
                endsAt: GARRISON_ENDS_AT,
                targetX: fort.x,
                targetY: fort.y,
                targetKind: 'fortress',
                targetId: fort.id,
                revealedIndex: Math.max(0, path.length - 1),
              },
            });
          }
        }
        return { alliance: { id: alliance.id, name, tag }, members: members.map((m) => ({ username: m.username, faction: m.faction, x: m.x, y: m.y, zone: m.zone, shieldUntil: null })), revealed };
      },
      { timeout: 30_000 },
    );
    if (!created) return sendError(reply, 409, 'placement_failed');
    if (created.revealed.length > 0) app.notifyFog(me.id, created.revealed);
    return reply.code(201).send({ alliance: created.alliance, members: created.members });
  });

  /** Sets a fortress owner by alliance tag, or makes it neutral with the full NPC garrison at once (null). */
  app.post('/api/dev/fortress', async (request, reply) => {
    const body = parseInput(devFortressRequestSchema, request.body, reply);
    if (!body) return reply;
    const me = await requirePlayer(prisma, request, reply);
    if (!me) return reply;
    const at = deps.now();
    const marchContext = { world, timeScale: deps.timeScale, rng: deps.rng };
    const outcome = await prisma.$transaction(async (tx) => {
      await catchUpWorld(tx, at, marchContext, me.id);
      const fort = await tx.fortress.findUnique({ where: { zone: body.zone } });
      if (!fort) return 'not_found' as const;
      const alliance = body.allianceTag ? await tx.alliance.findUnique({ where: { tag: normalizeTag(body.allianceTag) } }) : null;
      if (body.allianceTag && !alliance) return 'not_found' as const;
      await setFortressOwner(tx, fort, alliance?.id ?? null, at, marchContext, { npc: 'now' });
      return 'ok' as const;
    });
    if (outcome === 'not_found') return sendError(reply, 404, 'not_found');
    return reply.send({ ok: true });
  });

  /** Sets (minutes of game time from now) or clears a shield — my city, or `username`'s city. */
  // Phase 11B-1c: set my stamina (the city state carries it back).
  app.post('/api/dev/stamina', async (request, reply) => {
    const body = parseInput(devStaminaRequestSchema, request.body, reply);
    if (!body) return reply;
    return handle(request, reply, async ({ tx, playerId, at }) => {
      await tx.player.update({ where: { id: playerId }, data: { stamina: body.value, staminaUpdatedAt: at } });
      return { ok: true };
    });
  });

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
  registerDevItemRoutes(app, { prisma, now: deps.now });
}
