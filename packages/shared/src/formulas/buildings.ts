import { BUILDINGS, isProductionBuilding, type BuildingKey } from '../config/buildings';
import { BUILD_CURVES, ECONOMY, type BuildCurve } from '../config/economy';
import type { FactionBonuses } from '../config/factions';
import { PRODUCTION_TABLES } from '../config/productionTables';
import { RESOURCE_KEYS, type ResourceAmounts, type ResourceKey } from '../config/resources';
import { SURVIVORS } from '../config/survivors';
import { legacyProductionPerHour } from './legacy';
import { scaleDuration } from './time';

/** One building instance as far as the formulas care (a plot with a type and a level). */
export interface BuildingRef {
  key: BuildingKey;
  level: number;
  /** Phase 11C: survivors working here (production instances: +bonus each; capped at the slots). */
  workers?: number;
}

/** Production multiplier of an instance's workers (Phase 11C; kept here to avoid an import cycle with survivors.ts). */
function workersMultiplier(building: BuildingRef): number {
  const w = building.workers ?? 0;
  if (w <= 0 || !SURVIVORS.slotBuildings.includes(building.key) || building.level <= 0) return 1;
  const slots = SURVIVORS.slotsByLevel[Math.min(SURVIVORS.slotsByLevel.length, building.level) - 1] ?? 0;
  return 1 + Math.min(w, slots) * SURVIVORS.productionBonusPerWorker;
}

function roundTo(value: number, step: number): number {
  return Math.round(value / step) * step;
}

function assertLevel(level: number): void {
  if (!Number.isInteger(level) || level < 1 || level > ECONOMY.maxBuildingLevel) {
    throw new RangeError(`level must be an integer 1..${ECONOMY.maxBuildingLevel}, got ${level}`);
  }
}

/**
 * Multiplier of a level curve (Phase 11B-1b): 1 up to `keepUpTo`, then atTen^(share^shape) with
 * share = (level − keepUpTo) / (10 − keepUpTo), so level 10 gets exactly ×atTen.
 */
export function buildCurveMultiplier(curve: BuildCurve, level: number): number {
  if (level <= curve.keepUpTo) return 1;
  const share = (level - curve.keepUpTo) / (ECONOMY.maxBuildingLevel - curve.keepUpTo);
  return curve.atTen ** (share ** (curve.shape ?? 1));
}

/** Applies the 11B-1b cost curve to a level's cost (unchanged levels keep their exact cost). */
export function curvedCost(cost: ResourceAmounts, level: number, curve: BuildCurve = BUILD_CURVES.cost): ResourceAmounts {
  const m = buildCurveMultiplier(curve, level);
  if (m === 1) return { ...cost };
  const out = {} as ResourceAmounts;
  for (const r of RESOURCE_KEYS) out[r] = roundTo(cost[r] * m, ECONOMY.costRounding);
  return out;
}

/** Formula base of a non-production building. */
function formulaBase(key: BuildingKey): { baseCost: ResourceAmounts; baseDurationSec: number } {
  const { baseCost, baseDurationSec } = BUILDINGS[key];
  if (!baseCost || baseDurationSec === undefined) throw new Error(`${key} has no formula base`);
  return { baseCost, baseDurationSec };
}

/** Highest level among the instances of `key` (0 when none is built). Unique buildings: their level. */
export function levelOf(buildings: readonly BuildingRef[], key: BuildingKey): number {
  let level = 0;
  for (const b of buildings) if (b.key === key && b.level > level) level = b.level;
  return level;
}

/**
 * Resources needed to raise ONE instance TO `level` (level 1 = constructing it).
 * Production buildings read PRODUCTION_TABLES (same for every instance); the others use
 * baseCost × costGrowth^(level−1) rounded to costRounding, plus the Geothermal rule.
 */
export function upgradeCost(key: BuildingKey, level: number): ResourceAmounts {
  assertLevel(level);
  const cacheKey = `${key}:${level}`;
  let cost = costCache.get(cacheKey);
  if (!cost) costCache.set(cacheKey, (cost = computeUpgradeCost(key, level)));
  return { ...cost };
}
/** The config is constant, and suggestions ask for the same costs over and over (Phase 11F). */
const costCache = new Map<string, ResourceAmounts>();

function computeUpgradeCost(key: BuildingKey, level: number): ResourceAmounts {
  if (isProductionBuilding(key)) return { ...(PRODUCTION_TABLES[key][level - 1] as { cost: ResourceAmounts }).cost };
  const factor = ECONOMY.costGrowth ** (level - 1);
  const base = formulaBase(key).baseCost;
  const result = {} as ResourceAmounts;
  for (const resource of RESOURCE_KEYS) result[resource] = roundTo(base[resource] * factor, ECONOMY.costRounding);

  const rule = ECONOMY.geothermalRequirement;
  if (level >= rule.fromLevel) {
    result.geothermal += roundTo(result.obsidian * rule.shareOfObsidianCost, ECONOMY.costRounding);
  }
  // Phase 11B-1b: higher levels cost more (production tables carry the same curve already).
  return curvedCost(result, level);
}

