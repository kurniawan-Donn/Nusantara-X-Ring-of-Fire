import {
  accrueResources,
  BUILDINGS,
  checkUpgrade,
  cityEconomy,
  ECONOMY,
  RESOURCE_KEYS,
  startingBuildingLevels,
  STARTING_RESOURCES,
  upgradeCost,
  upgradeDurationMs,
  type BuildingKey,
  type BuildingLevels,
  type FactionBonuses,
  type ResourceAmounts,
  type ResourceKey,
} from '@nusantarax/shared';
import { gatherCycle, stageForHq } from './gather';

/**
 * Section a — economy progress of a "diligent" player from a new city to HQ 10 (no battles).
 * The single build queue is never idle longer than needed; each time it is free the player picks,
 * in this order (DIGILENT_POLICY in the report):
 *   1. build any production building that just unlocked (Sulfur at HQ 2, Geothermal at HQ 4);
 *   2. raise the Warehouse when the next pick would cost more of one resource than it can store;
 *   3. raise the lowest production building that is below HQ − 1 (ties: the bottleneck resource of the next HQ);
 *   4. otherwise raise the HQ.
 * Then it waits until the pick is affordable, pays, and waits for the build to finish.
 * Variant `withGather` adds one gathering march that never stops (typical march of section e for
 * the current stage), whose income goes to whatever the current pick still lacks.
 */

const PRODUCTION: readonly BuildingKey[] = ['ash_farm', 'obsidian_mine', 'sulfur_refinery', 'geothermal_well'];
const RESOURCE_OF: Record<string, ResourceKey> = { ash_farm: 'food', obsidian_mine: 'obsidian', sulfur_refinery: 'sulfur', geothermal_well: 'geothermal' };

export interface EconomyOptions {
  bonuses: FactionBonuses | null;
  withGather: boolean;
  /** What-if on the gathering speed (proposals); 1 = config as is. */
  gatherRateMultiplier?: number;
}

export interface UpgradeStep {
  key: BuildingKey;
  toLevel: number;
  /** Game ms waited for resources before paying. */
  waitMs: number;
  buildMs: number;
  /** Resource that took longest to come in (null when no wait). */
  bottleneck: ResourceKey | null;
  /** Game ms since the city was founded when the upgrade finished. */
  doneAtMs: number;
  hqDuring: number;
}

export interface HqMilestone {
  hq: number;
  /** Game ms from founding until this HQ level finished. */
  reachedAtMs: number;
  /** Upgrades done (all buildings) while the HQ was at the previous level. */
  upgrades: number;
  /** Share of that stage spent waiting for resources. */
  waitShare: number;
  /** Wait time per bottleneck resource in that stage. */
  bottlenecks: Partial<Record<ResourceKey, number>>;
}

export interface EconomyResult {
  steps: UpgradeStep[];
  milestones: HqMilestone[];
  finalLevels: BuildingLevels;
}

/** Gathering income per game hour usable for these resources at this HQ (0 without the variant). */
function gatherRate(hq: number, options: EconomyOptions): { perHour: number; resources: readonly ResourceKey[] } {
  if (!options.withGather) return { perHour: 0, resources: [] };
  const stage = stageForHq(hq);
  return { perHour: gatherCycle(stage.troops, stage.pointLevel, undefined, options.gatherRateMultiplier ?? 1).perHour, resources: stage.resources };
}

function nextPick(levels: BuildingLevels, amounts: ResourceAmounts, rates: ResourceAmounts, capacity: number): BuildingKey | null {
  const hq = levels.hq;
  if (hq >= ECONOMY.maxBuildingLevel) return null;
  const allowed = (key: BuildingKey) => {
    const check = checkUpgrade({ levels, queueBusy: false, amounts: { food: 1e12, obsidian: 1e12, sulfur: 1e12, geothermal: 1e12 } }, key);
    return check.ok;
  };
  const fits = (key: BuildingKey) => {
    const cost = upgradeCost(key, levels[key] + 1);
    return RESOURCE_KEYS.every((r) => cost[r] <= capacity);
  };
  const withWarehouse = (key: BuildingKey): BuildingKey => (fits(key) || !allowed('warehouse') ? key : 'warehouse');

  // 1. Newly unlocked production buildings.
  for (const key of PRODUCTION) if (levels[key] === 0 && hq >= BUILDINGS[key].requiredHqLevel && allowed(key)) return withWarehouse(key);
  // 3. Production buildings lagging behind the HQ (lowest first; ties: bottleneck of the next HQ).
  const hqCost = upgradeCost('hq', hq + 1);
  const need = (key: BuildingKey) => {
    const r = RESOURCE_OF[key] as ResourceKey;
    return rates[r] > 0 ? Math.max(0, hqCost[r] - amounts[r]) / rates[r] : Infinity;
  };
  const lagging = PRODUCTION.filter((key) => levels[key] > 0 && levels[key] < hq - 1 && allowed(key)).sort((a, b) => levels[a] - levels[b] || need(b) - need(a));
  if (lagging[0]) return withWarehouse(lagging[0]);
  // 4. The HQ (2. Warehouse first when the HQ would not fit).
  return withWarehouse('hq');
}

