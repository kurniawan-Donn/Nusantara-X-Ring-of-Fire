import type { ResourceAmounts } from '../config/resources';
import { TIER_RULES, UNITS } from '../config/units';
import { canAfford, missingResources } from './resources';
import { healingCost, mergeStacks, trainingBatchLimit, trainingCost, type UnitStack } from './units';

export const TRAINING_BLOCK_REASONS = [
  'barracks_required',
  'scout_tier',
  'tier_locked',
  'invalid_count',
  'batch_limit',
  'queue_busy',
  'insufficient_resources',
] as const;
export type TrainingBlockReason = (typeof TRAINING_BLOCK_REASONS)[number];

export interface TrainingCheckInput {
  barracksLevel: number;
  queueBusy: boolean;
  amounts: ResourceAmounts;
}

export type TrainingCheck =
  | { ok: true; cost: ResourceAmounts; batchLimit: number }
  | {
      ok: false;
      reason: TrainingBlockReason;
      batchLimit: number;
      requiredBarracksLevel?: number;
      cost?: ResourceAmounts;
      missing?: ResourceAmounts;
    };

/** Whether a batch can start right now (server decides; client explains). */
export function checkTraining(input: TrainingCheckInput, request: UnitStack): TrainingCheck {
  const batchLimit = trainingBatchLimit(input.barracksLevel);
  if (input.barracksLevel < 1) return { ok: false, reason: 'barracks_required', batchLimit, requiredBarracksLevel: 1 };
  if (request.tier > UNITS[request.unitType].maxTier) return { ok: false, reason: 'scout_tier', batchLimit };

  const requiredBarracksLevel = TIER_RULES[request.tier].barracksLevel;
  if (input.barracksLevel < requiredBarracksLevel) {
    return { ok: false, reason: 'tier_locked', batchLimit, requiredBarracksLevel };
  }
  if (!Number.isInteger(request.count) || request.count < 1) return { ok: false, reason: 'invalid_count', batchLimit };
  if (request.count > batchLimit) return { ok: false, reason: 'batch_limit', batchLimit };

  const cost = trainingCost(request.unitType, request.tier, request.count);
  if (input.queueBusy) return { ok: false, reason: 'queue_busy', batchLimit, cost };
  if (!canAfford(input.amounts, cost)) {
    return { ok: false, reason: 'insufficient_resources', batchLimit, cost, missing: missingResources(input.amounts, cost) };
  }
  return { ok: true, cost, batchLimit };
}

export const HEALING_BLOCK_REASONS = [
  'nothing_selected',
  'invalid_count',
  'exceeds_wounded',
  'queue_busy',
  'insufficient_resources',
] as const;
export type HealingBlockReason = (typeof HEALING_BLOCK_REASONS)[number];

export interface HealingCheckInput {
  /** Wounded waiting for treatment (not already in the healing queue). */
  wounded: readonly UnitStack[];
  queueBusy: boolean;
  amounts: ResourceAmounts;
}

export type HealingCheck =
  | { ok: true; stacks: UnitStack[]; cost: ResourceAmounts }
  | { ok: false; reason: HealingBlockReason; cost?: ResourceAmounts; missing?: ResourceAmounts };

/** Whether these wounded can start healing right now. Duplicate stacks are merged. */
export function checkHealing(input: HealingCheckInput, request: readonly UnitStack[]): HealingCheck {
  if (request.some((stack) => !Number.isInteger(stack.count) || stack.count < 0)) {
    return { ok: false, reason: 'invalid_count' };
  }
  const stacks = mergeStacks(request.filter((stack) => stack.count > 0));
  if (stacks.length === 0) return { ok: false, reason: 'nothing_selected' };

  for (const stack of stacks) {
    const available = input.wounded
      .filter((w) => w.unitType === stack.unitType && w.tier === stack.tier)
      .reduce((sum, w) => sum + w.count, 0);
    if (stack.count > available) return { ok: false, reason: 'exceeds_wounded' };
  }

  const cost = healingCost(stacks);
  if (input.queueBusy) return { ok: false, reason: 'queue_busy', cost };
  if (!canAfford(input.amounts, cost)) {
    return { ok: false, reason: 'insufficient_resources', cost, missing: missingResources(input.amounts, cost) };
  }
  return { ok: true, stacks, cost };
}
