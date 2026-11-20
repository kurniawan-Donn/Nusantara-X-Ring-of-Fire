import { describe, expect, it } from 'vitest';
import type { BuildingKey } from '../config/buildings';
import { plotsOfType } from '../config/cityLayout';
import type { ResourceAmounts } from '../config/resources';
import { upgradeCost, warehouseLevelFor } from './buildings';
import { recommendUpgrades, type RecommendInput, type RecommendInstance } from './recommend';

const amounts = (food: number, obsidian: number, sulfur: number, geothermal: number): ResourceAmounts => ({ food, obsidian, sulfur, geothermal });
const RICH = amounts(1e7, 1e7, 1e7, 1e7);
const EVEN = amounts(1000, 1000, 1000, 1000);

function city(levels: [BuildingKey, number, number?][]): RecommendInstance[] {
  return levels.map(([key, level, index = 1]) => ({ id: `${key}-${index}`, plotId: plotsOfType(key)[index - 1]!.id, key, level, workers: 0 }));
}

const base = (buildings: RecommendInstance[], over: Partial<RecommendInput> = {}): RecommendInput => ({
  buildings,
  busyBuildingIds: [],
  amounts: RICH,
  perHour: EVEN,
  survivors: { total: 2, idle: 0, naturalCap: 5, capacity: 10, reserveIdle: 0 },
  limit: Infinity,
  ...over,
});

describe('recommendUpgrades (11C-UI)', () => {
  const town = city([
    ['hq', 5],
    ['warehouse', 5],
    ['survivor_lodge', 3],
    ['ash_farm', 5],
    ['ash_farm', 3, 2],
    ['obsidian_mine', 5],
    ['sulfur_refinery', 5],
    ['geothermal_well', 5],
    ['barracks', 5],
  ]);

  it('the next HQ first when affordable; at most 3, deterministic', () => {
    const r = recommendUpgrades({ ...base(town), limit: undefined });
    expect(r.length).toBeLessThanOrEqual(3);
    expect(r[0]).toMatchObject({ key: 'hq', reason: 'hq_next', toLevel: 6, affordable: true, params: { level: 6 } });
    expect(recommendUpgrades({ ...base(town), limit: undefined })).toEqual(r);
  });

  it('the Warehouse the next HQ needs comes first', () => {
    // A Warehouse too small for the HQ cost, and not enough stock to pay it.
    const hq = 8;
    const needed = warehouseLevelFor(upgradeCost('hq', hq + 1))!;
    const small = city([['hq', hq], ['warehouse', needed - 1], ['ash_farm', hq]]);
    const r = recommendUpgrades(base(small, { amounts: amounts(0, 0, 0, 0) }));
    expect(r[0]).toMatchObject({ key: 'warehouse', reason: 'warehouse_for_hq', params: { hqLevel: hq + 1 } });
  });

  it('an open empty production plot is suggested; instances in a queue never are', () => {
    const r = recommendUpgrades(base(town, { busyBuildingIds: ['hq-1'] }));
    expect(r.some((x) => x.key === 'hq')).toBe(false);
    expect(r.some((x) => x.action === 'build' && x.reason === 'new_plot')).toBe(true);
  });

  it('scarcest resource of the next HQ: its lowest instance, with the shortfall listed', () => {
    const goal = upgradeCost('hq', 6);
    const poorFood = amounts(0, goal.obsidian * 10, goal.sulfur * 10, goal.geothermal * 10);
    const r = recommendUpgrades(base(town, { amounts: poorFood }));
    const scarce = r.find((x) => x.reason === 'scarce_resource');
    expect(scarce).toMatchObject({ key: 'ash_farm', plotId: plotsOfType('ash_farm')[1]!.id, toLevel: 4, params: { resource: 'food', hqLevel: 6 } });
    const hq = r.find((x) => x.key === 'hq');
    expect(hq?.affordable).toBe(false);
    expect(hq?.missing?.food).toBe(goal.food);
  });

  it('a training goal names the resource the batch waits on', () => {
    const lowMine = city([['hq', 5], ['warehouse', 5], ['obsidian_mine', 4], ['ash_farm', 4]]);
    const r = recommendUpgrades(base(lowMine, { amounts: amounts(10_000, 0, 10_000, 10_000), goal: { kind: 'training', cost: amounts(100, 5_000, 0, 0) } }));
    expect(r.find((x) => x.reason === 'scarce_for_training')).toMatchObject({ key: 'obsidian_mine', params: { resource: 'obsidian' } });
  });

  it('a new work slot while survivors are idle beyond the reserve; the Lodge at the natural limit', () => {
    const small = city([['hq', 5], ['warehouse', 5], ['survivor_lodge', 2], ['ash_farm', 3]]);
    const idle = recommendUpgrades(base(small, { busyBuildingIds: ['hq-1'], survivors: { total: 3, idle: 3, naturalCap: 3, capacity: 6, reserveIdle: 1 } }));
    expect(idle.find((x) => x.key === 'ash_farm' && x.action === 'upgrade')).toMatchObject({ reason: 'worker_slots', toLevel: 4, params: { idle: 2 } });
    expect(idle.find((x) => x.key === 'survivor_lodge')).toMatchObject({ reason: 'lodge_room' });
    const kept = recommendUpgrades(base(small, { busyBuildingIds: ['hq-1'], survivors: { total: 2, idle: 1, naturalCap: 3, capacity: 6, reserveIdle: 1 } }));
    expect(kept.some((x) => x.reason === 'worker_slots' || x.reason === 'lodge_room')).toBe(false);
  });

  it('a shortfall needing more than 2 hours of production ranks below an affordable choice', () => {
    const goal = upgradeCost('hq', 6);
    // 4,000 Food short at 100/h = 40 h of production; a new farm (25 Food) is affordable.
    const r = recommendUpgrades(base(town, { amounts: amounts(goal.food - 4_000, 1e6, 1e6, 1e6), perHour: amounts(100, 1000, 1000, 1000) }));
    const hq = r.find((x) => x.key === 'hq');
    if (hq) expect(hq.score).toBe(90 - 20);
    expect(r[0]!.affordable).toBe(true);
  });
});
