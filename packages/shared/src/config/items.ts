import type { ResourceKey } from './resources';

/**
 * Items (Phase 11B-1, GDD §5 "Item"). Data only: effects run through a handler per `effect.kind`
 * on the server (apps/server/src/items/effects.ts), so new kinds (hero items v1.5, event rewards
 * v1.6) only add a kind, a handler and entries here — no database change.
 *
 * Names and descriptions: i18n keys `items.<id>.name` / `items.<id>.desc`. Icons: `iconKey` in
 * the client manifest (`itemIcons`). Speedup durations are GAME time (converted to real time with
 * scaleDuration on the server).
 */

export const ITEM_CATEGORIES = ['speedup', 'resource', 'stamina', 'chest'] as const;
export type ItemCategory = (typeof ITEM_CATEGORIES)[number];
export const ITEM_RARITIES = ['common', 'uncommon', 'rare', 'epic'] as const;
export type ItemRarity = (typeof ITEM_RARITIES)[number];
export const SPEEDUP_TARGETS = ['any', 'build', 'train', 'heal'] as const;
export type SpeedupTarget = (typeof SPEEDUP_TARGETS)[number];

export type ItemEffect =
  | { kind: 'speedup'; target: SpeedupTarget; seconds: number }
  | { kind: 'resource'; resource: ResourceKey; amount: number }
  | { kind: 'chest'; lootTableId: LootTableId }
  /** Phase 11B-1c: adds stamina (may go above the maximum). */
  | { kind: 'stamina'; amount: number };
export type ItemEffectKind = ItemEffect['kind'];

export interface ItemDef {
  id: string;
  category: ItemCategory;
  rarity: ItemRarity;
  /** Icon in the client manifest (`itemIcons`). */
  iconKey: string;
  stackable: boolean;
  effect: ItemEffect;
}

const speedup = <I extends string>(id: I, target: SpeedupTarget, seconds: number, rarity: ItemRarity): ItemDef & { id: I } => ({
  id,
  category: 'speedup',
  rarity,
  iconKey: `speedup_${target}`,
  stackable: true,
  effect: { kind: 'speedup', target, seconds },
});
const pack = <I extends string>(id: I, resource: ResourceKey, amount: number, rarity: ItemRarity): ItemDef & { id: I } => ({
  id,
  category: 'resource',
  rarity,
  iconKey: `resource_${resource}`,
  stackable: true,
  effect: { kind: 'resource', resource, amount },
});
const potion = <I extends string>(id: I, amount: number, rarity: ItemRarity): ItemDef & { id: I } => ({
  id,
  category: 'stamina',
  rarity,
  iconKey: 'stamina',
  stackable: true,
  effect: { kind: 'stamina', amount },
});
const chest = <I extends string>(id: I, lootTableId: LootTableId, rarity: ItemRarity): ItemDef & { id: I } => ({
  id,
  category: 'chest',
  rarity,
  iconKey: id,
  stackable: true,
  effect: { kind: 'chest', lootTableId },
});

const MIN = 60;
const HOUR = 3600;

export const ITEM_LIST = [
  // General speedups (any queue).
  speedup('speed_any_1m', 'any', 1 * MIN, 'common'),
  speedup('speed_any_5m', 'any', 5 * MIN, 'common'),
  speedup('speed_any_15m', 'any', 15 * MIN, 'uncommon'),
  speedup('speed_any_1h', 'any', 1 * HOUR, 'rare'),
  speedup('speed_any_3h', 'any', 3 * HOUR, 'rare'),
  speedup('speed_any_8h', 'any', 8 * HOUR, 'epic'),
  // Queue-specific speedups.
  speedup('speed_build_5m', 'build', 5 * MIN, 'common'),
  speedup('speed_build_15m', 'build', 15 * MIN, 'uncommon'),
  speedup('speed_build_1h', 'build', 1 * HOUR, 'rare'),
  speedup('speed_train_15m', 'train', 15 * MIN, 'uncommon'),
  speedup('speed_train_1h', 'train', 1 * HOUR, 'rare'),
  speedup('speed_train_3h', 'train', 3 * HOUR, 'rare'),
  speedup('speed_heal_5m', 'heal', 5 * MIN, 'common'),
  speedup('speed_heal_15m', 'heal', 15 * MIN, 'uncommon'),
  speedup('speed_heal_1h', 'heal', 1 * HOUR, 'rare'),
  // Resource packs (small ≈ 1 h, medium ≈ 5 h of one resource at HQ 5). May exceed the
  // warehouse (decided 2026-11-13): the surplus is not protected and production of that
  // resource stops until it falls below capacity again.
  pack('res_food_s', 'food', 2000, 'common'),
  pack('res_food_m', 'food', 10_000, 'uncommon'),
  pack('res_obsidian_s', 'obsidian', 2000, 'common'),
  pack('res_obsidian_m', 'obsidian', 10_000, 'uncommon'),
  pack('res_sulfur_s', 'sulfur', 800, 'common'),
  pack('res_sulfur_m', 'sulfur', 4000, 'uncommon'),
  pack('res_geo_s', 'geothermal', 300, 'uncommon'),
  pack('res_geo_m', 'geothermal', 1500, 'rare'),
  // Stamina potions (Phase 11B-1c). Not in any loot table or pack yet: candidates for quest and
  // daily mission rewards (11E). DESIGN-TODO: amounts follow the first STAMINA.max estimate (20% / 50%).
  potion('stamina_s', 24, 'uncommon'),
  potion('stamina_m', 60, 'rare'),
  // Chests.
  chest('chest_ash', 'chest_ash', 'uncommon'),
  chest('chest_ember', 'chest_ember', 'rare'),
] as const satisfies readonly ItemDef[];