/** Game seconds of raising one instance TO `level`, before faction bonus. */
function upgradeSeconds(key: BuildingKey, level: number): number {
  if (isProductionBuilding(key)) return (PRODUCTION_TABLES[key][level - 1] as { durationSec: number }).durationSec;
  // Phase 11B-1b: duration curve (production tables carry it already).
  return formulaBase(key).baseDurationSec * ECONOMY.durationGrowth ** (level - 1) * buildCurveMultiplier(BUILD_CURVES.duration, level);
}

/**
 * Real-time duration (ms) of raising one instance TO `level`.
 * Faction bonus applies first, the result is rounded to whole seconds, then TIME_SCALE.
 */
export function upgradeDurationMs(
  key: BuildingKey,
  level: number,
  bonuses: Pick<FactionBonuses, 'buildingUpgradeTimeMultiplier'> | null,
  timeScale: number,
  /** Phase 11C: idle builders (idleBuildDurationMultiplier), locked when the build starts. */
  speedMultiplier = 1,
): number {
  assertLevel(level);
  // DESIGN-TODO: rounded to whole seconds before TIME_SCALE.
  const withBonus = Math.round(upgradeSeconds(key, level) * (bonuses?.buildingUpgradeTimeMultiplier ?? 1) * speedMultiplier);
  return scaleDuration(withBonus * 1000, timeScale);
}

/** Hourly output of ONE instance at `level` (0 for level 0, null for non-producing buildings). */
export function productionPerHour(
  key: BuildingKey,
  level: number,
  bonuses: Pick<FactionBonuses, 'foodProductionMultiplier'> | null,
): { resource: ResourceKey; perHour: number } | null {
  const production = BUILDINGS[key].production;
  if (!production || !isProductionBuilding(key)) return null;
  if (level <= 0) return { resource: production.resource, perHour: 0 };
  const perHour = (PRODUCTION_TABLES[key][level - 1] as { perHour: number }).perHour;
  const bonus = production.resource === 'food' ? (bonuses?.foodProductionMultiplier ?? 1) : 1;
  return { resource: production.resource, perHour: perHour * bonus };
}

/** Storage cap per resource for a warehouse level (0 when there is no warehouse). */
export function warehouseCapacity(level: number): number {
  if (level <= 0) return 0;
  const { baseCapacity, capacityGrowth } = ECONOMY.warehouse;
  return Math.round(baseCapacity * capacityGrowth ** (level - 1));
}

/**
 * Smallest Warehouse level whose capacity holds the largest single resource of `cost` (Phase 11B-1b:
 * level 6+ costs can outgrow a small Warehouse). 0 when nothing is needed, null above level 10.
 */
export function warehouseLevelFor(cost: ResourceAmounts): number | null {
  const largest = Math.max(...RESOURCE_KEYS.map((r) => cost[r]));
  if (largest <= 0) return 0;
  for (let level = 1; level <= ECONOMY.maxBuildingLevel; level++) if (warehouseCapacity(level) >= largest) return level;
  return null;
}

/** Amount per resource that cannot be plundered. */
export function protectedAmount(level: number): number {
  return Math.floor(warehouseCapacity(level) * ECONOMY.warehouse.protectedShare);
}

export interface CityEconomy {
  productionPerHour: ResourceAmounts;
  /** Cap per resource. */
  capacity: number;
  /** Protected amount per resource. */
  protectedAmount: number;
}

/**
 * Production, capacity and protected amount of a city: the sum over every building instance.
 * `productionMultiplier` is the territory bonus of the player's alliance (Sumbawa Timur +5%),
 * applied to every resource. `legacy` uses the frozen v1.0 formulas (one building per type) —
 * only for cities that have not been moved onto the plot layout yet (see the server's
 * syncCityLayout).
 */
export function cityEconomy(
  buildings: readonly BuildingRef[],
  bonuses: FactionBonuses | null,
  productionMultiplier = 1,
  legacy = false,
): CityEconomy {
  const rates: ResourceAmounts = { food: 0, obsidian: 0, sulfur: 0, geothermal: 0 };
  for (const building of buildings) {
    const resource = BUILDINGS[building.key].production?.resource;
    if (!resource || !isProductionBuilding(building.key)) continue;
    const perHour = legacy
      ? legacyProductionPerHour(building.key, building.level, bonuses)
      : (productionPerHour(building.key, building.level, bonuses)?.perHour ?? 0);
    // Workers count only for v1.1 cities (legacy cities have no Lodge yet).
    rates[resource] += perHour * productionMultiplier * (legacy ? 1 : workersMultiplier(building));
  }
  const warehouse = levelOf(buildings, 'warehouse');
  return {
    productionPerHour: rates,
    capacity: warehouseCapacity(warehouse),
    protectedAmount: protectedAmount(warehouse),
  };
}
