import type { FactionBonuses } from '../config/factions';
import { campAttackStaminaCost } from './stamina';
import { MARCH } from '../config/march';
import { UNITS } from '../config/units';
import type { ZoneKey } from '../config/zones';
import { isPvpSafeZone } from './combat';
import { garrisonFits, unitCount } from './fortress';
import { mergeStacks, unitStats, type UnitStack } from './units';
import { scaleDuration } from './time';

export const MARCH_KINDS = ['gather', 'scout', 'attack', 'garrison'] as const;
export type MarchKind = (typeof MARCH_KINDS)[number];

/** `garrison`: stationed at a fortress until recalled (or the owner leaves the alliance). */
export const MARCH_STATUSES = ['outbound', 'gathering', 'returning', 'garrison'] as const;
export type MarchStatus = (typeof MARCH_STATUSES)[number];

const MS_PER_HOUR = 3_600_000;

/** Total carry capacity of a march (tier carry × count, × faction carry bonus), whole units. */
export function carryCapacity(troops: readonly UnitStack[], bonuses: Pick<FactionBonuses, 'carryCapacityMultiplier'> | null): number {
  const raw = troops.reduce((sum, t) => sum + t.count * unitStats(t.unitType, t.tier).carry, 0);
  return Math.floor(raw * (bonuses?.carryCapacityMultiplier ?? 1));
}

/** Gathering speed of one march at a resource point level, per game hour (× territory bonus). */
export function gatherRatePerHour(level: number, multiplier = 1): number {
  return MARCH.gather.baseRatePerHour * MARCH.gather.rateGrowth ** (level - 1) * multiplier;
}

/** Real-time duration to gather `amount` at a point level (game time → TIME_SCALE). */
export function gatherDurationMs(amount: number, level: number, timeScale: number, multiplier = 1): number {
  if (amount <= 0) return 0;
  return scaleDuration(Math.round((amount / gatherRatePerHour(level, multiplier)) * MS_PER_HOUR), timeScale);
}

/** Whole units gathered after `elapsedRealMs`, never more than `cap` (the amount being gathered). */
export function gatheredAfter(elapsedRealMs: number, level: number, timeScale: number, cap: number, multiplier = 1): number {
  const gameHours = (Math.max(0, elapsedRealMs) * timeScale) / MS_PER_HOUR;
  return Math.min(cap, Math.floor(gatherRatePerHour(level, multiplier) * gameHours));
}

/**
 * What a gatherer actually takes from the point when it stops (finished, recalled, point gone):
 * never more than its remaining carry capacity (troops may have been lost meanwhile). The rest stays.
 */
export function deliverableGather(gathered: number, troops: readonly UnitStack[], bonuses: Pick<FactionBonuses, 'carryCapacityMultiplier'> | null): number {
  return Math.max(0, Math.min(gathered, carryCapacity(troops, bonuses)));
}

/** Marches allowed at once for an HQ level (config table). */
export function maxMarches(hqLevel: number): number {
  let max = MARCH.maxConcurrentByHqLevel[0]?.max ?? 2;
  for (const row of MARCH.maxConcurrentByHqLevel) if (hqLevel >= row.fromHqLevel) max = row.max;
  return max;
}

/** Scout estimate: value × factor in [1 − spread, 1 + spread], rounded. */
export function scoutEstimate(value: number, rng: () => number): number {
  const spread = MARCH.scoutEstimateSpread;
  return Math.round(value * (1 - spread + rng() * 2 * spread));
}

export const MARCH_BLOCK_REASONS = [
  'invalid_target',
  'no_troops',
  'exceeds_available',
  'scouts_only',
  'no_capacity',
  'max_marches',
  'not_visible',
  'occupied',
  'no_path',
  'scouts_not_allowed',
  'nothing_to_attack',
  'own_target',
  'pvp_safe_zone',
  'target_shielded',
  'same_alliance',
  'not_in_war_zone',
  'no_alliance',
  'not_own_fortress',
  'garrison_full',
  /** Phase 11B-1c: a camp attack costs more stamina than the player has. */
  'insufficient_stamina',
] as const;
export type MarchBlockReason = (typeof MARCH_BLOCK_REASONS)[number];

export interface MarchCheckInput {
  kind: MarchKind;
  /** Healthy troops in the city. */
  available: readonly UnitStack[];
  troops: readonly UnitStack[];
  /** Marches the player already has out (any kind). */
  activeMarches: number;
  /** Target inside the map and on a walkable tile (or a tile holding a city/point/fortress for scouts). */
  targetValid: boolean;
  /** Target tile revealed for the player (required for gathering). */
  targetVisible: boolean;
  /** Gathering: the resource point at the target, or null when there is none. */
  node: { occupied: boolean } | null;
  hasPath: boolean;
  bonuses: FactionBonuses | null;
  /** Attack: what stands on the target tile (null = nothing to attack). */
  attackTarget?: AttackTargetInfo | null;
  /** Attack: zone of the attacker's city. */
  attackerZone?: ZoneKey;
  /** HQ level of the sender's city (march limit); default 1. */
  hqLevel?: number;
  /** The sender is in an alliance (needed to attack or garrison a fortress). */
  hasAlliance?: boolean;
  /** Phase 11B-1c: the sender's stamina now (camp attacks only); default 0. */
  stamina?: number;
}

