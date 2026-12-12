import { staminaView } from '../players/stamina';
import {
  accrueResources,
  BUILDING_KEYS,
  CITY_LAYOUT,
  CITY_PLOTS,
  cityEconomy,
  levelOf,
  FACTION_KEYS,
  FACTIONS,
  hospitalCapacity,
  productionSegments,
  naturalArrivals,
  lodgeCapacity,
  idleBuildBonus,
  totalWorkers,
  type SurvivorsView,
  naturalCap,
  naturalIntervalRealMs,
  QUEUE_ORDER,
  unlocksSecondQueue,
  UNIT_TYPES,
  withinEruptionRadius,
  ZONE_KEYS,
  type ZoneKey,
  type BuildingInstance,
  type BuildingKey,
  type CityState,
  type CompletedItem,
  type FactionBonuses,
  type FactionKey,
  type IncomingAttack,
  type ResourceAmounts,
  type Tier,
  type UnitStack,
  type UnitType,
} from '@nusantarax/shared';
import type { Prisma, PrismaClient } from '../generated/prisma/client';
import { bonusesForPlayer } from '../alliance/territory';
import { parseMarch, toMarchView } from '../march/store';
import { eruptionWindows, gatherPauses, readEruptionView } from '../world/eruption';
import { autoSettingsOf, replanWorkers, triggersReassign, writeWorkers } from '../survivors/auto';
import { marketView } from '../market/store';

/** The client inside an interactive transaction. */
export type Db = Prisma.TransactionClient;

export interface CatchUpResult {
  playerId: string;
  /** Everything that finished during this catch-up, in completion order. */
  completed: CompletedItem[];
}

export function isBuildingKey(value: string): value is BuildingKey {
  return (BUILDING_KEYS as readonly string[]).includes(value);
}

export function isUnitType(value: string): value is UnitType {
  return (UNIT_TYPES as readonly string[]).includes(value);
}

export function isTier(value: number): value is Tier {
  return value === 1 || value === 2 || value === 3;
}

/** Converts a stored unitType/tier pair into a UnitStack, or null for unknown values. */
export function toStack(row: { unitType: string; tier: number; count: number }): UnitStack | null {
  return isUnitType(row.unitType) && isTier(row.tier) ? { unitType: row.unitType, tier: row.tier, count: row.count } : null;
}

function isZoneKey(value: string): value is ZoneKey {
  return (ZONE_KEYS as readonly string[]).includes(value);
}

function isFactionKey(value: string | null): value is FactionKey {
  return value !== null && (FACTION_KEYS as readonly string[]).includes(value);
}

function bonusesOf(faction: string | null): FactionBonuses | null {
  return isFactionKey(faction) ? FACTIONS[faction].bonuses : null;
}

function loadCity(db: Db, cityId: string) {
  return db.city.findUniqueOrThrow({
    where: { id: cityId },
    include: {
      resources: true,
      buildings: true,
      upgrades: { include: { building: true }, orderBy: { slot: 'asc' } },
      troops: true,
      trainingQueue: true,
      healingQueue: { include: { items: true } },
      player: {
        select: {
          id: true,
          faction: true,
          migrationUsed: true,
          stamina: true,
          staminaUpdatedAt: true,
          allianceMember: { select: { role: true, chatReadAt: true, alliance: { select: { id: true, name: true, tag: true } } } },
        },
      },
    },
  });
}

const PLOT_ORDER = new Map(CITY_PLOTS.map((p, i) => [p.id, i]));

/** Stored building rows as instances (unknown keys dropped), in layout order. */
export function instancesOf(buildings: { id: string; plotId: string; key: string; level: number; workers?: number }[]): BuildingInstance[] {
  return buildings
    .filter((b): b is typeof b & { key: BuildingKey } => isBuildingKey(b.key))
    .map((b) => ({ id: b.id, plotId: b.plotId, key: b.key, level: b.level, workers: b.workers ?? 0 }))
    .sort((a, b) => (PLOT_ORDER.get(a.plotId) ?? 999) - (PLOT_ORDER.get(b.plotId) ?? 999));
}

/** A v1.0 city whose buildings have not been moved onto the plot layout yet (syncCityLayout). */
export function isLegacyCity(city: { layoutVersion: number }): boolean {
  return city.layoutVersion < CITY_LAYOUT.version;
}

