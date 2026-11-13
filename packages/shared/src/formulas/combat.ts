import { CAMPS, type GarrisonStack } from '../config/camps';
import { COMBAT } from '../config/combat';
import { RESOURCE_KEYS, type ResourceAmounts } from '../config/resources';
import { UNITS } from '../config/units';
import type { ZoneKey } from '../config/zones';
import { protectedAmount } from './buildings';
import { advantageMultiplier, armyPower, mergeStacks, unitStats, type UnitStack } from './units';

export type BattleSide = 'attacker' | 'defender';

export interface BattleModifiers {
  /** Faction multiplier on vehicle attack (Obsidian Order 1.05). */
  vehicleAttackMultiplier: number;
}

const NO_MODS: BattleModifiers = { vehicleAttackMultiplier: 1 };

export interface BattleRound {
  attackerLosses: UnitStack[];
  defenderLosses: UnitStack[];
}

export interface BattleArmy {
  /** Combat units that took part (scouts never fight and are not listed). */
  start: UnitStack[];
  losses: UnitStack[];
  remaining: UnitStack[];
}

export interface BattleResult {
  winner: BattleSide;
  rounds: BattleRound[];
  attacker: BattleArmy;
  defender: BattleArmy;
}

/** Only combat units with a positive count, merged by type + tier. */
export function combatStacks(stacks: readonly UnitStack[]): UnitStack[] {
  return mergeStacks(stacks.filter((s) => s.count > 0 && UNITS[s.unitType].combat));
}

const total = (stacks: readonly UnitStack[]) => stacks.reduce((sum, s) => sum + s.count, 0);

/** Casualties dealt by `from` to each group of `to`, from start-of-round counts (GDD §7). */
function roundCasualties(from: readonly UnitStack[], to: readonly UnitStack[], mods: BattleModifiers): number[] {
  const toTotal = total(to);
  return to.map((h) => {
    if (h.count <= 0 || toTotal <= 0) return 0;
    const target = unitStats(h.unitType, h.tier);
    const share = h.count / toTotal;
    let damage = 0;
    for (const g of from) {
      if (g.count <= 0) continue;
      const attack = unitStats(g.unitType, g.tier).attack * (g.unitType === 'vehicle' ? mods.vehicleAttackMultiplier : 1);
      damage += g.count * attack * advantageMultiplier(g.unitType, h.unitType) * share * (100 / (100 + target.defense));
    }
    return Math.min(h.count, Math.floor(damage / target.hp));
  });
}

const nonEmpty = (stacks: readonly UnitStack[]) => stacks.filter((s) => s.count > 0).map((s) => ({ ...s }));

/**
 * Deterministic auto-battle (GDD §7): up to COMBAT.maxRounds simultaneous rounds. Ends early when a
 * side is wiped out; otherwise the side with more remaining power wins.
 * DESIGN-TODO: a tie (including two empty sides) goes to the defender.
 */
export function resolveBattle(
  attackerTroops: readonly UnitStack[],
  defenderTroops: readonly UnitStack[],
  attackerMods: BattleModifiers = NO_MODS,
  defenderMods: BattleModifiers = NO_MODS,
): BattleResult {
  const aStart = combatStacks(attackerTroops);
  const dStart = combatStacks(defenderTroops);
  const a = aStart.map((s) => ({ ...s }));
  const d = dStart.map((s) => ({ ...s }));
  const rounds: BattleRound[] = [];

  for (let round = 0; round < COMBAT.maxRounds && total(a) > 0 && total(d) > 0; round++) {
    const toDefender = roundCasualties(a, d, attackerMods);
    const toAttacker = roundCasualties(d, a, defenderMods);
    const attackerLosses: UnitStack[] = [];
    const defenderLosses: UnitStack[] = [];
    a.forEach((s, i) => {
      const loss = toAttacker[i] ?? 0;
      s.count -= loss;
      if (loss > 0) attackerLosses.push({ unitType: s.unitType, tier: s.tier, count: loss });
    });
    d.forEach((s, i) => {
      const loss = toDefender[i] ?? 0;
      s.count -= loss;
      if (loss > 0) defenderLosses.push({ unitType: s.unitType, tier: s.tier, count: loss });
    });
    rounds.push({ attackerLosses, defenderLosses });
  }

  let winner: BattleSide;
  if (total(d) === 0 && total(a) > 0) winner = 'attacker';
  else if (total(a) === 0) winner = 'defender';
  else winner = armyPower(a) > armyPower(d) ? 'attacker' : 'defender';

  const losses = (start: UnitStack[], end: UnitStack[]) =>
    nonEmpty(start.map((s, i) => ({ ...s, count: s.count - (end[i]?.count ?? 0) })));
  return {
    winner,
    rounds,
    attacker: { start: aStart, losses: losses(aStart, a), remaining: nonEmpty(a) },
    defender: { start: dStart, losses: losses(dStart, d), remaining: nonEmpty(d) },
  };
}

