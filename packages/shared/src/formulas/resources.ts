import { ECONOMY } from '../config/economy';
import { RESOURCE_KEYS, type ResourceAmounts } from '../config/resources';

const MS_PER_HOUR = 3_600_000;

/**
 * Lazy production. Game time = real elapsed time × TIME_SCALE.
 * Production stops at `capacity`; an amount already above capacity is kept, not cut.
 * Amounts are exact (fractional); display and spending use whole units.
 */
export function accrueResources(
  amounts: ResourceAmounts,
  perHour: ResourceAmounts,
  capacity: number,
  elapsedRealMs: number,
  timeScale: number,
): ResourceAmounts {
  const gameHours = (Math.max(0, elapsedRealMs) * timeScale) / MS_PER_HOUR;
  const result = {} as ResourceAmounts;
  for (const resource of RESOURCE_KEYS) {
    const current = amounts[resource];
    result[resource] = current >= capacity ? current : Math.min(capacity, current + perHour[resource] * gameHours);
  }
  return result;
}

/** Whole units the player can see and spend. */
export function wholeAmounts(amounts: ResourceAmounts): ResourceAmounts {
  const result = {} as ResourceAmounts;
  for (const resource of RESOURCE_KEYS) result[resource] = Math.floor(amounts[resource]);
  return result;
}

/** Per-resource shortfall (0 where affordable). */
export function missingResources(amounts: ResourceAmounts, cost: ResourceAmounts): ResourceAmounts {
  const result = {} as ResourceAmounts;
  for (const resource of RESOURCE_KEYS) result[resource] = Math.max(0, cost[resource] - Math.floor(amounts[resource]));
  return result;
}

export function canAfford(amounts: ResourceAmounts, cost: ResourceAmounts): boolean {
  return RESOURCE_KEYS.every((resource) => Math.floor(amounts[resource]) >= cost[resource]);
}

export function subtractResources(amounts: ResourceAmounts, cost: ResourceAmounts): ResourceAmounts {
  const result = {} as ResourceAmounts;
  for (const resource of RESOURCE_KEYS) result[resource] = amounts[resource] - cost[resource];
  return result;
}

export function addResources(amounts: ResourceAmounts, extra: ResourceAmounts): ResourceAmounts {
  const result = {} as ResourceAmounts;
  for (const resource of RESOURCE_KEYS) result[resource] = amounts[resource] + extra[resource];
  return result;
}

/** What a cancelled upgrade gives back (rounded down). */
export function cancelRefund(paid: ResourceAmounts): ResourceAmounts {
  const result = {} as ResourceAmounts;
  for (const resource of RESOURCE_KEYS) result[resource] = Math.floor(paid[resource] * ECONOMY.cancelRefundShare);
  return result;
}