/** Earliest time (game ms) at which `cost` is affordable, and the resource that decides it. */
function timeToAfford(
  amounts: ResourceAmounts,
  rates: ResourceAmounts,
  capacity: number,
  cost: ResourceAmounts,
  gather: { perHour: number; resources: readonly ResourceKey[] },
): { ms: number; bottleneck: ResourceKey | null } {
  const deficitAt = (ms: number) => {
    const at = accrueResources(amounts, rates, capacity, ms, 1);
    const d = {} as ResourceAmounts;
    for (const r of RESOURCE_KEYS) d[r] = Math.max(0, cost[r] - at[r]);
    return d;
  };
  const feasible = (ms: number) => {
    const d = deficitAt(ms);
    const gatherable = gather.resources.reduce((sum, r) => sum + d[r], 0);
    const other = RESOURCE_KEYS.filter((r) => !gather.resources.includes(r)).every((r) => d[r] <= 0);
    return other && gatherable <= gather.perHour * (ms / 3_600_000) + 1e-6;
  };
  if (feasible(0)) return { ms: 0, bottleneck: null };
  let hi = 3_600_000;
  while (!feasible(hi)) {
    hi *= 2;
    if (hi > 1e13) return { ms: Infinity, bottleneck: null };
  }
  let lo = 0;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (feasible(mid)) hi = mid;
    else lo = mid;
  }
  // Bottleneck: the resource that would still be missing longest from city production alone.
  let bottleneck: ResourceKey | null = null;
  let worst = -1;
  for (const r of RESOURCE_KEYS) {
    const missing = Math.max(0, cost[r] - amounts[r]);
    if (missing <= 0) continue;
    const t = rates[r] > 0 ? missing / rates[r] : Infinity;
    if (t > worst) {
      worst = t;
      bottleneck = r;
    }
  }
  return { ms: hi, bottleneck };
}

/** Adds `extra` units of gathered resources, to the allowed resources the next goal lacks most. */
function addGathered(amounts: ResourceAmounts, extra: number, resources: readonly ResourceKey[], goal: ResourceAmounts): ResourceAmounts {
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

export function simulateEconomy(options: EconomyOptions): EconomyResult {
  const levels = startingBuildingLevels();
  let amounts: ResourceAmounts = { ...STARTING_RESOURCES };
  let now = 0;
  const steps: UpgradeStep[] = [];

  for (let guard = 0; guard < 500; guard++) {
    const economy = cityEconomy(levels, options.bonuses);
    const pick = nextPick(levels, amounts, economy.productionPerHour, economy.capacity);
    if (!pick) break;
    const toLevel = levels[pick] + 1;
    const cost = upgradeCost(pick, toLevel);
    const gather = gatherRate(levels.hq, options);
    const wait = timeToAfford(amounts, economy.productionPerHour, economy.capacity, cost, gather);
    if (!Number.isFinite(wait.ms)) throw new Error(`stuck: ${pick} → ${toLevel}`);
    // Wait, collect, pay.
    amounts = accrueResources(amounts, economy.productionPerHour, economy.capacity, wait.ms, 1);
    amounts = addGathered(amounts, gather.perHour * (wait.ms / 3_600_000), gather.resources, cost);
    for (const r of RESOURCE_KEYS) amounts[r] = Math.max(0, amounts[r] - cost[r]);
    now += wait.ms;
    // Build: production continues at the old levels; gathering keeps going towards the next HQ.
    const buildMs = upgradeDurationMs(pick, toLevel, options.bonuses, 1);
    amounts = accrueResources(amounts, economy.productionPerHour, economy.capacity, buildMs, 1);
    amounts = addGathered(amounts, gather.perHour * (buildMs / 3_600_000), gather.resources, upgradeCost('hq', Math.min(ECONOMY.maxBuildingLevel, levels.hq + 1)));
    now += buildMs;
    const hqDuring = levels.hq;
    levels[pick] = toLevel;
    steps.push({ key: pick, toLevel, waitMs: wait.ms, buildMs, bottleneck: wait.bottleneck, doneAtMs: now, hqDuring });
  }

  const milestones: HqMilestone[] = [];
  let stageStart = 0;
  for (let hq = 2; hq <= ECONOMY.maxBuildingLevel; hq++) {
    const done = steps.find((s) => s.key === 'hq' && s.toLevel === hq);
    if (!done) break;
    const stage = steps.filter((s) => s.hqDuring === hq - 1);
    const total = done.doneAtMs - stageStart;
    const bottlenecks: Partial<Record<ResourceKey, number>> = {};
    for (const s of stage) if (s.bottleneck) bottlenecks[s.bottleneck] = (bottlenecks[s.bottleneck] ?? 0) + s.waitMs;
    milestones.push({
      hq,
      reachedAtMs: done.doneAtMs,
      upgrades: stage.length,
      waitShare: total > 0 ? stage.reduce((sum, s) => sum + s.waitMs, 0) / total : 0,
      bottlenecks,
    });
    stageStart = done.doneAtMs;
  }
  return { steps, milestones, finalLevels: { ...levels } };
}