export type ItemId = (typeof ITEM_LIST)[number]['id'];
export const ITEM_IDS = ITEM_LIST.map((i) => i.id) as readonly ItemId[];
export const ITEMS: Readonly<Record<ItemId, ItemDef>> = Object.fromEntries(ITEM_LIST.map((i) => [i.id, i])) as Record<ItemId, ItemDef>;

export function isItemId(value: string): value is ItemId {
  return Object.hasOwn(ITEMS, value);
}

/** A number of one item (grants, loot, packs). */
export interface ItemStack {
  itemId: ItemId;
  count: number;
}

// ---------------------------------------------------------------------------------------------
// Loot tables

export const LOOT_TABLE_IDS = ['chest_ash', 'chest_ember'] as const;
export type LootTableId = (typeof LOOT_TABLE_IDS)[number];

export interface LootTable {
  /** Independent weighted draws. */
  rolls: number;
  entries: readonly { itemId: ItemId; weight: number; count?: number }[];
  /** At least one drawn item has this rarity or better (the last roll is redrawn from those). */
  guaranteeRarity?: ItemRarity;
}

export const LOOT_TABLES: Readonly<Record<LootTableId, LootTable>> = {
  chest_ash: {
    // Phase 11B-2 (speedup budget, checkpoint 2): 1 draw (was 2), same weights. The chance per camp
    // level (CAMP_ITEM_DROPS) is unchanged and still rises with the level.
    rolls: 1,
    entries: [
      // Phase 11B-2 (9a): speedups only (resource packs removed; their weight went to the
      // build / train / heal speedups). expectedLootResources still counts packs if any return.
      { itemId: 'speed_any_5m', weight: 30 },
      { itemId: 'speed_any_15m', weight: 15 },
      { itemId: 'speed_build_5m', weight: 23 },
      { itemId: 'speed_train_15m', weight: 16 },
      { itemId: 'speed_heal_5m', weight: 14 },
      { itemId: 'speed_any_1h', weight: 2 },
    ],
  },
  chest_ember: {
    // Phase 11B-2 (speedup budget, checkpoint 2): 2 draws (was 3), at least one uncommon (was rare),
    // no 3 h / 8 h speedups (kept for 11E rewards), 1 h rare. Resource packs keep their expected count
    // per chest (0.96). Report: docs/BALANCING_REPORT.md "Fase 11B-2".
    rolls: 2,
    guaranteeRarity: 'uncommon',
    entries: [
      { itemId: 'speed_any_5m', weight: 14 },
      { itemId: 'speed_any_15m', weight: 21 },
      { itemId: 'speed_build_15m', weight: 7 },
      { itemId: 'speed_train_15m', weight: 4 },
      { itemId: 'speed_any_1h', weight: 6 },
      { itemId: 'res_food_m', weight: 12 },
      { itemId: 'res_obsidian_m', weight: 12 },
      { itemId: 'res_sulfur_m', weight: 9 },
      { itemId: 'res_geo_s', weight: 15 },
    ],
  },
};

// ---------------------------------------------------------------------------------------------
// Sources (Phase 11B-1; quests and daily missions follow in 11E)

/** Given to a new account when its city is created (grant key "starter_pack"). */
export const STARTER_PACK: readonly ItemStack[] = [
  { itemId: 'speed_any_5m', count: 5 },
  { itemId: 'speed_any_15m', count: 3 },
  { itemId: 'speed_any_1h', count: 2 },
  { itemId: 'speed_build_15m', count: 3 },
  { itemId: 'speed_train_15m', count: 2 },
  { itemId: 'speed_heal_15m', count: 2 },
  { itemId: 'res_food_s', count: 2 },
  { itemId: 'res_obsidian_s', count: 2 },
  { itemId: 'chest_ash', count: 1 },
];

/** Once to every account that existed before v1.1 (grant key "update_v1_1"); same as the starter pack. */
export const UPDATE_V1_1_PACK: readonly ItemStack[] = STARTER_PACK;

/** Fixed idempotency keys of one-off grants. */
export const GRANT_KEYS = { starterPack: 'starter_pack', updateV1_1: 'update_v1_1' } as const;

/**
 * Ash Walker camp victories (index 0 = camp level 1): chance of one `chest_ash`, and from level 6 a
 * second independent chance of another one.
 */
export const CAMP_ITEM_DROPS: readonly { chance: number; secondChance: number }[] = [
  { chance: 0.15, secondChance: 0 },
  { chance: 0.2, secondChance: 0 },
  { chance: 0.25, secondChance: 0 },
  { chance: 0.35, secondChance: 0 },
  { chance: 0.45, secondChance: 0 },
  { chance: 0.55, secondChance: 0.1 },
  { chance: 0.65, secondChance: 0.1 },
  { chance: 0.8, secondChance: 0.1 },
];

/** Eruption Material (Ring of Fire's Wrath): chests for gathering it home or taking it in battle. */
export const ERUPTION_ITEM_REWARDS = {
  /** A gather march that delivers Material home. */
  gathered: [{ itemId: 'chest_ember', count: 1 }] as readonly ItemStack[],
  /** Extra when the march came home with a full load (carry limit reached or point emptied). */
  fullLoadBonus: [{ itemId: 'chest_ember', count: 1 }] as readonly ItemStack[],
  /** Winning an attack on a gatherer at a Material point. */
  captured: [{ itemId: 'chest_ember', count: 1 }] as readonly ItemStack[],
} as const;

/** Inventory limits. */
export const INVENTORY = {
  /** Most of one item a single use request may open or apply (resource packs, chests). */
  maxUseCount: 100,
} as const;
