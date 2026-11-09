import {
  addResources,
  buildTimeline,
  carryCapacity,
  checkMarch,
  circleTiles,
  FACTION_KEYS,
  FACTIONS,
  findPath,
  gatherDurationMs,
  gatheredAfter,
  inBounds,
  isPassableAt,
  isRevealed,
  MARCH,
  marchSpeedProfile,
  pickNodeSpawn,
  positionAt,
  reportDataSchema,
  returnRoute,
  scaleDuration,
  scoutEstimate,
  terrainAt,
  zoneAt,
  ZONE_KEYS,
  type CompletedItem,
  type FactionBonuses,
  type MarchBlockReason,
  type ReportData,
  type Rng,
  type SendMarchRequest,
  type TilePoint,
  type UnitType,
  type World,
  type ZoneKey,
} from '@nusantarax/shared';
import { addTroops, catchUpCity, isUnitType, isTier, type Db } from '../city/engine';
import { loadFog, revealArea } from '../world/fog';
import { cargoColumns, cargoOf, isResourceKey, parseMarch, type MarchRecord } from './store';

export interface MarchContext {
  world: World;
  timeScale: number;
  rng: Rng;
}

export interface MarchCatchUp {
  /** Events finished during this catch-up (for toasts / city:updated). */
  completed: CompletedItem[];
  /** Tiles newly revealed for the player (for world:fog). */
  revealed: TilePoint[];
}

const isZoneKey = (value: string): value is ZoneKey => (ZONE_KEYS as readonly string[]).includes(value);

function bonusesOf(faction: string | null): FactionBonuses | null {
  return faction !== null && (FACTION_KEYS as readonly string[]).includes(faction) ? FACTIONS[faction as keyof typeof FACTIONS].bonuses : null;
}

const round = (p: { x: number; y: number }): TilePoint => ({ x: Math.round(p.x), y: Math.round(p.y) });

/** Is the (2×2-drawn) city standing on or covering this tile? */
const coversCity = (city: { x: number | null; y: number | null }, t: TilePoint) =>
  city.x !== null && city.y !== null && t.x - city.x >= 0 && t.x - city.x <= 1 && t.y - city.y >= 0 && t.y - city.y <= 1;

// ---------- Fog along the path ----------

/** Reveals radius 3 around every path point the march has reached by `at` (incrementally). */
async function revealProgress(db: Db, m: MarchRecord, at: Date, ctx: MarchContext, out: MarchCatchUp): Promise<void> {
  if (m.status === 'gathering') return;
  const position = positionAt(m.path, m.times, at.getTime() - m.startsAt.getTime());
  if (position.index <= m.revealedIndex) return;
  const tiles: TilePoint[] = [];
  for (let j = m.revealedIndex + 1; j <= position.index; j++) {
    tiles.push(...circleTiles(round(m.path[j] as TilePoint), MARCH.fogRevealRadius.path, ctx.world));
  }
  out.revealed.push(...(await revealArea(db, m.playerId, tiles, ctx.world)));
  await db.march.update({ where: { id: m.id }, data: { revealedIndex: position.index } });
  m.revealedIndex = position.index;
}

// ---------- Leg changes ----------

async function startReturn(db: Db, m: MarchRecord, at: Date, route: { path: TilePoint[]; times: number[] }, extra: object = {}) {
  await db.march.update({
    where: { id: m.id },
    data: {
      status: 'returning',
      path: JSON.stringify(route.path),
      times: JSON.stringify(route.times),
      startsAt: at,
      endsAt: new Date(at.getTime() + (route.times[route.times.length - 1] ?? 0)),
      revealedIndex: 0,
      ...extra,
    },
  });
}

/** Removes `amount` from a resource point; a depleted point disappears and respawns later in its zone. */
async function drainNode(db: Db, nodeId: string, amount: number, at: Date, ctx: MarchContext): Promise<void> {
  const node = await db.resourceNode.findUnique({ where: { id: nodeId } });
  if (!node) return;
  const left = node.amount - amount;
  if (left > 0) {
    await db.resourceNode.update({ where: { id: nodeId }, data: { amount: left } });
    return;
  }
  await db.resourceNode.delete({ where: { id: nodeId } });
  await db.nodeRespawn.create({ data: { zone: node.zone, dueAt: new Date(at.getTime() + scaleDuration(MARCH.nodeRespawnMs, ctx.timeScale)) } });
}

