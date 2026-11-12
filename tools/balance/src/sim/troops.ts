import {
  isTierAllowed,
  openPlotCount,
  productionPerHour,
  RESOURCE_KEYS,
  TIERS,
  trainingBatchLimit,
  trainingCost,
  trainingDurationMs,
  TIER_RULES,
  unitPower,
  UNITS,
  UNIT_TYPES,
  type ResourceAmounts,
  type Tier,
  type UnitType,
} from '@nusantarax/shared';

/** Section b — training 100 units of each type and tier, against city production. */
export interface TrainingRow {
  unitType: UnitType;
  tier: Tier;
  combat: boolean;
  cost: ResourceAmounts;
  totalCost: number;
  /** Training time of 100 units (game ms). */
  trainMs: number;
  /** Barracks level needed for the tier, and batches of 100 at that level. */
  barracksLevel: number;
  batches: number;
  /** Power of 100 units. */
  power: number;
  powerPer1000Resources: number;
  powerPerTrainMinute: number;
}

export const TRAIN_COUNT = 100;

export function trainingRows(count = TRAIN_COUNT): TrainingRow[] {
  const rows: TrainingRow[] = [];
  for (const unitType of UNIT_TYPES) {
    for (const tier of TIERS) {
      if (!isTierAllowed(unitType, tier)) continue;
      const cost = trainingCost(unitType, tier, count);
      const totalCost = RESOURCE_KEYS.reduce((s, r) => s + cost[r], 0);
      const trainMs = trainingDurationMs(unitType, tier, count, 1);
      const barracksLevel = TIER_RULES[tier].barracksLevel;
      const power = unitPower(unitType, tier) * count;
      rows.push({
        unitType,
        tier,
        combat: UNITS[unitType].combat,
        cost,
        totalCost,
        trainMs,
        barracksLevel,
        batches: Math.ceil(count / trainingBatchLimit(barracksLevel)),
        power,
        powerPer1000Resources: totalCost > 0 ? (power / totalCost) * 1000 : 0,
        powerPerTrainMinute: trainMs > 0 ? power / (trainMs / 60_000) : 0,
      });
    }
  }
  return rows;
}

/**
 * City production per game hour on the standard path at HQ `level`: every production plot open at
 * that HQ level built up to `level` (Phase 11A-1; no faction bonus).
 */
export function productionAtLevel(level: number): ResourceAmounts {
  const rates: ResourceAmounts = { food: 0, obsidian: 0, sulfur: 0, geothermal: 0 };
  for (const key of ['ash_farm', 'obsidian_mine', 'sulfur_refinery', 'geothermal_well'] as const) {
    const out = productionPerHour(key, level, null);
    if (out) rates[out.resource] += out.perHour * openPlotCount(key, level);
  }
  return rates;
}

/** Hours of production (all producing buildings at `level`) needed to pay `cost`: the slowest resource decides. */
export function hoursOfProduction(cost: ResourceAmounts, level: number): number {
  const rates = productionAtLevel(level);
  let worst = 0;
  for (const r of RESOURCE_KEYS) {
    if (cost[r] <= 0) continue;
    worst = Math.max(worst, rates[r] > 0 ? cost[r] / rates[r] : Infinity);
  }
  return worst;
}
