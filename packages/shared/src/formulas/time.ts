/**
 * Scales a game duration by the world time scale.
 * Every timed action (build, train, march...) must pass its raw duration through here.
 *
 * Pure function: the caller (server) supplies `timeScale`; this module never reads env.
 *
 * @param durationMs raw duration in milliseconds (>= 0)
 * @param timeScale  speed multiplier (> 0); 10 means everything runs 10x faster
 * @returns scaled duration in milliseconds, rounded to the nearest whole millisecond
 */
export function scaleDuration(durationMs: number, timeScale: number): number {
  if (!Number.isFinite(durationMs) || durationMs < 0) {
    throw new RangeError(`durationMs must be a finite number >= 0, got ${durationMs}`);
  }
  if (!Number.isFinite(timeScale) || timeScale <= 0) {
    throw new RangeError(`timeScale must be a finite number > 0, got ${timeScale}`);
  }
  return Math.round(durationMs / timeScale);
}
