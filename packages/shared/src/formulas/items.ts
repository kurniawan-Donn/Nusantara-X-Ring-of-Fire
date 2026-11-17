import {
  CAMP_ITEM_DROPS,
  ERUPTION_ITEM_REWARDS,
  ITEM_RARITIES,
  ITEMS,
  LOOT_TABLES,
  type ItemId,
  type ItemRarity,
  type ItemStack,
  type LootTable,
  type LootTableId,
} from '../config/items';
import type { Rng } from '../map/random';

/** Item rules (Phase 11B-1), pure: loot draws, drops, stack arithmetic. */

const rarityRank = (r: ItemRarity) => ITEM_RARITIES.indexOf(r);

/** Adds stacks of the same item together (order of first appearance, zero counts dropped). */
export function mergeItemStacks(stacks: readonly ItemStack[]): ItemStack[] {
  const out = new Map<ItemId, number>();
  for (const s of stacks) if (s.count > 0) out.set(s.itemId, (out.get(s.itemId) ?? 0) + s.count);
  return [...out].map(([itemId, count]) => ({ itemId, count }));
}

/** Multiplies a stack list (e.g. a pack granted n times). */
export const scaleItemStacks = (stacks: readonly ItemStack[], times: number): ItemStack[] =>
  mergeItemStacks(stacks.map((s) => ({ itemId: s.itemId, count: s.count * times })));

function draw(entries: LootTable['entries'], rng: Rng): ItemStack {
  const total = entries.reduce((sum, e) => sum + e.weight, 0);
  let roll = rng() * total;
  for (const e of entries) {
    roll -= e.weight;
    if (roll < 0) return { itemId: e.itemId, count: e.count ?? 1 };
  }
  const last = entries[entries.length - 1] as LootTable['entries'][number];
  return { itemId: last.itemId, count: last.count ?? 1 };
}

/**
 * One opening of a loot table: `rolls` weighted draws. With `guaranteeRarity`, when no drawn item
 * reaches that rarity the last draw is redrawn among the entries that do.
 */
export function rollLoot(tableId: LootTableId, rng: Rng): ItemStack[] {
  const table = LOOT_TABLES[tableId];
  const drawn: ItemStack[] = [];
  for (let i = 0; i < table.rolls; i++) drawn.push(draw(table.entries, rng));
  if (table.guaranteeRarity) {
    const min = rarityRank(table.guaranteeRarity);
    const ok = (s: ItemStack) => rarityRank(ITEMS[s.itemId].rarity) >= min;
    if (!drawn.some(ok)) {
      const better = table.entries.filter((e) => rarityRank(ITEMS[e.itemId].rarity) >= min);
      if (better.length > 0) drawn[drawn.length - 1] = draw(better, rng);
    }
  }
  return mergeItemStacks(drawn);
}

/** Opening `count` chests of one table. */
export function rollLootTimes(tableId: LootTableId, count: number, rng: Rng): ItemStack[] {
  const all: ItemStack[] = [];
  for (let i = 0; i < count; i++) all.push(...rollLoot(tableId, rng));
  return mergeItemStacks(all);
}

/** Chests won from an Ash Walker camp of `level` (1-based). */
export function campItemDrop(level: number, rng: Rng): ItemStack[] {
  const drop = CAMP_ITEM_DROPS[Math.min(CAMP_ITEM_DROPS.length, Math.max(1, level)) - 1];
  if (!drop) return [];
  let chests = 0;
  if (rng() < drop.chance) chests++;
  if (drop.secondChance > 0 && rng() < drop.secondChance) chests++;
  return chests > 0 ? [{ itemId: 'chest_ash', count: chests }] : [];
}

/** Expected chests per camp victory (balancing). */
export const expectedCampChests = (level: number): number => {
  const drop = CAMP_ITEM_DROPS[Math.min(CAMP_ITEM_DROPS.length, Math.max(1, level)) - 1];
  return drop ? drop.chance + drop.secondChance : 0;
};

/** Items for Eruption Material brought home (`fullLoad`: the march came home full). */
export function eruptionGatherItems(fullLoad: boolean): ItemStack[] {
  return mergeItemStacks([...ERUPTION_ITEM_REWARDS.gathered, ...(fullLoad ? ERUPTION_ITEM_REWARDS.fullLoadBonus : [])]);
}

/** Total speedup seconds (game time) of some stacks, by target; used by balancing and tests. */
export function speedupSeconds(stacks: readonly ItemStack[]): number {
  let total = 0;
  for (const s of stacks) {
    const e = ITEMS[s.itemId].effect;
    if (e.kind === 'speedup') total += e.seconds * s.count;
  }
  return total;
}

/** Expected resources (all four summed) of one opened chest: resource packs in its table (Phase 11B-2, 9a). */
export function expectedLootResources(tableId: LootTableId): number {
  const table = LOOT_TABLES[tableId];
  const total = table.entries.reduce((sum, e) => sum + e.weight, 0);
  let perDraw = 0;
  for (const e of table.entries) {
    const effect = ITEMS[e.itemId].effect;
    if (effect.kind === 'resource') perDraw += (e.weight / total) * effect.amount * (e.count ?? 1);
  }
  return perDraw * table.rolls;
}

/** Expected resources from the chests of one camp victory (counted in the zone reward ratio). */
export const expectedCampChestResources = (level: number): number => expectedCampChests(level) * expectedLootResources('chest_ash');

/**
 * Exact expected count of every item in one opening of a loot table (Phase 11B-2), guarantee
 * included: when the first `rolls − 1` draws and the last draw all miss the rarity, the last draw is
 * redrawn among the entries that reach it (rollLoot).
 */
export function expectedLootItems(tableId: LootTableId): Partial<Record<ItemId, number>> {
  return expectedLootItemsOf(LOOT_TABLES[tableId]);
}

/** Same for any table (balancing what-ifs on a table that is not in the config). */
export function expectedLootItemsOf(table: LootTable): Partial<Record<ItemId, number>> {
  const total = table.entries.reduce((sum, e) => sum + e.weight, 0);
  const min = table.guaranteeRarity ? rarityRank(table.guaranteeRarity) : -1;
  const reaches = (id: ItemId) => rarityRank(ITEMS[id].rarity) >= min;
  const better = table.entries.filter((e) => reaches(e.itemId));
  const betterWeight = better.reduce((sum, e) => sum + e.weight, 0);
  const missP = table.guaranteeRarity && betterWeight > 0 ? (total - betterWeight) / total : 0;
  // Probability that the earlier draws all missed (only then can the last one be redrawn).
  const earlierMiss = missP ** (table.rolls - 1);
  const out: Partial<Record<ItemId, number>> = {};
  for (const e of table.entries) {
    const p = e.weight / total;
    const count = e.count ?? 1;
    let last = p;
    if (missP > 0) {
      if (reaches(e.itemId)) last = p + earlierMiss * missP * (e.weight / betterWeight);
      else last = p * (1 - earlierMiss);
    }
    out[e.itemId] = ((out[e.itemId] ?? 0) + ((table.rolls - 1) * p + last) * count);
  }
  return out;
}

/** Expected speedup seconds (game time) of one opening of a loot table, guarantee included. */
export function expectedLootSpeedupSeconds(tableId: LootTableId): number {
  let total = 0;
  for (const [id, n] of Object.entries(expectedLootItems(tableId))) {
    const effect = ITEMS[id as ItemId].effect;
    if (effect.kind === 'speedup') total += effect.seconds * (n ?? 0);
  }
  return total;
}
