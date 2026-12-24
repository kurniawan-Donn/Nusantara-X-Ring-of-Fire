import { changeStamina, refundMarchStamina, staminaOf } from '../players/stamina';
import { eruptionGatherItems, foundRoll, type ItemStack, type SurvivorGain } from '@nusantarax/shared';
import { grantSurvivors } from '../survivors/store';
import { grantItems } from '../items/store';
import {
  addResources,
  buildTimeline,
  carryCapacity,
  checkMarch,
  circleTiles,
  FACTIONS,
  findPath,
  gatherBonusIn,
  mergeStacks,
  unitCount,
  garrisonFits,
  isShielded,
  inBounds,
  isPassableAt,
  isRevealed,
  MARCH,
  marchSpeedProfile,
  pickNodeSpawn,
  positionAt,
  returnRoute,
  scoutEstimate,
  terrainAt,
  zoneAt,
  ZONE_KEYS,
  type AttackTargetInfo,
  type AttackTargetKind,
  type MarchBlockReason,
  type ReportDataInput,
  type UnitStack,
  type SendMarchRequest,
  type TilePoint,
  type UnitType,
  type ZoneKey,
} from '@nusantarax/shared';
import { addTroops, catchUpCity, isUnitType, isTier, type Db } from '../city/engine';
import { areAllies, membershipOf } from '../alliance/store';
import { bonusesForPlayer, memberIdsOf } from '../alliance/territory';
import { GARRISON_ENDS_AT, garrisonUnitsIncludingOutbound, npcGarrisonAt, stationedGarrisons } from '../world/fortress';
import { addWounded } from '../city/military';
import { clearShield } from '../city/shield';
import { campGarrisonAt, respawnCamp } from '../world/camps';
import { loadVisibleFog, revealArea } from '../world/fog';
import { deliverable, flushEruptionReport, gatheredSoFar, gatheringEndsAt, nextDueEruption, processEruptionEvent, skipQuietCycles } from '../world/eruption';
import { cancelMarch, resolveAttack } from './battle';
import { bonusesOf, coversCity, createReport, drainNode, MarchOutbox, roundTile, startReturn, type MarchContext } from './common';
import { cargoColumns, cargoOf, isResourceKey, parseMarch, type MarchRecord } from './store';

export type { MarchContext } from './common';

const isZoneKey = (value: string): value is ZoneKey => (ZONE_KEYS as readonly string[]).includes(value);

// ---------- Fog along the path ----------

/** Reveals radius 3 around every path point the march has reached by `at` (incrementally). */
async function revealProgress(db: Db, m: MarchRecord, at: Date, ctx: MarchContext, out: MarchOutbox): Promise<void> {
  const step = newlySeen(m, at, ctx);
  if (!step) return;
  out.reveal(m.playerId, await revealArea(db, m.playerId, step.tiles, ctx.world));
  await db.march.update({ where: { id: m.id }, data: { revealedIndex: step.index } });
  m.revealedIndex = step.index;
}

/** Tiles along the path a march has seen since its last reveal; null when it has not moved on. */
function newlySeen(m: MarchRecord, at: Date, ctx: MarchContext): { index: number; tiles: TilePoint[] } | null {
  if (m.status === 'gathering') return null;
  const position = positionAt(m.path, m.times, at.getTime() - m.startsAt.getTime());
  if (position.index <= m.revealedIndex) return null;
  const tiles: TilePoint[] = [];
  for (let j = m.revealedIndex + 1; j <= position.index; j++) {
    tiles.push(...circleTiles(roundTile(m.path[j] as TilePoint), MARCH.fogRevealRadius.path, ctx.world));
  }
  return { index: position.index, tiles };
}