/**
 * Splits casualties into wounded and dead: wounded = round(count × share) per group.
 * DESIGN-TODO: rounding (half up) per group.
 */
export function splitCasualties(losses: readonly UnitStack[], woundedShare: number): { wounded: UnitStack[]; dead: UnitStack[] } {
  const wounded: UnitStack[] = [];
  const dead: UnitStack[] = [];
  for (const s of losses) {
    const w = Math.min(s.count, Math.round(s.count * woundedShare));
    if (w > 0) wounded.push({ ...s, count: w });
    if (s.count - w > 0) dead.push({ ...s, count: s.count - w });
  }
  return { wounded, dead };
}

/** Whole resources above the protected amount of the warehouse (GDD §5, §7). */
export function lootableResources(resources: ResourceAmounts, warehouseLevel: number): ResourceAmounts {
  const safe = protectedAmount(warehouseLevel);
  const out = {} as ResourceAmounts;
  for (const key of RESOURCE_KEYS) out[key] = Math.max(0, Math.floor(resources[key]) - safe);
  return out;
}

/**
 * Loot taken from `available` with room for `capacity`: everything when it fits, otherwise
 * proportional per resource (floor, then largest remainder; ties in resource order).
 */
export function computeLoot(available: ResourceAmounts, capacity: number): ResourceAmounts {
  const room = Math.max(0, Math.floor(capacity));
  const avail = {} as ResourceAmounts;
  for (const key of RESOURCE_KEYS) avail[key] = Math.max(0, Math.floor(available[key]));
  const sum = RESOURCE_KEYS.reduce((acc, key) => acc + avail[key], 0);
  if (sum <= room) return avail;
  const out = {} as ResourceAmounts;
  const fractions = RESOURCE_KEYS.map((key, index) => {
    const exact = (avail[key] * room) / sum;
    out[key] = Math.floor(exact);
    return { key, index, fraction: exact - Math.floor(exact) };
  });
  let left = room - RESOURCE_KEYS.reduce((acc, key) => acc + out[key], 0);
  for (const f of [...fractions].sort((x, y) => y.fraction - x.fraction || x.index - y.index)) {
    if (left <= 0) break;
    out[f.key] += 1;
    left -= 1;
  }
  return out;
}

export function isPvpSafeZone(zone: ZoneKey): boolean {
  return COMBAT.pvpSafeZones.includes(zone);
}

/** Shield active at `now`? */
export function isShielded(shieldUntil: Date | string | null | undefined, now: Date): boolean {
  if (!shieldUntil) return false;
  return new Date(shieldUntil).getTime() > now.getTime();
}

function campLevelIndex(level: number): number {
  return Math.min(CAMPS.garrison.length, Math.max(1, Math.round(level))) - 1;
}

/** Full garrison of an Ash Walker camp at a level. */
export function campGarrison(level: number): UnitStack[] {
  return (CAMPS.garrison[campLevelIndex(level)] ?? []).map((g: GarrisonStack) => ({ ...g }));
}

/** Reward for defeating a camp at a level. */
/** Reward of a won camp: base of its level × the zone multiplier (Phase 11B-2, 9a), rounded to 10. */
export function campReward(level: number, zone: ZoneKey): ResourceAmounts {
  const base = CAMPS.reward[campLevelIndex(level)] ?? { food: 0, obsidian: 0, sulfur: 0, geothermal: 0 };
  const m = CAMPS.zoneRewardMultiplier[zone];
  if (m === 1) return { ...base };
  const round = (v: number) => Math.round((v * m) / 10) * 10;
  return { food: round(base.food), obsidian: round(base.obsidian), sulfur: round(base.sulfur), geothermal: round(base.geothermal) };
}

/** Every (level, zone) a camp can spawn at (CAMPS.zones). */
export function campLevelZones(): { level: number; zone: ZoneKey }[] {
  const out: { level: number; zone: ZoneKey }[] = [];
  for (const z of CAMPS.zones) for (let level = z.minLevel; level <= z.maxLevel; level++) out.push({ level, zone: z.zone });
  return out;
}
