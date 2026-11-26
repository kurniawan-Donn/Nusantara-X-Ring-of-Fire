/**
 * Game days (Phase 11D; used by the Market quota and the daily missions of 11E).
 *
 * The server keeps one continuous GAME clock: gameNow = gameAnchor + (now − realAnchor) × TIME_SCALE
 * (table GameClock; re-anchored when TIME_SCALE changes, so game time never jumps). A game day starts
 * at `resetHour` local time of `utcOffsetHours`: by default 00.00 WIB (UTC+7), because the main
 * players are in Indonesia. At TIME_SCALE 1 the game clock is the wall clock.
 */
export const GAME_DAY = {
  /** Time zone of the daily reset (hours east of UTC). */
  utcOffsetHours: 7,
  /** Local hour of the reset. */
  resetHour: 0,
} as const;
