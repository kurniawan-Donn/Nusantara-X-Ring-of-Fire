import {
  accrueResources,
  checkBuild,
  checkUpgrade,
  CITY_PLOTS,
  cityEconomy,
  ECONOMY,
  isPlotOpen,
  CHAPTERS,
  goalProgress,
  isStateGoal,
  questMatchesCard,
  trackedQuest,
  type ChapterDef,
  type QuestDef,
  levelOf,
  PRODUCTION_BUILDING_KEYS,
  RESOURCE_KEYS,
  startingBuildings,
  STARTING_RESOURCES,
  upgradeCost,
  upgradeDurationMs,
  canFreeFinish,
  expectedLootItems,
  ITEMS,
  planSpeedup,
  speedupStock,
  unlocksSecondQueue,
  type ItemId,
  planAutoAssign,
  resolveAutoPriority,
  recommendUpgrades,
  pickSuggestion,
  suggestTrade,
  tradeAmountFor,
  type MarketParams,
  cardAllowed,
  RECOMMEND,
  type Recommendation,
  SURVIVORS,
  type AutoAssignPriority,
  type ItemStack,
  type BuildingInstanceRef,
  type BuildingKey,
  type FactionBonuses,
  type ResourceAmounts,
  type ResourceKey,
} from '@nusantarax/shared';
import { gatherCycle, stageForHq } from './gather';
import { activityPerDay, capacityOf, idleMultiplier, naturalCapOf, productionWithWorkers, sumAmounts, type SurvivorParams, type SurvivorProfile } from './survivors';

/**
 * Phase 11B-1b — event-driven city simulation with build queues, free finish and a speedup budget
 * (what-if tool: changes no game number). Same diligent player as section a (sim/economy.ts):
 *   1. build every open, empty production plot;
 *   2. the Warehouse when the pick would not fit;
 *   3. the lowest production instance below HQ − 1;
 *   4. the HQ.
 * Every free queue slot takes the next pick as soon as it is affordable. Phase 11B-2: the slot rules
 * are the game's own (checkBuild / checkUpgrade with busyBuildingIds: never the same instance twice,
 * level cap = CURRENT HQ level); the second slot opens for good when an HQ upgrade reaches
 * QUEUES.secondBuildQueueHqLevel (unlocksSecondQueue), or `secondQueueHq` for a what-if.
 *
 * Durations come from `durationMs(key, level)` (game ms; default: config), so a duration proposal
 * can be tested without touching the config. Free finish: an active player presses it as soon as
 * canFreeFinish allows (shared rule, threshold `freeFinishMs`).
 * Speedups, two models:
 *   - `items` (Phase 11B-2, the real thing): a stock of whole items (starter pack at minute 0, then
 *     an expected daily flow per item), spent with planSpeedup(…, 'no_waste') on the slot that
 *     finishes last, down to the free finish threshold (the rest is free).
 *   - `speedupPerDayMs` (11B-1b study, historical): a continuous budget of game ms per day.
 *
 * Time accounting per interval: "queue" = every open slot is busy (the player waits for builds);
 * "resources" = a slot is free but the next pick is not affordable yet.
 */

const PRODUCTION: readonly BuildingKey[] = PRODUCTION_BUILDING_KEYS;
const RESOURCE_OF: Record<string, ResourceKey> = { ash_farm: 'food', obsidian_mine: 'obsidian', sulfur_refinery: 'sulfur', geothermal_well: 'geothermal' };
const HOUR = 3_600_000;
/** Amounts closer than this count as equal (affordability). */
const EPS = 1e-6;
const DAY = 24 * HOUR;

export type DurationFn = (key: BuildingKey, level: number) => number;
export type CostFn = (key: BuildingKey, level: number) => ResourceAmounts;

export interface QueueSimOptions {
  bonuses?: FactionBonuses | null;
  withGather?: boolean;
  gatherRateMultiplier?: number;
  /** Phase 11F: marches gathering all day by HQ level (default 1 march, the older sections). */
  gatherMarches?: (hq: number) => number;
  /** 1 or 2 build slots (slot 2 from `secondQueueHq`). */
  queues: 1 | 2;
  secondQueueHq?: number;
  /** Free finish threshold (game ms); 0 = off. */
  freeFinishMs?: number;
  /** Speedup game ms gained per game day, and in stock at the start. */
  speedupPerDayMs?: number;
  speedupStartMs?: number;
  /** Phase 11B-2: real speedup items (see SpeedupItems). */
  items?: SpeedupItems;
  /** Resource packs per game day (added continuously), e.g. from item sources. */
  packsPerDay?: Partial<ResourceAmounts>;
  /** Build duration (game ms) of raising `key` to `level`; default = config. */
  durationMs?: DurationFn;
  /** Cost of raising `key` to `level`; default = config (Phase 11B-1b, P5). */
  cost?: CostFn;
  /** Stop at this HQ level (default 10). */
  targetHq?: number;
  /** Phase 11C: survivors (see SurvivorSim); absent = no survivors at all (11B-2 results). */
  survivors?: SurvivorSim;
  /**
   * Who picks the next build: 'diligent' (default, the hand-written order of this simulation) or
   * 'suggestions' (Phase 11C-UI follower: the shared recommendUpgrades exactly as the client shows
   * it — the first affordable card, anything but the HQ only from what the next HQ does not need, as
   * the builder bot; with nothing affordable it waits for the top card).
   */
  /**
   * 'suggestions' = the 11C-UI follower; 'quests' (Phase 11E) = the same, but the card that advances
   * the quest the HUD tracker highlights (trackedQuest) is taken first, and a highlighted building
   * quest no card offers is built anyway (its "Pergi"). Count/activity quests are assumed done.
   */
  picker?: 'diligent' | 'suggestions' | 'quests';
  /** What-if quest list for the 'quests' picker (default: the config's CHAPTERS). */
  chapters?: readonly ChapterDef[];
  /** What-if suggestion scores for the follower (default: config/recommend.ts). */
  recommendScores?: Partial<Record<keyof typeof RECOMMEND.scores, number>>;
  /**
   * Phase 11D: the Ember Market. The Market is built once its plot opens (`unlockHqLevel`) and kept at
   * HQ − 2; while the next pick waits, the player trades the minimum that covers its bottleneck (the
   * missing resource that waits longest; rule 'bottleneck' = the game's suggestTrade since balance 11D,
   * 'single' = only when exactly one resource is missing, the plan's first rule) from a surplus beyond
   * the pick and the next HQ, within the daily quota of the game day and the Warehouse capacity.
   */
  market?: { params: MarketParams; unlockHqLevel: number; rule?: 'single' | 'bottleneck' };
  /** Income from outside the city per game hour by HQ level (raider camp rewards, Phase 11D). */
  extraIncome?: (hq: number) => ResourceAmounts;
}

