import {
  armyPower,
  CAMPS,
  campGarrison,
  campReward,
  COMBAT,
  healingCost,
  RESOURCE_KEYS,
  resolveBattle,
  splitCasualties,
  trainingCost,
  type ResourceAmounts,
  type UnitStack,
  type ZoneKey,
} from '@nusantarax/shared';
import { byBudget, COMPOSITIONS, type Composition } from './battle';

/** Section d — Ash Walker camps: smallest winning army of a composition, casualties, and value. */

const sum = (a: ResourceAmounts) => RESOURCE_KEYS.reduce((s, r) => s + a[r], 0);

/** Resource value of casualties: dead cost their training, wounded cost their healing. */
export function casualtyCost(losses: readonly UnitStack[], woundedShare: number): { wounded: UnitStack[]; dead: UnitStack[]; cost: number } {
  const split = splitCasualties(losses, woundedShare);
  const deadCost = split.dead.reduce((s, x) => s + sum(trainingCost(x.unitType, x.tier, x.count)), 0);
  const healCost = split.wounded.length > 0 ? sum(healingCost(split.wounded)) : 0;
  return { ...split, cost: deadCost + healCost };
}

export interface CampRow {
  level: number;
  garrisonUnits: number;
  garrisonPower: number;
  composition: string;
  /** Smallest winning army (by training budget, then units and power). */
  budget: number;
  units: number;
  power: number;
  losses: number;
  wounded: number;
  dead: number;
  /** Resources: casualty cost vs reward. */
  lossCost: number;
  reward: number;
  /** reward / casualty cost (∞ when no losses). */
  ratio: number;
}

/** Smallest budget (±1%) with which `composition` beats the level's camp. */
const winCache = new WeakMap<Composition, Map<number, { troops: UnitStack[]; budget: number }>>();
/** Cached: the same few armies were searched thousands of times per report (Phase 11F). */
export function minimumWin(level: number, composition: Composition): { troops: UnitStack[]; budget: number } {
  let byLevel = winCache.get(composition);
  if (!byLevel) winCache.set(composition, (byLevel = new Map()));
  let win = byLevel.get(level);
  if (!win) byLevel.set(level, (win = searchMinimumWin(level, composition)));
  return win;
}

function searchMinimumWin(level: number, composition: Composition): { troops: UnitStack[]; budget: number } {
  const garrison = campGarrison(level);
  const wins = (budget: number) => resolveBattle(byBudget(composition, budget), garrison).winner === 'attacker';
  let hi = 1000;
  while (!wins(hi)) {
    hi *= 2;
    if (hi > 1e9) throw new Error(`camp ${level} unbeatable with ${composition.key}`);
  }
  let lo = hi / 2;
  if (wins(lo)) lo = 0;
  while (hi - lo > Math.max(50, hi * 0.01)) {
    const mid = (lo + hi) / 2;
    if (wins(mid)) hi = mid;
    else lo = mid;
  }
  return { troops: byBudget(composition, hi), budget: hi };
}

/**
 * A camp attacked with `factor` × the minimum winning army (factor 1 = barely winning; players
 * usually bring more to lose less).
 */
/** `zone` picks the reward multiplier (Phase 11B-2, 9a); 'lombok_west' = the base reward of the level. */
export function campRow(level: number, compositionKey: string, factor = 1, zone: ZoneKey = 'lombok_west'): CampRow {
  const composition = COMPOSITIONS.find((c) => c.key === compositionKey) as Composition;
  const min = minimumWin(level, composition);
  const troops = byBudget(composition, min.budget * factor);
  const garrison = campGarrison(level);
  const result = resolveBattle(troops, garrison);
  const cas = casualtyCost(result.attacker.losses, COMBAT.woundedShare.attackerPve);
  const reward = sum(campReward(level, zone));
  const units = troops.reduce((s, t) => s + t.count, 0);
  return {
    level,
    garrisonUnits: garrison.reduce((s, g) => s + g.count, 0),
    garrisonPower: armyPower(garrison),
    composition: composition.label,
    budget: min.budget * factor,
    units,
    power: armyPower(troops),
    losses: result.attacker.losses.reduce((s, l) => s + l.count, 0),
    wounded: cas.wounded.reduce((s, l) => s + l.count, 0),
    dead: cas.dead.reduce((s, l) => s + l.count, 0),
    lossCost: cas.cost,
    reward,
    ratio: cas.cost > 0 ? reward / cas.cost : Infinity,
  };
}

export const CAMP_LEVELS = CAMPS.garrison.map((_, i) => i + 1);
