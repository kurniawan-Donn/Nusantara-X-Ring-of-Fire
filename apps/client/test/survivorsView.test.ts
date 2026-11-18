import { describe, expect, it } from 'vitest';
import { SURVIVORS, upgradeCost, type BuildingInstance, type CityState } from '@nusantarax/shared';
import { freeSlots, lodgeHint, slotInstances, survivorAlert, workerEffect } from '../src/city/survivorsView';

const b = (id: string, key: BuildingInstance['key'], level: number, workers = 0): BuildingInstance => ({ id, plotId: id, key, level, workers });
const buildings = [b('hq', 'hq', 6), b('ash_farm_1', 'ash_farm', 5), b('obsidian_mine_1', 'obsidian_mine', 5, 2), b('spear_barracks', 'barracks', 3, 1), b('warehouse', 'warehouse', 6)];
const survivors = (total: number, idle: number, reserveIdle = 0) =>
  ({ total, idle, capacity: 15, naturalCap: 7, nextArrivalAt: null, idleBuildBonus: idle * 0.01, auto: { priority: 'scarcest', reserveIdle, reassign: false } }) as CityState['survivors'];

describe('survivors view (11C-2)', () => {
  it('worker effects: production per hour and share; Barracks training time', () => {
    const mine = workerEffect(buildings[2]!, null);
    expect(mine).toMatchObject({ kind: 'production', resource: 'obsidian', share: 2 * SURVIVORS.productionBonusPerWorker });
    const barracks = workerEffect(buildings[3]!, null);
    expect(barracks?.kind).toBe('training');
    expect(barracks?.share).toBeCloseTo(SURVIVORS.trainingTimeReductionPerWorker, 10);
    expect(workerEffect(buildings[4]!, null)).toBeNull();
  });

  it('free slots, slot instances and the HUD alert (idle beyond the reserve while slots are empty)', () => {
    expect(slotInstances(buildings).map((x) => x.id)).toEqual(['ash_farm_1', 'obsidian_mine_1', 'spear_barracks']);
    expect(freeSlots(buildings)).toBe(2 + 2 + 1 - 3);
    expect(survivorAlert({ buildings, survivors: survivors(5, 2) })).toBe(true);
    expect(survivorAlert({ buildings, survivors: survivors(5, 2, 2) })).toBe(false);
    const full = buildings.map((x) => (x.id === 'ash_farm_1' ? { ...x, workers: 2 } : x));
    expect(survivorAlert({ buildings: full, survivors: survivors(7, 2) })).toBe(false);
  });

  it('Lodge hint: Food is the bottleneck, workers sit on Obsidian and the Barracks', () => {
    const goal = upgradeCost('hq', 7);
    const amounts = { food: 0, obsidian: goal.obsidian, sulfur: goal.sulfur, geothermal: goal.geothermal };
    const hint = lodgeHint({ buildings, survivors: survivors(3, 0) }, amounts);
    expect(hint).toMatchObject({ show: true, priority: 'food', resource: 'food', onResource: 0, plannedOnResource: 2, elsewhere: 3 });
  });
});
