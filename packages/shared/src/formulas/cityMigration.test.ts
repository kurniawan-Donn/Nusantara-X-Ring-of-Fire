import { describe, expect, it } from 'vitest';
import { BUILDING_KEYS, PRODUCTION_BUILDING_KEYS, type BuildingKey } from '../config/buildings';
import { isPlotOpen, plotById } from '../config/cityLayout';
import { CITY_MIGRATION } from '../config/economy';
import { FACTIONS } from '../config/factions';
import { PRODUCTION_TABLES } from '../config/productionTables';
import { RESOURCE_KEYS } from '../config/resources';
import { planCityMigration, planProductionType } from './cityMigration';
import { legacyProductionPerHour } from './legacy';

const ember = FACTIONS.ember_clan.bonuses;
const city = (hq: number, level: number): Partial<Record<BuildingKey, number>> =>
  // Only the building types v1.0 had (the Lodge and the Market came later).
  Object.fromEntries(BUILDING_KEYS.filter((k) => k !== 'survivor_lodge' && k !== 'ember_market').map((k) => [k, k === 'hq' ? hq : level]));
const farmTotal = (levels: number[]) => levels.reduce((s, l) => s + (l > 0 ? (PRODUCTION_TABLES.ash_farm[l - 1]?.perHour ?? 0) : 0), 0);