/** What a scout sees on the target tile (all numbers ±10%). */
async function scoutReport(db: Db, m: MarchRecord, at: Date, ctx: MarchContext, revealed: number): Promise<ReportDataInput> {
  const target = { x: m.targetX, y: m.targetY };
  const cities = await db.city.findMany({
    where: { x: { gte: target.x - 1, lte: target.x }, y: { gte: target.y - 1, lte: target.y } },
    include: { player: { select: { username: true, faction: true, isBot: true } } },
  });
  const city = cities.find((c) => coversCity(c, target) && c.player.faction !== null);
  let cityInfo: Extract<ReportDataInput, { kind: 'scout' }>['city'] = null;
  if (city) {
    await catchUpCity(db, city.id, at, ctx.timeScale);
    const [troops, resources] = await Promise.all([
      db.troops.findMany({ where: { cityId: city.id, count: { gt: 0 } } }),
      db.resources.findUniqueOrThrow({ where: { cityId: city.id } }),
    ]);
    cityInfo = {
      cityId: city.id,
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
  const camp = await db.ashCamp.findUnique({ where: { x_y: target } });
  const estimate = (stacks: readonly UnitStack[]) => stacks.map((s) => ({ ...s, count: scoutEstimate(s.count, ctx.rng) }));
  let fortGarrison: UnitStack[] = [];
  let fortOwner: { name: string; tag: string } | null = null;
  if (fort) {
    if (fort.ownerAllianceId) {
      fortGarrison = mergeStacks((await stationedGarrisons(db, fort.id)).flatMap((g) => g.troops));
      const owner = await db.alliance.findUnique({ where: { id: fort.ownerAllianceId }, select: { name: true, tag: true } });
      fortOwner = owner ? { name: owner.name, tag: owner.tag } : null;
    } else fortGarrison = npcGarrisonAt(fort, at, ctx.timeScale);
  }
  return {
    kind: 'scout',
    target,
    zone: zoneAt(ctx.world, target.x, target.y),
    terrain: terrainAt(ctx.world, target.x, target.y),
    revealed,
    city: cityInfo,
    resourceNode: node && isResourceKey(node.resource) ? { resource: node.resource, level: node.level, amount: scoutEstimate(node.amount, ctx.rng) } : null,
    camp: camp ? { level: camp.level, garrison: estimate(campGarrisonAt(camp, at, ctx.timeScale)) } : null,
    fortress: fort && isZoneKey(fort.zone) ? { zone: fort.zone, garrison: estimate(fortGarrison), owner: fortOwner } : null,
  };
}

// ---------- Events ----------

/**
 * A garrison march reaches its fortress: it stays (status garrison) when the fortress still
 * belongs to the sender's alliance and has room; otherwise it turns back with a short report.
 */
async function arriveGarrison(db: Db, m: MarchRecord, at: Date, ctx: MarchContext, out: MarchOutbox): Promise<void> {
  const fort = m.targetId ? await db.fortress.findUnique({ where: { id: m.targetId } }) : null;
  const membership = await membershipOf(db, m.playerId);
  if (!fort || !membership || fort.ownerAllianceId !== membership.allianceId) return cancelMarch(db, m, at, ctx, out, 'not_own_fortress');
  const present = (await stationedGarrisons(db, fort.id)).reduce((sum, g) => sum + unitCount(g.troops), 0);
  if (!garrisonFits(present, unitCount(m.troops))) return cancelMarch(db, m, at, ctx, out, 'garrison_full');
  await db.march.update({
    where: { id: m.id },
    data: { status: 'garrison', endsAt: GARRISON_ENDS_AT, revealedIndex: Math.max(0, m.path.length - 1) },
  });
  out.complete(m.playerId, { kind: 'march', event: 'garrisoned', marchKind: 'garrison', target: { x: m.targetX, y: m.targetY } });
}

async function arriveAtTarget(db: Db, m: MarchRecord, at: Date, ctx: MarchContext, out: MarchOutbox): Promise<void> {
  if (m.kind === 'attack') return resolveAttack(db, m, at, ctx, out);
  if (m.kind === 'garrison') return arriveGarrison(db, m, at, ctx, out);
  const home = returnRoute(m.path, m.times, m.times[m.times.length - 1] ?? 0);
  const target = { x: m.targetX, y: m.targetY };

  if (m.kind === 'scout') {
    const opened = await revealArea(db, m.playerId, circleTiles(target, MARCH.fogRevealRadius.scoutTarget, ctx.world), ctx.world);
    out.reveal(m.playerId, opened);
    await createReport(db, m.playerId, await scoutReport(db, m, at, ctx, opened.length), at);
    await startReturn(db, m, at, home);
    out.complete(m.playerId, { kind: 'march', event: 'scouted', marchKind: 'scout', target });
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
  // Territory gathering bonus by the point's zone, fixed for this gathering (GDD §11).
  const multiplier = isZoneKey(node.zone) ? gatherBonusIn(await bonusesForPlayer(db, m.playerId), node.zone) : 1;
  // Arriving during an eruption at a point inside the area: gathering waits until it ends.
  const endsAt = await gatheringEndsAt(db, { ...m, gatherLevel: node.level, gatherMultiplier: multiplier }, at, amount, at, ctx.timeScale);
  await db.march.update({
    where: { id: m.id },
    data: {
      status: 'gathering',
      gatherStartedAt: at,
      gatherAmount: amount,
      gatherLevel: node.level,
      gatherResource: node.resource,
      gatherMultiplier: multiplier,
      // Eruption Material point (Phase 11B-1): chests when the cargo reaches home.
      gatherMaterial: node.eruptionId !== null,
      endsAt,
    },
  });
  out.complete(m.playerId, { kind: 'march', event: 'gathering', marchKind: 'gather', target });
}

async function finishGathering(db: Db, m: MarchRecord, at: Date, ctx: MarchContext): Promise<void> {
  // Never more than what the (possibly reduced) march can still carry; the rest stays in the point.
  const amount = await deliverable(db, m, m.gatherAmount ?? 0);
  if (m.nodeId) await drainNode(db, m.nodeId, amount, at, ctx);
  const home = returnRoute(m.path, m.times, m.times[m.times.length - 1] ?? 0);
  await startReturn(db, m, at, home, { ...cargoColumns(isResourceKey(m.gatherResource) ? m.gatherResource : null, amount), nodeId: null });
}

async function arriveHome(db: Db, m: MarchRecord, at: Date, ctx: MarchContext, out: MarchOutbox): Promise<void> {
  // Settle the city up to the arrival instant first, then unload (cargo may exceed capacity).
  await catchUpCity(db, m.cityId, at, ctx.timeScale);
  const cargo = cargoOf(m);
  const resources = await db.resources.findUniqueOrThrow({ where: { cityId: m.cityId } });
  await db.resources.update({ where: { cityId: m.cityId }, data: addResources(resources, cargo) });
  for (const stack of m.troops) await addTroops(db, m.cityId, stack, 'count');
  // Wounded from a battle enter the hospital only now; without a free bed they die.
  // Those deaths get a short hospital_full report (the battle report was written on arrival).
  if (m.wounded.length > 0) {
    const { died } = await addWounded(db, m.cityId, m.wounded);
    if (died.length > 0) {
      const target = { x: m.targetX, y: m.targetY };
      await createReport(db, m.playerId, { kind: 'hospital_full', target, zone: zoneAt(ctx.world, target.x, target.y), died });
    }
  }

  if (m.kind === 'gather' && isResourceKey(m.gatherResource)) {
    const delivered = cargo[m.gatherResource];
    const target = { x: m.targetX, y: m.targetY };
    // Eruption Material brought home: chests (Phase 11B-1); one more when the gathering was
    // completed in full (not recalled, point not expired, the whole planned load delivered).
    let items: ItemStack[] = [];
    if (m.gatherMaterial && delivered > 0) {
      const fullLoad = !m.recalled && !m.pointExpired && delivered >= (m.gatherAmount ?? Infinity);
      items = eruptionGatherItems(fullLoad);
      await grantItems(db, m.playerId, items, 'eruption_material', at, { reference: m.id });
      out.gainItems(m.playerId, items, 'eruption_material');
    }
    // Survivors found on the way home (Phase 11C): chance from the load delivered.
    let survivors: SurvivorGain | null = null;
    if (foundRoll(delivered, ctx.rng) > 0) {
      const grant = await grantSurvivors(db, m.cityId, 1, 'gather', at, { reference: m.id });
      survivors = { count: grant.granted, rejected: grant.rejected };
      out.complete(m.playerId, { kind: 'survivors', source: 'gather', count: grant.granted, rejected: grant.rejected });
    }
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
      pointExpired: m.pointExpired,
      items,
      survivors,
      material: m.gatherMaterial,
    }, at);
  }
  await flushEruptionReport(db, m, ctx, false);
  await db.march.delete({ where: { id: m.id } });
  out.complete(m.playerId, { kind: 'march', event: 'returned', marchKind: m.kind, target: { x: m.targetX, y: m.targetY } });
}

/**
 * Who sees an attack in their "incoming" list: the owner of the target city, or every member of
 * the alliance holding the target fortress.
 */
export async function incomingAudience(db: Db, m: { targetKind: string | null; targetId: string | null; targetPlayerId: string | null }): Promise<string[]> {
  if (m.targetKind === 'city') return m.targetPlayerId ? [m.targetPlayerId] : [];
  if (m.targetKind !== 'fortress' || !m.targetId) return [];
  const fort = await db.fortress.findUnique({ where: { id: m.targetId }, select: { ownerAllianceId: true } });
  return fort?.ownerAllianceId ? memberIdsOf(db, fort.ownerAllianceId) : [];
}

/** Quick indexed check: is any march event or Ring of Fire event due by now? */
export async function hasDueMarches(db: Db, now: Date): Promise<boolean> {
  if ((await db.march.findFirst({ where: { endsAt: { lte: now } }, select: { id: true } })) !== null) return true;
  return (await db.eruption.findFirst({ where: { nextDueAt: { lte: now } }, select: { id: true } })) !== null;
}

/**
 * Brings EVERY march in the world up to `now`, applying each due event in time order (endsAt,
 * then id): arrival (gathering starts, scout report, battle), end of gathering, arrival home.
 * World-wide because battles involve other players' cities and marches: a defender's earlier
 * events must be applied first. Like catchUpCity, the result is exact however late it runs —
 * including after server downtime. Returns what happened to whom.
 */
export async function catchUpMarches(
  db: Db,
  now: Date,
  ctx: MarchContext,
  out: MarchOutbox = new MarchOutbox(),
  options: {
    /** Stop after this many ms of work; the caller continues in a new transaction (scheduler). */
    budgetMs?: number;
    /** false = every eruption event one by one (the reference the tests compare with). */
    skipQuiet?: boolean;
    /** Adds the ms spent on march and eruption events (scheduler metrics). */
    timings?: { march: number; eruption: number };
  } = {},
): Promise<MarchOutbox> {
  const started = performance.now();
  let mark = started;
  const lap = (kind: 'march' | 'eruption') => {
    const t = performance.now();
    if (options.timings) options.timings[kind] += t - mark;
    mark = t;
  };
  for (let guard = 0; guard < 10_000; guard++) {
    if (options.budgetMs !== undefined && guard > 0 && performance.now() - started >= options.budgetMs) break;
    const due = await db.march.findFirst({ where: { endsAt: { lte: now } }, orderBy: [{ endsAt: 'asc' }, { id: 'asc' }] });
    // Ring of Fire events interleave with march events in time order (an eruption event first on a tie).
    const eruption = await nextDueEruption(db, now);
    if (eruption?.nextDueAt && (!due || eruption.nextDueAt.getTime() <= due.endsAt.getTime())) {
      if (options.skipQuiet !== false && (await skipQuietCycles(db, eruption, now, ctx, out)) > 0) {
        lap('eruption');
        continue;
      }
      await processEruptionEvent(db, eruption, ctx, out);
      lap('eruption');
      continue;
    }
    if (!due) break;
    const m = parseMarch(due);
    const at = m.endsAt;
    await revealProgress(db, m, at, ctx, out);
    if (m.status === 'outbound') await arriveAtTarget(db, m, at, ctx, out);
    else if (m.status === 'gathering') await finishGathering(db, m, at, ctx);
    else await arriveHome(db, m, at, ctx, out);
    lap('march');
  }
  return out;
}

/** Fog along the paths of marches still on the move (one player's, or everyone's). */
export async function revealMoving(db: Db, now: Date, ctx: MarchContext, out: MarchOutbox, playerId?: string): Promise<MarchOutbox> {
  const moving = await db.march.findMany({ where: { ...(playerId ? { playerId } : {}), status: { in: ['outbound', 'returning'] } } });
  // One fog read and write per player and tick, however many marches they have out (Phase 11F).
  const seen = new Map<string, TilePoint[]>();
  for (const row of moving) {
    const m = parseMarch(row);
    const step = newlySeen(m, now, ctx);
    if (!step) continue;
    const tiles = seen.get(m.playerId) ?? [];
    for (const tile of step.tiles) tiles.push(tile);
    seen.set(m.playerId, tiles);
    await db.march.update({ where: { id: m.id }, data: { revealedIndex: step.index } });
  }
  for (const [id, tiles] of seen) out.reveal(id, await revealArea(db, id, tiles, ctx.world));
  return out;
}

// ---------- Player actions ----------

export type SendOutcome =
  | { ok: true; marchId: string; /** Players whose incoming-attack list changed (city owner, or fortress-owning alliance). */ notify: string[] }
  | { ok: false; reason: MarchBlockReason };

interface ResolvedAttackTarget {
  info: AttackTargetInfo;
  targetKind: AttackTargetKind;
  targetId: string;
  targetPlayerId: string | null;
  campLevel: number | null;
}

/** What an attack sent to `target` would hit right now (camp, enemy city, or a march gathering there). */
async function findAttackTarget(db: Db, playerId: string, target: TilePoint, at: Date, ctx: MarchContext): Promise<ResolvedAttackTarget | null> {
  const fort = await db.fortress.findFirst({ where: { x: target.x, y: target.y } });
  if (fort) {
    const membership = await membershipOf(db, playerId);
    const mine = membership !== null && fort.ownerAllianceId === membership.allianceId;
    return {
      info: {
        kind: 'fortress',
        ownedByMyAlliance: mine,
        ownedByAlliance: fort.ownerAllianceId !== null,
        garrisonUnits: mine ? await garrisonUnitsIncludingOutbound(db, fort.id) : 0,
      },
      targetKind: 'fortress',
      targetId: fort.id,
      targetPlayerId: null,
      campLevel: null,
    };
  }
  const camp = await db.ashCamp.findUnique({ where: { x_y: target } });
  if (camp) return { info: { kind: 'camp', level: camp.level }, targetKind: 'camp', targetId: camp.id, targetPlayerId: null, campLevel: camp.level };

  const cities = await db.city.findMany({ where: { x: { gte: target.x - 1, lte: target.x }, y: { gte: target.y - 1, lte: target.y } } });
  const city = cities.find((c) => coversCity(c, target));
  if (city) {
    const zone = isZoneKey(city.zone) ? city.zone : zoneAt(ctx.world, target.x, target.y);
    const mine = city.playerId === playerId;
    return {
      info: { kind: 'city', mine, shielded: isShielded(city.shieldUntil, at), zone, ally: await areAllies(db, playerId, city.playerId) },
      targetKind: 'city',
      targetId: city.id,
      targetPlayerId: mine ? null : city.playerId,
      campLevel: null,
    };
  }

  const node = await db.resourceNode.findUnique({ where: { x_y: target } });
  const occupant = node ? await db.march.findFirst({ where: { nodeId: node.id, status: { in: ['outbound', 'gathering'] } } }) : null;
  if (node && occupant) {
    return {
      info: {
        kind: 'gather',
        mine: occupant.playerId === playerId,
        zone: zoneAt(ctx.world, target.x, target.y),
        ally: await areAllies(db, playerId, occupant.playerId),
      },
      targetKind: 'gather',
      targetId: node.id,
      targetPlayerId: null,
      campLevel: null,
    };
  }
  return null;
}

/**
 * Validates and starts a march (troops leave the city). Run after catch-up, inside a transaction.
 * An attack on another player (city or gathering march) removes the attacker's shield right now,
 * at sending time — not on arrival.
 */
export async function sendMarch(db: Db, playerId: string, request: SendMarchRequest, at: Date, ctx: MarchContext): Promise<SendOutcome> {
  const city = await db.city.findUniqueOrThrow({ where: { playerId }, include: { troops: true, buildings: { where: { key: 'hq' } }, player: { select: { faction: true } } } });
  const bonuses = bonusesOf(city.player.faction);
  const target = request.target;
  const home = city.x !== null && city.y !== null ? { x: city.x, y: city.y } : null;
  const isAttack = request.kind === 'attack';
  const needsTarget = isAttack || request.kind === 'garrison';
  const territory = await bonusesForPlayer(db, playerId);
  const membership = await membershipOf(db, playerId);
  // An attack on one's own city is explained as own_target rather than invalid_target.
  const targetValid =
    home !== null && inBounds(ctx.world, target.x, target.y) && isPassableAt(ctx.world, target.x, target.y) && (isAttack || !coversCity(city, target));

  const fog = await loadVisibleFog(db, playerId, ctx.world);
  const node = request.kind === 'gather' && targetValid ? await db.resourceNode.findUnique({ where: { x_y: target } }) : null;
  const occupied = node ? (await db.march.count({ where: { nodeId: node.id, status: { in: ['outbound', 'gathering'] } } })) > 0 : false;
  const attackTarget = needsTarget && targetValid ? await findAttackTarget(db, playerId, target, at, ctx) : null;
  const available = city.troops
    .filter((t) => isUnitType(t.unitType) && isTier(t.tier))
    .map((t) => ({ unitType: t.unitType as UnitType, tier: t.tier as 1 | 2 | 3, count: t.count }));
  // Tambora's march speed bonus applies to marches sent while it is owned (not to those already out).
  const speed = marchSpeedProfile(request.troops, bonuses, territory.marchSpeed);
  const path = targetValid && home && !coversCity(city, target) ? findPath(ctx.world, home, target, speed) : null;

  // Phase 11B-1c: only camp attacks need stamina (lazy value, written only when spent).
  const stamina = isAttack && attackTarget?.info.kind === 'camp' ? staminaOf(await db.player.findUniqueOrThrow({ where: { id: playerId } }), at, ctx.timeScale) : 0;
  const check = checkMarch({
    stamina,
    kind: request.kind,
    available,
    troops: request.troops,
    activeMarches: await db.march.count({ where: { playerId } }),
    hqLevel: city.buildings[0]?.level ?? 1,
    targetValid,
    targetVisible: inBounds(ctx.world, target.x, target.y) && isRevealed(fog, ctx.world, target.x, target.y),
    node: node ? { occupied } : null,
    hasPath: path !== null,
    bonuses,
    attackTarget: attackTarget?.info ?? null,
    attackerZone: isZoneKey(city.zone) ? city.zone : undefined,
    hasAlliance: membership !== null,
  });
  if (!check.ok || !path) return { ok: false, reason: check.ok ? 'no_path' : check.reason };
  if (check.staminaCost > 0) await changeStamina(db, playerId, -check.staminaCost, at, ctx.timeScale);

  for (const stack of check.troops) {
    await db.troops.update({
      where: { cityId_unitType_tier: { cityId: city.id, unitType: stack.unitType, tier: stack.tier } },
      data: { count: { decrement: stack.count } },
    });
  }
  // Attacking another player (city, gatherer, or a player-held fortress) drops my shield now.
  const hitsPlayer =
    isAttack && attackTarget && (attackTarget.targetKind === 'city' || attackTarget.targetKind === 'gather' || (attackTarget.info.kind === 'fortress' && attackTarget.info.ownedByAlliance));
  if (hitsPlayer && city.shieldUntil) await clearShield(db, city.id);

  const times = buildTimeline(ctx.world, path, marchSpeedProfile(check.troops, bonuses, territory.marchSpeed), ctx.timeScale);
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
      gatherLevel: node?.level ?? attackTarget?.campLevel ?? null,
      targetKind: attackTarget?.targetKind ?? null,
      targetId: attackTarget?.targetId ?? null,
      targetPlayerId: attackTarget?.targetPlayerId ?? null,
      staminaCost: check.staminaCost,
    },
  });
  return { ok: true, marchId: march.id, notify: isAttack ? await incomingAudience(db, { targetKind: attackTarget?.targetKind ?? null, targetId: attackTarget?.targetId ?? null, targetPlayerId: attackTarget?.targetPlayerId ?? null }) : [] };
}

