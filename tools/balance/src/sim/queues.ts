import {
  accrueResources,
  checkBuild,
  checkUpgrade,
  CITY_PLOTS,
  cityEconomy,
  ECONOMY,
  isPlotOpen,
  levelOf,
  PRODUCTION_BUILDING_KEYS,
  RESOURCE_KEYS,
  startingBuildings,
  STARTING_RESOURCES,
  upgradeCost,
  upgradeDurationMs,
  type BuildingInstanceRef,
  type BuildingKey,
  type FactionBonuses,
  type ResourceAmounts,
  type ResourceKey,
} from '@nusantarax/shared';
import { gatherCycle, stageForHq } from './gather';

/**
 * Phase 11B-1b — event-driven city simulation with build queues, free finish and a speedup budget
 * (what-if tool: changes no game number). Same diligent player as section a (sim/economy.ts):
 *   1. build every open, empty production plot;
 *   2. the Warehouse when the pick would not fit;
 *   3. the lowest production instance below HQ − 1;
 *   4. the HQ.
 * Every free queue slot takes the next pick as soon as it is affordable. Two slots never work on
 * the same instance; the level cap is the CURRENT HQ level (an HQ under construction does not
 * count yet). The second slot opens for good when the HQ reaches `secondQueueHq`.
 *
 * Durations come from `durationMs(key, level)` (game ms; default: config), so a duration proposal
 * can be tested without touching the config. Free finish: an active player finishes a build for
 * free once at most `freeFinishMs` remains, so every build effectively takes max(0, d − free).
 * Speedups: a budget of game ms per game day (plus a starting stock), always spent on the slot that
 * finishes last, never more than its remaining time ("no waste").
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
  /** 1 or 2 build slots (slot 2 from `secondQueueHq`). */
  queues: 1 | 2;
  secondQueueHq?: number;
  /** Free finish threshold (game ms); 0 = off. */
  freeFinishMs?: number;
  /** Speedup game ms gained per game day, and in stock at the start. */
  speedupPerDayMs?: number;
  speedupStartMs?: number;
  /** Resource packs per game day (added continuously), e.g. from item sources. */
  packsPerDay?: Partial<ResourceAmounts>;
  /** Build duration (game ms) of raising `key` to `level`; default = config. */
  durationMs?: DurationFn;
  /** Cost of raising `key` to `level`; default = config (Phase 11B-1b, P5). */
  cost?: CostFn;
  /** Stop at this HQ level (default 10). */
  targetHq?: number;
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
  freeFinishSavedMs: number;
  /** Full build time queued per game day (sum of durations started, divided by days). */
  buildMsPerDay: number;
  /** Resources (all kinds) spent on upgrades, produced by the city, and gathered. */
  spent: number;
  produced: number;
  gathered: number;
  /** Warehouse level at the end. */
  warehouseLevel: number;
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

