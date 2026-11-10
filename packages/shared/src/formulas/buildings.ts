import { BUILDING_KEYS, BUILDINGS, type BuildingKey, type BuildingLevels } from '../config/buildings';
import { ECONOMY } from '../config/economy';
import type { FactionBonuses } from '../config/factions';
import { RESOURCE_KEYS, type ResourceAmounts, type ResourceKey } from '../config/resources';
import { scaleDuration } from './time';

function roundTo(value: number, step: number): number {
  return Math.round(value / step) * step;
}

function assertLevel(level: number): void {
  if (!Number.isInteger(level) || level < 1 || level > ECONOMY.maxBuildingLevel) {
    throw new RangeError(`level must be an integer 1..${ECONOMY.maxBuildingLevel}, got ${level}`);
  }
}

/** Resources needed to raise a building TO `level` (level 1 = constructing it). */
export function upgradeCost(key: BuildingKey, level: number): ResourceAmounts {
  assertLevel(level);
  const factor = ECONOMY.costGrowth ** (level - 1);
  const base = BUILDINGS[key].baseCost;
  const result = {} as ResourceAmounts;
  for (const resource of RESOURCE_KEYS) result[resource] = roundTo(base[resource] * factor, ECONOMY.costRounding);

  const rule = ECONOMY.geothermalRequirement;
  if (level >= rule.fromLevel) {
    result.geothermal += roundTo(result.obsidian * rule.shareOfObsidianCost, ECONOMY.costRounding);
  }
  return result;
}

/**
 * Real-time duration (ms) of raising a building TO `level`.
 * Faction bonus applies first, the result is rounded to whole seconds, then TIME_SCALE.
 */
export function upgradeDurationMs(
  key: BuildingKey,
  level: number,
  bonuses: Pick<FactionBonuses, 'buildingUpgradeTimeMultiplier'> | null,
  timeScale: number,
): number {
  assertLevel(level);
  const seconds = BUILDINGS[key].baseDurationSec * ECONOMY.durationGrowth ** (level - 1);
  // DESIGN-TODO: rounded to whole seconds before TIME_SCALE.
  const withBonus = Math.round(seconds * (bonuses?.buildingUpgradeTimeMultiplier ?? 1));
  return scaleDuration(withBonus * 1000, timeScale);
}

/** Hourly output of one building at `level` (0 for level 0 or non-producing buildings). */
export function productionPerHour(
  key: BuildingKey,
  level: number,
  bonuses: Pick<FactionBonuses, 'foodProductionMultiplier'> | null,
): { resource: ResourceKey; perHour: number } | null {
  const production = BUILDINGS[key].production;
  if (!production) return null;
  if (level <= 0) return { resource: production.resource, perHour: 0 };
  const perHour = production.basePerHour * ECONOMY.productionGrowth ** (level - 1);
  const bonus = production.resource === 'food' ? (bonuses?.foodProductionMultiplier ?? 1) : 1;
  return { resource: production.resource, perHour: perHour * bonus };
}

/** Storage cap per resource for a warehouse level (0 when there is no warehouse). */
export function warehouseCapacity(level: number): number {
  if (level <= 0) return 0;
  const { baseCapacity, capacityGrowth } = ECONOMY.warehouse;
  return Math.round(baseCapacity * capacityGrowth ** (level - 1));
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

/** Totals for a city from its building levels and faction. */
/**
 * Production, capacity and protected amount of a city. `productionMultiplier` is the territory
 * bonus of the player's alliance (Sumbawa Timur +5%), applied to every resource.
 */
export function cityEconomy(levels: BuildingLevels, bonuses: FactionBonuses | null, productionMultiplier = 1): CityEconomy {
  const rates: ResourceAmounts = { food: 0, obsidian: 0, sulfur: 0, geothermal: 0 };
  for (const key of BUILDING_KEYS) {
    const output = productionPerHour(key, levels[key], bonuses);
    if (output) rates[output.resource] += output.perHour * productionMultiplier;
  }
  return {
    productionPerHour: rates,
    capacity: warehouseCapacity(levels.warehouse),
    protectedAmount: protectedAmount(levels.warehouse),
  };
}