export type RecallOutcome =
  | { ok: true; /** Players whose incoming-attack list changed. */ notify: string[] }
  | { ok: false; error: 'march_not_found' | 'already_returning' };

/**
 * Calls a march home now. Outbound: back along the path already travelled from where it is.
 * Gathering: with what it has gathered so far (taken from the point). Garrison: home along its path.
 */
export async function recallMarch(db: Db, playerId: string, marchId: string, now: Date, ctx: MarchContext): Promise<RecallOutcome> {
  const row = await db.march.findUnique({ where: { id: marchId } });
  if (!row || row.playerId !== playerId) return { ok: false, error: 'march_not_found' };
  const m = parseMarch(row);
  if (m.status === 'returning') return { ok: false, error: 'already_returning' };

  if (m.status === 'garrison') {
    await startReturn(db, m, now, returnRoute(m.path, m.times, m.times[m.times.length - 1] ?? 0), { recalled: true });
    return { ok: true, notify: [] };
  }
  if (m.status === 'outbound') {
    // No battle happened: the stamina of a camp attack comes back (Phase 11B-1c).
    await refundMarchStamina(db, m, now, ctx.timeScale);
    await startReturn(db, m, now, returnRoute(m.path, m.times, now.getTime() - m.startsAt.getTime()), { recalled: true, nodeId: null });
    return { ok: true, notify: m.kind === 'attack' ? await incomingAudience(db, m) : [] };
  }
  // Eruption pauses do not count; the march takes only what it can still carry.
  const gathered = await deliverable(db, m, await gatheredSoFar(db, m, now, ctx.timeScale));
  if (m.nodeId) await drainNode(db, m.nodeId, gathered, now, ctx);
  const home = returnRoute(m.path, m.times, m.times[m.times.length - 1] ?? 0);
  await startReturn(db, m, now, home, {
    ...cargoColumns(isResourceKey(m.gatherResource) ? m.gatherResource : null, gathered),
    recalled: true,
    nodeId: null,
  });
  return { ok: true, notify: [] };
}