function choosePick(costOf: CostFn, buildings: BuildingInstanceRef[], busy: ReadonlySet<string>, amounts: ResourceAmounts, rates: ResourceAmounts, capacity: number, targetHq: number): Pick | null {
  const hq = levelOf(buildings, 'hq');
  const rich = { food: 1e12, obsidian: 1e12, sulfur: 1e12, geothermal: 1e12 };
  const input = { buildings, queueBusy: false, amounts: rich };
  const free = (plotId: string) => !busy.has(plotId);
  const raise = (b: BuildingInstanceRef): Pick | null => (free(b.plotId) && checkUpgrade(input, b.id).ok ? { plotId: b.plotId, key: b.key, toLevel: b.level + 1 } : null);
  const warehouse = buildings.find((b) => b.key === 'warehouse') as BuildingInstanceRef;
  const fits = (p: Pick) => RESOURCE_KEYS.every((r) => costOf(p.key, p.toLevel)[r] <= capacity);
  const withWarehouse = (p: Pick): Pick | null => (fits(p) ? p : raise(warehouse));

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
    .filter((b) => PRODUCTION.includes(b.key) && b.level > 0 && b.level < hq - 1 && free(b.plotId) && checkUpgrade(input, b.id).ok)
    .sort((a, b) => a.level - b.level || need(b.key) - need(a.key));
  for (const b of lagging) {
    const p = withWarehouse({ plotId: b.plotId, key: b.key, toLevel: b.level + 1 });
    if (p) return p;
  }
  if (hq >= targetHq) return null;
  const hqBuilding = buildings.find((b) => b.key === 'hq') as BuildingInstanceRef;
  if (!free('hq')) return null;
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
  const duration = options.durationMs ?? config(bonuses);
  const costOf: CostFn = options.cost ?? upgradeCost;
  let spent = 0;
  let produced = 0;
  let gathered = 0;
  const free = options.freeFinishMs ?? 0;
  const secondHq = options.secondQueueHq ?? 4;
  const targetHq = options.targetHq ?? ECONOMY.maxBuildingLevel;
  const speedRate = (options.speedupPerDayMs ?? 0) / DAY;
  const packs = options.packsPerDay ?? {};

  const buildings: BuildingInstanceRef[] = startingBuildings().map((b) => ({ ...b, id: b.plotId }));
  let amounts: ResourceAmounts = { ...STARTING_RESOURCES };
  let bank = options.speedupStartMs ?? 0;
  let t = 0;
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
  let queuedBuild = 0;

  const openSlots = () => (options.queues === 2 && secondOpen ? 2 : 1);
  const finish = (slot: Slot) => {
    const b = buildings.find((x) => x.plotId === slot.step.plotId);
    if (b) b.level = slot.step.toLevel;
    else buildings.push({ id: slot.step.plotId, plotId: slot.step.plotId, key: slot.step.key, level: slot.step.toLevel });
    slot.step.doneMs = t;
    steps.push(slot.step);
    if (slot.step.key === 'hq') {
      if (slot.step.toLevel >= secondHq) secondOpen = true;
      const total = stageQueue + stageResource;
      milestones.push({ hq: slot.step.toLevel, reachedAtMs: t, queueShare: total > 0 ? stageQueue / total : 0, resourceShare: total > 0 ? stageResource / total : 0 });
      stageQueue = 0;
      stageResource = 0;
    }
  };
  /** Speedups on the slot that ends last; free finish once ≤ threshold remains. */
  const accelerate = () => {
    for (let pass = 0; pass < 4; pass++) {
      const busy = slots.map((s, i) => ({ s, i })).filter((x): x is { s: Slot; i: number } => x.s !== null);
      if (busy.length === 0) return;
      busy.sort((a, b) => b.s.endsAt - a.s.endsAt);
      const target = busy[0] as { s: Slot; i: number };
      const remaining = target.s.endsAt - t;
      if (bank > 0 && remaining > 0) {
        const use = Math.min(bank, remaining);
        bank -= use;
        speedupUsed += use;
        target.s.endsAt -= use;
      }
    }
  };

  for (let guard = 0; guard < 20_000; guard++) {
    // Finish what is due (in endsAt order).
    for (const i of [0, 1].sort((a, b) => (slots[a]?.endsAt ?? Infinity) - (slots[b]?.endsAt ?? Infinity))) {
      const s = slots[i];
      if (s && s.endsAt <= t + 1e-6) {
        finish(s);
        slots[i] = null;
      }
    }
    if (levelOf(buildings, 'hq') >= targetHq && slots.every((s) => s === null)) break;

    // Fill free slots.
    const economy = cityEconomy(buildings, bonuses);
    const gather = options.withGather ? { perHour: gatherCycle(stageForHq(levelOf(buildings, 'hq')).troops, stageForHq(levelOf(buildings, 'hq')).pointLevel, undefined, options.gatherRateMultiplier ?? 1).perHour, resources: stageForHq(levelOf(buildings, 'hq')).resources } : { perHour: 0, resources: [] as ResourceKey[] };
    let pending: Pick | null = null;
    for (let i = 0; i < openSlots(); i++) {
      if (slots[i]) continue;
      const busy = new Set(slots.filter((s): s is Slot => s !== null).map((s) => s.step.plotId));
      const pick = choosePick(costOf, buildings, busy, amounts, economy.productionPerHour, economy.capacity, targetHq);
      if (!pick) break;
      const cost = costOf(pick.key, pick.toLevel);
      for (const r of RESOURCE_KEYS) spent += cost[r];
      if (RESOURCE_KEYS.some((r) => cost[r] - amounts[r] > EPS)) {
        pending = pick;
        break;
      }
      for (const r of RESOURCE_KEYS) amounts[r] = Math.max(0, amounts[r] - cost[r]);
      const d = duration(pick.key, pick.toLevel);
      queuedBuild += d;
      const effective = Math.max(0, d - free);
      freeSaved += d - effective;
      slots[i] = { step: { key: pick.key, plotId: pick.plotId, toLevel: pick.toLevel, slot: i + 1, startMs: t, doneMs: -1, durationMs: d }, endsAt: t + effective };
    }
    accelerate();
    if (slots.some((s) => s !== null && s.endsAt <= t + 1e-6)) continue;

    const nextEnd = Math.min(...slots.map((s) => s?.endsAt ?? Infinity));
    const affordAt = pending ? t + timeToAfford(amounts, economy.productionPerHour, economy.capacity, costOf(pending.key, pending.toLevel), gather) : Infinity;
    const next = Math.min(nextEnd, affordAt);
    if (!Number.isFinite(next)) throw new Error(`stuck at HQ ${levelOf(buildings, 'hq')}`);
    const dt = Math.max(0, next - t);
    if (dt === 0 && !slots.some((s) => s !== null && s.endsAt <= next)) throw new Error(`no progress at HQ ${levelOf(buildings, 'hq')}`);
    if (pending) {
      resourceMs += dt;
      stageResource += dt;
    } else {
      queueMs += dt;
      stageQueue += dt;
    }
    // Advance: production, gathering towards the current goal, packs, speedup income.
    const goal = pending ? costOf(pending.key, pending.toLevel) : costOf('hq', Math.min(ECONOMY.maxBuildingLevel, levelOf(buildings, 'hq') + 1));
    const before = RESOURCE_KEYS.reduce((sum, r) => sum + amounts[r], 0);
    amounts = accrueResources(amounts, economy.productionPerHour, economy.capacity, dt, 1);
    produced += RESOURCE_KEYS.reduce((sum, r) => sum + amounts[r], 0) - before;
    gathered += gather.perHour * (dt / HOUR);
    amounts = addTowards(amounts, gather.perHour * (dt / HOUR), gather.resources, goal);
    for (const r of RESOURCE_KEYS) amounts[r] += ((packs[r] ?? 0) * dt) / DAY;
    bank += speedRate * dt;
    t = next;
  }
  const days = Math.max(1e-9, t / DAY);
  return { steps, milestones, queueMs, resourceMs, totalMs: t, speedupUsedMs: speedupUsed, freeFinishSavedMs: freeSaved, buildMsPerDay: queuedBuild / days, spent, produced, gathered, warehouseLevel: levelOf(buildings, 'warehouse') };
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
