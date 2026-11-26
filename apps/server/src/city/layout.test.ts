import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  CITY_LAYOUT,
  CITY_MIGRATION,
  cityStateSchema,
  legacyProductionPerHour,
  PRODUCTION_TABLES,
  reportDataSchema,
  RESOURCE_KEYS,
  type BuildingKey,
  type CityState,
} from '@nusantarax/shared';
import { createTestContext, registerPlayer, type TestContext } from '../test/context';
import { migrateCityLayout, syncCityLayout } from './layout';

const T0 = new Date('2026-11-12T10:00:00.000Z');
const TIME_SCALE = 10;
const GAME_HOUR = 3_600_000 / TIME_SCALE;
const PLOT_1: Record<BuildingKey, string> = {
  hq: 'hq',
  warehouse: 'warehouse',
  field_hospital: 'field_hospital',
  barracks: 'spear_barracks',
  ash_farm: 'ash_farm_1',
  obsidian_mine: 'obsidian_mine_1',
  sulfur_refinery: 'sulfur_refinery_1',
  geothermal_well: 'geothermal_well_1',
  survivor_lodge: 'survivor_lodge',
  ember_market: 'ember_market',
};

let ctx: TestContext;
let clock: Date;

beforeEach(async () => {
  clock = T0;
  ctx = await createTestContext({ timeScale: TIME_SCALE, now: () => clock });
});
afterEach(async () => {
  await ctx.close();
});

/**
 * A city as the v1.0 migration SQL leaves it: one building per type on plot #1, layoutVersion 0,
 * fixed resources at `clock`.
 */
async function legacyCity(username: string, levels: Partial<Record<BuildingKey, number>>, faction = 'krakatau_league') {
  const { cookie } = await registerPlayer(ctx.app, username);
  await ctx.app.inject({ method: 'POST', url: '/api/me/faction', headers: { cookie }, payload: { faction } });
  const city = await ctx.prisma.city.findFirstOrThrow({ where: { player: { username } } });
  await ctx.prisma.building.deleteMany({ where: { cityId: city.id } });
  for (const [key, level] of Object.entries(levels) as [BuildingKey, number][]) {
    if (level > 0) await ctx.prisma.building.create({ data: { cityId: city.id, plotId: PLOT_1[key], key, level } });
  }
  await ctx.prisma.city.update({ where: { id: city.id }, data: { layoutVersion: 0 } });
  await ctx.prisma.resources.update({ where: { cityId: city.id }, data: { food: 1000, obsidian: 1000, sulfur: 1000, geothermal: 1000, lastUpdatedAt: clock } });
  return { cityId: city.id, cookie };
}

async function getCity(cookie: string): Promise<CityState> {
  return cityStateSchema.parse((await ctx.app.inject({ method: 'GET', url: '/api/city', headers: { cookie } })).json());
}

const migrate = (cityId: string) => ctx.prisma.$transaction((tx) => migrateCityLayout(tx, cityId, clock, TIME_SCALE));

const productionOf = (state: CityState) => state.productionPerHour;

