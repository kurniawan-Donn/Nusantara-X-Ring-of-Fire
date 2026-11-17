import { MILITARY } from '../config/military';
import { RESOURCE_KEYS, type ResourceAmounts } from '../config/resources';
import { ADVANTAGE, TIER_RULES, UNITS, type Tier, type UnitType } from '../config/units';
import { scaleDuration } from './time';

/** A number of units of one type and tier. */
export interface UnitStack {
  unitType: UnitType;
  tier: Tier;
  count: number;
}

export interface UnitStats {
  attack: number;
  defense: number;
  hp: number;
  speed: number;
  carry: number;
}

function assertTier(unitType: UnitType, tier: Tier): void {
  if (!(tier in TIER_RULES) || tier > UNITS[unitType].maxTier) {
    throw new RangeError(`${unitType} cannot be tier ${tier}`);
  }
}

export function isTierAllowed(unitType: UnitType, tier: Tier): boolean {
  return tier <= UNITS[unitType].maxTier;
}

/** Stats of one unit at a tier: attack/defense/hp/carry scale, speed does not. */
export function unitStats(unitType: UnitType, tier: Tier): UnitStats {
  assertTier(unitType, tier);
  const unit = UNITS[unitType];
  const m = TIER_RULES[tier].statMultiplier;
  return { attack: unit.attack * m, defense: unit.defense * m, hp: unit.hp * m, speed: unit.speed, carry: unit.carry * m };
}

/** Cost of ONE unit: T1 cost × tier multiplier (rounded) + tier Geothermal. */
export function trainingCostPerUnit(unitType: UnitType, tier: Tier): ResourceAmounts {
  assertTier(unitType, tier);
  const base = UNITS[unitType].cost;
  const rule = TIER_RULES[tier];
  const result = {} as ResourceAmounts;
  for (const resource of RESOURCE_KEYS) result[resource] = Math.round(base[resource] * rule.costMultiplier);
  result.geothermal += rule.geothermalPerUnit;
  return result;
}

export function trainingCost(unitType: UnitType, tier: Tier, count: number): ResourceAmounts {
  const perUnit = trainingCostPerUnit(unitType, tier);
  const result = {} as ResourceAmounts;
  for (const resource of RESOURCE_KEYS) result[resource] = perUnit[resource] * count;
  return result;
}

/** Game seconds of one unit before the 11B-1b multipliers (base of training and healing). */
function baseTrainingSeconds(unitType: UnitType, tier: Tier): number {
  assertTier(unitType, tier);
  return UNITS[unitType].trainSecondsPerUnit * TIER_RULES[tier].trainTimeMultiplier;
}

/** Game seconds to train one unit at a tier (before TIME_SCALE), × MILITARY.trainingTimeMultiplier. */
export function trainingSecondsPerUnit(unitType: UnitType, tier: Tier): number {
  return baseTrainingSeconds(unitType, tier) * MILITARY.trainingTimeMultiplier;
}

/** Real-time duration of a training batch: per-unit time × count, whole seconds, then TIME_SCALE. */
export function trainingDurationMs(unitType: UnitType, tier: Tier, count: number, timeScale: number, multiplier = 1): number {
  // Phase 11C: `multiplier` = Barracks workers (trainingTimeMultiplier), locked when the batch starts.
  const seconds = Math.round(trainingSecondsPerUnit(unitType, tier) * count * multiplier);
  return scaleDuration(seconds * 1000, timeScale);
}

/** Healing cost: share of the training cost, rounded up per stack, summed. */
export function healingCost(stacks: readonly UnitStack[]): ResourceAmounts {
  const total: ResourceAmounts = { food: 0, obsidian: 0, sulfur: 0, geothermal: 0 };
  for (const stack of stacks) {
    const full = trainingCost(stack.unitType, stack.tier, stack.count);
    for (const resource of RESOURCE_KEYS) total[resource] += Math.ceil(full[resource] * MILITARY.healCostShare);
  }
  return total;
}

