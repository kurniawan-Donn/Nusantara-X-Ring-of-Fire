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
 * Section a — economy progress of a "diligent" player from a new city to HQ 10 (no battles).
 * Phase 11A-1: production buildings are instances on plots. The single build queue is never idle
 * longer than needed; each time it is free the player picks, in this order:
 *   1. build every production plot that is open and still empty (lowest instance first);
 *   2. raise the Warehouse when the next pick would cost more of one resource than it can store;
 *   3. raise the lowest production instance that is below HQ − 1 (ties: the bottleneck resource of the next HQ);
 *   4. otherwise raise the HQ.
 * Then it waits until the pick is affordable, pays, and waits for the build to finish.
 * Variant `withGather` adds one gathering march that never stops (typical march of section e for
 * the current stage), whose income goes to whatever the current pick still lacks.
 */

const PRODUCTION: readonly BuildingKey[] = PRODUCTION_BUILDING_KEYS;
const RESOURCE_OF: Record<string, ResourceKey> = { ash_farm: 'food', obsidian_mine: 'obsidian', sulfur_refinery: 'sulfur', geothermal_well: 'geothermal' };

export interface EconomyOptions {
  bonuses: FactionBonuses | null;
  withGather: boolean;
  /** What-if on the gathering speed (proposals); 1 = config as is. */
  gatherRateMultiplier?: number;
}

export interface UpgradeStep {
  key: BuildingKey;
  /** Plot of the instance (Phase 11A-1). */
  plotId: string;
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
  /** Level per plot at the end. */
  finalLevels: Record<string, number>;
}

/** Gathering income per game hour usable for these resources at this HQ (0 without the variant). */
function gatherRate(hq: number, options: EconomyOptions): { perHour: number; resources: readonly ResourceKey[] } {
  if (!options.withGather) return { perHour: 0, resources: [] };
  const stage = stageForHq(hq);
  return { perHour: gatherCycle(stage.troops, stage.pointLevel, undefined, options.gatherRateMultiplier ?? 1).perHour, resources: stage.resources };
}

/** Next pick: a plot to build or an instance to raise (id = plotId in the simulation). */
interface Pick {
  plotId: string;
  key: BuildingKey;
  toLevel: number;
}

function nextPick(buildings: BuildingInstanceRef[], amounts: ResourceAmounts, rates: ResourceAmounts, capacity: number): Pick | null {
  const hq = levelOf(buildings, 'hq');
  if (hq >= ECONOMY.maxBuildingLevel) return null;
  const rich = { food: 1e12, obsidian: 1e12, sulfur: 1e12, geothermal: 1e12 };
  const input = { buildings, freeSlots: 1, busyBuildingIds: [], amounts: rich };
  const raise = (b: BuildingInstanceRef): Pick | null => (checkUpgrade(input, b.id).ok ? { plotId: b.plotId, key: b.key, toLevel: b.level + 1 } : null);
  const warehouse = buildings.find((b) => b.key === 'warehouse') as BuildingInstanceRef;
  const fits = (p: Pick) => {
    const cost = upgradeCost(p.key, p.toLevel);
    return RESOURCE_KEYS.every((r) => cost[r] <= capacity);
  };
  const withWarehouse = (p: Pick): Pick => (fits(p) ? p : (raise(warehouse) ?? p));

  // 1. Open, empty production plots.
  for (const plot of CITY_PLOTS) {
    if (!plot.buildingType || !(PRODUCTION as readonly string[]).includes(plot.buildingType) || !isPlotOpen(plot, hq)) continue;
    if (buildings.some((b) => b.plotId === plot.id)) continue;
    if (checkBuild(input, plot.id).ok) return withWarehouse({ plotId: plot.id, key: plot.buildingType as BuildingKey, toLevel: 1 });
  }
  // 3. Production instances lagging behind the HQ (lowest first; ties: bottleneck of the next HQ).
  const hqCost = upgradeCost('hq', hq + 1);
  const need = (key: BuildingKey) => {
    const r = RESOURCE_OF[key] as ResourceKey;
    return rates[r] > 0 ? Math.max(0, hqCost[r] - amounts[r]) / rates[r] : Infinity;
  };
  const lagging = buildings
    .filter((b) => PRODUCTION.includes(b.key) && b.level > 0 && b.level < hq - 1 && checkUpgrade(input, b.id).ok)
    .sort((a, b) => a.level - b.level || need(b.key) - need(a.key));
  const first = lagging[0];
  if (first) return withWarehouse({ plotId: first.plotId, key: first.key, toLevel: first.level + 1 });
  // 4. The HQ (2. Warehouse first when the HQ would not fit).
  const hqBuilding = buildings.find((b) => b.key === 'hq') as BuildingInstanceRef;
  return withWarehouse({ plotId: 'hq', key: 'hq', toLevel: hqBuilding.level + 1 });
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
  const buildings: BuildingInstanceRef[] = startingBuildings().map((b) => ({ ...b, id: b.plotId }));
  let amounts: ResourceAmounts = { ...STARTING_RESOURCES };
  let now = 0;
  const steps: UpgradeStep[] = [];

  for (let guard = 0; guard < 500; guard++) {
    const economy = cityEconomy(buildings, options.bonuses);
    const next = nextPick(buildings, amounts, economy.productionPerHour, economy.capacity);
    if (!next) break;
    const { key: pick, toLevel } = next;
    const hqNow = levelOf(buildings, 'hq');
    const cost = upgradeCost(pick, toLevel);
    const gather = gatherRate(hqNow, options);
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
    amounts = addGathered(amounts, gather.perHour * (buildMs / 3_600_000), gather.resources, upgradeCost('hq', Math.min(ECONOMY.maxBuildingLevel, hqNow + 1)));
    now += buildMs;
    const hqDuring = hqNow;
    const existing = buildings.find((b) => b.plotId === next.plotId);
    if (existing) existing.level = toLevel;
    else buildings.push({ id: next.plotId, plotId: next.plotId, key: pick, level: toLevel });
    steps.push({ key: pick, plotId: next.plotId, toLevel, waitMs: wait.ms, buildMs, bottleneck: wait.bottleneck, doneAtMs: now, hqDuring });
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
  const finalLevels: Record<string, number> = {};
  for (const b of buildings) finalLevels[b.plotId] = b.level;
  return { steps, milestones, finalLevels };
}