describe('city layout migration (Phase 11A-1)', () => {
  it('settles production up to the migration with the v1.0 formulas, then uses the tables', async () => {
    const { cityId, cookie } = await legacyCity('lama', { hq: 3, ash_farm: 3, obsidian_mine: 2, sulfur_refinery: 2, warehouse: 3 });
    clock = new Date(T0.getTime() + GAME_HOUR); // one game hour as a v1.0 city
    await migrate(cityId);
    const res = await ctx.prisma.resources.findUniqueOrThrow({ where: { cityId } });
    expect(res.lastUpdatedAt.getTime()).toBe(clock.getTime());
    expect(res.food).toBeCloseTo(1000 + legacyProductionPerHour('ash_farm', 3, null), 6);
    expect(res.obsidian).toBeCloseTo(1000 + legacyProductionPerHour('obsidian_mine', 2, null), 6);
    expect(res.sulfur).toBeCloseTo(1000 + legacyProductionPerHour('sulfur_refinery', 2, null), 6);

    // From now on: the instances of the plan with the v1.1 tables.
    const migrated = await getCity(cookie);
    clock = new Date(clock.getTime() + GAME_HOUR);
    const later = await getCity(cookie);
    expect(later.resources.food - migrated.resources.food).toBeCloseTo(migrated.productionPerHour.food, 6);
    expect(migrated.productionPerHour.food).not.toBeCloseTo(legacyProductionPerHour('ash_farm', 3, null), 0);
  });

  it('a legacy city read before the migration still produces with the v1.0 formulas', async () => {
    const { cookie } = await legacyCity('belum', { hq: 2, ash_farm: 2, obsidian_mine: 2, warehouse: 2 });
    const city = await getCity(cookie);
    expect(city.productionPerHour.food).toBeCloseTo(legacyProductionPerHour('ash_farm', 2, null));
    expect(city.productionPerHour.obsidian).toBeCloseTo(legacyProductionPerHour('obsidian_mine', 2, null));
  });

  it('keeps production per resource within 0.99–1.10× for low, mid and high cities', async () => {
    const cases: [string, Partial<Record<BuildingKey, number>>][] = [
      ['rendah', { hq: 1, ash_farm: 1, obsidian_mine: 1, warehouse: 1 }],
      ['menengah', { hq: 5, ash_farm: 4, obsidian_mine: 5, sulfur_refinery: 3, geothermal_well: 2, warehouse: 4, barracks: 4, field_hospital: 2 }],
      ['tinggi', { hq: 10, ash_farm: 10, obsidian_mine: 9, sulfur_refinery: 8, geothermal_well: 10, warehouse: 9, barracks: 10, field_hospital: 7 }],
      ['di_bawah', { hq: 8, ash_farm: 3, obsidian_mine: 6, sulfur_refinery: 1, geothermal_well: 4, warehouse: 5 }],
    ];
    for (const [username, levels] of cases) {
      const { cityId, cookie } = await legacyCity(username, levels);
      const before = productionOf(await getCity(cookie));
      const result = await migrate(cityId);
      const after = productionOf(await getCity(cookie));
      for (const r of RESOURCE_KEYS) {
        if (before[r] === 0) {
          expect(after[r]).toBe(0);
          continue;
        }
        const ratio = after[r] / before[r];
        expect(ratio, `${username} ${r}`).toBeLessThanOrEqual(CITY_MIGRATION.maxRatio + 1e-9);
        if (result?.compensation[r] === 0) expect(ratio, `${username} ${r}`).toBeGreaterThanOrEqual(CITY_MIGRATION.minRatio);
      }
      const city = await getCity(cookie);
      // Unique buildings keep their level; instance #1 of each type keeps the v1.0 level.
      for (const [key, level] of Object.entries(levels) as [BuildingKey, number][]) {
        expect(city.buildings.find((b) => b.plotId === PLOT_1[key])?.level, `${username} ${key}`).toBe(level);
      }
    }
  });

  it('keeps a running upgrade on instance #1 and completes it there', async () => {
    const { cityId, cookie } = await legacyCity('antre', { hq: 4, ash_farm: 3, obsidian_mine: 4, warehouse: 3 });
    const farm = await ctx.prisma.building.findFirstOrThrow({ where: { cityId, plotId: 'ash_farm_1' } });
    await ctx.prisma.buildingUpgrade.create({
      data: { cityId, buildingId: farm.id, toLevel: 4, startsAt: T0, endsAt: new Date(T0.getTime() + 60_000), paidFood: 1, paidObsidian: 1, paidSulfur: 0, paidGeothermal: 0 },
    });
    await migrate(cityId);
    const migrated = await getCity(cookie);
    expect(migrated.queues[0]).toMatchObject({ buildingId: farm.id, plotId: 'ash_farm_1', toLevel: 4 });
    expect(migrated.buildings.filter((b) => b.key === 'ash_farm').length).toBeGreaterThan(1);
    clock = new Date(T0.getTime() + 60_000);
    expect((await getCity(cookie)).buildings.find((b) => b.plotId === 'ash_farm_1')?.level).toBe(4);
  });

  it('pays a remaining shortfall once, logs it in the result and writes a report', async () => {
    // Farm 2 under HQ 2: both open farm plots at level 2 stay below the v1.0 farm.
    const { cityId, cookie } = await legacyCity('kurang', { hq: 2, ash_farm: 2, obsidian_mine: 2, warehouse: 2 });
    const result = await migrate(cityId);
    const before = legacyProductionPerHour('ash_farm', 2, null);
    const after = 2 * (PRODUCTION_TABLES.ash_farm[1]?.perHour ?? 0);
    const expected = Math.ceil((before - after) * CITY_MIGRATION.compensationHours);
    expect(result?.compensation).toEqual({ food: expected, obsidian: 0, sulfur: 0, geothermal: 0 });
    const res = await ctx.prisma.resources.findUniqueOrThrow({ where: { cityId } });
    expect(res.food).toBeCloseTo(1000 + expected, 6);

    const reports = await ctx.prisma.report.findMany({ where: { kind: 'city_compensation' } });
    expect(reports).toHaveLength(1);
    expect(reportDataSchema.parse(JSON.parse(reports[0]?.data ?? '{}'))).toMatchObject({
      kind: 'city_compensation',
      hours: CITY_MIGRATION.compensationHours,
      compensation: { food: expected },
    });
    expect((await getCity(cookie)).unreadReports).toBe(1);
  });

  it('syncCityLayout migrates every pending city once and skips new cities', async () => {
    await legacyCity('satu', { hq: 1, ash_farm: 1, obsidian_mine: 1, warehouse: 1 });
    await legacyCity('dua', { hq: 3, ash_farm: 2, obsidian_mine: 3, warehouse: 2 });
    const { cookie } = await registerPlayer(ctx.app, 'baru');
    await ctx.app.inject({ method: 'POST', url: '/api/me/faction', headers: { cookie }, payload: { faction: 'ember_clan' } });

    const first = await syncCityLayout({ prisma: ctx.prisma, now: () => clock, timeScale: TIME_SCALE });
    expect(first.map((r) => r.username).sort()).toEqual(['dua', 'satu']);
    expect(await ctx.prisma.city.count({ where: { layoutVersion: CITY_LAYOUT.version } })).toBe(3);
    expect(await syncCityLayout({ prisma: ctx.prisma, now: () => clock, timeScale: TIME_SCALE })).toEqual([]);
  });
});