/** What an attack march would hit at its target tile. */
export type AttackTargetInfo =
  | { kind: 'camp'; level: number }
  | { kind: 'city'; mine: boolean; shielded: boolean; zone: ZoneKey; /** Owner is in my alliance. */ ally?: boolean }
  | { kind: 'gather'; mine: boolean; zone: ZoneKey; ally?: boolean }
  | {
      kind: 'fortress';
      /** Owned by my alliance. */
      ownedByMyAlliance: boolean;
      /** Owned by some alliance (not NPC). */
      ownedByAlliance: boolean;
      /** Units of every garrison march already there (or on the way). */
      garrisonUnits: number;
    };

export type MarchCheck =
  | { ok: true; troops: UnitStack[]; carry: number; /** Stamina the march costs (camp attacks only). */ staminaCost: number }
  | { ok: false; reason: MarchBlockReason; /** insufficient_stamina: what it would cost. */ staminaCost?: number };

/** Whether a march may be sent (server decides; client explains). Duplicate stacks are merged. */
export function checkMarch(input: MarchCheckInput): MarchCheck {
  if (!input.targetValid) return { ok: false, reason: 'invalid_target' };
  if (input.troops.some((t) => !Number.isInteger(t.count) || t.count < 0)) return { ok: false, reason: 'no_troops' };
  const troops = mergeStacks(input.troops.filter((t) => t.count > 0));
  if (troops.length === 0) return { ok: false, reason: 'no_troops' };
  for (const stack of troops) {
    const have = input.available.filter((a) => a.unitType === stack.unitType && a.tier === stack.tier).reduce((s, a) => s + a.count, 0);
    if (stack.count > have) return { ok: false, reason: 'exceeds_available' };
  }
  if (input.kind === 'scout' && troops.some((t) => UNITS[t.unitType].combat)) return { ok: false, reason: 'scouts_only' };
  const carry = carryCapacity(troops, input.bonuses);
  if (input.kind === 'gather') {
    if (!input.targetVisible) return { ok: false, reason: 'not_visible' };
    if (!input.node) return { ok: false, reason: 'invalid_target' };
    if (carry <= 0) return { ok: false, reason: 'no_capacity' };
  }
  if (input.kind === 'garrison') {
    if (troops.some((t) => !UNITS[t.unitType].combat)) return { ok: false, reason: 'scouts_not_allowed' };
    if (!input.targetVisible) return { ok: false, reason: 'not_visible' };
    const target = input.attackTarget;
    if (!target || target.kind !== 'fortress' || !target.ownedByMyAlliance) return { ok: false, reason: 'not_own_fortress' };
    if (!garrisonFits(target.garrisonUnits, unitCount(troops))) return { ok: false, reason: 'garrison_full' };
  }
  if (input.kind === 'attack') {
    if (troops.some((t) => !UNITS[t.unitType].combat)) return { ok: false, reason: 'scouts_not_allowed' };
    if (!input.targetVisible) return { ok: false, reason: 'not_visible' };
    const target = input.attackTarget;
    if (!target) return { ok: false, reason: 'nothing_to_attack' };
    if (target.kind === 'fortress') {
      // Only alliance members whose city is in a war zone may attack a fortress.
      if (input.attackerZone === undefined || isPvpSafeZone(input.attackerZone)) return { ok: false, reason: 'not_in_war_zone' };
      if (!input.hasAlliance) return { ok: false, reason: 'no_alliance' };
      if (target.ownedByMyAlliance) return { ok: false, reason: 'same_alliance' };
    } else if (target.kind !== 'camp') {
      if (target.mine) return { ok: false, reason: 'own_target' };
      if (target.ally) return { ok: false, reason: 'same_alliance' };
      if (isPvpSafeZone(target.zone) || (input.attackerZone !== undefined && isPvpSafeZone(input.attackerZone))) {
        return { ok: false, reason: 'pvp_safe_zone' };
      }
      if (target.kind === 'city' && target.shielded) return { ok: false, reason: 'target_shielded' };
    }
  }
  if (input.activeMarches >= maxMarches(input.hqLevel ?? 1)) return { ok: false, reason: 'max_marches' };
  if (input.kind === 'gather' && input.node?.occupied) return { ok: false, reason: 'occupied' };
  if (!input.hasPath) return { ok: false, reason: 'no_path' };
  const staminaCost = input.kind === 'attack' && input.attackTarget?.kind === 'camp' ? campAttackStaminaCost(input.attackTarget.level) : 0;
  if (staminaCost > (input.stamina ?? 0) + 1e-9) return { ok: false, reason: 'insufficient_stamina', staminaCost };
  return { ok: true, troops, carry, staminaCost };
}
