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
  /**
   * Reward by level (index 0 = level 1), carried home outside the carry limit.
   * Phase 10B-2: lv1–3 lowered to 1,600 / 3,300 / 6,000 in total (was 4,000 / 6,500 / 11,200,
   * same mix of resources) so reward ÷ casualty cost with the smallest winning army is 2–4×;
   * lv4–8 were already in that range and are unchanged.
   * Phase 11B-1b: lv4–7 raised ×1.02 / ×1.07 / ×1.12 / ×1.12 (18,260 / 29,750 / 47,600 / 70,000),
   * the most the 2–4× casualty rule allows for every composition; lv8 already reaches 4.2× and
   * stays 88,000. They do NOT follow the higher HQ costs of P5 (that would mean 6.7–17.5×).
   */
  reward: [
    { food: 800, obsidian: 600, sulfur: 200, geothermal: 0 },
    { food: 1520, obsidian: 1270, sulfur: 510, geothermal: 0 },
    { food: 2680, obsidian: 2140, sulfur: 1070, geothermal: 110 },
    { food: 8160, obsidian: 6630, sulfur: 3060, geothermal: 410 },
    { food: 12840, obsidian: 10700, sulfur: 5350, geothermal: 860 },
    { food: 20160, obsidian: 16800, sulfur: 8960, geothermal: 1680 },
    { food: 29120, obsidian: 24640, sulfur: 13440, geothermal: 2800 },
    { food: 36000, obsidian: 30000, sulfur: 18000, geothermal: 4000 },
  ] as readonly ResourceAmounts[],
} as const;

