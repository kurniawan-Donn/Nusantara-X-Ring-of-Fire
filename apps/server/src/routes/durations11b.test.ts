import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cityStateSchema, upgradeDurationMs, type CityState } from '@nusantarax/shared';
import { createTestContext, registerPlayer, type TestContext } from '../test/context';
import { levelIn, setBuilding } from '../test/buildings';

/**
 * Phase 11B-1b changed only config (longer / costlier levels 6+, training ×4, healing ×3). Queues
 * that were already running when the server restarted with the new numbers keep their stored
 * endsAt, and a cancel refunds from the stored paid* columns, never from the new config.
 */
const T0 = new Date('2026-11-13T10:00:00.000Z');
const TIME_SCALE = 10;

let ctx: TestContext;
let cookie: string;
let clock: Date;
let cityId: string;

const advance = (ms: number) => {
  clock = new Date(clock.getTime() + ms);
};

beforeEach(async () => {
  clock = T0;
  ctx = await createTestContext({ timeScale: TIME_SCALE, now: () => clock, devTools: true });
  ({ cookie } = await registerPlayer(ctx.app));
  await ctx.app.inject({ method: 'POST', url: '/api/me/faction', headers: { cookie }, payload: { faction: 'krakatau_league' } });
  cityId = (await ctx.prisma.city.findFirstOrThrow()).id;
});
afterEach(async () => {
  await ctx.close();
});

const post = (url: string) => ctx.app.inject({ method: 'POST', url, headers: { cookie } });

async function getCity(): Promise<CityState> {
  return cityStateSchema.parse((await ctx.app.inject({ method: 'GET', url: '/api/city', headers: { cookie } })).json());
}

/** An HQ 5 → 6 upgrade as the v1.1 server stored it: 6 m 4 s game time (36.4 s here), v1.1 cost. */
const OLD_MS = 36_400;
const OLD_PAID = { paidFood: 3_000, paidObsidian: 3_000, paidSulfur: 0, paidGeothermal: 300 };

async function oldHqUpgrade() {
  await setBuilding(ctx.prisma, cityId, 'hq', 5);
  const hq = await ctx.prisma.building.findFirstOrThrow({ where: { cityId, key: 'hq' } });
  await ctx.prisma.buildingUpgrade.create({
    data: { cityId, buildingId: hq.id, toLevel: 6, startsAt: T0, endsAt: new Date(T0.getTime() + OLD_MS), ...OLD_PAID },
  });
}

describe('queues started before 11B-1b', () => {
  it('a running building upgrade finishes at its stored endsAt, not the new longer duration', async () => {
    await oldHqUpgrade();
    expect(upgradeDurationMs('hq', 6, null, TIME_SCALE)).toBeGreaterThan(OLD_MS * 4);

    advance(OLD_MS - 1);
    await ctx.app.scheduler.runOnce();
    expect(levelIn((await getCity()).buildings, 'hq')).toBe(5);

    advance(1);
    await ctx.app.scheduler.runOnce();
    const city = await getCity();
    expect(levelIn(city.buildings, 'hq')).toBe(6);
    expect(city.queues).toEqual([]);
  });

  it('cancelling it refunds half of what was paid, not half of the new cost', async () => {
    await oldHqUpgrade();
    const before = await getCity();
    const cancelled = cityStateSchema.parse((await post('/api/city/queue/1/cancel')).json());
    expect(cancelled.queues).toEqual([]);
    expect(cancelled.resources.food - before.resources.food).toBeCloseTo(1_500, 0);
    expect(cancelled.resources.geothermal - before.resources.geothermal).toBeCloseTo(150, 0);
  });

  it('a running training batch keeps its stored endsAt (training is ×4 now)', async () => {
    await setBuilding(ctx.prisma, cityId, 'barracks', 1);
    // 10 infantry stored with the v1.1 time: 60 s game → 6 s here (now 24 s).
    await ctx.prisma.trainingQueue.create({
      data: { cityId, unitType: 'infantry', tier: 1, count: 10, startsAt: T0, endsAt: new Date(T0.getTime() + 6_000), paidFood: 300, paidObsidian: 200, paidSulfur: 0, paidGeothermal: 0 },
    });
    advance(6_000);
    await ctx.app.scheduler.runOnce();
    const city = await getCity();
    expect(city.trainingQueue).toBeNull();
    expect(city.troops).toEqual([{ unitType: 'infantry', tier: 1, count: 10, wounded: 0 }]);
  });
});

describe('warehouse_too_small (Phase 11B-1b)', () => {
  it('refuses an upgrade whose cost the Warehouse cannot hold, naming the reason', async () => {
    await setBuilding(ctx.prisma, cityId, 'hq', 9);
    await setBuilding(ctx.prisma, cityId, 'warehouse', 1);
    const hq = await ctx.prisma.building.findFirstOrThrow({ where: { cityId, key: 'hq' } });
    const res = await post(`/api/city/buildings/${hq.id}/upgrade`);
    expect(res.statusCode).toBe(409);
    expect(res.json()).toEqual({ error: 'upgrade_blocked', reason: 'warehouse_too_small' });
  });
});
