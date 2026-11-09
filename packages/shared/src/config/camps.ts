import type { ResourceAmounts } from './resources';
import type { Tier, UnitType } from './units';
import type { ZoneKey } from './zones';

/** One garrison group: unit type + tier + count. */
export interface GarrisonStack {
  unitType: UnitType;
  tier: Tier;
  count: number;
}

export interface ZoneCampConfig {
  zone: ZoneKey;
  count: number;
  minLevel: number;
  maxLevel: number;
}

const s = (unitType: UnitType, tier: Tier, count: number): GarrisonStack => ({ unitType, tier, count });

/**
 * Ash Walker camps [NPC] (GDD §8, §13). DESIGN-TODO: every number here is a balancing value.
 */
export const CAMPS = {
  zones: [
    { zone: 'lombok_west', count: 8, minLevel: 1, maxLevel: 3 },
    { zone: 'lombok_east', count: 8, minLevel: 1, maxLevel: 3 },
    { zone: 'sumbawa_west', count: 10, minLevel: 3, maxLevel: 6 },
    { zone: 'sumbawa_east', count: 12, minLevel: 3, maxLevel: 6 },
    { zone: 'tambora', count: 8, minLevel: 5, maxLevel: 8 },
  ] as readonly ZoneCampConfig[],
  /** Chebyshev spacing from other camps and resource points, and from cities. */
  minSpacing: 3,
  minDistanceToCity: 3,
  /** A damaged garrison recovers fully once this long has passed without a battle (game time). */
  recoverMs: 15 * 60_000,
  /** A defeated camp reappears at a random valid tile in its zone after this long (game time). */
  respawnMs: 10 * 60_000,
  /** Garrison by level (index 0 = level 1). */
  garrison: [
    [s('infantry', 1, 15), s('artillery', 1, 5)],
    [s('infantry', 1, 25), s('vehicle', 1, 10), s('artillery', 1, 10)],
    [s('infantry', 1, 40), s('vehicle', 1, 20), s('artillery', 1, 20)],
    [s('infantry', 1, 60), s('vehicle', 1, 35), s('artillery', 1, 30), s('infantry', 2, 10)],
    [s('infantry', 2, 60), s('vehicle', 2, 40), s('artillery', 2, 40)],
    [s('infantry', 2, 100), s('vehicle', 2, 60), s('artillery', 2, 60)],
    [s('infantry', 2, 120), s('vehicle', 2, 80), s('artillery', 2, 80), s('infantry', 3, 30)],
    [s('infantry', 3, 100), s('vehicle', 3, 70), s('artillery', 3, 70)],
  ] as readonly (readonly GarrisonStack[])[],
  /** Reward by level (index 0 = level 1), carried home outside the carry limit. */
  reward: [
    { food: 2000, obsidian: 1500, sulfur: 500, geothermal: 0 },
    { food: 3000, obsidian: 2500, sulfur: 1000, geothermal: 0 },
    { food: 5000, obsidian: 4000, sulfur: 2000, geothermal: 200 },
    { food: 8000, obsidian: 6500, sulfur: 3000, geothermal: 400 },
    { food: 12000, obsidian: 10000, sulfur: 5000, geothermal: 800 },
    { food: 18000, obsidian: 15000, sulfur: 8000, geothermal: 1500 },
    { food: 26000, obsidian: 22000, sulfur: 12000, geothermal: 2500 },
    { food: 36000, obsidian: 30000, sulfur: 18000, geothermal: 4000 },
  ] as readonly ResourceAmounts[],
} as const;

/**
 * NPC fortress garrison per war zone, shown in scout reports only.
 * DESIGN-TODO: placeholder until fortress battles exist (Phase 7).
 */
export const FORTRESS_GARRISON: Readonly<Partial<Record<ZoneKey, readonly GarrisonStack[]>>> = {
  sumbawa_west: [s('infantry', 2, 150), s('vehicle', 2, 100), s('artillery', 2, 100)],
  sumbawa_east: [s('infantry', 2, 180), s('vehicle', 2, 120), s('artillery', 2, 120)],
  tambora: [s('infantry', 3, 150), s('vehicle', 3, 100), s('artillery', 3, 100)],
};
