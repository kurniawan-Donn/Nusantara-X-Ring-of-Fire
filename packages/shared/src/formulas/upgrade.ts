import { BUILDINGS, type BuildingKey, type BuildingLevels } from '../config/buildings';
import { ECONOMY } from '../config/economy';
import type { ResourceAmounts } from '../config/resources';
import { upgradeCost } from './buildings';
import { canAfford, missingResources } from './resources';

export const UPGRADE_BLOCK_REASONS = [
  'max_level',
  'locked',
  'exceeds_hq',
  'queue_busy',
  'insufficient_resources',
] as const;
export type UpgradeBlockReason = (typeof UPGRADE_BLOCK_REASONS)[number];

export interface UpgradeCheckInput {
  levels: BuildingLevels;
  /** True while the single build queue is occupied. */
  queueBusy: boolean;
  amounts: ResourceAmounts;
}

export type UpgradeCheck =
  | { ok: true; targetLevel: number; cost: ResourceAmounts }
  | {
      ok: false;
      reason: UpgradeBlockReason;
      targetLevel: number;
      /** Present unless the building is at max level. */
      cost?: ResourceAmounts;
      /** HQ level needed (locked / exceeds_hq). */
      requiredHqLevel?: number;
      /** Shortfall (insufficient_resources). */
      missing?: ResourceAmounts;
    };

/**
 * Whether `key` can be raised one level right now. Server-authoritative; the client
 * calls the same function only to explain why a button is disabled.
 */
export function checkUpgrade(input: UpgradeCheckInput, key: BuildingKey): UpgradeCheck {
  const current = input.levels[key];
  const targetLevel = current + 1;
  if (targetLevel > ECONOMY.maxBuildingLevel) return { ok: false, reason: 'max_level', targetLevel };

  const cost = upgradeCost(key, targetLevel);
  const hqLevel = input.levels.hq;
  const { requiredHqLevel } = BUILDINGS[key];

  if (hqLevel < requiredHqLevel) return { ok: false, reason: 'locked', targetLevel, cost, requiredHqLevel };
  if (key !== 'hq' && targetLevel > hqLevel) {
    return { ok: false, reason: 'exceeds_hq', targetLevel, cost, requiredHqLevel: targetLevel };
  }
  if (input.queueBusy) return { ok: false, reason: 'queue_busy', targetLevel, cost };
  if (!canAfford(input.amounts, cost)) {
    return { ok: false, reason: 'insufficient_resources', targetLevel, cost, missing: missingResources(input.amounts, cost) };
  }
  return { ok: true, targetLevel, cost };
}
