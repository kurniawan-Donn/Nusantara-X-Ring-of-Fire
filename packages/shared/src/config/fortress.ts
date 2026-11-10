import type { GarrisonStack } from './camps';
import type { ZoneKey } from './zones';

const s = (unitType: GarrisonStack['unitType'], tier: GarrisonStack['tier'], count: number): GarrisonStack => ({ unitType, tier, count });

/** War zones that have a Territory Fortress (one each). */
export const FORTRESS_ZONES = ['sumbawa_west', 'sumbawa_east', 'tambora'] as const satisfies readonly ZoneKey[];
export type FortressZone = (typeof FORTRESS_ZONES)[number];

/** Territory Fortresses (GDD §11). DESIGN-TODO: every number is a balancing value. */
export const FORTRESS = {
  /**
   * NPC garrison per fortress: Sumbawa Barat weakest (a few attacks of a mid army),
   * Sumbawa Timur medium, Tambora strongest.
   */
  npcGarrison: {
    sumbawa_west: [s('infantry', 1, 120), s('vehicle', 1, 80), s('artillery', 1, 80), s('infantry', 2, 30)],
    sumbawa_east: [s('infantry', 2, 150), s('vehicle', 2, 100), s('artillery', 2, 100)],
    tambora: [s('infantry', 2, 150), s('vehicle', 2, 120), s('artillery', 2, 120), s('infantry', 3, 80), s('vehicle', 3, 50)],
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
