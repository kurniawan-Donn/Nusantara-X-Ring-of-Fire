import { describe, expect, it } from 'vitest';
import { BUILDING_KEYS, BUILDINGS, isProductionBuilding, PRODUCTION_BUILDING_KEYS } from './buildings';

describe('buildings config', () => {
  it('defines the 8 GDD buildings plus the Survivor Lodge (11C) and the Ember Market (11D)', () => {
    expect(BUILDING_KEYS).toHaveLength(10);
    for (const key of BUILDING_KEYS) expect(BUILDINGS[key].key).toBe(key);
  });

  it('gives formula bases only to non-production buildings (production uses PRODUCTION_TABLES)', () => {
    for (const key of BUILDING_KEYS) {
      if (isProductionBuilding(key)) {
        expect(BUILDINGS[key].production).toBeDefined();
        expect(BUILDINGS[key].baseCost).toBeUndefined();
      } else {
        expect(BUILDINGS[key].baseCost).toBeDefined();
        expect(BUILDINGS[key].baseDurationSec).toBeGreaterThan(0);
      }
    }
    expect(PRODUCTION_BUILDING_KEYS).toEqual(['ash_farm', 'obsidian_mine', 'sulfur_refinery', 'geothermal_well']);
  });
});
