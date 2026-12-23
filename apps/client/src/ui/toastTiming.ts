/**
 * How long a notice may still be shown. `id` is the client time the notice arrived, so a toast that
 * is mounted again later (City ⇄ Map switch) never replays an old notice.
 */
export function toastRemainingMs(id: number, durationMs: number, now: number): number {
  return Math.max(0, Math.min(durationMs, id + durationMs - now));
}
