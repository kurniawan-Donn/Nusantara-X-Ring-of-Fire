import { z } from 'zod';
import { INVENTORY, ITEM_IDS, type ItemId } from '../config/items';
import { RESOURCE_KEYS } from '../config/resources';

/** Inventory API (Phase 11B-1). Validation messages are i18n keys. */

export const itemIdSchema = z.enum(ITEM_IDS as unknown as [ItemId, ...ItemId[]], { error: 'validation.item.unknown' });
export const itemStackSchema = z.object({ itemId: itemIdSchema, count: z.number().int().positive() });

/** Where items came from or went (ledger `source`). */
export const ITEM_SOURCES = ['starter_pack', 'update_v1_1', 'camp_drop', 'eruption_material', 'chest_open', 'resource_pack', 'speedup', 'free_finish', 'quest', 'daily', 'achievement', 'dev'] as const;
export type ItemSource = (typeof ITEM_SOURCES)[number];

/** Client-made key that makes a use request safe to retry (double clicks, reconnects). */
export const idempotencyKeySchema = z
  .string({ error: 'validation.item.idempotencyKey' })
  .min(8, 'validation.item.idempotencyKey')
  .max(64, 'validation.item.idempotencyKey')
  .regex(/^[A-Za-z0-9_-]+$/, 'validation.item.idempotencyKey');

export const inventoryEntrySchema = z.object({ itemId: itemIdSchema, quantity: z.number().int() });
export type InventoryEntry = z.infer<typeof inventoryEntrySchema>;

export const inventoryResponseSchema = z.object({
  items: z.array(inventoryEntrySchema),
  /** Items received since the inventory was last opened (badge). */
  unseen: z.number().int(),
});
export type InventoryResponse = z.infer<typeof inventoryResponseSchema>;

export const useItemRequestSchema = z.object({
  itemId: itemIdSchema,
  count: z.number({ error: 'validation.item.count' }).int('validation.item.count').min(1, 'validation.item.count').max(INVENTORY.maxUseCount, 'validation.item.count'),
  idempotencyKey: idempotencyKeySchema,
});
export type UseItemRequest = z.infer<typeof useItemRequestSchema>;

export const ITEM_BLOCK_REASONS = ['not_owned', 'use_on_queue'] as const;
export type ItemBlockReason = (typeof ITEM_BLOCK_REASONS)[number];
export const itemBlockedSchema = z.object({ error: z.literal('item_blocked'), reason: z.enum(ITEM_BLOCK_REASONS) });

/** What using an item did. */
export const itemUseResultSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('resource'),
    resource: z.enum(RESOURCE_KEYS),
    /** Amount added. */
    amount: z.number().int(),
    /** The resource is now above warehouse capacity (production of it stops, surplus not protected). */
    overCapacity: z.boolean(),
  }),
  z.object({ kind: z.literal('chest'), items: z.array(itemStackSchema) }),
  /** Phase 11B-1c: stamina added and the stamina after it. */
  z.object({ kind: z.literal('stamina'), amount: z.number(), value: z.number() }),
]);
export type ItemUseResult = z.infer<typeof itemUseResultSchema>;

export const useItemResponseSchema = z.object({
  itemId: itemIdSchema,
  count: z.number().int(),
  result: itemUseResultSchema,
  inventory: inventoryResponseSchema,
  /** A repeated request with the same key: nothing was used again. */
  replayed: z.boolean(),
});
export type UseItemResponse = z.infer<typeof useItemResponseSchema>;

/** Socket `inventory:changed`. */
export const inventoryChangedEventSchema = z.object({
  added: z.array(itemStackSchema),
  removed: z.array(itemStackSchema),
  source: z.enum(ITEM_SOURCES),
  unseen: z.number().int(),
});
export type InventoryChangedEvent = z.infer<typeof inventoryChangedEventSchema>;

// ---------- Dev tools ----------

export const devItemsRequestSchema = z.object({
  /** Target account (default: the caller). Any account, bots included. */
  username: z.string().min(1).max(32).optional(),
  itemId: itemIdSchema,
  /** Positive adds, negative removes (never below zero). */
  delta: z.number().int().min(-10_000).max(10_000),
});
export const devStarterPackRequestSchema = z.object({ username: z.string().min(1).max(32).optional() });

export const itemLedgerEntrySchema = z.object({
  at: z.string(),
  itemId: itemIdSchema,
  delta: z.number().int(),
  balance: z.number().int(),
  source: z.enum(ITEM_SOURCES),
  reference: z.string().nullable(),
});
export type ItemLedgerEntry = z.infer<typeof itemLedgerEntrySchema>;
export const devItemLedgerResponseSchema = z.object({ username: z.string(), entries: z.array(itemLedgerEntrySchema) });
export type DevItemLedgerResponse = z.infer<typeof devItemLedgerResponseSchema>;