// ---------- Resource point respawns ----------

/** Creates the resource points and Ash Walker camps whose respawn time has come (random valid tile in the same zone). */
export async function processRespawns(db: Db, now: Date, ctx: MarchContext): Promise<number> {
  const due = await db.nodeRespawn.findMany({ where: { dueAt: { lte: now } }, orderBy: { dueAt: 'asc' } });
  let created = 0;
  for (const respawn of due) {
    if (respawn.kind === 'camp') {
      if (await respawnCamp(db, respawn.zone, ctx.world, ctx.rng)) {
        await db.nodeRespawn.delete({ where: { id: respawn.id } });
        created++;
      } else await db.nodeRespawn.update({ where: { id: respawn.id }, data: { dueAt: new Date(now.getTime() + 60_000) } });
      continue;
    }
    if (!isZoneKey(respawn.zone)) {
      await db.nodeRespawn.delete({ where: { id: respawn.id } });
      continue;
    }
    const [nodes, camps, cities] = await Promise.all([
      db.resourceNode.findMany({ select: { x: true, y: true } }),
      db.ashCamp.findMany({ select: { x: true, y: true } }),
      db.city.findMany({ where: { x: { not: null }, y: { not: null } }, select: { x: true, y: true } }),
    ]);
    const spawn = pickNodeSpawn(ctx.world, respawn.zone, { nodes: [...nodes, ...camps], cities: cities.map((c) => ({ x: c.x as number, y: c.y as number })) }, ctx.rng);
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
