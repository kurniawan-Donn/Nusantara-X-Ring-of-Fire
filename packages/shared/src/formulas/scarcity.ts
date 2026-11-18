import { ECONOMY } from '../config/economy';
import type { ResourceAmounts, ResourceKey } from '../config/resources';
import { RESOURCE_KEYS } from '../config/resources';
import { type AutoAssignPriority, type ResolvedAutoPriority } from '../config/survivors';
import { cityEconomy, levelOf, upgradeCost, type BuildingRef } from './buildings';
import { planAutoAssign, type WorkInstance } from './survivors';

/**
 * "Scarcest resource for a goal" (Phase 11C-2), pure. One source of truth for the default priority of
 * "Atur otomatis" (survivors work where the next HQ upgrade waits longest), the bots, the balance
 * simulation, and the upgrade recommendations of 11C-UI (`scarce_resource`).
 */

export interface Scarcity {
  resource: ResourceKey;
  /** Missing amount of that resource. */
  shortfall: number;
  /** Game hours until it is produced at `perHour` (Infinity without production). */
  waitHours: number;
}

/**
 * The resource with the longest wait (shortfall ÷ production per game hour) for `goal`, or null when
 * nothing is missing. Ties keep RESOURCE_KEYS order (Food first).
 */
export function scarcestResource(goal: ResourceAmounts, amounts: ResourceAmounts, perHour: ResourceAmounts): Scarcity | null {
  let best: Scarcity | null = null;
  for (const resource of RESOURCE_KEYS) {
    const shortfall = Math.max(0, goal[resource] - amounts[resource]);
    if (shortfall <= 0) continue;
    const waitHours = perHour[resource] > 0 ? shortfall / perHour[resource] : Infinity;
    if (!best || waitHours > best.waitHours) best = { resource, shortfall, waitHours };
  }
  return best;
}

/** Cost of the next HQ level (null at the maximum level). */
export function nextHqGoal(buildings: readonly BuildingRef[]): { hqLevel: number; cost: ResourceAmounts } | null {
  const hq = levelOf(buildings, 'hq');
  if (hq >= ECONOMY.maxBuildingLevel) return null;
  return { hqLevel: hq + 1, cost: upgradeCost('hq', hq + 1) };
}

/** Scarcest resource for the next HQ level, with that level (null at max HQ or when nothing is missing). */
export function scarcestForNextHq(buildings: readonly BuildingRef[], amounts: ResourceAmounts, perHour: ResourceAmounts): (Scarcity & { hqLevel: number }) | null {
  const goal = nextHqGoal(buildings);
  if (!goal) return null;
  const s = scarcestResource(goal.cost, amounts, perHour);
  return s ? { ...s, hqLevel: goal.hqLevel } : null;
}

/**
 * The concrete priority planAutoAssign works with: 'scarcest' becomes the scarcest resource for the
 * goal, or 'balanced' when nothing is missing (or there is no goal, e.g. HQ 10).
 */
export function resolveAutoPriority(priority: AutoAssignPriority, goal: ResourceAmounts | null, amounts: ResourceAmounts, perHour: ResourceAmounts): ResolvedAutoPriority {
  if (priority !== 'scarcest') return priority;
  return (goal && scarcestResource(goal, amounts, perHour)?.resource) || 'balanced';
}

/**
 * The full "Atur otomatis" plan of a city (server, "Atur ulang otomatis", and the Lodge panel hint):
 * weights from the production WITHOUT workers (the plan never depends on the old assignment), the
 * next HQ cost as the goal of 'scarcest'. Returns the resolved priority with the plan.
 */
export function autoAssignPlan(
  instances: readonly WorkInstance[],
  survivors: number,
  priority: AutoAssignPriority,
  reserveIdle: number,
  amounts: ResourceAmounts,
): { priority: ResolvedAutoPriority; plan: Map<string, number> } {
  const base = cityEconomy(instances.map((b) => ({ key: b.key, level: b.level, workers: 0 })), null).productionPerHour;
  const resolved = resolveAutoPriority(priority, nextHqGoal(instances)?.cost ?? null, amounts, base);
  return { priority: resolved, plan: planAutoAssign(instances, survivors, resolved, reserveIdle, base) };
}