describe('planCityMigration (v1.0 city → plots)', () => {
  it('keeps production within 0.99–1.10× (or pays the shortfall) for every HQ / level combination', () => {
    for (let hq = 1; hq <= 10; hq++) {
      for (let b = 0; b <= hq; b++) {
        const plan = planCityMigration(city(hq, b), null);
        for (const r of RESOURCE_KEYS) {
          if (plan.before[r] === 0) {
            expect(plan.after[r]).toBe(0);
            continue;
          }
          const ratio = plan.after[r] / plan.before[r];
          expect(ratio, `HQ ${hq} level ${b} ${r}`).toBeLessThanOrEqual(CITY_MIGRATION.maxRatio + 1e-9);
          if (ratio < CITY_MIGRATION.minRatio) {
            expect(plan.compensation[r]).toBe(Math.ceil((plan.before[r] - plan.after[r]) * CITY_MIGRATION.compensationHours));
          } else {
            expect(plan.compensation[r]).toBe(0);
          }
        }
        for (const p of plan.plots) {
          const plot = plotById(p.plotId);
          expect(plot && isPlotOpen(plot, hq)).toBe(true);
          expect(p.level).toBeLessThanOrEqual(hq);
        }
      }
    }
  });

  it('low HQ: farm and mine #1 keep their level, #2 is filled at the same level', () => {
    const plan = planCityMigration({ hq: 1, ash_farm: 1, obsidian_mine: 1, warehouse: 1 }, null);
    expect(plan.plots).toEqual([
      { plotId: 'hq', key: 'hq', level: 1 },
      { plotId: 'warehouse', key: 'warehouse', level: 1 },
      { plotId: 'ash_farm_1', key: 'ash_farm', level: 1 },
      { plotId: 'ash_farm_2', key: 'ash_farm', level: 1 },
      { plotId: 'obsidian_mine_1', key: 'obsidian_mine', level: 1 },
      { plotId: 'obsidian_mine_2', key: 'obsidian_mine', level: 1 },
    ]);
    expect(plan.after.food).toBe(farmTotal([1, 1]));
    expect(plan.compensation).toEqual({ food: 0, obsidian: 0, sulfur: 0, geothermal: 0 });
  });

  it('above +10%: lowers the highest-numbered extra instances first', () => {
    // Farm level 1 under HQ 7: five open plots at level 1 would be 2.5× the old farm.
    expect(planProductionType('ash_farm', 1, 7, null)).toEqual([1, 1, 0, 0, 0]);
    // Farm level 4 under HQ 8 (five plots): extras are lowered from #5 down.
    const levels = planProductionType('ash_farm', 4, 8, null);
    expect(levels[0]).toBe(4);
    expect(levels).toEqual([...levels].sort((a, b) => b - a));
    const ratio = farmTotal(levels) / legacyProductionPerHour('ash_farm', 4, null);
    expect(ratio).toBeGreaterThanOrEqual(CITY_MIGRATION.minRatio);
    expect(ratio).toBeLessThanOrEqual(CITY_MIGRATION.maxRatio);
  });

  it('high HQ with buildings below it; unique buildings keep their level', () => {
    const plan = planCityMigration({ hq: 9, ash_farm: 7, obsidian_mine: 8, sulfur_refinery: 6, geothermal_well: 5, warehouse: 8, barracks: 7, field_hospital: 6 }, null);
    expect(plan.plots.filter((p) => !(PRODUCTION_BUILDING_KEYS as readonly string[]).includes(p.key))).toEqual([
      { plotId: 'hq', key: 'hq', level: 9 },
      { plotId: 'warehouse', key: 'warehouse', level: 8 },
      { plotId: 'spear_barracks', key: 'barracks', level: 7 },
      { plotId: 'field_hospital', key: 'field_hospital', level: 6 },
    ]);
    const firsts = { ash_farm: 7, obsidian_mine: 8, sulfur_refinery: 6, geothermal_well: 5 };
    for (const key of PRODUCTION_BUILDING_KEYS) expect(plan.plots.find((p) => p.plotId === `${key}_1`)?.level).toBe(firsts[key]);
    for (const r of RESOURCE_KEYS) expect(plan.after[r] / plan.before[r]).toBeGreaterThanOrEqual(CITY_MIGRATION.minRatio);
  });

  it('no level combination up to b fits: another plot may go above b (up to the HQ) instead of paying', () => {
    // Farm 2 under HQ 10 (the dony case of the dev database): two farms at level 2 are ×0.93, three ×1.3.
    const levels = planProductionType('ash_farm', 2, 10, null);
    expect(levels[0]).toBe(2);
    const ratio = farmTotal(levels) / legacyProductionPerHour('ash_farm', 2, null);
    expect(ratio).toBeGreaterThanOrEqual(CITY_MIGRATION.minRatio);
    expect(ratio).toBeLessThanOrEqual(CITY_MIGRATION.maxRatio);
    expect(Math.max(...levels.slice(1))).toBeGreaterThan(2);
    expect(planCityMigration({ hq: 10, ash_farm: 2, obsidian_mine: 2, warehouse: 3 }, null).compensation.food).toBe(0);
  });

  it('shortfall case: farm 2 under HQ 2 is paid once (shortfall × 24 game hours)', () => {
    const plan = planCityMigration({ hq: 2, ash_farm: 2, obsidian_mine: 2, warehouse: 2 }, null);
    const after = farmTotal([2, 2]);
    const before = legacyProductionPerHour('ash_farm', 2, null);
    expect(after / before).toBeLessThan(CITY_MIGRATION.minRatio);
    expect(plan.after.food).toBe(after);
    expect(plan.shortfallPerHour.food).toBeCloseTo(before - after);
    expect(plan.compensation.food).toBe(Math.ceil((before - after) * CITY_MIGRATION.compensationHours));
    expect(plan.compensation.obsidian).toBe(0);
  });

  it('includes the Ember Clan food bonus in before, after and the compensation', () => {
    const plain = planCityMigration({ hq: 2, ash_farm: 2, obsidian_mine: 1, warehouse: 1 }, null);
    const clan = planCityMigration({ hq: 2, ash_farm: 2, obsidian_mine: 1, warehouse: 1 }, ember);
    expect(clan.before.food).toBeCloseTo(plain.before.food * 1.1);
    expect(clan.after.food).toBeCloseTo(plain.after.food * 1.1);
    expect(clan.plots).toEqual(plain.plots);
    expect(clan.compensation.food).toBe(Math.ceil(plain.shortfallPerHour.food * 1.1 * CITY_MIGRATION.compensationHours));
  });
});
