import { FORTRESS, FORTRESS_ZONES, TERRITORY_BONUSES, type FortressZone } from '../config/fortress';
import type { ZoneKey } from '../config/zones';
import type { BattleResult } from './combat';
import { mergeStacks, type UnitStack } from './units';

export function isFortressZone(zone: string): zone is FortressZone {
  return (FORTRESS_ZONES as readonly string[]).includes(zone);
}

/** Combined bonuses of every zone an alliance owns (multipliers multiply). */
export interface ZoneBonuses {
  /** Gathering multiplier per zone of the resource point (missing = 1). */
  gather: Partial<Record<ZoneKey, number>>;
  production: number;
  marchSpeed: number;
}

export const NO_ZONE_BONUSES: ZoneBonuses = { gather: {}, production: 1, marchSpeed: 1 };

export function zoneBonuses(ownedZones: readonly ZoneKey[]): ZoneBonuses {
  const out: ZoneBonuses = { gather: {}, production: 1, marchSpeed: 1 };
  for (const zone of new Set(ownedZones)) {
    if (!isFortressZone(zone)) continue;
    const bonus = TERRITORY_BONUSES[zone];
    if (bonus.gatherInZone) out.gather[zone] = (out.gather[zone] ?? 1) * bonus.gatherInZone;
    if (bonus.production) out.production *= bonus.production;
    if (bonus.marchSpeed) out.marchSpeed *= bonus.marchSpeed;
  }
  return out;
}

/** Gathering multiplier for a resource point in `zone`. */
export function gatherBonusIn(bonuses: ZoneBonuses, zone: ZoneKey): number {
  return bonuses.gather[zone] ?? 1;
}

/**
 * A fortress is captured only when every defender is gone AND the attacker still has troops.
 * Winning on power after the last round does not capture it (the damage stays).
 */
export function fortressCaptured(result: Pick<BattleResult, 'attacker' | 'defender'>): boolean {
  return result.defender.remaining.length === 0 && result.attacker.remaining.length > 0;
}

export const unitCount = (stacks: readonly UnitStack[]) => stacks.reduce((sum, s) => sum + s.count, 0);

/** Units already garrisoned + the new march must fit the fortress capacity. */
export function garrisonFits(currentUnits: number, addingUnits: number): boolean {
  return currentUnits + addingUnits <= FORTRESS.garrisonCapacity;
}

/**
 * Splits the losses of a merged defence back onto each contributor (garrison march), per unit
 * type + tier, proportionally to what each contributed (floor, then largest remainder; ties go to
 * the earlier contributor). Never takes more than a contributor had.
 */
export function splitLossesByOwner<K>(contributions: readonly { key: K; troops: readonly UnitStack[] }[], losses: readonly UnitStack[]): { key: K; losses: UnitStack[] }[] {
  const out = contributions.map((c) => ({ key: c.key, losses: [] as UnitStack[] }));
  for (const loss of mergeStacks(losses)) {
    const have = contributions.map((c) => c.troops.filter((t) => t.unitType === loss.unitType && t.tier === loss.tier).reduce((sum, t) => sum + t.count, 0));
    const total = have.reduce((a, b) => a + b, 0);
    if (total === 0 || loss.count <= 0) continue;
    const take = Math.min(loss.count, total);
    const shares = have.map((h, index) => {
      const exact = (h * take) / total;
      return { index, floor: Math.floor(exact), fraction: exact - Math.floor(exact) };
    });
    let left = take - shares.reduce((a, sh) => a + sh.floor, 0);
    for (const sh of [...shares].sort((a, b) => b.fraction - a.fraction || a.index - b.index)) {
      if (left <= 0) break;
      if (sh.floor < (have[sh.index] ?? 0)) {
        sh.floor += 1;
        left -= 1;
      }
    }
    for (const sh of shares) if (sh.floor > 0) out[sh.index]?.losses.push({ unitType: loss.unitType, tier: loss.tier, count: sh.floor });
  }
  return out;
}

/** Stacks minus losses (same type + tier), dropping empty stacks. */
export function subtractStacks(stacks: readonly UnitStack[], losses: readonly UnitStack[]): UnitStack[] {
  return mergeStacks(stacks)
    .map((s) => ({ ...s, count: s.count - losses.filter((l) => l.unitType === s.unitType && l.tier === s.tier).reduce((a, l) => a + l.count, 0) }))
    .filter((s) => s.count > 0);
}
