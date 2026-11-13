/**
 * Stamina (Phase 11B-1c, GDD "Stamina"): limits how often a player attacks Ash Walker camps.
 * Only camp attacks cost stamina; attacks on players and fortresses, scouting, gathering and
 * garrisons do not. Refill is game time (waits on TIME_SCALE like production).
 *
 * DESIGN-TODO: the numbers below are the first estimate of the plan (variant A); the balance
 * step of 11B-1c replaces them after the user picks variant A or B (decision C4).
 */
export const STAMINA = {
  /** Refill stops at this value (stamina above it, from potions or refunds, is kept). */
  max: 120,
  /** Refill per game hour. */
  regenPerHour: 12,
  /** Cost of one attack on a camp, index 0 = camp level 1. */
  campAttackCost: [2, 4, 6, 10, 16, 25, 38, 55],
} as const;
