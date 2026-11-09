import { describe, expect, it } from 'vitest';
import { BUILDING_KEYS, BUILDINGS, startingBuildingLevels } from './buildings';
import { CITY_GRID_SIZE } from './city';

describe('buildings config', () => {
  it('defines the 8 GDD buildings with their unlock levels', () => {
    expect(BUILDING_KEYS).toHaveLength(8);
    for (const key of BUILDING_KEYS) expect(BUILDINGS[key].key).toBe(key);
    expect(BUILDINGS.sulfur_refinery.requiredHqLevel).toBe(2);
    expect(BUILDINGS.geothermal_well.requiredHqLevel).toBe(4);
  });

  it('starts a city with HQ, Ash Farm, Obsidian Mine and Warehouse at level 1', () => {
    expect(startingBuildingLevels()).toEqual({
      hq: 1,
      ash_farm: 1,
      obsidian_mine: 1,
      sulfur_refinery: 0,
      geothermal_well: 0,
      warehouse: 1,
      barracks: 0,
      field_hospital: 0,
    });
  });

  it('places every slot inside the city grid without overlaps', () => {
    const taken = new Set<string>();
    for (const key of BUILDING_KEYS) {
      const { col, row, size } = BUILDINGS[key].slot;
      for (let c = col; c < col + size; c++) {
        for (let r = row; r < row + size; r++) {
          expect(c).toBeGreaterThanOrEqual(0);
          expect(r).toBeGreaterThanOrEqual(0);
          expect(c).toBeLessThan(CITY_GRID_SIZE);
          expect(r).toBeLessThan(CITY_GRID_SIZE);
          const tile = `${c},${r}`;
          expect(taken.has(tile), `${key} overlaps at ${tile}`).toBe(false);
          taken.add(tile);
        }
      }
    }
  });
});
