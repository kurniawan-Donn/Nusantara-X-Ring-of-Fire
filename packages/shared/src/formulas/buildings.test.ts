import { describe, expect, it } from 'vitest';
import { startingBuildings } from '../config/cityLayout';
import { PRODUCTION_TABLES } from '../config/productionTables';
import { FACTIONS } from '../config/factions';
import { BUILDING_KEYS } from '../config/buildings';
import { BUILD_CURVES } from '../config/economy';
import {
  buildCurveMultiplier,
  curvedCost,
  cityEconomy,
  levelOf,
  productionPerHour,
  protectedAmount,
  upgradeCost,
  upgradeDurationMs,
  warehouseCapacity,
} from './buildings';

const obsidian = FACTIONS.obsidian_order.bonuses;
const ember = FACTIONS.ember_clan.bonuses;

describe('upgradeCost', () => {
  it('uses the base cost for level 1', () => {
    expect(upgradeCost('hq', 1)).toEqual({ food: 300, obsidian: 300, sulfur: 0, geothermal: 0 });
    expect(upgradeCost('field_hospital', 1)).toEqual({ food: 120, obsidian: 100, sulfur: 0, geothermal: 0 });
  });

  it('grows ×1.6 per level, rounded to the nearest 10', () => {
    expect(upgradeCost('hq', 2)).toEqual({ food: 480, obsidian: 480, sulfur: 0, geothermal: 0 });
    expect(upgradeCost('hq', 3)).toEqual({ food: 770, obsidian: 770, sulfur: 0, geothermal: 0 }); // 768
    expect(upgradeCost('barracks', 4)).toEqual({ food: 610, obsidian: 490, sulfur: 0, geothermal: 0 }); // 614.4 / 491.52
  });

  it('adds Geothermal = 10% of the Obsidian cost from level 5', () => {
    expect(upgradeCost('hq', 4).geothermal).toBe(0);
    expect(upgradeCost('hq', 5)).toEqual({ food: 1970, obsidian: 1970, sulfur: 0, geothermal: 200 }); // 1966.08 → 197 → 200
    expect(upgradeCost('warehouse', 5)).toEqual({ food: 660, obsidian: 660, sulfur: 0, geothermal: 70 }); // 655.36 → 66 → 70
    // Level 10 carries the 11B-1b cost curve: (20,620 / 2,060) × 4.5.
    expect(upgradeCost('hq', 10)).toEqual({ food: 92790, obsidian: 92790, sulfur: 0, geothermal: 9270 });
  });

  it('rejects levels outside 1..10', () => {
    expect(() => upgradeCost('hq', 0)).toThrow(RangeError);
    expect(() => upgradeCost('hq', 11)).toThrow(RangeError);
    expect(() => upgradeCost('hq', 1.5)).toThrow(RangeError);
  });
});

describe('upgradeDurationMs', () => {
  it('grows ×1.45 per level in whole seconds', () => {
    expect(upgradeDurationMs('hq', 1, null, 1)).toBe(60_000);
    expect(upgradeDurationMs('hq', 2, null, 1)).toBe(87_000);
    expect(upgradeDurationMs('barracks', 3, null, 1)).toBe(63_000); // 63.075
  });

  it('applies the Obsidian Order bonus (−10%) before rounding', () => {
    expect(upgradeDurationMs('hq', 2, obsidian, 1)).toBe(78_000); // 78.3
    expect(upgradeDurationMs('hq', 2, ember, 1)).toBe(87_000);
  });

  it('is divided by TIME_SCALE via scaleDuration', () => {
    expect(upgradeDurationMs('hq', 2, null, 10)).toBe(8_700);
    expect(upgradeDurationMs('barracks', 1, null, 10)).toBe(3_000);
  });
});

