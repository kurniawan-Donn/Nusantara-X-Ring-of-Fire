import { describe, expect, it } from 'vitest';
import { startingBuildings } from '../config/cityLayout';
import { PRODUCTION_TABLES } from '../config/productionTables';
import { upgradeCost, warehouseLevelFor } from './buildings';
import { checkBuild, checkUpgrade, type BuildingInstanceRef, type UpgradeCheckInput } from './upgrade';

const rich = { food: 1e6, obsidian: 1e6, sulfur: 1e6, geothermal: 1e6 };
const start = (): BuildingInstanceRef[] => startingBuildings().map((b) => ({ ...b, id: `b-${b.plotId}` }));
const withHq = (level: number, extra: BuildingInstanceRef[] = []) => [...start().map((b) => (b.key === 'hq' ? { ...b, level } : b)), ...extra];
const input = (overrides: Partial<UpgradeCheckInput> = {}): UpgradeCheckInput => ({
  buildings: start(),
  freeSlots: 1,
  busyBuildingIds: [],
  amounts: { food: 2000, obsidian: 2000, sulfur: 500, geothermal: 0 },
  ...overrides,
});

describe('checkUpgrade (one instance)', () => {
  it('allows the HQ in a starting city', () => {
    expect(checkUpgrade(input(), 'b-hq')).toMatchObject({ ok: true, key: 'hq', targetLevel: 2, cost: { food: 480, obsidian: 480 } });
  });

  it('never lets a building exceed the HQ level', () => {
    expect(checkUpgrade(input(), 'b-ash_farm_1')).toMatchObject({ ok: false, reason: 'exceeds_hq', targetLevel: 2, requiredHqLevel: 2 });
    expect(checkUpgrade(input({ buildings: withHq(2) }), 'b-ash_farm_1')).toMatchObject({ ok: true, targetLevel: 2, cost: PRODUCTION_TABLES.ash_farm[1]?.cost });
  });

  it('needs a free build slot', () => {
    expect(checkUpgrade(input({ freeSlots: 0 }), 'b-hq')).toMatchObject({ ok: false, reason: 'no_free_slot' });
  });

  it('never queues the same instance twice (two slots, Phase 11B-2)', () => {
    const hq4 = withHq(4).map((b) => (b.key === 'ash_farm' ? { ...b, level: 2 } : b));
    expect(checkUpgrade(input({ buildings: hq4, freeSlots: 1, busyBuildingIds: ['b-hq'], amounts: rich }), 'b-hq')).toMatchObject({ ok: false, reason: 'same_building' });
    expect(checkUpgrade(input({ buildings: hq4, freeSlots: 1, busyBuildingIds: ['b-hq'], amounts: rich }), 'b-ash_farm_1')).toMatchObject({ ok: true, targetLevel: 3 });
  });

  it('caps levels at the CURRENT HQ level while the HQ is being raised in the other slot', () => {
    // HQ 4 → 5 in slot 1: slot 2 may raise a farm to 4, not to 5.
    const farm4 = withHq(4).map((b) => (b.key === 'ash_farm' ? { ...b, level: 4 } : b));
    const farm3 = withHq(4).map((b) => (b.key === 'ash_farm' ? { ...b, level: 3 } : b));
    const busy = { freeSlots: 1, busyBuildingIds: ['b-hq'], amounts: rich };
    expect(checkUpgrade(input({ ...busy, buildings: farm4 }), 'b-ash_farm_1')).toMatchObject({ ok: false, reason: 'exceeds_hq', requiredHqLevel: 5 });
    expect(checkUpgrade(input({ ...busy, buildings: farm3 }), 'b-ash_farm_1')).toMatchObject({ ok: true, targetLevel: 4 });
  });

  it('reports the shortfall when resources are missing', () => {
    const result = checkUpgrade(input({ amounts: { food: 100, obsidian: 479.9, sulfur: 0, geothermal: 0 } }), 'b-hq');
    expect(result).toMatchObject({ ok: false, reason: 'insufficient_resources', missing: { food: 380, obsidian: 1, sulfur: 0, geothermal: 0 } });
  });

  it('requires Geothermal for level 5+', () => {
    const noGeo = { ...rich, geothermal: 0 };
    expect(checkUpgrade(input({ buildings: withHq(4), amounts: noGeo }), 'b-hq')).toMatchObject({ reason: 'insufficient_resources', missing: { geothermal: 200 } });
  });

  it('stops at level 10, refuses unknown ids and plots still under construction', () => {
    expect(checkUpgrade(input({ buildings: withHq(10), amounts: rich }), 'b-hq')).toEqual({ ok: false, reason: 'max_level', targetLevel: 11 });
    expect(checkUpgrade(input(), 'nope')).toMatchObject({ ok: false, reason: 'not_found' });
    const building: BuildingInstanceRef = { id: 'new', plotId: 'ash_farm_2', key: 'ash_farm', level: 0 };
    expect(checkUpgrade(input({ buildings: withHq(1, [building]) }), 'new')).toMatchObject({ ok: false, reason: 'plot_occupied' });
  });
});