/** Phase 11C survivors in the run: profile sources, Lodge rule, assignment strategy, params. */
export interface SurvivorSim {
  params: SurvivorParams;
  profile: SurvivorProfile;
  /** Survivors per game day from the player's activity by HQ level, instead of the profile's own (v1.1.1: mixed player). */
  activity?: (hq: number) => number;
  /** Strategy (b): keep this many idle as builders (0 = strategy a, all assigned). */
  reserveIdle: number;
  /** 'scarcest' = the resource with the longest wait for the next HQ upgrade, re-picked every hour. */
  priority?: AutoAssignPriority;
  /** Strategy (b) variant: keep this share of the survivors idle (instead of a fixed `reserveIdle`). */
  reserveShare?: number;
  /**
   * When the assignment is re-planned: 'hourly' (default, every loop step, at least once per game hour)
   * or 'events' (the game's "Atur ulang otomatis": only when survivors grow, the HQ levels up, or a
   * building with work slots finishes an upgrade).
   */
  reassign?: 'hourly' | 'events';
  /** Raise the Lodge (before other picks) once survivors reach capacity − this… */
  lodgeWhenFree: number;
  /** …or, with 'natural', as soon as natural arrivals stop (survivors ≥ natural limit). */
  lodgeTrigger?: 'full' | 'natural';
  /** Keep the Lodge at most this many levels below the HQ… (0 = up to the HQ level, the game's rule). */
  lodgeBelowHq?: number;
}

export interface SurvivorSimResult {
  /** Survivors that came in, by source, and those refused because the Lodge was full. */
  natural: number;
  activity: number;
  rejected: number;
  /** Activity survivors offered (granted + refused). */
  offered: number;
  /** Time-weighted production with workers ÷ without − 1. */
  productionUplift: number;
  /** Survivors and Lodge level when each HQ level was reached. */
  atHq: { hq: number; total: number; lodge: number; workers: number }[];
}

/** Speedup items of a simulated player: whole items at minute 0, then an expected flow per game day. */
export interface SpeedupItems {
  start: readonly ItemStack[];
  perDay: Partial<Record<ItemId, number>>;
  /** The daily flow starts only once the HQ reaches this level (what-if lever; default: at once). */
  flowFromHq?: number;
  /** The starting items arrive only when the HQ reaches this level (what-if lever; default: minute 0). */
  startAtHq?: number;
  /** Phase 11E-3: one-time rewards (quests, chapters, achievements) granted when the HQ reaches `hq`. */
  grantsAtHq?: readonly { hq: number; items: readonly ItemStack[] }[];
}

/** Items of some stacks with chests opened at their expected contents (fractions kept). */
export function openChestsExpected(stacks: readonly ItemStack[]): Partial<Record<ItemId, number>> {
  const out: Partial<Record<ItemId, number>> = {};
  for (const s of stacks) {
    const effect = ITEMS[s.itemId].effect;
    if (effect.kind === 'chest') {
      for (const [id, n] of Object.entries(expectedLootItems(effect.lootTableId))) out[id as ItemId] = (out[id as ItemId] ?? 0) + (n ?? 0) * s.count;
    } else out[s.itemId] = (out[s.itemId] ?? 0) + s.count;
  }
  return out;
}

export interface QueueSimStep {
  key: BuildingKey;
  plotId: string;
  toLevel: number;
  slot: number;
  startMs: number;
  doneMs: number;
  /** Full duration (game ms) before free finish and speedups. */
  durationMs: number;
}

export interface QueueSimMilestone {
  hq: number;
  reachedAtMs: number;
  /** Shares of the time since the previous milestone. */
  queueShare: number;
  resourceShare: number;
}

export interface QueueSimResult {
  steps: QueueSimStep[];
  milestones: QueueSimMilestone[];
  /** Whole run: game ms waiting with every slot busy / with a free slot but not enough resources. */
  queueMs: number;
  resourceMs: number;
  totalMs: number;
  /** Speedup game ms actually used, and what the free finish saved. */
  speedupUsedMs: number;
  /** Phase 11B-2 items model: items used, and what was left at the end. */
  itemsUsed: Partial<Record<ItemId, number>>;
  /** Free finishes pressed. */
  freeFinishes: number;
  freeFinishSavedMs: number;
  /** Full build time queued per game day (sum of durations started, divided by days). */
  buildMsPerDay: number;
  /** Resources (all kinds) spent on upgrades, produced by the city, and gathered. */
  spent: number;
  produced: number;
  gathered: number;
  /** Warehouse level at the end. */
  warehouseLevel: number;
  survivors?: SurvivorSimResult;
  /** Phase 11D: game ms waited per bottleneck resource (the slowest one of the waited pick). */
  waitByResource: ResourceAmounts;
  /** Phase 11D: Market trades, units received, their value; income from outside (extraIncome). */
  market: { trades: number; received: number; receivedValue: number; soldValue: number };
  extraIncome: number;
}