describe('production buildings (per-instance tables, Phase 11A-1)', () => {
  it('reads cost and build time from PRODUCTION_TABLES (same for every instance)', () => {
    expect(upgradeCost('ash_farm', 1)).toEqual(PRODUCTION_TABLES.ash_farm[0]?.cost);
    expect(upgradeCost('geothermal_well', 7)).toEqual(PRODUCTION_TABLES.geothermal_well[6]?.cost);
    expect(upgradeDurationMs('obsidian_mine', 3, null, 1)).toBe((PRODUCTION_TABLES.obsidian_mine[2]?.durationSec ?? 0) * 1000);
  });

  it('applies the Obsidian Order build time bonus (−10%) to the tables too', () => {
    const seconds = PRODUCTION_TABLES.sulfur_refinery[9]?.durationSec ?? 0;
    expect(upgradeDurationMs('sulfur_refinery', 10, obsidian, 1)).toBe(Math.round(seconds * 0.9) * 1000);
    expect(upgradeDurationMs('sulfur_refinery', 10, ember, 1)).toBe(seconds * 1000);
    expect(upgradeDurationMs('sulfur_refinery', 10, obsidian, 10)).toBe(Math.round(seconds * 0.9) * 100);
  });
});

describe('productionPerHour (one instance)', () => {
  it('reads the table and is 0 at level 0', () => {
    expect(productionPerHour('ash_farm', 0, null)).toEqual({ resource: 'food', perHour: 0 });
    expect(productionPerHour('ash_farm', 1, null)).toEqual({ resource: 'food', perHour: PRODUCTION_TABLES.ash_farm[0]?.perHour });
    expect(productionPerHour('geothermal_well', 4, null)).toEqual({ resource: 'geothermal', perHour: PRODUCTION_TABLES.geothermal_well[3]?.perHour });
  });

  it('applies the Ember Clan food bonus (+10%) to food only', () => {
    const farm = PRODUCTION_TABLES.ash_farm[4]?.perHour ?? 0;
    expect(productionPerHour('ash_farm', 5, ember)?.perHour).toBeCloseTo(farm * 1.1);
    expect(productionPerHour('obsidian_mine', 5, ember)?.perHour).toBe(PRODUCTION_TABLES.obsidian_mine[4]?.perHour);
  });

  it('is null for buildings that produce nothing', () => {
    expect(productionPerHour('hq', 3, null)).toBeNull();
    expect(productionPerHour('warehouse', 3, null)).toBeNull();
  });
});

describe('warehouse', () => {
  it('capacity = 10,000 × 1.5^(n−1)', () => {
    expect(warehouseCapacity(0)).toBe(0);
    expect(warehouseCapacity(1)).toBe(10_000);
    expect(warehouseCapacity(2)).toBe(15_000);
    expect(warehouseCapacity(3)).toBe(22_500);
  });

  it('protects 20% of capacity', () => {
    expect(protectedAmount(1)).toBe(2_000);
    expect(protectedAmount(3)).toBe(4_500);
  });
});

describe('cityEconomy', () => {
  const t = PRODUCTION_TABLES;
  it('sums a starting city (farm #1 and mine #1 only)', () => {
    expect(cityEconomy(startingBuildings(), null)).toEqual({
      productionPerHour: { food: t.ash_farm[0]?.perHour, obsidian: t.obsidian_mine[0]?.perHour, sulfur: 0, geothermal: 0 },
      capacity: 10_000,
      protectedAmount: 2_000,
    });
  });

  it('sums every instance of a type, with faction and territory bonuses', () => {
    const buildings = [...startingBuildings(), { key: 'ash_farm' as const, level: 3 }, { key: 'sulfur_refinery' as const, level: 2 }];
    const food = (t.ash_farm[0]?.perHour ?? 0) + (t.ash_farm[2]?.perHour ?? 0);
    expect(cityEconomy(buildings, null).productionPerHour.food).toBe(food);
    expect(cityEconomy(buildings, ember).productionPerHour.food).toBeCloseTo(food * 1.1);
    expect(cityEconomy(buildings, ember, 1.05).productionPerHour.food).toBeCloseTo(food * 1.1 * 1.05);
    expect(cityEconomy(buildings, null, 1.05).productionPerHour.sulfur).toBeCloseTo((t.sulfur_refinery[1]?.perHour ?? 0) * 1.05);
  });

  it('legacy mode uses the frozen v1.0 formula (one building per type)', () => {
    const buildings = [{ key: 'hq' as const, level: 3 }, { key: 'ash_farm' as const, level: 3 }, { key: 'warehouse' as const, level: 2 }];
    expect(cityEconomy(buildings, null, 1, true).productionPerHour.food).toBeCloseTo(600 * 1.3 ** 2);
    expect(cityEconomy(buildings, ember, 1, true).productionPerHour.food).toBeCloseTo(600 * 1.3 ** 2 * 1.1);
    expect(cityEconomy(buildings, null, 1, true).capacity).toBe(15_000);
  });

  it('levelOf returns the highest instance level (0 when none)', () => {
    expect(levelOf([{ key: 'ash_farm', level: 2 }, { key: 'ash_farm', level: 5 }], 'ash_farm')).toBe(5);
    expect(levelOf([], 'hq')).toBe(0);
  });
});

