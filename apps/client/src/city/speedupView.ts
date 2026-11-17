import {
  applySpeedup,
  canFreeFinish,
  isWastefulSpeedup,
  remainingGameMs,
  speedupItemsSeconds,
  type CityState,
  type ItemStack,
  type SpeedupPreview,
  type SpeedupQueue,
} from '@nusantarax/shared';

/**
 * Pure helpers for the speedup UI (Phase 11B-2). Decision K3: countdowns stay REAL time (they match
 * the clock); item durations, the free finish threshold, the preview and waste are GAME time.
 */

/** The queue row a speedup target points at, or null when it is empty. */
export function queueRow(city: CityState, queue: SpeedupQueue): { startsAt: string; endsAt: string } | null {
  if (queue.kind === 'build') return city.queues.find((q) => q.slot === queue.slot) ?? null;
  if (queue.kind === 'train') return city.trainingQueue;
  return city.healingQueue;
}

/** Game ms left on a queue row at `serverNow` (0 when empty or due). */
export function queueRemainingGameMs(city: CityState, queue: SpeedupQueue, serverNow: number): number {
  const row = queueRow(city, queue);
  return row ? remainingGameMs(Date.parse(row.endsAt), serverNow, city.timeScale) : 0;
}

/** The "Selesaikan gratis" button shows (the server checks again). Build slots only. */
export function showFreeFinish(city: CityState, queue: SpeedupQueue, serverNow: number): boolean {
  if (queue.kind !== 'build') return false;
  const row = queueRow(city, queue);
  return row !== null && Date.parse(row.endsAt) > serverNow && canFreeFinish(Date.parse(row.endsAt), serverNow, city.timeScale);
}

/** Local preview of a manual choice (same pure functions the server uses). */
export function manualPreview(city: CityState, queue: SpeedupQueue, items: ItemStack[], serverNow: number): SpeedupPreview | null {
  const row = queueRow(city, queue);
  if (!row) return null;
  const end = Date.parse(row.endsAt);
  const total = speedupItemsSeconds(items);
  const outcome = applySpeedup(end, serverNow, total, city.timeScale);
  return {
    items: items.filter((s) => s.count > 0),
    totalGameMs: total * 1000,
    remainingGameMsBefore: remainingGameMs(end, serverNow, city.timeScale),
    remainingGameMsAfter: outcome.remainingGameMs,
    wasteGameMs: outcome.wasteGameMs,
    finishes: outcome.finished,
    wasteful: isWastefulSpeedup(total, outcome.wasteGameMs / 1000),
  };
}

/** Stable key of a speedup target (React keys, idempotency key reuse). */
export function queueKey(queue: SpeedupQueue): string {
  return queue.kind === 'build' ? `build-${queue.slot}` : queue.kind;
}