describe('checkBuild (empty plot → level 1)', () => {
  it('builds a second farm and a barracks on open plots', () => {
    expect(checkBuild(input(), 'ash_farm_2')).toMatchObject({ ok: true, key: 'ash_farm', targetLevel: 1, cost: PRODUCTION_TABLES.ash_farm[0]?.cost });
    expect(checkBuild(input(), 'obsidian_mine_2')).toMatchObject({ ok: true, key: 'obsidian_mine' });
    expect(checkBuild(input(), 'spear_barracks')).toMatchObject({ ok: true, key: 'barracks', targetLevel: 1 });
  });

  it('keeps plots locked until their HQ level', () => {
    expect(checkBuild(input(), 'sulfur_refinery_1')).toMatchObject({ ok: false, reason: 'locked', requiredHqLevel: 2 });
    expect(checkBuild(input({ buildings: withHq(2) }), 'sulfur_refinery_2')).toMatchObject({ ok: true });
    expect(checkBuild(input({ buildings: withHq(3), amounts: rich }), 'geothermal_well_1')).toMatchObject({ ok: false, reason: 'locked', requiredHqLevel: 4 });
    expect(checkBuild(input({ buildings: withHq(4), amounts: rich }), 'ash_farm_4')).toMatchObject({ ok: false, reason: 'locked', requiredHqLevel: 5 });
  });

  it('refuses occupied plots, ruins, reserve plots and unknown ids', () => {
    expect(checkBuild(input(), 'ash_farm_1')).toMatchObject({ ok: false, reason: 'plot_occupied' });
    expect(checkBuild(input({ buildings: withHq(10), amounts: rich }), 'cavalry_stable')).toMatchObject({ ok: false, reason: 'plot_unavailable' });
    // Phase 11C: the Survivor Lodge plot is a real building, occupied from the start.
    expect(checkBuild(input(), 'survivor_lodge')).toMatchObject({ ok: false, reason: 'plot_occupied' });
    // Phase 11D: the Ember Market is a building from MARKET.unlockHqLevel.
    expect(checkBuild(input({ buildings: withHq(10), amounts: rich }), 'ember_market')).toMatchObject({ ok: true, key: 'ember_market' });
    expect(checkBuild(input({ buildings: withHq(10), amounts: rich }), 'reserve_1')).toMatchObject({ ok: false, reason: 'plot_unavailable' });
    expect(checkBuild(input(), 'moon_base')).toMatchObject({ ok: false, reason: 'not_found' });
  });

  it('respects the free build slots and the cost', () => {
    expect(checkBuild(input({ freeSlots: 0 }), 'ash_farm_2')).toMatchObject({ ok: false, reason: 'no_free_slot' });
    expect(checkBuild(input({ amounts: { food: 0, obsidian: 0, sulfur: 0, geothermal: 0 } }), 'ash_farm_2')).toMatchObject({ ok: false, reason: 'insufficient_resources' });
  });
});

describe('warehouse_too_small (Phase 11B-1b)', () => {
  const none = { food: 0, obsidian: 0, sulfur: 0, geothermal: 0 };
  const withWarehouse = (hq: number, warehouse: number) =>
    withHq(hq).map((b) => (b.key === 'warehouse' ? { ...b, level: warehouse } : b));

  it('names the smallest Warehouse level that holds the cost', () => {
    // HQ 10 costs 92,790 Food: Warehouse lv7 holds 113,906 (lv6: 75,938).
    expect(warehouseLevelFor(upgradeCost('hq', 10))).toBe(7);
    expect(warehouseLevelFor(none)).toBe(0);
    const result = checkUpgrade(input({ buildings: withWarehouse(9, 3), amounts: none }), 'b-hq');
    expect(result).toMatchObject({ ok: false, reason: 'warehouse_too_small', targetLevel: 10, requiredWarehouseLevel: 7 });
    expect(result.ok === false && result.missing?.food).toBe(92_790);
  });

  it('is plain insufficient_resources once the Warehouse is big enough', () => {
    expect(checkUpgrade(input({ buildings: withWarehouse(9, 7), amounts: none }), 'b-hq')).toMatchObject({ reason: 'insufficient_resources' });
  });

  it('never blocks an affordable upgrade (stock above capacity from packs, K2)', () => {
    expect(checkUpgrade(input({ buildings: withWarehouse(9, 1), amounts: rich }), 'b-hq')).toMatchObject({ ok: true, targetLevel: 10 });
  });

  it('every Warehouse level fits in the capacity of the level below, so it can always be raised', () => {
    for (let level = 2; level <= 10; level++) {
      expect(warehouseLevelFor(upgradeCost('warehouse', level)) ?? 99).toBeLessThanOrEqual(level - 1);
    }
  });
});
