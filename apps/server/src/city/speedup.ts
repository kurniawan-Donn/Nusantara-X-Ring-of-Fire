import {
  applySpeedup,
  canFreeFinish,
  isWastefulSpeedup,
  ITEMS,
  mergeItemStacks,
  planSpeedup,
  remainingGameMs,
  speedupFits,
  speedupStock,
  type CompletedItem,
  type ItemId,
  type ItemStack,
  type QueueKind,
  type SpeedupBlockReason,
  type SpeedupMode,
  type SpeedupPreview,
  type SpeedupQueue,
} from '@nusantarax/shared';
import { readInventory, changeItem, findOperation } from '../items/store';
import { catchUpCity, type Db } from './engine';

/**
 * Speedups and free finish on a queue (Phase 11B-2). Called inside createCityHandler, so the world
 * and the city are already caught up to `at` (step 1 of the plan): a row that finished during that
 * catch-up is gone and nothing is used (`queue_finished`).
 *
 * Then: items checked and taken (ledger, source `speedup`, reference = queue row) → `endsAt` moved by
 * scaleDuration(game seconds) → when it reaches `at`, catchUpCity runs again and finishes the row at
 * `at`, after everything the first catch-up finished. Waste is lost. Cancelling later refunds the
 * resource share only; items never come back.
 */

export interface SpeedupContext {
  tx: Db;
  playerId: string;
  cityId: string;
  at: Date;
  timeScale: number;
}

interface QueueRow {
  kind: QueueKind;
  id: string;
  endsAt: Date;
  speedupMs: number;
}

export type SpeedupOutcome =
  | { ok: true; preview: SpeedupPreview; completed: CompletedItem[]; replayed: boolean }
  | { ok: false; reason: SpeedupBlockReason; preview?: SpeedupPreview };

async function findRow(tx: Db, cityId: string, queue: SpeedupQueue): Promise<QueueRow | null> {
  if (queue.kind === 'build') {
    const row = await tx.buildingUpgrade.findUnique({ where: { cityId_slot: { cityId, slot: queue.slot } } });
    return row && { kind: 'build', id: row.id, endsAt: row.endsAt, speedupMs: row.speedupMs };
  }
  if (queue.kind === 'train') {
    const row = await tx.trainingQueue.findUnique({ where: { cityId } });
    return row && { kind: 'train', id: row.id, endsAt: row.endsAt, speedupMs: row.speedupMs };
  }
  const row = await tx.healingQueue.findUnique({ where: { cityId } });
  return row && { kind: 'heal', id: row.id, endsAt: row.endsAt, speedupMs: row.speedupMs };
}

function previewOf(row: QueueRow, items: ItemStack[], totalSeconds: number, at: Date, timeScale: number): SpeedupPreview {
  const before = remainingGameMs(row.endsAt.getTime(), at.getTime(), timeScale);
  const outcome = applySpeedup(row.endsAt.getTime(), at.getTime(), totalSeconds, timeScale);
  return {
    items,
    totalGameMs: totalSeconds * 1000,
    remainingGameMsBefore: before,
    remainingGameMsAfter: outcome.remainingGameMs,
    wasteGameMs: outcome.wasteGameMs,
    finishes: outcome.finished,
    wasteful: isWastefulSpeedup(totalSeconds, outcome.wasteGameMs / 1000),
  };
}

/** Checks a manual choice: every item a speedup that fits the queue. Returns total game seconds. */
function itemsSeconds(items: readonly ItemStack[], kind: QueueKind): { ok: true; seconds: number } | { ok: false; reason: SpeedupBlockReason } {
  let seconds = 0;
  for (const s of items) {
    const effect = ITEMS[s.itemId as ItemId].effect;
    if (effect.kind !== 'speedup') return { ok: false, reason: 'not_speedup' };
    if (!speedupFits(effect.target, kind)) return { ok: false, reason: 'wrong_target' };
    seconds += effect.seconds * s.count;
  }
  return { ok: true, seconds };
}