function amountsOf(row: ResourceAmounts): ResourceAmounts {
  return { food: row.food, obsidian: row.obsidian, sulfur: row.sulfur, geothermal: row.geothermal };
}

/** Adds healthy and/or wounded units to a city's troop row (created on first use). */
export async function addTroops(db: Db, cityId: string, stack: UnitStack, field: 'count' | 'wounded'): Promise<void> {
  if (stack.count === 0) return;
  await db.troops.upsert({
    where: { cityId_unitType_tier: { cityId, unitType: stack.unitType, tier: stack.tier } },
    create: { cityId, unitType: stack.unitType, tier: stack.tier, [field]: stack.count },
    update: { [field]: { increment: stack.count } },
  });
}

/** One due queue item; `apply` must be idempotent-safe (conditional delete first). */
interface DueEvent {
  at: number;
  /** Tie-break order when several finish at the same instant (QUEUE_ORDER), then slot, then id. */
  order: number;
  slot: number;
  id: string;
  apply: () => Promise<CompletedItem | null>;
}

/**
 * Brings a city up to `now`. Run inside a transaction before every read or change of a city.
 *
 * Every due queue item (building upgrade, training, healing) is applied in `endsAt` order.
 * Before each one, resources are settled up to its `endsAt` with the levels in force at that
 * moment, so results are exact no matter how late this runs (including after server downtime).
 */