interface Slot {
  step: QueueSimStep;
  endsAt: number;
}

interface Pick {
  plotId: string;
  key: BuildingKey;
  toLevel: number;
}

const config: (bonuses: FactionBonuses | null) => DurationFn = (bonuses) => (key, level) => upgradeDurationMs(key, level, bonuses, 1);

function choosePick(costOf: CostFn, buildings: BuildingInstanceRef[], busy: ReadonlySet<string>, amounts: ResourceAmounts, rates: ResourceAmounts, capacity: number, targetHq: number, lodgeFirst = false): Pick | null {
  const hq = levelOf(buildings, 'hq');
  const rich = { food: 1e12, obsidian: 1e12, sulfur: 1e12, geothermal: 1e12 };
  // The game's slot rules: a busy instance is refused (same_building); `freeSlots` is checked by the caller.
  const input = { buildings, freeSlots: 1, busyBuildingIds: buildings.filter((b) => busy.has(b.plotId)).map((b) => b.id), amounts: rich };
  const free = (plotId: string) => !busy.has(plotId);
  const raise = (b: BuildingInstanceRef): Pick | null => (checkUpgrade(input, b.id).ok ? { plotId: b.plotId, key: b.key, toLevel: b.level + 1 } : null);
  const warehouse = buildings.find((b) => b.key === 'warehouse') as BuildingInstanceRef;
  const fits = (p: Pick) => RESOURCE_KEYS.every((r) => costOf(p.key, p.toLevel)[r] <= capacity);
  const withWarehouse = (p: Pick): Pick | null => (fits(p) ? p : raise(warehouse));
  // Phase 11C: a nearly full Lodge is raised first (level ≤ HQ, not already in a queue).
  const lodge = buildings.find((b) => b.key === 'survivor_lodge');
  if (lodgeFirst && lodge) {
    const raised = raise(lodge);
    if (raised) {
      const p = withWarehouse(raised);
      if (p) return p;
    }
  }

  for (const plot of CITY_PLOTS) {
    if (!plot.buildingType || !(PRODUCTION as readonly string[]).includes(plot.buildingType) || !isPlotOpen(plot, hq) || !free(plot.id)) continue;
    if (buildings.some((b) => b.plotId === plot.id)) continue;
    if (checkBuild(input, plot.id).ok) {
      const p = withWarehouse({ plotId: plot.id, key: plot.buildingType as BuildingKey, toLevel: 1 });
      if (p) return p;
    }
  }
  const hqCost = costOf('hq', Math.min(ECONOMY.maxBuildingLevel, hq + 1));
  const need = (key: BuildingKey) => {
    const r = RESOURCE_OF[key] as ResourceKey;
    return rates[r] > 0 ? Math.max(0, hqCost[r] - amounts[r]) / rates[r] : Infinity;
  };
  const lagging = buildings
    .filter((b) => PRODUCTION.includes(b.key) && b.level > 0 && b.level < hq - 1 && checkUpgrade(input, b.id).ok)
    .sort((a, b) => a.level - b.level || need(b.key) - need(a.key));
  for (const b of lagging) {
    const p = withWarehouse({ plotId: b.plotId, key: b.key, toLevel: b.level + 1 });
    if (p) return p;
  }
  if (hq >= targetHq) return null;
  const hqBuilding = buildings.find((b) => b.key === 'hq') as BuildingInstanceRef;
  if (!checkUpgrade(input, hqBuilding.id).ok) return null;
  return withWarehouse({ plotId: 'hq', key: 'hq', toLevel: hqBuilding.level + 1 });
}

/** Game ms until `cost` is affordable with production and (optionally) gathering and packs. */
function timeToAfford(amounts: ResourceAmounts, rates: ResourceAmounts, capacity: number, cost: ResourceAmounts, gather: { perHour: number; resources: readonly ResourceKey[] }): number {
  const feasible = (ms: number) => {
    const at = accrueResources(amounts, rates, capacity, ms, 1);
    let gatherNeed = 0;
    for (const r of RESOURCE_KEYS) {
      const d = Math.max(0, cost[r] - at[r]);
      if (d <= EPS) continue;
      if (!gather.resources.includes(r)) return false;
      gatherNeed += d;
    }
    return gatherNeed <= gather.perHour * (ms / HOUR) + EPS;
  };
  if (feasible(0)) return 0;
  let hi = HOUR;
  while (!feasible(hi)) {
    hi *= 2;
    if (hi > 1e13) return Infinity;
  }
  let lo = 0;
  for (let i = 0; i < 50; i++) {
    const mid = (lo + hi) / 2;
    if (feasible(mid)) hi = mid;
    else lo = mid;
  }
  // At least 1 ms: below that, t + hi rounds back to t and the clock would not move.
  return Math.max(hi, 1);
}

function addTowards(amounts: ResourceAmounts, extra: number, resources: readonly ResourceKey[], goal: ResourceAmounts): ResourceAmounts {
  if (extra <= 0 || resources.length === 0) return amounts;
  const out = { ...amounts };
  let left = extra;
  const lacking = [...resources].sort((a, b) => goal[b] - out[b] - (goal[a] - out[a]));
  for (const r of lacking) {
    const take = Math.min(left, Math.max(0, goal[r] - out[r]));
    out[r] += take;
    left -= take;
  }
  if (left > 0) out[lacking[0] as ResourceKey] += left;
  return out;
}