async function autoPlan(ctx: SpeedupContext, row: QueueRow, mode: SpeedupMode) {
  const inventory = await readInventory(ctx.tx, ctx.playerId);
  return planSpeedup(remainingGameMs(row.endsAt.getTime(), ctx.at.getTime(), ctx.timeScale), speedupStock(inventory.items, row.kind), mode);
}

/** POST /api/city/speedup/preview: what chosen items or an automatic mode would do. Writes nothing. */
export async function previewSpeedup(
  ctx: SpeedupContext,
  queue: SpeedupQueue,
  choice: { items: ItemStack[] } | { mode: SpeedupMode },
): Promise<SpeedupOutcome> {
  const row = await findRow(ctx.tx, ctx.cityId, queue);
  if (!row) return { ok: false, reason: 'queue_finished' };
  if ('mode' in choice) {
    const plan = await autoPlan(ctx, row, choice.mode);
    return { ok: true, preview: previewOf(row, plan.items, plan.totalSeconds, ctx.at, ctx.timeScale), completed: [], replayed: false };
  }
  const items = mergeItemStacks(choice.items);
  const checked = itemsSeconds(items, row.kind);
  if (!checked.ok) return checked;
  return { ok: true, preview: previewOf(row, items, checked.seconds, ctx.at, ctx.timeScale), completed: [], replayed: false };
}

/**
 * The server's new pick fits inside what the player confirmed: every item of `pick` was in the
 * preview, never more of it. Equal or cheaper (time passed, less is needed) → use it at once.
 */
export function withinPreview(pick: readonly ItemStack[], preview: readonly ItemStack[]): boolean {
  const allowed = new Map(mergeItemStacks(preview).map((s) => [s.itemId, s.count]));
  return mergeItemStacks(pick).every((s) => s.count <= (allowed.get(s.itemId) ?? 0));
}

/** Replay of a stored speedup / free finish (same idempotency key): nothing happens again. */
async function replay(ctx: SpeedupContext, idempotencyKey: string): Promise<SpeedupOutcome | null> {
  const previous = await findOperation(ctx.tx, ctx.playerId, idempotencyKey);
  if (!previous) return null;
  const stored = JSON.parse(previous.result) as { preview?: SpeedupPreview };
  if (!stored.preview) return null;
  return { ok: true, preview: stored.preview, completed: [], replayed: true };
}

/** Moves the row's end, records the speedup, and finishes the row at `at` when it is due now. */
async function shorten(ctx: SpeedupContext, row: QueueRow, gameSeconds: number, via: 'speedup' | 'free_finish'): Promise<CompletedItem[]> {
  const outcome = applySpeedup(row.endsAt.getTime(), ctx.at.getTime(), gameSeconds, ctx.timeScale);
  const data = { endsAt: new Date(outcome.endsAtMs), speedupMs: row.speedupMs + Math.round(outcome.reductionRealMs * ctx.timeScale) };
  if (row.kind === 'build') await ctx.tx.buildingUpgrade.update({ where: { id: row.id }, data });
  else if (row.kind === 'train') await ctx.tx.trainingQueue.update({ where: { id: row.id }, data });
  else await ctx.tx.healingQueue.update({ where: { id: row.id }, data });
  if (!outcome.finished) return [];
  // Only this row can be due now: the catch-up before the mutation finished everything up to `at`.
  const caught = await catchUpCity(ctx.tx, ctx.cityId, ctx.at, ctx.timeScale);
  return caught.completed.map((item) => (item.kind === 'building' || item.kind === 'training' || item.kind === 'healing' ? { ...item, via } : item));
}

