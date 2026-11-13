import { PRODUCTION_BUILDING_KEYS, BUILDINGS, type ProductionBuildingKey } from '../config/buildings';
import { openPlotCount } from '../config/cityLayout';
import { BUILD_CURVES, ECONOMY, LEGACY_V1_PRODUCTION } from '../config/economy';
import { buildCurveMultiplier, curvedCost } from './buildings';
import { PRODUCTION_TABLES, type ProductionLevel } from '../config/productionTables';
import { RESOURCE_KEYS, type ResourceAmounts, type ResourceKey } from '../config/resources';
import { legacyProductionPerHour, legacyUpgradeCost, legacyUpgradeSeconds } from './legacy';

/**
 * Phase 11B-1b: the v1.0 reference of the standard path gets the same build curves per level as the
 * v1.1 tables (cost curve on levels 6+, duration curve × productionDurationFactor everywhere), so the
 * 11A-1 investment band still compares like with like. Uncurved v1.0 numbers: `curved = false`.
 */
function referenceCost(key: ProductionBuildingKey, level: number, curved: boolean): ResourceAmounts {
  const cost = legacyUpgradeCost(key, level);
  return curved ? curvedCost(cost, level) : cost;
}

function referenceSeconds(key: ProductionBuildingKey, level: number, curved: boolean): number {
  const seconds = legacyUpgradeSeconds(key, level);
  return curved ? seconds * buildCurveMultiplier(BUILD_CURVES.duration, level) * BUILD_CURVES.productionDurationFactor : seconds;
}

/**
 * Phase 11A-1 balancing conditions of the production tables (GDD §5 "Bangunan produksi ganda").
 * "Standard path" at HQ L: every open production plot built up to level L. Compared with v1.0
 * (one building per type at level L), counting every level from 1 (also the free starting ones).
 */
export const TABLE_CONDITIONS = {
  production: [0.9, 1.1],
  /** Investment band of HQ 1–5 (cumulative cost and build time vs the v1.0 reference). */
  investment: [0.9, 1.25],
  /**
   * Phase 11B-1b: from HQ 6 the 11A-1 band is released; the tables only have to follow the curved
   * v1.0 reference (same cost / duration curve per level) within this looser band, plus stay monotone.
   */
  curvedInvestment: [0.75, 1.25],
  /** Payback (cost ÷ hourly output) of one level this far from v1.0 is flagged in the report. */
  paybackFlag: [0.75, 1.25],
} as const;

type Tables = Readonly<Record<ProductionBuildingKey, readonly ProductionLevel[]>>;

const zero = (): ResourceAmounts => ({ food: 0, obsidian: 0, sulfur: 0, geothermal: 0 });
const resourceOf = (key: ProductionBuildingKey): ResourceKey => BUILDINGS[key].production?.resource as ResourceKey;
const opensAtV1 = (key: ProductionBuildingKey, hq: number) => hq >= LEGACY_V1_PRODUCTION.buildings[key].requiredHqLevel;

export interface PathTotals {
  production: ResourceAmounts;
  /** Cumulative cost per resource of all production buildings. */
  cost: ResourceAmounts;
  /** Cumulative build time of all production buildings (game seconds, no bonus). */
  seconds: number;
}

export interface StandardPathRow {
  hq: number;
  v10: PathTotals;
  v11: PathTotals;
  /** Same totals per building type. */
  byBuilding: Record<ProductionBuildingKey, { instances: number; v10: PathTotals; v11: PathTotals }>;
}

/** v1.0 and v1.1 totals of the standard path for HQ 1..10. */
export function standardPath(tables: Tables = PRODUCTION_TABLES, curved = true): StandardPathRow[] {
  const rows: StandardPathRow[] = [];
  for (let hq = 1; hq <= ECONOMY.maxBuildingLevel; hq++) {
    const row: StandardPathRow = {
      hq,
      v10: { production: zero(), cost: zero(), seconds: 0 },
      v11: { production: zero(), cost: zero(), seconds: 0 },
      byBuilding: {} as StandardPathRow['byBuilding'],
    };
    for (const key of PRODUCTION_BUILDING_KEYS) {
      const resource = resourceOf(key);
      const n = openPlotCount(key, hq);
      const v10: PathTotals = { production: zero(), cost: zero(), seconds: 0 };
      const v11: PathTotals = { production: zero(), cost: zero(), seconds: 0 };
      if (opensAtV1(key, hq)) {
        v10.production[resource] = legacyProductionPerHour(key, hq, null);
        for (let l = 1; l <= hq; l++) {
          const c = referenceCost(key, l, curved);
          for (const r of RESOURCE_KEYS) v10.cost[r] += c[r];
          v10.seconds += referenceSeconds(key, l, curved);
        }
      }
      if (n > 0) {
        v11.production[resource] = n * (tables[key][hq - 1] as ProductionLevel).perHour;
        for (let l = 1; l <= hq; l++) {
          const level = tables[key][l - 1] as ProductionLevel;
          for (const r of RESOURCE_KEYS) v11.cost[r] += n * level.cost[r];
          v11.seconds += n * level.durationSec;
        }
      }
      row.byBuilding[key] = { instances: n, v10, v11 };
      for (const r of RESOURCE_KEYS) {
        row.v10.production[r] += v10.production[r];
        row.v11.production[r] += v11.production[r];
        row.v10.cost[r] += v10.cost[r];
        row.v11.cost[r] += v11.cost[r];
      }
      row.v10.seconds += v10.seconds;
      row.v11.seconds += v11.seconds;
    }
    rows.push(row);
  }
  return rows;
}

