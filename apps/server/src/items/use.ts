import { ITEMS, type ItemBlockReason, type ItemId, type ItemUseResult, type Rng } from '@nusantarax/shared';
import type { Db } from '../city/engine';
import { effectHandler, ITEM_EFFECTS, type EffectHandlers } from './effects';
import { changeItem, findOperation, itemCount } from './store';

export type UseItemOutcome =
  | { ok: true; itemId: ItemId; count: number; result: ItemUseResult; replayed: boolean }
  | { ok: false; reason: ItemBlockReason };

/**
 * Uses `count` of an item (Phase 11B-1), inside the caller's transaction (the city is already
 * caught up): idempotency check → ownership → take the items → run the effect → store the result.
 * Any throw rolls the whole transaction back, so items are never lost to a failed effect.
 * A repeated `idempotencyKey` returns the stored result and changes nothing.
 */
export async function useItem(
  tx: Db,
  context: { playerId: string; cityId: string; at: Date; timeScale: number; rng: Rng },
  request: { itemId: ItemId; count: number; idempotencyKey: string },
  handlers: EffectHandlers = ITEM_EFFECTS,
): Promise<UseItemOutcome> {
  const { playerId, at } = context;
  const previous = await findOperation(tx, playerId, request.idempotencyKey);
  if (previous) {
    const stored = JSON.parse(previous.result) as { itemId: ItemId; count: number; result: ItemUseResult };
    return { ok: true, ...stored, replayed: true };
  }
  const item = ITEMS[request.itemId];
  const run = effectHandler(item.effect, handlers);
  if (!run) return { ok: false, reason: 'use_on_queue' };
  if ((await itemCount(tx, playerId, request.itemId)) < request.count) return { ok: false, reason: 'not_owned' };

  const operation = await tx.itemOperation.create({
    data: {
      playerId,
      kind: 'use',
      source: item.effect.kind === 'chest' ? 'chest_open' : 'resource_pack',
      idempotencyKey: request.idempotencyKey,
      result: '{}',
      createdAt: at,
    },
  });
  await changeItem(tx, playerId, request.itemId, -request.count, operation.id, at);
  const result = await run({ ...context, tx, count: request.count, operationId: operation.id });
  await tx.itemOperation.update({ where: { id: operation.id }, data: { result: JSON.stringify({ itemId: request.itemId, count: request.count, result }) } });
  return { ok: true, itemId: request.itemId, count: request.count, result, replayed: false };
}