/** Healing time: share of the (tier-specific) base training time × healingTimeMultiplier, whole seconds, min 1 s, then TIME_SCALE. */
export function healingDurationMs(stacks: readonly UnitStack[], timeScale: number, multiplier = 1): number {
  let seconds = 0;
  for (const stack of stacks) seconds += baseTrainingSeconds(stack.unitType, stack.tier) * stack.count;
  // Phase 11C: `multiplier` = Hospital workers (healingTimeMultiplier), locked when the batch starts.
  const healSeconds = Math.max(1, Math.round(seconds * MILITARY.healTimeShare * MILITARY.healingTimeMultiplier * multiplier));
  return scaleDuration(healSeconds * 1000, timeScale);
}

/** Damage multiplier of `attacker` against `defender` (1.25 when it has the advantage). */
export function advantageMultiplier(attacker: UnitType, defender: UnitType): number {
  return ADVANTAGE.beats[attacker] === defender ? ADVANTAGE.multiplier : 1;
}

/** Power of one unit: ATK + DEF + HP/3 (GDD §7). Non-combat units (scouts) count 0. */
export function unitPower(unitType: UnitType, tier: Tier): number {
  if (!UNITS[unitType].combat) return 0;
  const stats = unitStats(unitType, tier);
  return stats.attack + stats.defense + stats.hp / 3;
}

/** Σ count × unit power. */
export function armyPower(stacks: readonly UnitStack[]): number {
  return stacks.reduce((sum, stack) => sum + stack.count * unitPower(stack.unitType, stack.tier), 0);
}

export function trainingBatchLimit(barracksLevel: number): number {
  return Math.max(0, barracksLevel) * MILITARY.trainingBatchPerBarracksLevel;
}

export function hospitalCapacity(hospitalLevel: number): number {
  return Math.max(0, hospitalLevel) * MILITARY.woundedCapacityPerHospitalLevel;
}

/**
 * Splits incoming wounded between free hospital beds and the dead.
 * When beds are short, beds are shared proportionally (largest remainder; ties keep input order).
 */
export function allocateWounded(
  incoming: readonly UnitStack[],
  freeBeds: number,
): { admitted: UnitStack[]; died: UnitStack[] } {
  const stacks = incoming.filter((stack) => stack.count > 0);
  const total = stacks.reduce((sum, stack) => sum + stack.count, 0);
  const beds = Math.max(0, Math.floor(freeBeds));

  if (total <= beds) {
    return { admitted: stacks.map((s) => ({ ...s })), died: [] };
  }

  const quotas = stacks.map((stack, index) => {
    const exact = (stack.count * beds) / total;
    return { index, floor: Math.floor(exact), fraction: exact - Math.floor(exact) };
  });
  let leftover = beds - quotas.reduce((sum, q) => sum + q.floor, 0);
  const byRemainder = [...quotas].sort((a, b) => b.fraction - a.fraction || a.index - b.index);
  for (const quota of byRemainder) {
    if (leftover <= 0) break;
    quota.floor += 1;
    leftover -= 1;
  }

  const admitted: UnitStack[] = [];
  const died: UnitStack[] = [];
  stacks.forEach((stack, index) => {
    const take = quotas[index]?.floor ?? 0;
    if (take > 0) admitted.push({ ...stack, count: take });
    if (stack.count - take > 0) died.push({ ...stack, count: stack.count - take });
  });
  return { admitted, died };
}

/** Sums stacks of the same unit type and tier. */
export function mergeStacks(stacks: readonly UnitStack[]): UnitStack[] {
  const merged = new Map<string, UnitStack>();
  for (const stack of stacks) {
    const key = `${stack.unitType}:${stack.tier}`;
    const existing = merged.get(key);
    if (existing) existing.count += stack.count;
    else merged.set(key, { ...stack });
  }
  return [...merged.values()];
}
