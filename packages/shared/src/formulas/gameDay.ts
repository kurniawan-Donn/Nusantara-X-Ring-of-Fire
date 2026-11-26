import { GAME_DAY } from '../config/gameDay';

/**
 * Game clock and game days (Phase 11D), pure. See config/gameDay.ts.
 *
 * - TIME_SCALE 1: the game clock is the wall clock; a day starts at 00.00 WIB.
 * - TIME_SCALE 10 / 60: a game day lasts 2 h 24 m / 24 m of real time; it starts at 00.00 of the
 *   (faster) game clock, not of the wall clock.
 * - TIME_SCALE changed while the world runs (development): the server re-anchors the clock at the
 *   current game time, so the running day simply goes on at the new speed (no day skipped or repeated).
 */
export const GAME_DAY_MS = 24 * 3_600_000;

export interface GameClock {
  /** Real ms (epoch) and game ms (epoch) of the anchor, and the speed since then. */
  realAnchorMs: number;
  gameAnchorMs: number;
  timeScale: number;
}

/** Game time (epoch ms) at real time `nowMs`. */
export function gameTimeAt(clock: GameClock, nowMs: number): number {
  return clock.gameAnchorMs + (nowMs - clock.realAnchorMs) * clock.timeScale;
}

/** Real time (epoch ms) at game time `gameMs` (inverse of gameTimeAt). */
export function realTimeAt(clock: GameClock, gameMs: number): number {
  return clock.realAnchorMs + (gameMs - clock.gameAnchorMs) / clock.timeScale;
}

/** The clock after a restart with `timeScale` at real time `nowMs`: unchanged if the speed is the same, else re-anchored. */
export function reanchorClock(clock: GameClock | null, nowMs: number, timeScale: number): GameClock {
  if (!clock) return { realAnchorMs: nowMs, gameAnchorMs: nowMs, timeScale };
  if (clock.timeScale === timeScale) return clock;
  return { realAnchorMs: nowMs, gameAnchorMs: gameTimeAt(clock, nowMs), timeScale };
}

/** Game ms of the reset hour offset: a day starts at resetHour local time (utcOffsetHours east of UTC). */
const resetOffsetMs = () => (GAME_DAY.resetHour - GAME_DAY.utcOffsetHours) * 3_600_000;

/** Index of the game day containing game time `gameMs` (0 = the day that starts at the reset hour of 1970-01-01 local). */
export function gameDayIndex(gameMs: number): number {
  return Math.floor((gameMs - resetOffsetMs()) / GAME_DAY_MS);
}

/** Game time (epoch ms) when game day `day` starts. */
export function gameDayStart(day: number): number {
  return day * GAME_DAY_MS + resetOffsetMs();
}

/** Real ms until the next daily reset (what the UI counts down; decision K3: countdowns are real time). */
export function msUntilReset(clock: GameClock, nowMs: number): number {
  const game = gameTimeAt(clock, nowMs);
  const next = gameDayStart(gameDayIndex(game) + 1);
  return Math.max(0, (next - game) / clock.timeScale);
}
