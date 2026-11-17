import { describe, expect, it } from 'vitest';
import { SURVIVORS } from '../config/survivors';
import { PRODUCTION_TABLES } from '../config/productionTables';
import { cityEconomy, upgradeDurationMs } from './buildings';
import { healingDurationMs, trainingDurationMs } from './units';
import {
  checkAssign,
  expectedRescue,
  foundChance,
  foundRoll,
  idleBuildBonus,
  idleBuildDurationMultiplier,
  lodgeCapacity,
  naturalArrivals,
  naturalCap,
  naturalIntervalRealMs,
  planAutoAssign,
  rollWithExpectation,
  slotsFor,
  type WorkInstance,
} from './survivors';

const H = 3_600_000;

describe('Lodge and slots', () => {
  it('capacity and natural limit (50%, floor) per level', () => {
    expect([1, 2, 5, 10].map(lodgeCapacity)).toEqual([4, 6, 12, 30]);
    expect([0, 1, 2, 5, 10].map(naturalCap)).toEqual([0, 2, 3, 6, 15]);
  });

  it('slots: 1 at lv1–3, 2 at lv4–7, 3 at lv8–10; none for HQ, Warehouse, Lodge', () => {
    expect([1, 3, 4, 7, 8, 10].map((l) => slotsFor('ash_farm', l))).toEqual([1, 1, 2, 2, 3, 3]);
    expect(slotsFor('barracks', 4)).toBe(2);
    expect(slotsFor('field_hospital', 9)).toBe(3);
    for (const k of ['hq', 'warehouse', 'survivor_lodge'] as const) expect(slotsFor(k, 10)).toBe(0);
    expect(slotsFor('ash_farm', 0)).toBe(0);
  });
});

describe('natural arrivals', () => {
  it('one every interval, never above the limit, however long the gap; TIME_SCALE shortens the interval', () => {
    const i = naturalIntervalRealMs(1);
    expect(i).toBe(SURVIVORS.naturalIntervalSeconds * 1000);
    expect(naturalIntervalRealMs(10)).toBe(i / 10);
    expect(naturalArrivals(2, 1000, 1000 + 2 * i, 6, 1)).toEqual({ arrivals: [1000, 1000 + i, 1000 + 2 * i], nextAtMs: 1000 + 3 * i });
    expect(naturalArrivals(4, 0, 1e15, 6, 1)).toEqual({ arrivals: [0, i], nextAtMs: null });
    expect(naturalArrivals(6, 0, 1e15, 6, 1)).toEqual({ arrivals: [], nextAtMs: null });
    expect(naturalArrivals(1, null, 1e15, 6, 1)).toEqual({ arrivals: [], nextAtMs: null });
  });
});

describe('rescues and finds', () => {
  it('expected rescue rises with the camp level (per win)', () => {
    for (let l = 2; l <= 8; l++) expect(expectedRescue(l)).toBeGreaterThanOrEqual(expectedRescue(l - 1));
    expect(expectedRescue(8)).toBeGreaterThan(expectedRescue(1));
  });

  it('floor + remainder as a chance', () => {
    expect(rollWithExpectation(1.3, () => 0.2)).toBe(2);
    expect(rollWithExpectation(1.3, () => 0.5)).toBe(1);
    expect(rollWithExpectation(0, () => 0)).toBe(0);
  });

  it('finds: chance from the load, capped; no draw without a load', () => {
    expect(foundChance(0)).toBe(0);
    expect(foundChance(SURVIVORS.found.loadForFull / 10)).toBeCloseTo(0.1, 10);
    expect(foundChance(1e9)).toBe(SURVIVORS.found.maxChance);
    let draws = 0;
    expect(foundRoll(0, () => (draws++, 0))).toBe(0);
    expect(draws).toBe(0);
  });
});