export function simulateQueues(options: QueueSimOptions): QueueSimResult {
  const bonuses = options.bonuses ?? null;
  const chapters = options.chapters ?? CHAPTERS;
  const duration = options.durationMs ?? config(bonuses);
  const costOf: CostFn = options.cost ?? upgradeCost;
  let spent = 0;
  let produced = 0;
  let gathered = 0;
  const free = options.freeFinishMs ?? 0;
  const freeSeconds = free / 1000;
  const unlocks = (hq: number) => (options.secondQueueHq !== undefined ? hq >= options.secondQueueHq : unlocksSecondQueue(hq));
  const targetHq = options.targetHq ?? ECONOMY.maxBuildingLevel;
  const speedRate = (options.speedupPerDayMs ?? 0) / DAY;
  const packs = options.packsPerDay ?? {};

  const buildings: BuildingInstanceRef[] = startingBuildings().map((b) => ({ ...b, id: b.plotId }));
  let amounts: ResourceAmounts = { ...STARTING_RESOURCES };
  let bank = options.speedupStartMs ?? 0;
  // Items model: whole items in stock, fractions waiting to become whole.
  const stock = new Map<ItemId, number>();
  const fraction = new Map<ItemId, number>();
  const itemsUsed: Partial<Record<ItemId, number>> = {};
  const credit = (id: ItemId, n: number) => {
    const f = (fraction.get(id) ?? 0) + n;
    const whole = Math.floor(f + 1e-9);
    fraction.set(id, f - whole);
    if (whole > 0) stock.set(id, (stock.get(id) ?? 0) + whole);
  };
  const grantStart = () => {
    if (options.items) for (const [id, n] of Object.entries(openChestsExpected(options.items.start))) credit(id as ItemId, n ?? 0);
  };
  if (!options.items?.startAtHq) grantStart();
  let t = 0;

  // Phase 11C survivors: count, natural clock, activity fractions, workers per instance.
  const sv = options.survivors;
  let svTotal = sv ? SURVIVORS.newCity.survivors : 0;
  let natAcc = 0;
  let actFrac = 0;
  const svStats = { natural: 0, activity: 0, rejected: 0, offered: 0 };
  let prodWith = 0;
  let prodBase = 0;
  const svAtHq: SurvivorSimResult['atHq'] = [];
  let workers = new Map<string, number>();
  const lodgeLevel = () => levelOf(buildings, 'survivor_lodge');
  const workerCount = () => [...workers.values()].reduce((a, b) => a + b, 0);
  const withWorkers = () => buildings.map((b) => ({ ...b, workers: workers.get(b.id) ?? 0 }));
  let assignKey = '';
  const assign = () => {
    if (!sv) return;
    if (sv.reassign === 'events') {
      const key = `${svTotal}|${buildings.filter((b) => b.key === 'hq' || SURVIVORS.slotBuildings.includes(b.key)).map((b) => `${b.id}:${b.level}`).join(',')}`;
      if (key === assignKey) return;
      assignKey = key;
    }
    const inst = buildings.map((b) => ({ id: b.id, plotId: b.plotId, key: b.key, level: b.level, workers: 0 }));
    const base = productionWithWorkers(buildings, bonuses, 0).base;
    // The game's shared rule (formulas/scarcity.ts), with this run's HQ cost as the goal.
    const hqNow = levelOf(buildings, 'hq');
    const goal = hqNow < ECONOMY.maxBuildingLevel ? costOf('hq', hqNow + 1) : null;
    const priority = resolveAutoPriority(sv.priority ?? 'balanced', goal, amounts, base);
    const reserve = sv.reserveShare !== undefined ? Math.floor(svTotal * sv.reserveShare) : sv.reserveIdle;
    workers = planAutoAssign(inst, svTotal, priority, reserve, base);
  };
  assign();
  /** Arrivals over `dt` game ms (natural while below its limit; activity refused above capacity). */
  const arrive = (dt: number) => {
    if (!sv) return;
    const cap = capacityOf(sv.params, lodgeLevel());
    const natural = naturalCapOf(sv.params, lodgeLevel());
    const interval = sv.params.naturalIntervalSeconds * 1000;
    if (svTotal < natural) {
      natAcc += dt;
      while (natAcc >= interval && svTotal < natural) {
        svTotal++;
        svStats.natural++;
        natAcc -= interval;
      }
    }
    if (svTotal >= natural) natAcc = 0;
    const svHq = levelOf(buildings, 'hq');
    actFrac += ((sv.activity ? sv.activity(svHq) : activityPerDay(sv.params, sv.profile, svHq)) * dt) / DAY;
    const whole = Math.floor(actFrac + 1e-9);
    if (whole > 0) {
      actFrac -= whole;
      svStats.offered += whole;
      const granted = Math.max(0, Math.min(whole, cap - svTotal));
      svTotal += granted;
      svStats.activity += granted;
      svStats.rejected += whole - granted;
    }
  };
  /** Input of the shared suggestions (the game floors the stock: canAfford; the continuous sums need the tolerance). */
  const recommendInput = (busy: ReadonlySet<string>, rates: ResourceAmounts, working: number) => ({
    buildings: buildings.map((b) => ({ ...b, workers: workers.get(b.id) ?? 0 })),
    busyBuildingIds: buildings.filter((b) => busy.has(b.plotId)).map((b) => b.id),
    amounts: Object.fromEntries(RESOURCE_KEYS.map((r) => [r, amounts[r] + EPS])) as ResourceAmounts,
    perHour: rates,
    survivors: sv
      ? { total: svTotal, idle: Math.max(0, svTotal - working), naturalCap: naturalCapOf(sv.params, lodgeLevel()), capacity: capacityOf(sv.params, lodgeLevel()), reserveIdle: 0 }
      : { total: 0, idle: 0, naturalCap: Infinity, capacity: 0, reserveIdle: 0 },
    market: { usedValue: dayUsed.get(Math.floor(t / DAY)) ?? 0 },
    ...(options.recommendScores ? { scores: options.recommendScores } : {}),
  });
  /** Phase 11D follower: the trade of the shared suggestTrade (the game's card), within the run's Market params. */
  const followerTrade = (rates: ResourceAmounts, capacity: number): boolean => {
    const m = options.market;
    const level = marketLevel();
    if (!m || level <= 0) return false;
    const busy = new Set(slots.filter((x): x is Slot => x !== null).map((x) => x.step.plotId));
    const day = Math.floor(t / DAY);
    const usedValue = dayUsed.get(day) ?? 0;
    const s = suggestTrade({ ...recommendInput(busy, rates, workerCount()), capacity, market: { level, usedValue }, hqBusy: busy.has('hq'), freeSlots: slots.slice(0, openSlots()).filter((x) => x === null).length }, m.params);
    if (!s) return false;
    amounts[s.from] -= s.amount;
    amounts[s.to] += s.received;
    const value = s.received * m.params.values[s.to];
    dayUsed.set(day, usedValue + value);
    marketStats.trades++;
    marketStats.received += s.received;
    marketStats.receivedValue += value;
    marketStats.soldValue += s.amount * m.params.values[s.from];
    return true;
  };
  /**
   * Phase 11E quest follower: follows the suggestion cards (the tracker highlights the quest the top
   * card advances), and when no card can start now it uses the idle slot for the highlighted
   * building quest that no card offers (its "Pergi"), if affordable now. Chapter = the first one
   * whose required state goals are not all met (count goals assumed done).
   */
  const questIdlePick = (suggestions: readonly Recommendation[], busy: ReadonlySet<string>): Pick | null => {
    const state = {
      buildings: buildings.map((b) => ({ key: b.key, plotId: b.plotId, level: b.level, workers: workers.get(b.id) ?? 0 })),
      zone: 'lombok_west' as const,
      inAlliance: false,
    };
    const met = (q: QuestDef) => !isStateGoal(q.goal) || goalProgress(q.goal, state, [], 0).done;
    const chapter = chapters.find((c) => c.quests.some((q) => q.required && !met(q)));
    if (!chapter) return null;
    const card = (r: Recommendation) => ({ plotId: r.plotId, key: r.key, toLevel: r.toLevel });
    const open = chapter.quests.filter((q) => q.required && !met(q) && (q.goal.kind === 'building' || q.goal.kind === 'building_count'));
    const priority = open.find((q) => q.priority);
    const unoffered = priority ? [priority] : open.filter((q) => !suggestions.some((r) => questMatchesCard(q, card(r))));
    const tracked = trackedQuest(unoffered, null, []);
    if (!tracked) return null;
    const g = tracked.goal;
    if (g.kind !== 'building' && g.kind !== 'building_count') return null;
    const target = g.kind === 'building' ? g.level : g.minLevel;
    const hq = levelOf(buildings, 'hq');
    const own = buildings
      .filter((b) => b.key === g.key && (g.kind !== 'building' || !g.plotId || b.plotId === g.plotId) && b.level < target && !busy.has(b.plotId))
      .sort((a, b) => a.level - b.level)[0];
    if (!own) {
      // v1.1.1: a quest building that does not stand yet (the Hospital) is built on its open plot.
      const plot = CITY_PLOTS.find((p) => p.buildingType === g.key && isPlotOpen(p, hq) && !busy.has(p.id) && !buildings.some((b) => b.plotId === p.id));
      const first = costOf(g.key, 1);
      return plot && RESOURCE_KEYS.every((r) => amounts[r] + EPS >= first[r]) ? { plotId: plot.id, key: g.key, toLevel: 1 } : null;
    }
    if (g.key === 'hq' || own.level + 1 > hq) return null;
    const cost = costOf(g.key, own.level + 1);
    return RESOURCE_KEYS.every((r) => amounts[r] + EPS >= cost[r]) ? { plotId: own.plotId, key: g.key, toLevel: own.level + 1 } : null;
  };
  /** Whether a pick is the building of a priority quest that does not stand yet. */
  const priorityOpen = (key: BuildingKey) =>
    chapters.some((c) => c.quests.some((q) => q.priority && q.goal.kind === 'building' && q.goal.key === key && levelOf(buildings, key) < q.goal.level));
  /** Phase 11C-UI follower: the shared suggestions with the bot's HQ saving rule. */
  const suggestionPick = (
    busy: ReadonlySet<string>,
    rates: ResourceAmounts,
    capacity: number,
    gather: { perHour: number; resources: readonly ResourceKey[] },
  ): { pick: Pick; wait: boolean; needed?: ResourceAmounts } | null => {
    const hq = levelOf(buildings, 'hq');
    if (hq >= targetHq) return null;
    const working = workerCount();
    // The game floors the stock (canAfford); the simulation's continuous sums need the same tolerance.
    const suggestions = recommendUpgrades({ ...recommendInput(busy, rates, working), limit: Infinity }).filter((r) => !busy.has(r.plotId));
    if (suggestions.length === 0) return null;
    const hqBusy = busy.has('hq');
    const toPick = (r: (typeof suggestions)[number]): Pick => ({ plotId: r.plotId, key: r.key, toLevel: r.toLevel });
    // A gathering player counts the gathering towards the wait (it flows to the resources of the stage).
    const income = { ...rates };
    for (const r of gather.resources) income[r] += gather.perHour;
    const hqSlot = slots.find((x): x is Slot => x !== null && x.step.key === 'hq');
    const chosen = pickSuggestion(
      suggestions,
      hqBusy,
      income,
      hqSlot ? { hqRemainingMs: hqSlot.endsAt - t, durationMs: (r) => duration(r.key, r.toLevel) } : undefined,
    );
    if (options.picker === 'quests') {
      const quest = questIdlePick(suggestions, busy);
      // A priority quest (v1.1.1) is on the tracker first, so it goes before the cards.
      if (quest && (!chosen || chosen.wait || priorityOpen(quest.key))) return { pick: quest, wait: false };
    }
    if (chosen) return { pick: toPick(suggestions[chosen.index]!), wait: chosen.wait };
    // Every allowed card waits longer than the limit: wait for the first one that can be paid at all.
    for (let k = 0; k < suggestions.length; k++) {
      if (!cardAllowed(suggestions, k, hqBusy)) continue;
      if (Number.isFinite(timeToAfford(amounts, rates, capacity, suggestions[k]!.cost, gather))) return { pick: toPick(suggestions[k]!), wait: true };
    }
    return null;
  };

  // Phase 11D: Market state and statistics.
  const waitByResource: ResourceAmounts = { food: 0, obsidian: 0, sulfur: 0, geothermal: 0 };
  const marketStats = { trades: 0, received: 0, receivedValue: 0, soldValue: 0 };
  const dayUsed = new Map<number, number>();
  let extraIncome = 0;
  const marketLevel = () => levelOf(buildings, 'ember_market');
  /** The Market pick of the diligent rule: built once open, kept at HQ − 2. */
  const marketPick = (busy: ReadonlySet<string>): Pick | null => {
    const m = options.market;
    const hq = levelOf(buildings, 'hq');
    if (!m || hq < m.unlockHqLevel || busy.has('ember_market')) return null;
    const level = marketLevel();
    if (level >= Math.max(1, hq - 2) || level >= ECONOMY.maxBuildingLevel) return null;
    return { plotId: 'ember_market', key: 'ember_market', toLevel: level + 1 };
  };
  /** One trade for a pick waiting on exactly one resource; true when it happened. */
  let ratesNow: ResourceAmounts = { food: 1, obsidian: 1, sulfur: 1, geothermal: 1 };
  const tryTrade = (pick: Pick, capacity: number): boolean => {
    const m = options.market;
    const level = marketLevel();
    if (!m || level <= 0) return false;
    const cost = costOf(pick.key, pick.toLevel);
    const short = RESOURCE_KEYS.filter((r) => cost[r] - amounts[r] > EPS);
    if (short.length === 0 || (short.length > 1 && (m.rule ?? 'bottleneck') === 'single')) return false;
    // 'bottleneck' (what-if): buy the missing resource that waits longest even if another one is short too.
    const to = short.reduce((a, b) => ((cost[b] - amounts[b]) / Math.max(1e-9, ratesNow[b]) > (cost[a] - amounts[a]) / Math.max(1e-9, ratesNow[a]) ? b : a)) as ResourceKey;
    const need = Math.ceil(cost[to] - amounts[to] - EPS);
    const hq = levelOf(buildings, 'hq');
    const nextHq = pick.key === 'hq' ? Math.min(ECONOMY.maxBuildingLevel, hq + 2) : Math.min(ECONOMY.maxBuildingLevel, hq + 1);
    const hqCost = hq < ECONOMY.maxBuildingLevel ? costOf('hq', nextHq) : { food: 0, obsidian: 0, sulfur: 0, geothermal: 0 };
    const day = Math.floor(t / DAY);
    const usedValue = dayUsed.get(day) ?? 0;
    const have = Object.fromEntries(RESOURCE_KEYS.map((r) => [r, amounts[r] + EPS])) as ResourceAmounts;
    const sources = RESOURCE_KEYS.filter((r) => r !== to)
      .map((r) => ({ r, units: Math.floor(have[r]) - cost[r] - hqCost[r] }))
      .filter((s) => s.units > 0)
      .sort((a, b) => b.units * m.params.values[b.r] - a.units * m.params.values[a.r]);
    // The game's amount rule (shared tradeAmountFor): the whole shortfall of the bottleneck.
    let best: { r: ResourceKey; amount: number; received: number } | null = null;
    for (const { r, units } of sources) {
      const tr = tradeAmountFor({ from: r, to, need, surplus: units, level, amounts: have, capacity, usedValue }, m.params);
      if (tr) {
        best = { r, ...tr };
        break;
      }
    }
    if (!best) return false;
    const value = best.received * m.params.values[to];
    amounts[best.r] -= best.amount;
    amounts[to] += best.received;
    dayUsed.set(day, usedValue + value);
    marketStats.trades++;
    marketStats.received += best.received;
    marketStats.receivedValue += value;
    marketStats.soldValue += best.amount * m.params.values[best.r];
    return true;
  };

  let secondOpen = false;
  const slots: (Slot | null)[] = [null, null];
  const steps: QueueSimStep[] = [];
  const milestones: QueueSimMilestone[] = [];
  let queueMs = 0;
  let resourceMs = 0;
  let stageQueue = 0;
  let stageResource = 0;
  let speedupUsed = 0;
  let freeSaved = 0;
  let freeFinishes = 0;
  let queuedBuild = 0;

  const openSlots = () => (options.queues === 2 && secondOpen ? 2 : 1);
  const finish = (slot: Slot) => {
    const b = buildings.find((x) => x.plotId === slot.step.plotId);
    if (b) b.level = slot.step.toLevel;
    else buildings.push({ id: slot.step.plotId, plotId: slot.step.plotId, key: slot.step.key, level: slot.step.toLevel });
    slot.step.doneMs = t;
    steps.push(slot.step);
    if (slot.step.key === 'hq') {
      if (sv) svAtHq.push({ hq: slot.step.toLevel, total: svTotal, lodge: lodgeLevel(), workers: workerCount() });
      if (unlocks(slot.step.toLevel)) secondOpen = true;
      if (options.items?.startAtHq === slot.step.toLevel) grantStart();
      for (const g of options.items?.grantsAtHq ?? []) {
        if (g.hq === slot.step.toLevel) for (const [id, n] of Object.entries(openChestsExpected(g.items))) credit(id as ItemId, n ?? 0);
      }
      const total = stageQueue + stageResource;
      milestones.push({ hq: slot.step.toLevel, reachedAtMs: t, queueShare: total > 0 ? stageQueue / total : 0, resourceShare: total > 0 ? stageResource / total : 0 });
      stageQueue = 0;
      stageResource = 0;
    }
  };
  /** The game's free finish: pressed as soon as canFreeFinish allows (TIME_SCALE 1, game ms). */
  const freeDue = (s: Slot) => s.endsAt <= t + 1e-6 || (free > 0 && canFreeFinish(s.endsAt, t + 1e-6, 1, freeSeconds));
  /** When a slot can be finished: its end, or the free finish threshold before it. */
  const readyAt = (s: Slot) => Math.max(t, s.endsAt - free);
  /** Speedups on the slot that is ready last, never past the free finish threshold. */
  const accelerate = () => {
    for (let pass = 0; pass < 4; pass++) {
      const busy = slots.filter((x): x is Slot => x !== null);
      if (busy.length === 0) return;
      busy.sort((a, b) => b.endsAt - a.endsAt);
      const target = busy[0] as Slot;
      const remaining = target.endsAt - free - t;
      if (remaining <= 0) return;
      if (options.items) {
        const owned = [...stock].map(([itemId, quantity]) => ({ itemId, quantity }));
        const plan = planSpeedup(remaining, speedupStock(owned, 'build'), 'no_waste');
        if (plan.items.length === 0) return;
        for (const it of plan.items) {
          stock.set(it.itemId, (stock.get(it.itemId) ?? 0) - it.count);
          itemsUsed[it.itemId] = (itemsUsed[it.itemId] ?? 0) + it.count;
        }
        target.endsAt -= plan.totalSeconds * 1000;
        speedupUsed += plan.totalSeconds * 1000;
      } else if (bank > 0) {
        const use = Math.min(bank, remaining);
        bank -= use;
        speedupUsed += use;
        target.endsAt -= use;
      } else return;
    }
  };

  for (let guard = 0; guard < 40_000; guard++) {
    // Finish what is due or free to finish (in endsAt order).
    for (const i of [0, 1].sort((a, b) => (slots[a]?.endsAt ?? Infinity) - (slots[b]?.endsAt ?? Infinity))) {
      const s = slots[i];
      if (s && freeDue(s)) {
        if (s.endsAt > t + 1e-6) {
          freeSaved += s.endsAt - t;
          freeFinishes++;
        }
        finish(s);
        slots[i] = null;
      }
    }
    if (levelOf(buildings, 'hq') >= targetHq && slots.every((s) => s === null)) break;

    // Fill free slots.
    const economy = cityEconomy(buildings, bonuses);
    assign();
    const survivorRates = sv ? productionWithWorkers(withWorkers(), bonuses, sv.params.productionBonusPerWorker) : null;
    const rates = survivorRates ? survivorRates.withWorkers : economy.productionPerHour;
    const lodgeTrigger = sv && (sv.lodgeTrigger === 'natural' ? naturalCapOf(sv.params, lodgeLevel()) : capacityOf(sv.params, lodgeLevel()) - sv.lodgeWhenFree);
    const lodgeFirst = sv !== undefined && svTotal >= (lodgeTrigger ?? Infinity) && lodgeLevel() < levelOf(buildings, 'hq') - (sv.lodgeBelowHq ?? 0);
    const stage = stageForHq(levelOf(buildings, 'hq'));
    const gather = options.withGather
      ? { perHour: gatherCycle(stage.troops, stage.pointLevel, undefined, options.gatherRateMultiplier ?? 1).perHour * (options.gatherMarches?.(levelOf(buildings, 'hq')) ?? 1), resources: stage.resources }
      : { perHour: 0, resources: [] as ResourceKey[] };
    let pending: Pick | null = null;
    let pendingNeed: ResourceAmounts | null = null;
    for (let i = 0; i < openSlots(); i++) {
      if (slots[i]) continue;
      const busy = new Set(slots.filter((s): s is Slot => s !== null).map((s) => s.step.plotId));
      let pick: Pick | null;
      let wait = false;
      if (options.picker === 'suggestions' || options.picker === 'quests') {
        const chosen = suggestionPick(busy, rates, economy.capacity, gather);
        pick = chosen?.pick ?? null;
        wait = chosen?.wait ?? false;
        pendingNeed = chosen?.needed ?? null;
      } else pick = (lodgeFirst ? null : marketPick(busy)) ?? choosePick(costOf, buildings, busy, amounts, rates, economy.capacity, targetHq, lodgeFirst);
      if (!pick) break;
      const cost = costOf(pick.key, pick.toLevel);
      if (wait || RESOURCE_KEYS.some((r) => cost[r] - amounts[r] > EPS)) {
        pending = pick;
        break;
      }
      for (const r of RESOURCE_KEYS) {
        spent += cost[r];
        amounts[r] = Math.max(0, amounts[r] - cost[r]);
      }
      // Phase 11C: idle builders' bonus locked at the start.
      const d = sv ? Math.round((duration(pick.key, pick.toLevel) / 1000) * idleMultiplier(sv.params, svTotal - workerCount())) * 1000 : duration(pick.key, pick.toLevel);
      queuedBuild += d;
      slots[i] = { step: { key: pick.key, plotId: pick.plotId, toLevel: pick.toLevel, slot: i + 1, startMs: t, doneMs: -1, durationMs: d }, endsAt: t + d };
    }
    accelerate();
    if (slots.some((s) => s !== null && freeDue(s))) continue;
    // Phase 11D: a Market trade for the waited pick, then place it at once.
    ratesNow = rates;
    if (options.picker === 'suggestions' || options.picker === 'quests' ? followerTrade(rates, economy.capacity) : pending && !pendingNeed && tryTrade(pending, economy.capacity)) continue;

    const nextEnd = Math.min(...slots.map((s) => (s ? readyAt(s) : Infinity)));
    const affordAt = pending ? t + timeToAfford(amounts, rates, economy.capacity, pendingNeed ?? costOf(pending.key, pending.toLevel), gather) : Infinity;
    // Items arrive over time: while a slot runs, look at the stock again every game hour.
    const itemCheck = options.items && slots.some((s) => s !== null) ? t + HOUR : Infinity;
    // Survivors arrive over time: look again every game hour so workers follow them.
    const survivorCheck = sv ? t + HOUR : Infinity;
    const next = Math.min(nextEnd, affordAt, itemCheck, survivorCheck);
    if (!Number.isFinite(next)) throw new Error(`stuck at HQ ${levelOf(buildings, 'hq')}`);
    const dt = Math.max(0, next - t);
    if (dt === 0 && !slots.some((s) => s !== null && readyAt(s) <= next)) throw new Error(`no progress at HQ ${levelOf(buildings, 'hq')}`);
    if (pending) {
      resourceMs += dt;
      stageResource += dt;
      // Phase 11D: the bottleneck of the wait = the missing resource that takes longest.
      const need = pendingNeed ?? costOf(pending.key, pending.toLevel);
      let worst: ResourceKey | null = null;
      let worstWait = -1;
      for (const r of RESOURCE_KEYS) {
        const miss = need[r] - amounts[r];
        if (miss <= EPS) continue;
        const inflow = rates[r] + (gather.resources.includes(r) ? gather.perHour / gather.resources.length : 0);
        const w = inflow > 0 ? miss / inflow : Infinity;
        if (w > worstWait) {
          worstWait = w;
          worst = r;
        }
      }
      if (worst) waitByResource[worst] += dt;
    } else {
      queueMs += dt;
      stageQueue += dt;
    }
    // Advance: production, gathering towards the current goal, packs, speedup income.
    const goal = pending ? costOf(pending.key, pending.toLevel) : costOf('hq', Math.min(ECONOMY.maxBuildingLevel, levelOf(buildings, 'hq') + 1));
    const before = RESOURCE_KEYS.reduce((sum, r) => sum + amounts[r], 0);
    amounts = accrueResources(amounts, rates, economy.capacity, dt, 1);
    if (survivorRates) {
      prodWith += (sumAmounts(survivorRates.withWorkers) * dt) / HOUR;
      prodBase += (sumAmounts(survivorRates.base) * dt) / HOUR;
    }
    arrive(dt);
    produced += RESOURCE_KEYS.reduce((sum, r) => sum + amounts[r], 0) - before;
    gathered += gather.perHour * (dt / HOUR);
    amounts = addTowards(amounts, gather.perHour * (dt / HOUR), gather.resources, goal);
    for (const r of RESOURCE_KEYS) amounts[r] += ((packs[r] ?? 0) * dt) / DAY;
    if (options.extraIncome) {
      const inc = options.extraIncome(levelOf(buildings, 'hq'));
      for (const r of RESOURCE_KEYS) {
        const add = (inc[r] * dt) / HOUR;
        extraIncome += add;
        amounts[r] = Math.min(Math.max(amounts[r], economy.capacity), amounts[r] + add);
      }
    }
    bank += speedRate * dt;
    if (options.items && levelOf(buildings, 'hq') >= (options.items.flowFromHq ?? 0)) {
      for (const [id, n] of Object.entries(options.items.perDay)) credit(id as ItemId, ((n ?? 0) * dt) / DAY);
    }
    t = next;
  }
  const days = Math.max(1e-9, t / DAY);
  return {
    steps,
    milestones,
    queueMs,
    resourceMs,
    totalMs: t,
    speedupUsedMs: speedupUsed,
    itemsUsed,
    freeFinishes,
    freeFinishSavedMs: freeSaved,
    buildMsPerDay: queuedBuild / days,
    spent,
    produced,
    gathered,
    warehouseLevel: levelOf(buildings, 'warehouse'),
    waitByResource,
    market: marketStats,
    extraIncome,
    ...(sv ? { survivors: { ...svStats, productionUplift: prodBase > 0 ? prodWith / prodBase - 1 : 0, atHq: svAtHq } } : {}),
  };
}

