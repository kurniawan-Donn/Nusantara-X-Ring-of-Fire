import { isItemId, mergeItemStacks, type InventoryEntry, type InventoryResponse, type ItemSource, type ItemStack } from '@nusantarax/shared';
import type { Db } from '../city/engine';

/**
 * Inventory storage (Phase 11B-1). Every change of a count goes through `changeItem`, which keeps
 * the stack row and writes one ledger row for an operation. `grantItems` is the single entry for
 * rewards (camps, Eruption Material, packs, quests 11E, events); with an idempotency key a repeat
 * returns the first result and grants nothing.
 */

/** Thrown when a count would drop below zero (the transaction is rolled back). */
export class ItemNotOwnedError extends Error {
  constructor(readonly itemId: string) {
    super(`item ${itemId} not owned`);
  }
}

export interface GrantResult {
  operationId: string;
  items: ItemStack[];
  /** The idempotency key was used before: nothing was granted now. */
  replayed: boolean;
}

/** Adds `delta` (±) to one item of a player; returns the new count. Never goes below zero. */
export async function changeItem(db: Db, playerId: string, itemId: string, delta: number, operationId: string, at: Date): Promise<number> {
  const row = await db.inventoryItem.findUnique({ where: { playerId_itemId_expiryKey: { playerId, itemId, expiryKey: '' } } });
  const balance = (row?.quantity ?? 0) + delta;
  if (balance < 0) throw new ItemNotOwnedError(itemId);
  if (row && balance === 0) await db.inventoryItem.delete({ where: { id: row.id } });
  else if (row) await db.inventoryItem.update({ where: { id: row.id }, data: { quantity: balance } });
  else if (balance > 0) await db.inventoryItem.create({ data: { playerId, itemId, quantity: balance } });
  await db.itemLedger.create({ data: { operationId, playerId, itemId, delta, balance, createdAt: at } });
  return balance;
}

/** Stored result of an operation with this idempotency key, or null. */
export async function findOperation(db: Db, playerId: string, idempotencyKey: string) {
  return db.itemOperation.findUnique({ where: { playerId_idempotencyKey: { playerId, idempotencyKey } } });
}

/**
 * Gives items to a player (inside the caller's transaction). With `idempotencyKey` the grant
 * happens at most once per player and key.
 */
export async function grantItems(
  db: Db,
  playerId: string,
  items: readonly ItemStack[],
  source: ItemSource,
  at: Date,
  options: { idempotencyKey?: string; reference?: string; kind?: 'grant' | 'dev' } = {},
): Promise<GrantResult> {
  if (options.idempotencyKey) {
    const previous = await findOperation(db, playerId, options.idempotencyKey);
    if (previous) return { operationId: previous.id, items: (JSON.parse(previous.result) as { items: ItemStack[] }).items, replayed: true };
  }
  const merged = mergeItemStacks(items);
  const operation = await db.itemOperation.create({
    data: {
      playerId,
      kind: options.kind ?? 'grant',
      source,
      reference: options.reference ?? null,
      idempotencyKey: options.idempotencyKey ?? null,
      result: JSON.stringify({ items: merged }),
      createdAt: at,
    },
  });
  for (const s of merged) await changeItem(db, playerId, s.itemId, s.count, operation.id, at);
  return { operationId: operation.id, items: merged, replayed: false };
}

/** Items of a player (known items only, by item id) and the badge count. */
export async function readInventory(db: Db, playerId: string): Promise<InventoryResponse> {
  const [rows, player] = await Promise.all([
    db.inventoryItem.findMany({ where: { playerId, quantity: { gt: 0 } }, orderBy: { itemId: 'asc' } }),
    db.player.findUnique({ where: { id: playerId }, select: { inventorySeenAt: true } }),
  ]);
  const items: InventoryEntry[] = [];
  for (const r of rows) if (isItemId(r.itemId)) items.push({ itemId: r.itemId, quantity: r.quantity });
  return { items, unseen: await unseenCount(db, playerId, player?.inventorySeenAt ?? null) };
}

/**
 * Items received since the inventory was last opened (granted, not opened from a chest by the
 * player, who sees that result right away).
 */
export async function unseenCount(db: Db, playerId: string, since: Date | null): Promise<number> {
  const sum = await db.itemLedger.aggregate({
    where: { playerId, delta: { gt: 0 }, ...(since ? { createdAt: { gt: since } } : {}), operation: { kind: 'grant', source: { not: 'chest_open' } } },
    _sum: { delta: true },
  });
  return sum._sum.delta ?? 0;
}

export async function markInventorySeen(db: Db, playerId: string, at: Date): Promise<void> {
  await db.player.update({ where: { id: playerId }, data: { inventorySeenAt: at } });
}

/** Count of one item (0 when none). */
export async function itemCount(db: Db, playerId: string, itemId: string): Promise<number> {
  const row = await db.inventoryItem.findUnique({ where: { playerId_itemId_expiryKey: { playerId, itemId, expiryKey: '' } } });
  return row?.quantity ?? 0;
}