describe('bonuses', () => {
  it('workers raise the production of their instance only, never above the slots; 0 workers = unchanged', () => {
    const base = PRODUCTION_TABLES.ash_farm[3]!.perHour;
    const plain = cityEconomy([{ key: 'ash_farm', level: 4 }], null).productionPerHour.food;
    expect(plain).toBe(base);
    expect(cityEconomy([{ key: 'ash_farm', level: 4, workers: 2 }], null).productionPerHour.food).toBeCloseTo(base * (1 + 2 * SURVIVORS.productionBonusPerWorker), 8);
    expect(cityEconomy([{ key: 'ash_farm', level: 4, workers: 9 }], null).productionPerHour.food).toBeCloseTo(base * (1 + 2 * SURVIVORS.productionBonusPerWorker), 8);
    expect(cityEconomy([{ key: 'ash_farm', level: 4, workers: 2 }], null, 1, true).productionPerHour.food).not.toBe(0);
  });

  it('durations with multiplier 1 are exactly the old ones; idle builders capped at +10%', () => {
    expect(upgradeDurationMs('hq', 7, null, 1, 1)).toBe(upgradeDurationMs('hq', 7, null, 1));
    expect(trainingDurationMs('infantry', 1, 100, 1, 1)).toBe(trainingDurationMs('infantry', 1, 100, 1));
    expect(healingDurationMs([{ unitType: 'infantry', tier: 1, count: 100 }], 1, 1)).toBe(healingDurationMs([{ unitType: 'infantry', tier: 1, count: 100 }], 1));
    expect(idleBuildBonus(4)).toBeCloseTo(0.04, 10);
    expect(idleBuildBonus(40)).toBe(SURVIVORS.idleBuildSpeedMax);
    expect(upgradeDurationMs('hq', 7, null, 1, idleBuildDurationMultiplier(10))).toBe(Math.round(upgradeDurationMs('hq', 7, null, 1) / 1000 / 1.1) * 1000);
    expect(upgradeDurationMs('hq', 7, null, 1) / H).toBeGreaterThan(1);
  });
});

describe('assignment', () => {
  const inst = (id: string, key: WorkInstance['key'], level: number, workers = 0): WorkInstance => ({ id, plotId: id, key, level, workers });
  const city: WorkInstance[] = [
    inst('farm1', 'ash_farm', 5),
    inst('farm2', 'ash_farm', 5),
    inst('mine1', 'obsidian_mine', 5),
    inst('sulf1', 'sulfur_refinery', 5),
    inst('geo1', 'geothermal_well', 5),
    inst('bar', 'barracks', 5),
    inst('hosp', 'field_hospital', 5),
    inst('hq', 'hq', 6),
  ];
  const production = { food: 6000, obsidian: 3000, sulfur: 800, geothermal: 300 };
  const sum = (m: Map<string, number>) => [...m.values()].reduce((a, b) => a + b, 0);

  it('checkAssign: slots, survivors and buildings without slots', () => {
    expect(checkAssign(city, 2, 'farm1', 3)).toEqual({ ok: false, reason: 'over_slots' });
    expect(checkAssign(city, 1, 'farm1', 2)).toEqual({ ok: false, reason: 'not_enough_survivors' });
    expect(checkAssign(city, 3, 'hq', 1)).toEqual({ ok: false, reason: 'no_slots' });
    expect(checkAssign(city, 3, 'nope', 1)).toEqual({ ok: false, reason: 'not_found' });
    expect(checkAssign(city, 2, 'farm1', 2)).toEqual({ ok: true });
  });

  it('balanced: spreads over every resource (scarce resources first), Barracks and Hospital last', () => {
    const plan = planAutoAssign(city, 5, 'balanced', 0, production);
    expect(sum(plan)).toBe(5);
    expect(plan.get('geo1')).toBe(1);
    expect(plan.get('sulf1')).toBe(1);
    expect(plan.get('bar')).toBe(0);
    const all = planAutoAssign(city, 14, 'balanced', 0, production);
    expect(all.get('bar')).toBe(2);
    expect(all.get('hosp')).toBe(2);
  });

  it('military: Food and Obsidian first, then Barracks and Hospital, then the rest', () => {
    const plan = planAutoAssign(city, 7, 'military', 0, production);
    expect([plan.get('farm1'), plan.get('farm2'), plan.get('mine1')]).toEqual([2, 2, 2]);
    expect((plan.get('bar') ?? 0) + (plan.get('hosp') ?? 0)).toBe(1);
    expect(plan.get('geo1')).toBe(0);
  });

  it('one resource first, the rest as balanced; reserve keeps builders idle; never above slots', () => {
    const plan = planAutoAssign(city, 6, 'sulfur', 2, production);
    expect(plan.get('sulf1')).toBe(2);
    expect(sum(plan)).toBe(4);
    for (const b of city) expect(plan.get(b.id) ?? 0).toBeLessThanOrEqual(slotsFor(b.key, b.level));
    expect(sum(planAutoAssign(city, 3, 'food', 10, production))).toBe(0);
    expect(planAutoAssign(city, 6, 'sulfur', 2, production)).toEqual(plan);
  });
});