export async function catchUpCity(db: Db, cityId: string, now: Date, timeScale: number): Promise<CatchUpResult> {
  const city = await loadCity(db, cityId);
  if (!city.resources) throw new Error(`city ${cityId} has no resources row`);

  const bonuses = bonusesOf(city.player.faction);
  // Territory production bonus in force for the whole interval: every change of it settles the
  // city first (settleCities), so the interval since lastUpdatedAt has one constant bonus.
  const production = (await bonusesForPlayer(db, city.player.id)).production;
  const buildings = instancesOf(city.buildings);
  // v1.0 city not migrated yet: production follows the frozen v1.0 formulas (Phase 11A-1).
  const legacy = isLegacyCity(city);
  // Phase 11C-2 "Atur ulang otomatis": re-plan in memory at each trigger, store the workers at the end.
  const auto = autoSettingsOf(city);
  const autoOn = auto.reassign && !legacy;
  const storedWorkers = new Map(buildings.map((b) => [b.id, b.workers]));
  const nowMs = now.getTime();
  const events: DueEvent[] = [];
  // Phase 11E (decision K2): every completion is logged in this transaction, for count goals.
  const logActivity = (kind: 'building_completed' | 'training_completed' | 'healing_completed', key: string, at: Date, count: number, level?: number) =>
    db.activityLog.create({ data: { playerId: city.player.id, cityId, kind, key, at, count, level: level ?? null } });

  // Phase 11B-2: every busy build slot. The second slot opens for good when the HQ reaches level 4.
  let unlockSecond = false;
  for (const upgrade of city.upgrades) {
    if (upgrade.endsAt.getTime() > nowMs || !isBuildingKey(upgrade.building.key)) continue;
    const buildingKey = upgrade.building.key;
    const instance = buildings.find((b) => b.id === upgrade.buildingId);
    events.push({
      at: upgrade.endsAt.getTime(),
      order: QUEUE_ORDER.build,
      slot: upgrade.slot,
      id: upgrade.id,
      apply: async () => {
        const removed = await db.buildingUpgrade.deleteMany({ where: { id: upgrade.id } });
        if (removed.count !== 1) return null;
        await db.building.update({ where: { id: upgrade.buildingId }, data: { level: upgrade.toLevel } });
        if (instance) instance.level = upgrade.toLevel;
        if (buildingKey === 'hq' && unlocksSecondQueue(upgrade.toLevel) && !city.secondQueueUnlocked) unlockSecond = true;
        await logActivity('building_completed', buildingKey, upgrade.endsAt, 1, upgrade.toLevel);
        return { kind: 'building', buildingKey, plotId: upgrade.building.plotId, level: upgrade.toLevel, slot: upgrade.slot };
      },
    });
  }

  const training = city.trainingQueue;
  const trainingStack = training ? toStack(training) : null;
  if (training && trainingStack && training.endsAt.getTime() <= nowMs) {
    events.push({
      at: training.endsAt.getTime(),
      order: QUEUE_ORDER.train,
      slot: 1,
      id: training.id,
      apply: async () => {
        const removed = await db.trainingQueue.deleteMany({ where: { id: training.id } });
        if (removed.count !== 1) return null;
        await addTroops(db, cityId, trainingStack, 'count');
        await logActivity('training_completed', trainingStack.unitType, training.endsAt, trainingStack.count, trainingStack.tier);
        return { kind: 'training', ...trainingStack };
      },
    });
  }

  const healing = city.healingQueue;
  if (healing && healing.endsAt.getTime() <= nowMs) {
    const stacks = healing.items.map(toStack).filter((s): s is UnitStack => s !== null);
    events.push({
      at: healing.endsAt.getTime(),
      order: QUEUE_ORDER.heal,
      slot: 1,
      id: healing.id,
      apply: async () => {
        // Items cascade with the queue row; healed units rejoin the healthy count.
        const removed = await db.healingQueue.deleteMany({ where: { id: healing.id } });
        if (removed.count !== 1) return null;
        for (const stack of stacks) await addTroops(db, cityId, stack, 'count');
        const healed = stacks.reduce((sum, s) => sum + s.count, 0);
        if (healed > 0) await logActivity('healing_completed', stacks.length === 1 ? stacks[0]!.unitType : 'mixed', healing.endsAt, healed);
        return { kind: 'healing', items: stacks };
      },
    });
  }

  events.sort((a, b) => a.at - b.at || a.order - b.order || a.slot - b.slot || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

  let amounts = amountsOf(city.resources);
  let at = city.resources.lastUpdatedAt.getTime();
  // Ring of Fire: a city inside the area produces less during eruptions (segments by time window).
  const windows =
    city.x !== null && city.y !== null && withinEruptionRadius(city.x, city.y) ? await eruptionWindows(db, city.resources.lastUpdatedAt, now) : [];
  const settleTo = (target: number) => {
    if (target <= at) return;
    for (const segment of productionSegments(at, target, windows)) {
      const economy = cityEconomy(buildings, bonuses, production * segment.multiplier, legacy);
      amounts = accrueResources(amounts, economy.productionPerHour, economy.capacity, segment.to - segment.from, timeScale);
    }
    at = target;
  };

  // Phase 11C: natural survivor arrivals, in time order with the queues (a Lodge finishing raises the
  // limit). Arrivals do not change production (newcomers are idle), so only the count moves — unless
  // "Atur ulang otomatis" is on: then production is settled to each arrival and the workers re-planned.
  let survivors = city.survivors;
  let nextAt = city.survivorsNextAt?.getTime() ?? null;
  const naturalStart = survivors;
  const lodgeLevel = () => levelOf(buildings, 'survivor_lodge');
  const advanceArrivals = (target: number) => {
    const cap = naturalCap(lodgeLevel());
    const run = naturalArrivals(survivors, nextAt, target, cap, timeScale);
    nextAt = run.nextAtMs;
    if (!autoOn) {
      survivors += run.arrivals.length;
      return;
    }
    for (const arrival of run.arrivals) {
      settleTo(arrival);
      survivors++;
      replanWorkers(buildings, survivors, auto, amounts);
    }
  };
  /** Below the natural limit with nothing scheduled (Lodge raised, or a fresh city): start counting at `from`. */
  const schedule = (from: number) => {
    if (nextAt === null && survivors < naturalCap(lodgeLevel())) nextAt = from + naturalIntervalRealMs(timeScale);
  };
  if (!legacy) schedule(city.resources.lastUpdatedAt.getTime());

  const completed: CompletedItem[] = [];
  for (const event of events) {
    if (!legacy) advanceArrivals(event.at);
    settleTo(event.at);
    const item = await event.apply();
    if (item) completed.push(item);
    if (!legacy && item?.kind === 'building' && item.buildingKey === 'survivor_lodge') schedule(event.at);
    if (autoOn && item?.kind === 'building' && triggersReassign(item.buildingKey)) replanWorkers(buildings, survivors, auto, amounts);
  }
  if (!legacy) advanceArrivals(nowMs);
  settleTo(nowMs);
  if (autoOn) await writeWorkers(db, buildings, storedWorkers);

  await db.resources.update({ where: { cityId }, data: { ...amounts, lastUpdatedAt: new Date(at) } });
  const survivorData = {
    ...(survivors !== city.survivors ? { survivors } : {}),
    ...(nextAt !== (city.survivorsNextAt?.getTime() ?? null) ? { survivorsNextAt: nextAt === null ? null : new Date(nextAt) } : {}),
  };
  if (unlockSecond || Object.keys(survivorData).length > 0) {
    await db.city.update({ where: { id: cityId }, data: { ...(unlockSecond ? { secondQueueUnlocked: true } : {}), ...survivorData } });
  }
  // Decision K6: one ledger row per catch-up for natural arrivals.
  if (survivors > naturalStart) {
    await db.survivorLedger.create({ data: { cityId, delta: survivors - naturalStart, total: survivors, source: 'natural', createdAt: now } });
  }
  return { playerId: city.player.id, completed };
}

/** Snapshot of a city as stored (call after catchUpCity so resources are current). */
export async function readCityState(db: Db, cityId: string, now: Date, timeScale: number): Promise<CityState> {
  const city = await loadCity(db, cityId);
  if (!city.resources) throw new Error(`city ${cityId} has no resources row`);
  if (!isFactionKey(city.player.faction)) throw new Error(`city ${cityId} belongs to a player without faction`);

  const buildings = instancesOf(city.buildings);
  const territory = await bonusesForPlayer(db, city.player.id);
  const economy = cityEconomy(buildings, FACTIONS[city.player.faction].bonuses, territory.production, isLegacyCity(city));

  const troops = city.troops
    .filter((row) => (row.count > 0 || row.wounded > 0) && isUnitType(row.unitType) && isTier(row.tier))
    .map((row) => ({ unitType: row.unitType as UnitType, tier: row.tier as Tier, count: row.count, wounded: row.wounded }))
    .sort((a, b) => UNIT_TYPES.indexOf(a.unitType) - UNIT_TYPES.indexOf(b.unitType) || a.tier - b.tier);

  const training = city.trainingQueue;
  const trainingStack = training ? toStack(training) : null;
  const healing = city.healingQueue;
  const healingItems = healing ? healing.items.map(toStack).filter((s): s is UnitStack => s !== null) : [];
  const woundedWaiting = troops.reduce((sum, t) => sum + t.wounded, 0);
  const beingHealed = healingItems.reduce((sum, s) => sum + s.count, 0);

  return {
    cityId: city.id,
    faction: city.player.faction,
    buildings,
    resources: amountsOf(city.resources),
    resourcesAt: city.resources.lastUpdatedAt.toISOString(),
    productionPerHour: economy.productionPerHour,
    capacity: economy.capacity,
    protectedAmount: economy.protectedAmount,
    queues: city.upgrades
      .filter((u) => isBuildingKey(u.building.key))
      .map((u) => ({
        slot: u.slot,
        buildingId: u.buildingId,
        plotId: u.building.plotId,
        buildingKey: u.building.key as BuildingKey,
        toLevel: u.toLevel,
        startsAt: u.startsAt.toISOString(),
        endsAt: u.endsAt.toISOString(),
        speedupMs: u.speedupMs,
      })),
    secondQueueUnlocked: city.secondQueueUnlocked,
    troops,
    trainingQueue:
      training && trainingStack
        ? { ...trainingStack, startsAt: training.startsAt.toISOString(), endsAt: training.endsAt.toISOString(), speedupMs: training.speedupMs }
        : null,
    healingQueue: healing
      ? { items: healingItems, startsAt: healing.startsAt.toISOString(), endsAt: healing.endsAt.toISOString(), speedupMs: healing.speedupMs }
      : null,
    hospital: { capacity: hospitalCapacity(levelOf(buildings, 'field_hospital')), used: woundedWaiting + beingHealed },
    marches: await Promise.all(
      (await db.march.findMany({ where: { cityId }, orderBy: { createdAt: 'asc' } })).map(async (row) => {
        const m = parseMarch(row);
        return toMarchView(m, m.status === 'gathering' ? await gatherPauses(db, m, now) : []);
      }),
    ),
    unreadReports: await db.report.count({ where: { playerId: city.player.id, read: false } }),
    shieldUntil: city.shieldUntil && city.shieldUntil.getTime() > now.getTime() ? city.shieldUntil.toISOString() : null,
    stamina: staminaView(city.player, now, timeScale),
    survivors: survivorsView(city, buildings),
    market: await marketView(db, cityId, buildings, now, timeScale),
    incomingAttacks: await readIncomingAttacks(db, city.player.id),
    zone: isZoneKey(city.zone) ? city.zone : 'lombok_west',
    migrationUsed: city.player.migrationUsed,
    territoryBonuses: territory,
    alliance: city.player.allianceMember ? await allianceView(db, city.player.id, city.player.allianceMember) : null,
    eruption: { ...(await readEruptionView(db, now)), cityInArea: city.x !== null && city.y !== null && withinEruptionRadius(city.x, city.y) },
    timeScale,
    serverTime: now.toISOString(),
  };
}

/** Survivors of a city for CityState (Phase 11C). */
export function survivorsView(
  city: { survivors: number; survivorsNextAt: Date | null; autoAssignPriority: string; autoAssignReserve: number; autoReassign: boolean },
  buildings: readonly BuildingInstance[],
): SurvivorsView {
  const lodge = levelOf(buildings, 'survivor_lodge');
  const working = totalWorkers(buildings);
  const idle = Math.max(0, city.survivors - working);
  return {
    total: city.survivors,
    idle,
    capacity: lodgeCapacity(lodge),
    naturalCap: naturalCap(lodge),
    nextArrivalAt: city.survivorsNextAt ? city.survivorsNextAt.toISOString() : null,
    idleBuildBonus: idleBuildBonus(idle),
    auto: autoSettingsOf(city),
  };
}

/** My alliance in the city state, with the tab badge count (unread chat of others + requests for the leader). */
async function allianceView(
  db: Db,
  playerId: string,
  member: { role: string; chatReadAt: Date; alliance: { id: string; name: string; tag: string } },
): Promise<NonNullable<CityState['alliance']>> {
  const leader = member.role === 'leader';
  const [chat, requests] = await Promise.all([
    db.allianceMessage.count({ where: { allianceId: member.alliance.id, createdAt: { gt: member.chatReadAt }, playerId: { not: playerId } } }),
    leader ? db.allianceJoinRequest.count({ where: { allianceId: member.alliance.id } }) : Promise.resolve(0),
  ]);
  return { ...member.alliance, role: leader ? 'leader' : 'member', unread: chat + requests };
}

/** Enemy attack marches still on their way to this player's city. */
export async function readIncomingAttacks(db: Db, playerId: string): Promise<IncomingAttack[]> {
  // Fortresses my alliance holds are mine to defend too (Phase 8).
  const member = await db.allianceMember.findUnique({ where: { playerId }, select: { allianceId: true } });
  const forts = member ? await db.fortress.findMany({ where: { ownerAllianceId: member.allianceId }, select: { id: true, zone: true } }) : [];
  const fortZone = new Map(forts.map((f) => [f.id, f.zone]));
  const rows = await db.march.findMany({
    where: {
      kind: 'attack',
      status: 'outbound',
      OR: [{ targetPlayerId: playerId }, ...(forts.length > 0 ? [{ targetKind: 'fortress', targetId: { in: forts.map((f) => f.id) } }] : [])],
    },
    include: { player: { select: { username: true, faction: true, isBot: true } }, city: { select: { x: true, y: true } } },
    orderBy: [{ endsAt: 'asc' }, { id: 'asc' }],
  });
  return rows
    .filter((r) => isFactionKey(r.player.faction))
    .map((r) => ({
      id: r.id,
      attacker: { username: r.player.username, faction: r.player.faction as FactionKey, isBot: r.player.isBot },
      from: { x: r.city.x ?? 0, y: r.city.y ?? 0 },
      arrivesAt: r.endsAt.toISOString(),
      target:
        r.targetKind === 'fortress' && r.targetId && isZoneKey(fortZone.get(r.targetId) ?? '')
          ? { kind: 'fortress' as const, zone: fortZone.get(r.targetId) as ZoneKey }
          : { kind: 'city' as const },
    }));
}

/** Catch up + read in one transaction. */
export function syncCity(
  prisma: PrismaClient,
  cityId: string,
  now: Date,
  timeScale: number,
): Promise<{ caught: CatchUpResult; state: CityState }> {
  return prisma.$transaction(async (tx) => {
    const caught = await catchUpCity(tx, cityId, now, timeScale);
    return { caught, state: await readCityState(tx, cityId, now, timeScale) };
  });
}
