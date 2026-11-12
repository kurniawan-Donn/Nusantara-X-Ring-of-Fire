import { BUILDING_KEYS, isProductionBuilding, PRODUCTION_BUILDING_KEYS, type BuildingKey, type ProductionBuildingKey } from '../config/buildings';
import { isPlotOpen, plotsOfType } from '../config/cityLayout';
import { CITY_MIGRATION } from '../config/economy';
import type { FactionBonuses } from '../config/factions';
import { RESOURCE_KEYS, type ResourceAmounts } from '../config/resources';
import { productionPerHour } from './buildings';
import { legacyProductionPerHour } from './legacy';

/**
 * Moving a v1.0 city (one building per type) onto the plot layout (Phase 11A-1, GDD §5).
 *
 * Per production type, with b = the old level and `old` = its v1.0 output:
 *   1. instance #1 keeps level b (and its running upgrade); every other plot open at the current
 *      HQ level is filled at level b as well;
 *   2. while the total is above maxRatio × old, the highest-numbered instance still above 0 loses
 *      one level (it reaches 0 = empty plot before the next one is touched; #1 is never lowered);
 *   3. if that does not land inside the band (a single level jumped over it, or even every open
 *      plot at level b stays below it), an exhaustive search over #1 = b and the other plots
 *      non-increasing picks, in this order:
 *        a. others in 0..b: the configuration inside the band with the highest levels from #2 on;
 *        b. others in 0..HQ level: the one inside the band with the smallest total;
 *        c. otherwise the largest total that is not above the band.
 * Production never ends above maxRatio × old. A shortfall below minRatio × old left after that is
 * paid once as resources (shortfall per hour × compensationHours).
 * Unique buildings (HQ, Warehouse, Barracks, Hospital) keep their level on their single plot.
 */

export interface MigratedPlot {
  plotId: string;
  key: BuildingKey;
  level: number;
}

export interface CityMigrationPlan {
  /** Built plots after the migration (level ≥ 1). */
  plots: MigratedPlot[];
  /** Hourly production (faction bonus included, territory bonus excluded). */
  before: ResourceAmounts;
  after: ResourceAmounts;
  /** Per resource, only where after < minRatio × before. */
  shortfallPerHour: ResourceAmounts;
  /** One-off resources paid for the shortfall (whole units, rounded up). */
  compensation: ResourceAmounts;
}

const zero = (): ResourceAmounts => ({ food: 0, obsidian: 0, sulfur: 0, geothermal: 0 });

function totalOf(key: ProductionBuildingKey, levels: number[], bonuses: FactionBonuses | null): number {
  return levels.reduce((sum, level) => sum + (productionPerHour(key, level, bonuses)?.perHour ?? 0), 0);
}

/** Every non-increasing sequence of `count` levels in [0, max] (count ≤ 4 → at most 1001 sequences). */
function* nonIncreasing(count: number, max: number): Generator<number[]> {
  if (count === 0) {
    yield [];
    return;
  }
  for (let first = max; first >= 0; first--) for (const rest of nonIncreasing(count - 1, first)) yield [first, ...rest];
}

/** Levels per open plot (index 0 = #1) for one production type. */
export function planProductionType(key: ProductionBuildingKey, oldLevel: number, hqLevel: number, bonuses: FactionBonuses | null): number[] {
  const open = plotsOfType(key).filter((p) => isPlotOpen(p, hqLevel)).length;
  if (oldLevel <= 0 || open === 0) return Array.from({ length: open }, () => 0);
  const old = legacyProductionPerHour(key, oldLevel, bonuses);
  const min = CITY_MIGRATION.minRatio * old;
  const max = CITY_MIGRATION.maxRatio * old;
  const total = (levels: number[]) => totalOf(key, levels, bonuses);

  const levels = Array.from({ length: open }, () => oldLevel);
  const inBand = (t: number) => t >= min && t <= max;

  /** Configurations inside the band (`prefer` decides between two), or null. */
  const searchBand = (extrasMax: number, prefer: (a: number[], b: number[]) => boolean): number[] | null => {
    let band: number[] | null = null;
    for (const extras of nonIncreasing(open - 1, extrasMax)) {
      const candidate = [oldLevel, ...extras];
      if (inBand(total(candidate)) && (!band || prefer(candidate, band))) band = candidate;
    }
    return band;
  };
  /** Largest total that is not above the band. */
  const bestBelow = (extrasMax: number): number[] => {
    let below: number[] = [oldLevel, ...Array.from({ length: open - 1 }, () => 0)];
    for (const extras of nonIncreasing(open - 1, extrasMax)) {
      const candidate = [oldLevel, ...extras];
      const t = total(candidate);
      if (t <= max && t > total(below)) below = candidate;
    }
    return below;
  };

  // 2. Lower from the highest index.
  while (total(levels) > max) {
    let j = levels.length - 1;
    while (j >= 1 && (levels[j] as number) === 0) j--;
    if (j < 1) break;
    levels[j] = (levels[j] as number) - 1;
  }
  if (inBand(total(levels))) return levels;
  // 3a. Candidates come from the highest levels down, so the first one inside the band keeps the most levels.
  // 3b. Then the other plots may go up to the HQ level (closest to the old output).
  // 3c. Else the largest total not above the band (the caller pays the shortfall).
  const extrasMax = Math.max(oldLevel, hqLevel);
  return searchBand(oldLevel, () => false) ?? searchBand(extrasMax, (a, b) => total(a) < total(b)) ?? bestBelow(extrasMax);
}

/** Full plan for a v1.0 city given its old level per building type. */
export function planCityMigration(
  oldLevels: Partial<Record<BuildingKey, number>>,
  bonuses: FactionBonuses | null,
): CityMigrationPlan {
  const hqLevel = oldLevels.hq ?? 1;
  const plots: MigratedPlot[] = [];
  const before = zero();
  const after = zero();
  for (const key of BUILDING_KEYS) {
    const oldLevel = oldLevels[key] ?? 0;
    if (!isProductionBuilding(key)) {
      const plot = plotsOfType(key)[0];
      if (plot && oldLevel > 0) plots.push({ plotId: plot.id, key, level: oldLevel });
    }
  }
  for (const key of PRODUCTION_BUILDING_KEYS) {
    const oldLevel = oldLevels[key] ?? 0;
    const resource = (productionPerHour(key, 1, null) as { resource: keyof ResourceAmounts }).resource;
    before[resource] += legacyProductionPerHour(key, oldLevel, bonuses);
    const levels = planProductionType(key, oldLevel, hqLevel, bonuses);
    const typePlots = plotsOfType(key);
    levels.forEach((level, i) => {
      if (level > 0) plots.push({ plotId: (typePlots[i] as { id: string }).id, key, level });
    });
    after[resource] += totalOf(key, levels, bonuses);
  }
  const shortfallPerHour = zero();
  const compensation = zero();
  for (const r of RESOURCE_KEYS) {
    if (after[r] < CITY_MIGRATION.minRatio * before[r]) {
      shortfallPerHour[r] = before[r] - after[r];
      compensation[r] = Math.ceil(shortfallPerHour[r] * CITY_MIGRATION.compensationHours);
    }
  }
  return { plots, before, after, shortfallPerHour, compensation };
}
