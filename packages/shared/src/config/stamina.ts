/**
 * Stamina (Phase 11B-1c, GDD "Stamina"): limits how often a player attacks Ash Walker camps.
 * Only camp attacks cost stamina; attacks on players and fortresses, scouting, gathering and
 * garrisons do not. Refill is game time (waits on TIME_SCALE like production).
 *
 * Phase 11B-1c variant B (decided 2026-11-13, docs/BALANCING_REPORT.md "Stamina dan hadiah kamp"):
 * a full bar = 10 game hours of refill; costs within 5× (4–20) so a full bar pays for 6–20 camp
 * attacks; the net reward per stamina is about the same from lv4 to lv8 (higher camp levels are
 * worth it through their higher chest chance). A raider earns 1.3–1.4× a gatherer.
 */
export const STAMINA = {
  /** Refill stops at this value (stamina above it, from potions or refunds, is kept). */
  max: 120,
  /** Refill per game hour. */
  regenPerHour: 12,
  /** Cost of one attack on a camp, index 0 = camp level 1. */
  campAttackCost: [4, 4, 6, 10, 16, 17, 19, 20],
} as const;
