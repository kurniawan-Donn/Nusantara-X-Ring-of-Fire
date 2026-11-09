import type { ZoneKey } from './zones';

/** Battles (GDD §7) and shields (GDD §10). Starting values for balancing. */
export const COMBAT = {
  /** A battle ends when one side is wiped out or after this many rounds. */
  maxRounds: 6,
  /** Share of casualties that become wounded (the rest die). */
  woundedShare: {
    /** Defending a city — also used for a gathering march that is attacked (DESIGN-TODO). */
    defender: 0.6,
    /** Attacker against a player (city or gathering march). */
    attackerPvp: 0.4,
    /** Attacker against Ash Walker camps (PvE). */
    attackerPve: 0.7,
  },
  /** No player-vs-player attacks from or into these zones (GDD §10). */
  pvpSafeZones: ['lombok_west', 'lombok_east'] as readonly ZoneKey[],
} as const;

export const SHIELD = {
  /** Newcomer shield after migrating to Sumbawa (game time; applied in Phase 7). */
  newcomerMs: 20 * 60_000,
} as const;
