import { describe, expect, it } from 'vitest';
import { CAMP_ITEM_DROPS, ITEM_IDS, ITEMS, LOOT_TABLE_IDS, LOOT_TABLES, STARTER_PACK, UPDATE_V1_1_PACK, isItemId } from '../config/items';
import { createRng } from '../map/random';
import { campItemDrop, eruptionGatherItems, expectedCampChests, expectedLootItems, expectedLootSpeedupSeconds, mergeItemStacks, rollLoot, rollLootTimes, speedupSeconds } from './items';

describe('item config (Phase 11B-1)', () => {
  it('has unique ids that match their keys, and valid effects', () => {
    expect(new Set(ITEM_IDS).size).toBe(ITEM_IDS.length);
    for (const id of ITEM_IDS) {
      const item = ITEMS[id];
      expect(item.id).toBe(id);
      if (item.effect.kind === 'speedup') expect(item.effect.seconds % 60, id).toBe(0);
      if (item.effect.kind === 'resource') expect(item.effect.amount).toBeGreaterThan(0);
      if (item.effect.kind === 'chest') expect(LOOT_TABLE_IDS).toContain(item.effect.lootTableId);
      expect(item.category === item.effect.kind || (item.category === 'speedup' && item.effect.kind === 'speedup')).toBe(true);
    }
    expect(isItemId('speed_any_5m')).toBe(true);
    expect(isItemId('nope')).toBe(false);
  });

  it('loot tables, packs and drops only use existing items with positive weights', () => {
    for (const id of LOOT_TABLE_IDS) {
      expect(LOOT_TABLES[id].rolls).toBeGreaterThan(0);
      for (const e of LOOT_TABLES[id].entries) {
        expect(isItemId(e.itemId)).toBe(true);
        expect(e.weight).toBeGreaterThan(0);
      }
    }
    for (const s of [...STARTER_PACK, ...UPDATE_V1_1_PACK]) expect(isItemId(s.itemId) && s.count > 0).toBe(true);
    expect(CAMP_ITEM_DROPS).toHaveLength(8);
    for (let i = 1; i < CAMP_ITEM_DROPS.length; i++) expect(expectedCampChests(i + 1)).toBeGreaterThanOrEqual(expectedCampChests(i));
  });
});

describe('item formulas (Phase 11B-1)', () => {
  it('rolls loot deterministically from the seed', () => {
    expect(rollLoot('chest_ash', createRng(5))).toEqual(rollLoot('chest_ash', createRng(5)));
    const loot = rollLoot('chest_ash', createRng(7));
    expect(loot.reduce((s, x) => s + x.count, 0)).toBe(LOOT_TABLES.chest_ash.rolls);
  });

  it('the ember chest always holds at least one uncommon-or-better item (Phase 11B-2), never 3 h / 8 h', () => {
    expect(LOOT_TABLES.chest_ember.guaranteeRarity).toBe('uncommon');
    for (let seed = 0; seed < 300; seed++) {
      const loot = rollLoot('chest_ember', createRng(seed));
      expect(loot.some((s) => ['uncommon', 'rare', 'epic'].includes(ITEMS[s.itemId].rarity)), `seed ${seed}`).toBe(true);
      expect(loot.some((s) => s.itemId === 'speed_any_3h' || s.itemId === 'speed_any_8h')).toBe(false);
    }
  });

  it('draw frequencies follow the weights', () => {
    const rng = createRng(1);
    const counts = new Map<string, number>();
    const n = 20_000;
    for (let i = 0; i < n; i++) for (const s of rollLoot('chest_ash', rng)) counts.set(s.itemId, (counts.get(s.itemId) ?? 0) + s.count);
    const total = LOOT_TABLES.chest_ash.entries.reduce((s, e) => s + e.weight, 0);
    for (const e of LOOT_TABLES.chest_ash.entries) {
      const expected = (e.weight / total) * n * LOOT_TABLES.chest_ash.rolls;
      expect(Math.abs((counts.get(e.itemId) ?? 0) - expected) / expected, e.itemId).toBeLessThan(0.12);
    }
  });

  it('camp drops match the chances', () => {
    const rng = createRng(3);
    for (const level of [1, 5, 8]) {
      let chests = 0;
      const n = 20_000;
      for (let i = 0; i < n; i++) chests += campItemDrop(level, rng).reduce((s, x) => s + x.count, 0);
      expect(chests / n).toBeCloseTo(expectedCampChests(level), 1);
    }
    expect(campItemDrop(0, () => 0)).toEqual([{ itemId: 'chest_ash', count: 1 }]);
    expect(campItemDrop(1, () => 0.99)).toEqual([]);
    expect(campItemDrop(8, () => 0)).toEqual([{ itemId: 'chest_ash', count: 2 }]);
  });

  it('merges stacks and adds up speedups', () => {
    expect(mergeItemStacks([{ itemId: 'speed_any_5m', count: 2 }, { itemId: 'res_food_s', count: 1 }, { itemId: 'speed_any_5m', count: 3 }, { itemId: 'chest_ash', count: 0 }])).toEqual([
      { itemId: 'speed_any_5m', count: 5 },
      { itemId: 'res_food_s', count: 1 },
    ]);
    expect(speedupSeconds(STARTER_PACK)).toBe(5 * 300 + 3 * 900 + 2 * 3600 + 3 * 900 + 2 * 900 + 2 * 900);
    expect(eruptionGatherItems(false)).toEqual([{ itemId: 'chest_ember', count: 1 }]);
    expect(eruptionGatherItems(true)).toEqual([{ itemId: 'chest_ember', count: 2 }]);
    expect(rollLootTimes('chest_ash', 3, createRng(2)).reduce((s, x) => s + x.count, 0)).toBe(3 * LOOT_TABLES.chest_ash.rolls);
    expect(expectedLootSpeedupSeconds('chest_ember')).toBeGreaterThan(expectedLootSpeedupSeconds('chest_ash'));
  });
});

describe('expectedLootItems (Phase 11B-2)', () => {
  it('matches rollLoot over many openings, guarantee included', () => {
    for (const table of ['chest_ash', 'chest_ember'] as const) {
      const rng = createRng(77);
      const n = 40_000;
      const seen = new Map<string, number>();
      for (let i = 0; i < n; i++) for (const s of rollLoot(table, rng)) seen.set(s.itemId, (seen.get(s.itemId) ?? 0) + s.count);
      for (const [id, expected] of Object.entries(expectedLootItems(table))) {
        expect((seen.get(id) ?? 0) / n).toBeCloseTo(expected ?? 0, 1);
      }
      const totalExpected = Object.values(expectedLootItems(table)).reduce((a, b) => a + (b ?? 0), 0);
      expect(totalExpected).toBeCloseTo(LOOT_TABLES[table].rolls, 6);
    }
  });
});
