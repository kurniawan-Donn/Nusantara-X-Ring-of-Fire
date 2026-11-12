import { describe, expect, it } from 'vitest';
import {
  CITY_LAYOUT,
  CITY_PLOTS,
  cityLayoutAscii,
  isPlotOpen,
  openPlotCount,
  plotsOfType,
  startingBuildings,
  validateCityLayout,
  type PlotConfig,
} from './cityLayout';

const layout = (plots: PlotConfig[]) => ({ size: CITY_LAYOUT.size, wallRing: CITY_LAYOUT.wallRing, plotGap: CITY_LAYOUT.plotGap, plots });
const moved = (id: string, change: Partial<PlotConfig>) => CITY_PLOTS.map((p) => (p.id === id ? { ...p, ...change } : p));

describe('city layout', () => {
  it('is valid: inside 24×24, off the wall ring, no overlap, gaps, counts per type', () => {
    expect(validateCityLayout(CITY_LAYOUT)).toEqual([]);
    expect(CITY_LAYOUT.size).toBe(24);
    expect(CITY_PLOTS).toHaveLength(30); // HQ + 29 plots
  });

  it('has a 3×3 HQ in the centre and 2×2 plots elsewhere', () => {
    const hq = CITY_PLOTS.find((p) => p.buildingType === 'hq');
    expect(hq).toMatchObject({ tileX: 10, tileY: 10, size: 3, district: 'center' });
    expect(CITY_PLOTS.filter((p) => p.buildingType !== 'hq').every((p) => p.size === 2)).toBe(true);
  });

  it('keeps the wall ring and the road inside it empty', () => {
    const rows = cityLayoutAscii();
    for (const i of [0, 23]) {
      expect(rows[i]?.replace(/ /g, '')).toBe('#'.repeat(24));
    }
    for (const i of [1, 22]) {
      expect(rows[i]?.replace(/ /g, '')).toBe(`#${'.'.repeat(22)}#`);
      for (const row of rows) expect(row.replace(/ /g, '')[i]).toMatch(/[.#]/);
    }
  });

  it('rejects overlaps, touching plots, the wall ring and wrong counts', () => {
    expect(validateCityLayout(layout(moved('ash_farm_2', { tileX: 8, tileY: 17 })))).toContain('ash_farm_1 overlaps ash_farm_2');
    expect(validateCityLayout(layout(moved('ash_farm_2', { tileX: 10, tileY: 17 })))).toContain('ash_farm_1 touches ash_farm_2');
    expect(validateCityLayout(layout(moved('reserve_1', { tileX: 21, tileY: 2 })))[0]).toMatch(/wall ring/);
    expect(validateCityLayout(layout(CITY_PLOTS.filter((p) => p.id !== 'ash_farm_5')))).toContain('ash_farm: 4 plots, expected 5');
  });

  it('opens production plots in pairs (paired unlocks, Phase 11A-1)', () => {
    const at = (type: Parameters<typeof openPlotCount>[0]) => Array.from({ length: 10 }, (_, i) => openPlotCount(type, i + 1));
    expect(at('ash_farm')).toEqual([2, 2, 3, 3, 4, 4, 5, 5, 5, 5]);
    expect(at('obsidian_mine')).toEqual([2, 2, 2, 2, 3, 3, 3, 4, 4, 4]);
    expect(at('sulfur_refinery')).toEqual([0, 2, 2, 2, 2, 3, 3, 4, 4, 4]);
    expect(at('geothermal_well')).toEqual([0, 0, 0, 2, 2, 2, 2, 2, 3, 3]);
  });

  it('shows future buildings as ruins and hides reserve plots', () => {
    for (const type of ['cavalry_stable', 'archery_range', 'scout_tower', 'research_center', 'embassy', 'hero_hall', 'survivor_lodge', 'ember_market'] as const) {
      const [p] = plotsOfType(type);
      expect(p && isPlotOpen(p, 10)).toBe(false);
      expect(p && 'version' in p.unlock).toBe(true);
    }
    expect(CITY_PLOTS.filter((p) => p.buildingType === null).every((p) => p.hidden)).toBe(true);
    expect(plotsOfType('barracks')[0]).toMatchObject({ id: 'spear_barracks', district: 'west', convertsTo: { version: '1.2', type: 'spear_barracks' } });
  });

  it('starts a city with HQ, Warehouse, Ash Farm #1 and Obsidian Mine #1 (farm #2 and mine #2 empty)', () => {
    expect(startingBuildings()).toEqual([
      { plotId: 'hq', key: 'hq', level: 1 },
      { plotId: 'warehouse', key: 'warehouse', level: 1 },
      { plotId: 'obsidian_mine_1', key: 'obsidian_mine', level: 1 },
      { plotId: 'ash_farm_1', key: 'ash_farm', level: 1 },
    ]);
  });
});