async function createReport(db: Db, playerId: string, data: ReportData): Promise<void> {
  const valid = reportDataSchema.parse(data);
  await db.report.create({ data: { playerId, kind: valid.kind, data: JSON.stringify(valid) } });
}

/** What a scout sees on the target tile (all numbers ±10%). */
async function scoutReport(db: Db, m: MarchRecord, at: Date, ctx: MarchContext): Promise<ReportData> {
  const target = { x: m.targetX, y: m.targetY };
  const cities = await db.city.findMany({
    where: { x: { gte: target.x - 1, lte: target.x }, y: { gte: target.y - 1, lte: target.y } },
    include: { player: { select: { username: true, faction: true, isBot: true } } },
  });
  const city = cities.find((c) => coversCity(c, target) && c.player.faction !== null);
  let cityInfo: Extract<ReportData, { kind: 'scout' }>['city'] = null;
  if (city) {
    await catchUpCity(db, city.id, at, ctx.timeScale);
    const [troops, resources] = await Promise.all([
      db.troops.findMany({ where: { cityId: city.id, count: { gt: 0 } } }),
      db.resources.findUniqueOrThrow({ where: { cityId: city.id } }),
    ]);
    cityInfo = {
      username: city.player.username,
      faction: city.player.faction as keyof typeof FACTIONS,
      isBot: city.player.isBot,
      troops: troops
        .filter((t) => isUnitType(t.unitType) && isTier(t.tier))
        .map((t) => ({ unitType: t.unitType as UnitType, tier: t.tier as 1 | 2 | 3, count: scoutEstimate(t.count, ctx.rng) })),
      resources: {
        food: scoutEstimate(Math.floor(resources.food), ctx.rng),
        obsidian: scoutEstimate(Math.floor(resources.obsidian), ctx.rng),
        sulfur: scoutEstimate(Math.floor(resources.sulfur), ctx.rng),
        geothermal: scoutEstimate(Math.floor(resources.geothermal), ctx.rng),
      },
    };
  }
  const node = await db.resourceNode.findUnique({ where: { x_y: target } });
  const fort = await db.fortress.findFirst({ where: { x: target.x, y: target.y } });
  return {
    kind: 'scout',
    target,
    zone: zoneAt(ctx.world, target.x, target.y),
    terrain: terrainAt(ctx.world, target.x, target.y),
    city: cityInfo,
    resourceNode: node && isResourceKey(node.resource) ? { resource: node.resource, level: node.level, amount: scoutEstimate(node.amount, ctx.rng) } : null,
    fortress: fort && isZoneKey(fort.zone) ? { zone: fort.zone } : null,
  };
}

// ---------- Events ----------

async function arriveAtTarget(db: Db, m: MarchRecord, at: Date, ctx: MarchContext, out: MarchCatchUp): Promise<void> {
  const home = returnRoute(m.path, m.times, m.times[m.times.length - 1] ?? 0);
  const target = { x: m.targetX, y: m.targetY };

  if (m.kind === 'scout') {
    out.revealed.push(...(await revealArea(db, m.playerId, circleTiles(target, MARCH.fogRevealRadius.scoutTarget, ctx.world), ctx.world)));
    await createReport(db, m.playerId, await scoutReport(db, m, at, ctx));
    await startReturn(db, m, at, home);
    out.completed.push({ kind: 'march', event: 'scouted', marchKind: 'scout', target });
    return;
  }

  const node = m.nodeId ? await db.resourceNode.findUnique({ where: { id: m.nodeId } }) : null;
  if (!node) {
    // The point vanished meanwhile (e.g. re-validated after a generator change): come back empty.
    await startReturn(db, m, at, home);
    return;
  }
  const player = await db.player.findUniqueOrThrow({ where: { id: m.playerId }, select: { faction: true } });
  // Amount is fixed on ARRIVAL from what is left then (it may have changed since departure).
  const amount = Math.min(carryCapacity(m.troops, bonusesOf(player.faction)), node.amount);
  await db.march.update({
    where: { id: m.id },
    data: {
      status: 'gathering',
      gatherStartedAt: at,
      gatherAmount: amount,
      gatherLevel: node.level,
      gatherResource: node.resource,
      endsAt: new Date(at.getTime() + gatherDurationMs(amount, node.level, ctx.timeScale)),
    },
  });
  out.completed.push({ kind: 'march', event: 'gathering', marchKind: 'gather', target });
}

