import { ITEMS, type ItemId, type ItemStack, type SpeedupTarget } from '../config/items';
import { QUEUES, type QueueKind } from '../config/queues';
import { scaleDuration } from './time';

/**
 * Speedups and free finish (Phase 11B-2). Pure functions shared by the server (decides), the
 * client (explains), the bots (precheck) and the balance tool.
 *
 * Time: item durations and the free finish threshold are GAME time. A queue row stores real
 * timestamps, so remaining game time = (endsAt − now) × timeScale, and an item of `s` game seconds
 * moves `endsAt` by scaleDuration(s × 1000, timeScale) real ms.
 */

const MINUTE_S = 60;

/** Whether a speedup item of `target` can be used on `queue`. */
export function speedupFits(target: SpeedupTarget, queue: QueueKind): boolean {
  return target === 'any' || target === queue;
}

/** One kind of matching speedup item the player owns. */
export interface SpeedupStockEntry {
  itemId: ItemId;
  seconds: number;
  /** True for `any` items (used after the specific ones). */
  general: boolean;
  count: number;
}

/** The player's speedup items that fit `queue`, largest first. */
export function speedupStock(owned: readonly { itemId: string; quantity: number }[], queue: QueueKind): SpeedupStockEntry[] {
  const out: SpeedupStockEntry[] = [];
  for (const o of owned) {
    const def = ITEMS[o.itemId as ItemId];
    if (!def || def.effect.kind !== 'speedup' || o.quantity <= 0) continue;
    if (!speedupFits(def.effect.target, queue)) continue;
    out.push({ itemId: def.id as ItemId, seconds: def.effect.seconds, general: def.effect.target === 'any', count: o.quantity });
  }
  return out.sort((a, b) => b.seconds - a.seconds || Number(a.general) - Number(b.general) || a.itemId.localeCompare(b.itemId));
}

/** Remaining GAME ms of a queue row (0 when due). */
export function remainingGameMs(endsAtMs: number, nowMs: number, timeScale: number): number {
  return Math.max(0, endsAtMs - nowMs) * timeScale;
}

export type SpeedupMode = 'finish' | 'no_waste';

export interface SpeedupPlan {
  items: ItemStack[];
  /** Game seconds of the chosen items. */
  totalSeconds: number;
  /** Game seconds beyond the remaining time (lost). */
  wasteSeconds: number;
  /** The queue finishes with these items. */
  finishes: boolean;
}

interface Cell {
  general: number;
  total: number;
  counts: number[];
}

const better = (a: Cell, b: Cell | null) => !b || a.general < b.general || (a.general === b.general && a.total < b.total);

/**
 * Automatic choice ("Pakai otomatis"), never from the client:
 * - `finish`: Σ ≥ remaining with (1) least waste, (2) fewest general items, (3) fewest items.
 *   Not enough items → every matching item, `finishes: false`.
 * - `no_waste`: Σ ≤ remaining, (1) largest Σ, then (2) and (3). Can be empty.
 * Remaining time is rounded UP to a whole minute for `finish` (it must finish) and DOWN for
 * `no_waste` (it must never waste). Item durations are whole minutes (checked in config tests).
 * Bounded knapsack over minutes with binary splitting: ≤ (R + largest item) cells × Σ log(count).
 */
export function planSpeedup(remainingMs: number, stock: readonly SpeedupStockEntry[], mode: SpeedupMode): SpeedupPlan {
  const remainingS = Math.max(0, remainingMs) / 1000;
  const R = mode === 'finish' ? Math.ceil(remainingS / MINUTE_S - 1e-9) : Math.floor(remainingS / MINUTE_S + 1e-9);
  const kinds = stock.filter((s) => s.count > 0 && s.seconds > 0);
  const size = kinds.map((k) => Math.round(k.seconds / MINUTE_S));
  const stockMinutes = kinds.reduce((sum, k, i) => sum + size[i]! * k.count, 0);
  const result = (counts: number[]): SpeedupPlan => {
    const items = kinds.map((k, i) => ({ itemId: k.itemId, count: counts[i]! })).filter((s) => s.count > 0);
    const totalSeconds = kinds.reduce((sum, k, i) => sum + k.seconds * counts[i]!, 0);
    return { items, totalSeconds, wasteSeconds: Math.max(0, totalSeconds - remainingS), finishes: totalSeconds >= remainingS };
  };
  if (R === 0) return result(kinds.map(() => 0));
  if (mode === 'finish' && stockMinutes < R) return result(kinds.map((k) => k.count));
  if (mode === 'no_waste' && stockMinutes <= R) return result(kinds.map((k) => k.count));

  const maxSize = Math.max(...size);
  const cap = mode === 'finish' ? R + maxSize - 1 : R;
  const cells: (Cell | null)[] = new Array(cap + 1).fill(null);
  cells[0] = { general: 0, total: 0, counts: kinds.map(() => 0) };
  kinds.forEach((kind, i) => {
    let left = Math.min(kind.count, Math.ceil(cap / size[i]!));
    for (let piece = 1; left > 0; piece *= 2) {
      const n = Math.min(piece, left);
      left -= n;
      const w = size[i]! * n;
      for (let s = cap; s >= w; s--) {
        const from = cells[s - w];
        if (!from) continue;
        const cand: Cell = { general: from.general + (kind.general ? n : 0), total: from.total + n, counts: from.counts.slice() };
        cand.counts[i]! += n;
        if (better(cand, cells[s]!)) cells[s] = cand;
      }
    }
  });
  if (mode === 'finish') {
    for (let s = R; s <= cap; s++) if (cells[s]) return result(cells[s]!.counts);
    return result(kinds.map((k) => k.count));
  }
  for (let s = R; s >= 0; s--) if (cells[s]) return result(cells[s]!.counts);
  return result(kinds.map(() => 0));
}