// ---------------------------------------------------------------------------------------------
// Duration proposals (what-if; the config is never changed here)

/**
 * A level curve multiplying the CURRENT durations: ×1 up to `keepUpTo`, then growing by `growth`
 * per level, scaled so that level 10 gets ×`atTen`. `extra` multiplies per building group.
 */
export interface DurationCurve {
  keepUpTo: number;
  atTen: number;
  /** Per-key extra factor (e.g. HQ vs others); default 1. */
  extra?: Partial<Record<BuildingKey, number>>;
  /**
   * Shape of the rise (default 1 = geometric). Below 1 the middle levels get relatively more of the
   * factor (log multiplier grows like ((L − keepUpTo) / (10 − keepUpTo))^shape).
   */
  shape?: number;
}

export function curveMultiplier(curve: { keepUpTo: number; atTen: number; shape?: number }, level: number): number {
  if (level <= curve.keepUpTo) return 1;
  const share = (level - curve.keepUpTo) / (10 - curve.keepUpTo);
  return curve.atTen ** (share ** (curve.shape ?? 1));
}

export function curveDurations(curve: DurationCurve, bonuses: FactionBonuses | null = null): DurationFn {
  return (key, level) => Math.round(upgradeDurationMs(key, level, bonuses, 1) * curveMultiplier(curve, level) * (curve.extra?.[key] ?? 1));
}

/**
 * Cost proposal (Phase 11B-1b, P5): current costs ×1 up to `keepUpTo`, then growing geometrically
 * to ×`atTen` at level 10, for every building (production tables included). Rounded like config costs.
 */
export interface CostCurve {
  keepUpTo: number;
  atTen: number;
}

export function curveCosts(curve: CostCurve): CostFn {
  return (key, level) => {
    const base = upgradeCost(key, level);
    const m = curveMultiplier({ keepUpTo: curve.keepUpTo, atTen: curve.atTen }, level);
    // Unchanged levels keep their exact config cost (no re-rounding of the 11A-1 tables).
    if (m === 1) return base;
    const out = {} as ResourceAmounts;
    for (const r of RESOURCE_KEYS) out[r] = Math.round((base[r] * m) / ECONOMY.costRounding) * ECONOMY.costRounding;
    return out;
  };
}