async function finishGathering(db: Db, m: MarchRecord, at: Date, ctx: MarchContext): Promise<void> {
  const amount = m.gatherAmount ?? 0;
  if (m.nodeId) await drainNode(db, m.nodeId, amount, at, ctx);
  const home = returnRoute(m.path, m.times, m.times[m.times.length - 1] ?? 0);
  await startReturn(db, m, at, home, { ...cargoColumns(isResourceKey(m.gatherResource) ? m.gatherResource : null, amount), nodeId: null });
}

async function arriveHome(db: Db, m: MarchRecord, at: Date, ctx: MarchContext, out: MarchCatchUp): Promise<void> {
  // Settle the city up to the arrival instant first, then unload (cargo may exceed capacity).
  await catchUpCity(db, m.cityId, at, ctx.timeScale);
  const cargo = cargoOf(m);
  const resources = await db.resources.findUniqueOrThrow({ where: { cityId: m.cityId } });
  await db.resources.update({ where: { cityId: m.cityId }, data: addResources(resources, cargo) });
  for (const stack of m.troops) await addTroops(db, m.cityId, stack, 'count');

  if (m.kind === 'gather' && isResourceKey(m.gatherResource)) {
    const delivered = cargo[m.gatherResource];
    const target = { x: m.targetX, y: m.targetY };
    await createReport(db, m.playerId, {
      kind: 'gather',
      target,
      zone: zoneAt(ctx.world, target.x, target.y),
      resource: m.gatherResource,
      level: m.gatherLevel ?? 1,
      amount: delivered,
      pointGone: !m.recalled && m.gatherStartedAt === null,
      troops: m.troops,
      recalled: m.recalled,
    });
  }
  await db.march.delete({ where: { id: m.id } });
  out.completed.push({ kind: 'march', event: 'returned', marchKind: m.kind, target: { x: m.targetX, y: m.targetY } });
}

/**
 * Brings a player's marches up to `now`, applying every due event in time order (arrival,
 * end of gathering, arrival home) and revealing fog along the paths. Like catchUpCity, the result
 * is exact however late it runs — including after server downtime.
 */
export async function catchUpMarches(db: Db, playerId: string, now: Date, ctx: MarchContext): Promise<MarchCatchUp> {
  const out: MarchCatchUp = { completed: [], revealed: [] };
  for (let guard = 0; guard < 100; guard++) {
    const due = await db.march.findFirst({ where: { playerId, endsAt: { lte: now } }, orderBy: { endsAt: 'asc' } });
    if (!due) break;
    const m = parseMarch(due);
    const at = m.endsAt;
    await revealProgress(db, m, at, ctx, out);
    if (m.status === 'outbound') await arriveAtTarget(db, m, at, ctx, out);
    else if (m.status === 'gathering') await finishGathering(db, m, at, ctx);
    else await arriveHome(db, m, at, ctx, out);
  }
  // Fog along the paths of marches still on the move.
  const moving = await db.march.findMany({ where: { playerId, status: { in: ['outbound', 'returning'] } } });
  for (const row of moving) await revealProgress(db, parseMarch(row), now, ctx, out);
  return out;
}

// ---------- Player actions ----------

export type SendOutcome = { ok: true; marchId: string } | { ok: false; reason: MarchBlockReason };

