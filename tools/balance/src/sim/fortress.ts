import { armyPower, FORTRESS, FORTRESS_ZONES, fortressCaptured, resolveBattle, type FortressZone, type UnitStack } from '@nusantarax/shared';
import { byBudget, COMPOSITIONS, type Composition } from './battle';

/**
 * Section f — Territory Fortresses. NPC garrison: repeated attacks of a fixed size; the damage
 * stays (attacks follow each other well within FORTRESS.npcRecoverMs). Player garrison: the smallest
 * single attack that captures it (all defenders gone).
 */

const units = (s: readonly UnitStack[]) => s.reduce((sum, x) => sum + x.count, 0);
const comp = (key: string) => COMPOSITIONS.find((c) => c.key === key) as Composition;

export interface SiegeResult {
  zone: FortressZone;
  attackUnits: number;
  attackPower: number;
  /** Attacks until captured (Infinity when an attack never dents it). */
  attacks: number;
  /** Units sent over all attacks, and units lost. */
  sent: number;
  lost: number;
}

/** Attacks of `budget` resources of `compositionKey` against the NPC garrison until the fortress falls (max 50). `garrisonScale` is a what-if. */
export function siegeNpc(zone: FortressZone, compositionKey: string, budget: number, garrisonScale = 1): SiegeResult {
  const attack = byBudget(comp(compositionKey), budget);
  let garrison: UnitStack[] = FORTRESS.npcGarrison[zone].map((s) => ({ ...s, count: Math.round(s.count * garrisonScale) }));
  let sent = 0;
  let lost = 0;
  for (let i = 1; i <= 50; i++) {
    const result = resolveBattle(attack, garrison);
    sent += units(attack);
    lost += units(result.attacker.losses);
    if (fortressCaptured(result)) return { zone, attackUnits: units(attack), attackPower: armyPower(attack), attacks: i, sent, lost };
    const before = units(garrison);
    garrison = result.defender.remaining.map((s) => ({ ...s }));
    if (units(garrison) >= before) break;
  }
  return { zone, attackUnits: units(attack), attackPower: armyPower(attack), attacks: Infinity, sent, lost };
}

export const npcGarrisonSize = (zone: FortressZone) => ({ units: units(FORTRESS.npcGarrison[zone]), power: armyPower(FORTRESS.npcGarrison[zone]) });

/** Smallest single attack (units of `attackKey`) that captures a garrison of `garrisonUnits` units of `garrisonKey`. */
export function minimumCapture(garrisonKey: string, garrisonUnits: number, attackKey: string): { units: number; power: number; lost: number } {
  const g = comp(garrisonKey);
  const perUnitBudget = byBudget(g, 1_000_000);
  const scale = garrisonUnits / units(perUnitBudget);
  const garrison = perUnitBudget.map((s) => ({ ...s, count: Math.round(s.count * scale) }));
  const captures = (budget: number) => fortressCaptured(resolveBattle(byBudget(comp(attackKey), budget), garrison));
  let hi = 10_000;
  while (!captures(hi)) {
    hi *= 2;
    if (hi > 1e10) return { units: Infinity, power: Infinity, lost: Infinity };
  }
  let lo = hi / 2;
  while (hi - lo > hi * 0.01) {
    const mid = (lo + hi) / 2;
    if (captures(mid)) hi = mid;
    else lo = mid;
  }
  const attack = byBudget(comp(attackKey), hi);
  const result = resolveBattle(attack, garrison);
  return { units: units(attack), power: armyPower(attack), lost: units(result.attacker.losses) };
}

export { FORTRESS_ZONES };