/** v1.1 ÷ v1.0, or null when both are 0 (NaN marks v1.1 > 0 with nothing in v1.0). */
export function ratio(v11: number, v10: number): number | null {
  if (v10 === 0) return v11 === 0 ? null : Number.NaN;
  return v11 / v10;
}

const within = (value: number | null, [lo, hi]: readonly [number, number]) => value === null || (value >= lo - 1e-9 && value <= hi + 1e-9);

function strictlyIncreasing(values: number[]): boolean {
  return values.every((v, i) => i === 0 || v > (values[i - 1] as number));
}

/** Every broken condition of the tables (empty = all satisfied). */
export function checkProductionTables(tables: Tables = PRODUCTION_TABLES): string[] {
  const errors: string[] = [];
  for (const key of PRODUCTION_BUILDING_KEYS) {
    const rows = tables[key];
    if (rows.length !== ECONOMY.maxBuildingLevel) {
      errors.push(`${key}: ${rows.length} levels`);
      continue;
    }
    if (!strictlyIncreasing(rows.map((r) => r.perHour))) errors.push(`${key}: production not increasing`);
    if (!strictlyIncreasing(rows.map((r) => r.durationSec))) errors.push(`${key}: duration not increasing`);
    if (!strictlyIncreasing(rows.map((r) => RESOURCE_KEYS.reduce((s, res) => s + r.cost[res], 0)))) errors.push(`${key}: total cost not increasing`);
    for (const resource of RESOURCE_KEYS) {
      const values = rows.map((r) => r.cost[resource]);
      const firstPaid = values.findIndex((v) => v > 0);
      if (firstPaid >= 0 && !strictlyIncreasing(values.slice(firstPaid))) errors.push(`${key}: ${resource} cost not increasing`);
    }
  }
  for (const row of standardPath(tables)) {
    const band = row.hq <= BUILD_CURVES.cost.keepUpTo ? TABLE_CONDITIONS.investment : TABLE_CONDITIONS.curvedInvestment;
    for (const r of RESOURCE_KEYS) {
      const p = ratio(row.v11.production[r], row.v10.production[r]);
      if (Number.isNaN(p) || !within(p, TABLE_CONDITIONS.production)) errors.push(`HQ ${row.hq}: ${r} production ×${p?.toFixed(3)}`);
      const c = ratio(row.v11.cost[r], row.v10.cost[r]);
      if (Number.isNaN(c) || !within(c, band)) errors.push(`HQ ${row.hq}: ${r} investment ×${c?.toFixed(3)}`);
    }
    const t = ratio(row.v11.seconds, row.v10.seconds);
    if (Number.isNaN(t) || !within(t, band)) errors.push(`HQ ${row.hq}: build time ×${t?.toFixed(3)}`);
  }
  return errors;
}

export interface PaybackRow {
  key: ProductionBuildingKey;
  level: number;
  /** Game hours for one level's cost (all resources) to be produced by that level's output. */
  v10Hours: number;
  v11Hours: number;
  ratio: number;
  flagged: boolean;
}

/** Payback per instance and level, v1.1 vs v1.0 (report only). */
export function paybackTable(tables: Tables = PRODUCTION_TABLES): PaybackRow[] {
  const out: PaybackRow[] = [];
  for (const key of PRODUCTION_BUILDING_KEYS) {
    for (let level = 1; level <= ECONOMY.maxBuildingLevel; level++) {
      const row = tables[key][level - 1] as ProductionLevel;
      const v11Hours = RESOURCE_KEYS.reduce((s, r) => s + row.cost[r], 0) / row.perHour;
      const legacyCost = legacyUpgradeCost(key, level);
      const v10Hours = RESOURCE_KEYS.reduce((s, r) => s + legacyCost[r], 0) / legacyProductionPerHour(key, level, null);
      const r = v11Hours / v10Hours;
      out.push({ key, level, v10Hours, v11Hours, ratio: r, flagged: r < TABLE_CONDITIONS.paybackFlag[0] || r > TABLE_CONDITIONS.paybackFlag[1] });
    }
  }
  return out;
}