/** Game seconds of a set of speedup items (manual choice). */
export function speedupItemsSeconds(items: readonly ItemStack[]): number {
  let total = 0;
  for (const s of items) {
    const def = ITEMS[s.itemId as ItemId];
    if (def && def.effect.kind === 'speedup') total += def.effect.seconds * s.count;
  }
  return total;
}

export interface SpeedupOutcome {
  /** New real end (never before `now`). */
  endsAtMs: number;
  /** Real ms `endsAt` moved. */
  reductionRealMs: number;
  /** Game ms left after the speedup. */
  remainingGameMs: number;
  /** Game ms of the items beyond what was left (lost). */
  wasteGameMs: number;
  finished: boolean;
}

/** What `gameSeconds` of speedup does to a row ending at `endsAtMs` (real) at `nowMs`. */
export function applySpeedup(endsAtMs: number, nowMs: number, gameSeconds: number, timeScale: number): SpeedupOutcome {
  const reductionRealMs = scaleDuration(gameSeconds * 1000, timeScale);
  const remainingReal = Math.max(0, endsAtMs - nowMs);
  const newEnd = Math.max(nowMs, endsAtMs - reductionRealMs);
  const left = Math.max(0, newEnd - nowMs);
  return {
    endsAtMs: newEnd,
    reductionRealMs: Math.min(reductionRealMs, remainingReal),
    remainingGameMs: left * timeScale,
    wasteGameMs: Math.max(0, gameSeconds * 1000 - remainingReal * timeScale),
    finished: newEnd <= nowMs,
  };
}

/** Free finish threshold in real ms for this world speed. */
export function freeFinishRealMs(timeScale: number, thresholdSeconds: number = QUEUES.freeFinishSeconds): number {
  return scaleDuration(thresholdSeconds * 1000, timeScale);
}

/** A build row can be finished for free now (remaining real time ≤ scaled threshold). */
export function canFreeFinish(endsAtMs: number, nowMs: number, timeScale: number, thresholdSeconds: number = QUEUES.freeFinishSeconds): boolean {
  return endsAtMs - nowMs <= freeFinishRealMs(timeScale, thresholdSeconds);
}

/** The picker warns: waste above `wasteWarnShare` of the items AND above `wasteWarnSeconds`. */
export function isWastefulSpeedup(totalSeconds: number, wasteSeconds: number): boolean {
  return wasteSeconds > QUEUES.wasteWarnSeconds && wasteSeconds > QUEUES.wasteWarnShare * totalSeconds;
}

// ---- Build slots ----

/** Build slots open for a city (1, or 2 once the second queue is unlocked). */
export function buildSlotCount(secondQueueUnlocked: boolean): number {
  return secondQueueUnlocked ? QUEUES.maxBuildSlots : 1;
}

/** The HQ level opens the second build queue (permanent once set). */
export function unlocksSecondQueue(hqLevel: number): boolean {
  return hqLevel >= QUEUES.secondBuildQueueHqLevel;
}

/** Lowest free slot number (1-based), or null when every open slot is busy. */
export function freeBuildSlot(busySlots: readonly number[], secondQueueUnlocked: boolean): number | null {
  for (let slot = 1; slot <= buildSlotCount(secondQueueUnlocked); slot++) if (!busySlots.includes(slot)) return slot;
  return null;
}

/** Number of open build slots that are empty right now. */
export function freeBuildSlotCount(busySlots: readonly number[], secondQueueUnlocked: boolean): number {
  let free = 0;
  for (let slot = 1; slot <= buildSlotCount(secondQueueUnlocked); slot++) if (!busySlots.includes(slot)) free++;
  return free;
}

/** checkBuild/checkUpgrade queue input from a city snapshot (two slots). */
export function buildQueueInput(state: { queues: readonly { slot: number; buildingId: string }[]; secondQueueUnlocked: boolean }): { freeSlots: number; busyBuildingIds: string[] } {
  const busy = state.queues.map((q) => q.slot);
  return { freeSlots: freeBuildSlotCount(busy, state.secondQueueUnlocked), busyBuildingIds: state.queues.map((q) => q.buildingId) };
}
