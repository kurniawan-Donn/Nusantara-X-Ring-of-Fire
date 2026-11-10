import { describe, expect, it } from 'vitest';
import { startingBuildingLevels } from '../config/buildings';
import { FACTIONS } from '../config/factions';
import {
  cityEconomy,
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
    expect(upgradeCost('geothermal_well', 1)).toEqual({ food: 200, obsidian: 200, sulfur: 100, geothermal: 0 });
  });

  it('grows ×1.6 per level, rounded to the nearest 10', () => {
    expect(upgradeCost('hq', 2)).toEqual({ food: 480, obsidian: 480, sulfur: 0, geothermal: 0 });
    expect(upgradeCost('hq', 3)).toEqual({ food: 770, obsidian: 770, sulfur: 0, geothermal: 0 }); // 768
    expect(upgradeCost('ash_farm', 4)).toEqual({ food: 200, obsidian: 330, sulfur: 0, geothermal: 0 }); // 204.8 / 327.68
  });

  it('adds Geothermal = 10% of the Obsidian cost from level 5', () => {
    expect(upgradeCost('hq', 4).geothermal).toBe(0);
    expect(upgradeCost('hq', 5)).toEqual({ food: 1970, obsidian: 1970, sulfur: 0, geothermal: 200 }); // 1966.08 → 197 → 200
    expect(upgradeCost('geothermal_well', 5)).toEqual({ food: 1310, obsidian: 1310, sulfur: 660, geothermal: 130 });
    expect(upgradeCost('hq', 10)).toEqual({ food: 20620, obsidian: 20620, sulfur: 0, geothermal: 2060 });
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
    expect(upgradeDurationMs('ash_farm', 3, null, 1)).toBe(42_000); // 42.05
  });

  it('applies the Obsidian Order bonus (−10%) before rounding', () => {
    expect(upgradeDurationMs('hq', 2, obsidian, 1)).toBe(78_000); // 78.3
    expect(upgradeDurationMs('hq', 2, ember, 1)).toBe(87_000);
  });

  it('is divided by TIME_SCALE via scaleDuration', () => {
    expect(upgradeDurationMs('hq', 2, null, 10)).toBe(8_700);
    expect(upgradeDurationMs('sulfur_refinery', 1, null, 10)).toBe(3_000);
  });
});

describe('productionPerHour', () => {
  it('grows ×1.3 per level and is 0 at level 0', () => {
    expect(productionPerHour('ash_farm', 0, null)).toEqual({ resource: 'food', perHour: 0 });
    expect(productionPerHour('ash_farm', 1, null)).toEqual({ resource: 'food', perHour: 600 });
    expect(productionPerHour('ash_farm', 2, null)?.perHour).toBeCloseTo(780);
    expect(productionPerHour('ash_farm', 3, null)?.perHour).toBeCloseTo(1014);
    expect(productionPerHour('sulfur_refinery', 1, null)).toEqual({ resource: 'sulfur', perHour: 250 });
    expect(productionPerHour('geothermal_well', 1, null)).toEqual({ resource: 'geothermal', perHour: 100 });
  });

  it('applies the Ember Clan food bonus (+10%) to food only', () => {
    expect(productionPerHour('ash_farm', 1, ember)?.perHour).toBeCloseTo(660);
    // Phase 10B-2: Obsidian Mine 650/h at lv1 (was 500).
    expect(productionPerHour('obsidian_mine', 1, ember)?.perHour).toBe(650);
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
  it('sums a starting city', () => {
    expect(cityEconomy(startingBuildingLevels(), null)).toEqual({
      // Phase 10B-2: Obsidian Mine 650/h at lv1 (was 500).
      productionPerHour: { food: 600, obsidian: 650, sulfur: 0, geothermal: 0 },
      capacity: 10_000,
      protectedAmount: 2_000,
    });
  });

  it('includes new producers and faction bonuses', () => {
    const levels = { ...startingBuildingLevels(), hq: 2, sulfur_refinery: 1 };
    const economy = cityEconomy(levels, ember);
    expect(economy.productionPerHour.sulfur).toBe(250);
    expect(economy.productionPerHour.food).toBeCloseTo(660);
  });
});
