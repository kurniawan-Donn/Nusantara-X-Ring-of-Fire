import type { BuildingKey } from '../config/buildings';
import { BUILDING_KEYS } from '../config/buildings';
import { isPlotOpen, plotById, plotHqLevel } from '../config/cityLayout';
import { ECONOMY } from '../config/economy';
import type { ResourceAmounts } from '../config/resources';
import { levelOf, upgradeCost, warehouseLevelFor } from './buildings';
import { canAfford, missingResources } from './resources';

export const UPGRADE_BLOCK_REASONS = [
  'max_level',
  /** The plot opens at a higher HQ level. */
  'locked',
  'exceeds_hq',
  /** Phase 11B-2: every open build slot is busy. */
  'no_free_slot',
  /** Phase 11B-2: this instance is already in a build queue (the other slot). */
  'same_building',
  'insufficient_resources',
  /**
   * Phase 11B-1b: not affordable, and some resource of the cost is above what the current Warehouse
   * can store, so production alone can never pay it (see requiredWarehouseLevel).
   */
  'warehouse_too_small',
  /** Ruin, reserve, or a building of a later version. */
  'plot_unavailable',
  /** Something is already built (or being built) on the plot. */
  'plot_occupied',
  /** Unknown plot or building instance. */
  'not_found',
] as const;
export type UpgradeBlockReason = (typeof UPGRADE_BLOCK_REASONS)[number];

/** One building instance on a plot. */
export interface BuildingInstanceRef {
  id: string;
  plotId: string;
  key: BuildingKey;
  level: number;
}

export interface UpgradeCheckInput {
  /** Every building instance of the city (built or being built). */
  buildings: readonly BuildingInstanceRef[];
  /** Phase 11B-2: build slots that are open and empty (0, 1 or 2). */
  freeSlots: number;
  /** Instances currently in a build queue (any slot). */
  busyBuildingIds: readonly string[];
  amounts: ResourceAmounts;
}

export type UpgradeCheck =
  | { ok: true; key: BuildingKey; targetLevel: number; cost: ResourceAmounts }
  | {
      ok: false;
      reason: UpgradeBlockReason;
      targetLevel: number;
      /** Present unless the building is at max level or unknown. */
      cost?: ResourceAmounts;
      /** HQ level needed (locked / exceeds_hq). */
      requiredHqLevel?: number;
      /** Shortfall (insufficient_resources, warehouse_too_small). */
      missing?: ResourceAmounts;
      /** Warehouse level whose capacity holds the cost (warehouse_too_small). */
      requiredWarehouseLevel?: number;
    };

function hqLevelOf(buildings: readonly BuildingInstanceRef[]): number {
  return buildings.find((b) => b.key === 'hq')?.level ?? 0;
}

function affordable(input: UpgradeCheckInput, key: BuildingKey, targetLevel: number, cost: ResourceAmounts): UpgradeCheck {
  if (input.freeSlots <= 0) return { ok: false, reason: 'no_free_slot', targetLevel, cost };
  if (!canAfford(input.amounts, cost)) {
    const missing = missingResources(input.amounts, cost);
    // DESIGN-TODO: only when the cost cannot be paid yet. Stock above capacity (packs, K2) may still
    // pay a cost bigger than the Warehouse, so an affordable upgrade is never blocked by this rule.
    const required = warehouseLevelFor(cost);
    if (required !== null && required > levelOf(input.buildings, 'warehouse')) {
      return { ok: false, reason: 'warehouse_too_small', targetLevel, cost, missing, requiredWarehouseLevel: required };
    }
    return { ok: false, reason: 'insufficient_resources', targetLevel, cost, missing };
  }
  return { ok: true, key, targetLevel, cost };
}

/**
 * Whether a building can be constructed (level 0 → 1) on an empty plot right now.
 * Server-authoritative; the client calls the same function only to explain a disabled button.
 */
export function checkBuild(input: UpgradeCheckInput, plotId: string): UpgradeCheck {
  const plot = plotById(plotId);
  if (!plot) return { ok: false, reason: 'not_found', targetLevel: 1 };
  const type = plot.buildingType;
  const required = plotHqLevel(plot);
  if (type === null || required === null || !(BUILDING_KEYS as readonly string[]).includes(type)) {
    return { ok: false, reason: 'plot_unavailable', targetLevel: 1 };
  }
  const key = type as BuildingKey;
  const cost = upgradeCost(key, 1);
  if (input.buildings.some((b) => b.plotId === plotId)) return { ok: false, reason: 'plot_occupied', targetLevel: 1, cost };
  if (!isPlotOpen(plot, hqLevelOf(input.buildings))) return { ok: false, reason: 'locked', targetLevel: 1, cost, requiredHqLevel: required };
  return affordable(input, key, 1, cost);
}

/** Whether a built instance can be raised one level right now (level ≤ current HQ, free slot, not already queued, cost). */
export function checkUpgrade(input: UpgradeCheckInput, buildingId: string): UpgradeCheck {
  const building = input.buildings.find((b) => b.id === buildingId);
  if (!building) return { ok: false, reason: 'not_found', targetLevel: 1 };
  const targetLevel = building.level + 1;
  if (targetLevel > ECONOMY.maxBuildingLevel) return { ok: false, reason: 'max_level', targetLevel };
  const cost = upgradeCost(building.key, targetLevel);
  // A plot being constructed (level 0) is upgraded through its queue only.
  if (building.level === 0) return { ok: false, reason: 'plot_occupied', targetLevel, cost };
  if (input.busyBuildingIds.includes(building.id)) return { ok: false, reason: 'same_building', targetLevel, cost };
  // The cap is the CURRENT HQ level: an HQ under construction in the other slot does not count yet.
  if (building.key !== 'hq' && targetLevel > hqLevelOf(input.buildings)) {
    return { ok: false, reason: 'exceeds_hq', targetLevel, cost, requiredHqLevel: targetLevel };
  }
  return affordable(input, building.key, targetLevel, cost);
}
