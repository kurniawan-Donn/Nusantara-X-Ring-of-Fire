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
   * Phase 11B-1c (variant B, decided 2026-11-13): lv6–8 flattened to 35,000 / 42,400 / 46,600
   * (same mix) so the net reward per stamina is about the same from lv4 to lv8 and a raider earns
   * 1.3–1.4× a gatherer; reward ÷ casualty cost stays ≥ 2× (2.8–3.7×).
   * Phase 11F (candidate A, decided 2026-12-23): lv5–8 keep their totals but hold 20% Sulfur and 10%
   * Geotermal (was 18–20% / 3–5%), so a raider in the war zone earns ≈0.86× a gatherer in Market value
   * (was ≈0.63×).
   */
  reward: [
    { food: 800, obsidian: 600, sulfur: 200, geothermal: 0 },
    { food: 1520, obsidian: 1270, sulfur: 510, geothermal: 0 },
    { food: 2680, obsidian: 2140, sulfur: 1070, geothermal: 110 },
    { food: 8160, obsidian: 6630, sulfur: 3060, geothermal: 410 },
    { food: 11360, obsidian: 9460, sulfur: 5950, geothermal: 2980 },
    { food: 13360, obsidian: 11140, sulfur: 7000, geothermal: 3500 },
    { food: 16080, obsidian: 13600, sulfur: 8480, geothermal: 4240 },
    { food: 17790, obsidian: 14830, sulfur: 9320, geothermal: 4660 },
  ] as readonly ResourceAmounts[],
  /**
   * Phase 11B-1c (9a, decided 2026-11-13): the reward of a camp = `reward` of its level (the base)
   * × the multiplier of the zone it stands in. Garrisons do not depend on the zone. All 1.0 for now
   * (variant B): with stamina the raider target (≤ 1.5× a gatherer) binds before the zone caps; any
   * multiplier above ≈1.03 in Sumbawa or Tambora breaks it.
   */
  zoneRewardMultiplier: { lombok_west: 1, lombok_east: 1, alas_strait: 1, sumbawa_west: 1, sumbawa_east: 1, tambora: 1 } satisfies Record<ZoneKey, number>,
  /**
   * Upper bound of reward ÷ resource cost of the casualties (smallest winning army, every T1/T2
   * composition), per zone, checked for every (level, zone) a camp can spawn at. Includes the
   * expected resource value of the chests the camp drops. The bot-profile target (raider vs
   * gatherer ±20%) may lift it by at most `rewardRatioOvershoot`.
   */
  rewardRatioCap: { lombok_west: 4, lombok_east: 4, alas_strait: 4, sumbawa_west: 5, sumbawa_east: 5, tambora: 6 } satisfies Record<ZoneKey, number>,
  rewardRatioOvershoot: 1,
} as const;

