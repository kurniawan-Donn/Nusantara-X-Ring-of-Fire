import type { GarrisonStack } from './camps';
import type { ZoneKey } from './zones';

const s = (unitType: GarrisonStack['unitType'], tier: GarrisonStack['tier'], count: number): GarrisonStack => ({ unitType, tier, count });

/** War zones that have a Territory Fortress (one each). */
export const FORTRESS_ZONES = ['sumbawa_west', 'sumbawa_east', 'tambora'] as const satisfies readonly ZoneKey[];
export type FortressZone = (typeof FORTRESS_ZONES)[number];

/** Territory Fortresses (GDD §11). DESIGN-TODO: every number is a balancing value. */
export const FORTRESS = {
  /**
   * NPC garrison per fortress: Sumbawa Barat weakest, Sumbawa Timur medium, Tambora strongest.
   * Phase 10B-2 (×3.5 / ×3 / ×4 of the 10B-1 garrisons): with attacks of 562 mixed T2 units,
   * Sumbawa Barat falls in 2 attacks, Sumbawa Timur in 3, and Tambora needs ~1,100-unit attacks
   * (3 of them; 8 of 562). Before, Sumbawa Barat fell to a single 281-unit attack.
   */
  npcGarrison: {
    sumbawa_west: [s('infantry', 1, 420), s('vehicle', 1, 280), s('artillery', 1, 280), s('infantry', 2, 105)],
    sumbawa_east: [s('infantry', 2, 450), s('vehicle', 2, 300), s('artillery', 2, 300)],
    tambora: [s('infantry', 2, 600), s('vehicle', 2, 480), s('artillery', 2, 480), s('infantry', 3, 320), s('vehicle', 3, 200)],
  } as Readonly<Record<FortressZone, readonly GarrisonStack[]>>,
  /** A damaged NPC garrison recovers fully after this long without a battle (game time). */
  npcRecoverMs: 30 * 60_000,
  /** After an owning alliance disbands, the NPC garrison returns after this long (game time). */
  npcReturnMs: 30 * 60_000,
  /** Total units (all players) that may garrison one fortress. */
  garrisonCapacity: 3000,
} as const;

/** Bonuses for every member of the alliance that owns a zone's fortress (GDD §11). */
export interface TerritoryBonus {
  /** Gathering speed at resource points IN this zone. */
  gatherInZone?: number;
  /** City production (everywhere). */
  production?: number;
  /** March speed (everywhere), for marches sent while the zone is owned. */
  marchSpeed?: number;
}

export const TERRITORY_BONUSES: Readonly<Record<FortressZone, TerritoryBonus>> = {
  sumbawa_west: { gatherInZone: 1.15 },
  sumbawa_east: { production: 1.05 },
  tambora: { gatherInZone: 1.15, marchSpeed: 1.1 },
};