const upgradeSeconds = (key: (typeof BUILDING_KEYS)[number], level: number) => upgradeDurationMs(key, level, null, 1) / 1000;

describe('build curves (Phase 11B-1b, P5)', () => {
  it('leaves levels 1–5 at ×1 and reaches ×atTen at level 10', () => {
    for (const curve of [BUILD_CURVES.cost, BUILD_CURVES.duration]) {
      for (let l = 1; l <= 5; l++) expect(buildCurveMultiplier(curve, l)).toBe(1);
      expect(buildCurveMultiplier(curve, 10)).toBeCloseTo(curve.atTen, 10);
    }
  });

  it('rises strictly from level 5 to level 10 (P5 multipliers)', () => {
    const cost = [6, 7, 8, 9, 10].map((l) => buildCurveMultiplier(BUILD_CURVES.cost, l));
    const duration = [6, 7, 8, 9, 10].map((l) => buildCurveMultiplier(BUILD_CURVES.duration, l));
    expect(cost.map((m) => Number(m.toFixed(2)))).toEqual([1.35, 1.83, 2.47, 3.33, 4.5]);
    expect(duration.map((m) => Number(m.toFixed(1)))).toEqual([4.6, 8.6, 13.9, 20.9, 30]);
    for (const seq of [cost, duration]) seq.forEach((m, i) => i > 0 && expect(m).toBeGreaterThan(seq[i - 1] as number));
  });

  it('keeps level 1–5 costs and durations exact, and every building monotone', () => {
    expect(upgradeCost('hq', 5)).toEqual({ food: 1970, obsidian: 1970, sulfur: 0, geothermal: 200 });
    expect(curvedCost({ food: 33, obsidian: 0, sulfur: 7, geothermal: 1 }, 5)).toEqual({ food: 33, obsidian: 0, sulfur: 7, geothermal: 1 });
    expect(upgradeSeconds('hq', 6) / upgradeSeconds('hq', 5)).toBeCloseTo(1.45 * buildCurveMultiplier(BUILD_CURVES.duration, 6), 1); // whole seconds
    for (const key of BUILDING_KEYS) {
      for (let l = 2; l <= 10; l++) {
        const total = (lv: number) => Object.values(upgradeCost(key, lv)).reduce((s, v) => s + v, 0);
        expect(total(l)).toBeGreaterThan(total(l - 1));
        expect(upgradeSeconds(key, l)).toBeGreaterThan(upgradeSeconds(key, l - 1));
      }
    }
  });

  it('gives production instances ×6 build time at level 1 and the curve on top from level 6', () => {
    // 11A-1 ash_farm lv1 took 10 s → 60 s; lv6 89 s × 4.6 × 6 ≈ 714 s.
    expect(upgradeSeconds('ash_farm', 1)).toBe(60);
    expect(upgradeSeconds('ash_farm', 6)).toBe(714);
  });
});
