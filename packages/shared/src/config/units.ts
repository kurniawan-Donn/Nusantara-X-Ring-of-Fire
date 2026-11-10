import type { ResourceAmounts } from './resources';

/**
 * Troops (GDD §6). One unit per type in the MVP. Names are i18n keys `units.<key>.*`.
 */
export const UNIT_TYPES = ['infantry', 'vehicle', 'artillery', 'scout'] as const;
export type UnitType = (typeof UNIT_TYPES)[number];

export const TIERS = [1, 2, 3] as const;
export type Tier = (typeof TIERS)[number];

export interface UnitConfig {
  key: UnitType;
  attack: number;
  defense: number;
  hp: number;
  /** Relative march speed (Phase 5). */
  speed: number;
  /** Carry capacity per unit (Phase 5). */
  carry: number;
  /** T1 cost per unit (Geothermal added by tier rules). */
  cost: ResourceAmounts;
  /** T1 training time per unit, seconds. */
  trainSecondsPerUnit: number;
  /** Scouts do not fight and do not count toward power. */
  combat: boolean;
  /** Highest tier this unit can be trained at. */
  maxTier: Tier;
}

const cost = (food: number, obsidian: number, sulfur: number): ResourceAmounts => ({ food, obsidian, sulfur, geothermal: 0 });

export const UNITS: Readonly<Record<UnitType, UnitConfig>> = {
  infantry: {
    key: 'infantry',
    attack: 10,
    defense: 10,
    hp: 30,
    speed: 1.0,
    carry: 10,
    cost: cost(30, 20, 0),
    trainSecondsPerUnit: 6,
    combat: true,
    maxTier: 3,
  },
  vehicle: {
    key: 'vehicle',
    attack: 14,
    defense: 8,
    hp: 35,
    speed: 1.2,
    carry: 6,
    // Phase 10B-2: 25/35/10 (was 20/30/10) — at equal cost Rover T1 beat every composition.
    cost: cost(25, 35, 10),
    trainSecondsPerUnit: 8,
    combat: true,
    maxTier: 3,
  },
  artillery: {
    key: 'artillery',
    attack: 18,
    defense: 5,
    hp: 22,
    speed: 0.9,
    carry: 4,
    cost: cost(20, 15, 25),
    trainSecondsPerUnit: 8,
    combat: true,
    maxTier: 3,
  },
  scout: {
    key: 'scout',
    attack: 0,
    defense: 1,
    hp: 5,
    speed: 2.0,
    carry: 0,
    cost: cost(10, 10, 0),
    trainSecondsPerUnit: 3,
    combat: false,
    // DESIGN-TODO: scouts have no combat stats worth scaling, so they exist at T1 only.
    maxTier: 1,
  },
};

export interface TierRule {
  /** Multiplies attack, defense, hp and carry. Speed is NOT scaled (keeps marches comparable). */
  statMultiplier: number;
  /** Multiplies the T1 food/obsidian/sulfur cost (rounded to whole units per unit). */
  costMultiplier: number;
  /** Extra Geothermal per unit. */
  geothermalPerUnit: number;
  /** Multiplies the T1 training time per unit. DESIGN-TODO: balancing values. */
  trainTimeMultiplier: number;
  /** Barracks level that unlocks this tier. */
  barracksLevel: number;
}

export const TIER_RULES: Readonly<Record<Tier, TierRule>> = {
  1: { statMultiplier: 1, costMultiplier: 1, geothermalPerUnit: 0, trainTimeMultiplier: 1.0, barracksLevel: 1 },
  // Phase 10B-2: cost ×1.55 (was 1.8) and ×2.6 (was 3) — power per resource of T2 ≈ 97% and T3 ≈ 88% of T1.
  2: { statMultiplier: 1.6, costMultiplier: 1.55, geothermalPerUnit: 5, trainTimeMultiplier: 1.5, barracksLevel: 4 },
  3: { statMultiplier: 2.5, costMultiplier: 2.6, geothermalPerUnit: 15, trainTimeMultiplier: 2.2, barracksLevel: 7 },
};

/** Advantage triangle: Vehicle > Infantry > Artillery > Vehicle (+25% damage). */
export const ADVANTAGE = {
  multiplier: 1.25,
  beats: { vehicle: 'infantry', infantry: 'artillery', artillery: 'vehicle' } as Readonly<Partial<Record<UnitType, UnitType>>>,
} as const;
