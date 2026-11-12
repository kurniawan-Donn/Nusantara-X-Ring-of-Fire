import type { ProductionBuildingKey } from '../config/buildings';
import { LEGACY_V1_PRODUCTION } from '../config/economy';
import type { FactionBonuses } from '../config/factions';
import { RESOURCE_KEYS, type ResourceAmounts } from '../config/resources';

/**
 * v1.0 formulas of the production buildings (one building per type), frozen in
 * LEGACY_V1_PRODUCTION. Reference for the v1.1 tables and for migrating v1.0 cities.
 */

const roundTo = (value: number, step: number) => Math.round(value / step) * step;

/** v1.0 cost of raising the single building TO `level`. */
export function legacyUpgradeCost(key: ProductionBuildingKey, level: number): ResourceAmounts {
  const config = LEGACY_V1_PRODUCTION;
  const factor = config.costGrowth ** (level - 1);
  const base = config.buildings[key].baseCost;
  const result = {} as ResourceAmounts;
  for (const resource of RESOURCE_KEYS) result[resource] = roundTo(base[resource] * factor, config.costRounding);
  const rule = config.geothermalRequirement;
  if (level >= rule.fromLevel) result.geothermal += roundTo(result.obsidian * rule.shareOfObsidianCost, config.costRounding);
  return result;
}

/** v1.0 build time TO `level` in whole game seconds (no faction bonus). */
export function legacyUpgradeSeconds(key: ProductionBuildingKey, level: number): number {
  return Math.round(LEGACY_V1_PRODUCTION.buildings[key].baseDurationSec * LEGACY_V1_PRODUCTION.durationGrowth ** (level - 1));
}

/** v1.0 hourly output of the single building at `level` (Ember Clan food bonus applied). */
export function legacyProductionPerHour(
  key: ProductionBuildingKey,
  level: number,
  bonuses: Pick<FactionBonuses, 'foodProductionMultiplier'> | null,
): number {
  if (level <= 0) return 0;
  const config = LEGACY_V1_PRODUCTION.buildings[key];
  const perHour = config.basePerHour * LEGACY_V1_PRODUCTION.productionGrowth ** (level - 1);
  return key === 'ash_farm' ? perHour * (bonuses?.foodProductionMultiplier ?? 1) : perHour;
}