/** Validates and starts a march (troops leave the city). Run after catch-up, inside a transaction. */
export async function sendMarch(db: Db, playerId: string, request: SendMarchRequest, at: Date, ctx: MarchContext): Promise<SendOutcome> {
  const city = await db.city.findUniqueOrThrow({ where: { playerId }, include: { troops: true, player: { select: { faction: true } } } });
  const bonuses = bonusesOf(city.player.faction);
  const target = request.target;
  const home = city.x !== null && city.y !== null ? { x: city.x, y: city.y } : null;
  const targetValid = home !== null && inBounds(ctx.world, target.x, target.y) && isPassableAt(ctx.world, target.x, target.y) && !coversCity(city, target);

  const fog = await loadFog(db, playerId, ctx.world);
  const node = request.kind === 'gather' && targetValid ? await db.resourceNode.findUnique({ where: { x_y: target } }) : null;
  const occupied = node ? (await db.march.count({ where: { nodeId: node.id, status: { in: ['outbound', 'gathering'] } } })) > 0 : false;
  const available = city.troops
    .filter((t) => isUnitType(t.unitType) && isTier(t.tier))
    .map((t) => ({ unitType: t.unitType as UnitType, tier: t.tier as 1 | 2 | 3, count: t.count }));
  const speed = marchSpeedProfile(request.troops, bonuses);
  const path = targetValid && home ? findPath(ctx.world, home, target, speed) : null;

  const check = checkMarch({
    kind: request.kind,
    available,
    troops: request.troops,
    activeMarches: await db.march.count({ where: { playerId } }),
    targetValid,
    targetVisible: inBounds(ctx.world, target.x, target.y) && isRevealed(fog, ctx.world, target.x, target.y),
    node: node ? { occupied } : null,
    hasPath: path !== null,
    bonuses,
  });
  if (!check.ok || !path) return { ok: false, reason: check.ok ? 'no_path' : check.reason };

  for (const stack of check.troops) {
    await db.troops.update({
      where: { cityId_unitType_tier: { cityId: city.id, unitType: stack.unitType, tier: stack.tier } },
      data: { count: { decrement: stack.count } },
    });
  }
  const times = buildTimeline(ctx.world, path, marchSpeedProfile(check.troops, bonuses), ctx.timeScale);
  const march = await db.march.create({
    data: {
      playerId,
      cityId: city.id,
      kind: request.kind,
      status: 'outbound',
      troops: JSON.stringify(check.troops),
      path: JSON.stringify(path),
      times: JSON.stringify(times),
      startsAt: at,
      endsAt: new Date(at.getTime() + (times[times.length - 1] ?? 0)),
      targetX: target.x,
      targetY: target.y,
      nodeId: node?.id ?? null,
      gatherResource: node?.resource ?? null,
      gatherLevel: node?.level ?? null,
    },
  });
  return { ok: true, marchId: march.id };
}

export type RecallOutcome = { ok: true } | { ok: false; error: 'march_not_found' | 'already_returning' };

/**
 * Calls a march home now. Outbound: back along the path already travelled from where it is.
 * Gathering: with what it has gathered so far (taken from the point).
 */
export async function recallMarch(db: Db, playerId: string, marchId: string, now: Date, ctx: MarchContext): Promise<RecallOutcome> {
  const row = await db.march.findUnique({ where: { id: marchId } });
  if (!row || row.playerId !== playerId) return { ok: false, error: 'march_not_found' };
  const m = parseMarch(row);
  if (m.status === 'returning') return { ok: false, error: 'already_returning' };

  if (m.status === 'outbound') {
    await startReturn(db, m, now, returnRoute(m.path, m.times, now.getTime() - m.startsAt.getTime()), { recalled: true, nodeId: null });
    return { ok: true };
  }
  const gathered = gatheredAfter(now.getTime() - (m.gatherStartedAt ?? now).getTime(), m.gatherLevel ?? 1, ctx.timeScale, m.gatherAmount ?? 0);
  if (m.nodeId) await drainNode(db, m.nodeId, gathered, now, ctx);
  const home = returnRoute(m.path, m.times, m.times[m.times.length - 1] ?? 0);
  await startReturn(db, m, now, home, {
    ...cargoColumns(isResourceKey(m.gatherResource) ? m.gatherResource : null, gathered),
    recalled: true,
    nodeId: null,
  });
  return { ok: true };
}

// ---------- Resource point respawns ----------

/** Creates the resource points whose respawn time has come (random valid tile in the same zone). */
export async function processRespawns(db: Db, now: Date, ctx: MarchContext): Promise<number> {
  const due = await db.nodeRespawn.findMany({ where: { dueAt: { lte: now } }, orderBy: { dueAt: 'asc' } });
  let created = 0;
  for (const respawn of due) {
    if (!isZoneKey(respawn.zone)) {
      await db.nodeRespawn.delete({ where: { id: respawn.id } });
      continue;
    }
    const [nodes, cities] = await Promise.all([
      db.resourceNode.findMany({ select: { x: true, y: true } }),
      db.city.findMany({ where: { x: { not: null }, y: { not: null } }, select: { x: true, y: true } }),
    ]);
    const spawn = pickNodeSpawn(ctx.world, respawn.zone, { nodes, cities: cities.map((c) => ({ x: c.x as number, y: c.y as number })) }, ctx.rng);
    if (!spawn) {
      // Zone full right now: try again a minute later.
      await db.nodeRespawn.update({ where: { id: respawn.id }, data: { dueAt: new Date(now.getTime() + 60_000) } });
      continue;
    }
    await db.resourceNode.create({
      data: { x: spawn.x, y: spawn.y, zone: spawn.zone, resource: spawn.resource, level: spawn.level, amount: spawn.amount, maxAmount: spawn.amount },
    });
    await db.nodeRespawn.delete({ where: { id: respawn.id } });
    created++;
  }
  return created;
}