/** Uses items on a queue (manual choice, or the automatic plan already resolved by the caller). */
async function useOnRow(ctx: SpeedupContext, row: QueueRow, items: ItemStack[], idempotencyKey: string): Promise<SpeedupOutcome> {
  const checked = itemsSeconds(items, row.kind);
  if (!checked.ok) return checked;
  const inventory = await readInventory(ctx.tx, ctx.playerId);
  for (const s of items) {
    const owned = inventory.items.find((i) => i.itemId === s.itemId)?.quantity ?? 0;
    if (owned < s.count) return { ok: false, reason: 'not_owned' };
  }
  const preview = previewOf(row, items, checked.seconds, ctx.at, ctx.timeScale);
  const operation = await ctx.tx.itemOperation.create({
    data: { playerId: ctx.playerId, kind: 'use', source: 'speedup', reference: row.id, idempotencyKey, result: JSON.stringify({ preview }), createdAt: ctx.at },
  });
  for (const s of items) await changeItem(ctx.tx, ctx.playerId, s.itemId, -s.count, operation.id, ctx.at);
  const completed = await shorten(ctx, row, checked.seconds, 'speedup');
  return { ok: true, preview, completed, replayed: false };
}

/** POST /api/city/speedup */
export async function useSpeedup(ctx: SpeedupContext, queue: SpeedupQueue, items: ItemStack[], idempotencyKey: string): Promise<SpeedupOutcome> {
  const previous = await replay(ctx, idempotencyKey);
  if (previous) return previous;
  const row = await findRow(ctx.tx, ctx.cityId, queue);
  if (!row) return { ok: false, reason: 'queue_finished' };
  return useOnRow(ctx, row, mergeItemStacks(items), idempotencyKey);
}

/**
 * POST /api/city/speedup/auto: the server picks the items (planSpeedup on the player's stock, never
 * a client list). The pick is used when it is the confirmed preview (`expect`) or a part of it;
 * an item that was not in the preview, or more of one, is refused (`plan_changed`) and nothing is used.
 */
export async function useAutoSpeedup(
  ctx: SpeedupContext,
  queue: SpeedupQueue,
  mode: SpeedupMode,
  expect: ItemStack[],
  idempotencyKey: string,
): Promise<SpeedupOutcome> {
  const previous = await replay(ctx, idempotencyKey);
  if (previous) return previous;
  const row = await findRow(ctx.tx, ctx.cityId, queue);
  if (!row) return { ok: false, reason: 'queue_finished' };
  const plan = await autoPlan(ctx, row, mode);
  const preview = previewOf(row, plan.items, plan.totalSeconds, ctx.at, ctx.timeScale);
  if (!withinPreview(plan.items, expect)) return { ok: false, reason: 'plan_changed', preview };
  if (plan.items.length === 0) return { ok: false, reason: 'nothing_to_use', preview };
  return useOnRow(ctx, row, plan.items, idempotencyKey);
}

/**
 * POST /api/city/queue/:slot/free-finish: a build with at most QUEUES.freeFinishSeconds of GAME
 * time left finishes now, without items. Recorded as an operation (no ledger) for idempotency.
 */
export async function freeFinish(ctx: SpeedupContext, slot: number, idempotencyKey: string): Promise<SpeedupOutcome> {
  const previous = await replay(ctx, idempotencyKey);
  if (previous) return previous;
  const row = await findRow(ctx.tx, ctx.cityId, { kind: 'build', slot });
  if (!row) return { ok: false, reason: 'queue_finished' };
  const preview = previewOf(row, [], 0, ctx.at, ctx.timeScale);
  if (!canFreeFinish(row.endsAt.getTime(), ctx.at.getTime(), ctx.timeScale)) return { ok: false, reason: 'free_finish_too_early', preview };
  const done: SpeedupPreview = { ...preview, remainingGameMsAfter: 0, finishes: true };
  await ctx.tx.itemOperation.create({
    data: { playerId: ctx.playerId, kind: 'use', source: 'free_finish', reference: row.id, idempotencyKey, result: JSON.stringify({ preview: done }), createdAt: ctx.at },
  });
  // A free finish covers the whole rest: shorten by more than what is left.
  const completed = await shorten(ctx, row, Math.ceil(preview.remainingGameMsBefore / 1000) + 1, 'free_finish');
  return { ok: true, preview: done, completed, replayed: false };
}
