import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cityStateSchema, idleBuildDurationMultiplier, PRODUCTION_TABLES, upgradeDurationMs, type BuildingKey, type CityState } from '@nusantarax/shared';
import { buildApp } from '../app';
import { levelIn, plotOf } from '../test/buildings';
import { createTestContext, registerPlayer, TEST_JWT_SECRET, type TestContext } from '../test/context';

const T0 = new Date('2026-11-09T10:00:00.000Z');
const TIME_SCALE = 10;
const HOUR = 3_600_000;
const FARM = PRODUCTION_TABLES.ash_farm;
const MINE = PRODUCTION_TABLES.obsidian_mine;
const farm = (level: number) => FARM[level - 1]?.perHour ?? 0;
/** Phase 11C: a new city has 2 idle survivors, so every build is locked at +2% speed. */
const IDLE = idleBuildDurationMultiplier(2);

let ctx: TestContext;
let cookie: string;
let clock: Date;

const advance = (ms: number) => {
  clock = new Date(clock.getTime() + ms);
};

async function setup(faction: 'ember_clan' | 'obsidian_order' | 'krakatau_league' = 'krakatau_league') {
  ({ cookie } = await registerPlayer(ctx.app));
  const chosen = await ctx.app.inject({ method: 'POST', url: '/api/me/faction', headers: { cookie }, payload: { faction } });
  expect(chosen.statusCode).toBe(201);
  // Production tests without survivor workers ("Atur ulang otomatis" is on for new cities since 11C-2).
  await ctx.prisma.city.updateMany({ data: { autoReassign: false } });
}

async function getCity(): Promise<CityState> {
  const response = await ctx.app.inject({ method: 'GET', url: '/api/city', headers: { cookie } });
  expect(response.statusCode).toBe(200);
  return cityStateSchema.parse(response.json());
}

/** Upgrades instance #index of a type (looked up in the current city). */
async function upgrade(key: BuildingKey, index = 1) {
  const id = (await getCity()).buildings.find((b) => b.plotId === plotOf(key, index))?.id ?? 'missing';
  return ctx.app.inject({ method: 'POST', url: `/api/city/buildings/${id}/upgrade`, headers: { cookie } });
}
const build = (plotId: string) => ctx.app.inject({ method: 'POST', url: `/api/city/plots/${plotId}/build`, headers: { cookie } });
const cancel = () => ctx.app.inject({ method: 'POST', url: '/api/city/queue/1/cancel', headers: { cookie } });

/** Sets exact amounts (test helper; real code never writes resources directly). */
async function setResources(amounts: Partial<Record<'food' | 'obsidian' | 'sulfur' | 'geothermal', number>>) {
  await ctx.prisma.resources.updateMany({ data: { ...amounts, lastUpdatedAt: clock } });
}

beforeEach(async () => {
  clock = T0;
  ctx = await createTestContext({ timeScale: TIME_SCALE, now: () => clock });
});
afterEach(async () => {
  await ctx.close();
});

describe('GET /api/city', () => {
  it('returns the starting city with production, capacity and an empty queue', async () => {
    await setup();
    const city = await getCity();
    expect(city).toMatchObject({
      faction: 'krakatau_league',
      resources: { food: 2000, obsidian: 2000, sulfur: 500, geothermal: 0 },
      // Phase 11A-1: farm #1 and mine #1 at level 1; farm #2 and mine #2 are empty plots.
      productionPerHour: { food: farm(1), obsidian: MINE[0]?.perHour, sulfur: 0, geothermal: 0 },
      capacity: 10_000,
      protectedAmount: 2_000,
      queues: [],
      secondQueueUnlocked: false,
      timeScale: TIME_SCALE,
      serverTime: T0.toISOString(),
    });
    expect(city.buildings.map((b) => [b.plotId, b.key, b.level])).toEqual([
      ['hq', 'hq', 1],
      ['warehouse', 'warehouse', 1],
      ['survivor_lodge', 'survivor_lodge', 1],
      ['obsidian_mine_1', 'obsidian_mine', 1],
      ['ash_farm_1', 'ash_farm', 1],
    ]);
  });

  it('produces lazily, TIME_SCALE times faster, and stops at warehouse capacity', async () => {
    await setup();
    advance(HOUR / TIME_SCALE); // one game hour
    expect((await getCity()).resources).toMatchObject({ food: 2000 + farm(1), obsidian: 2000 + (MINE[0]?.perHour ?? 0) });

    advance(40 * HOUR); // far beyond capacity
    expect((await getCity()).resources).toMatchObject({ food: 10_000, obsidian: 10_000, sulfur: 500 });
  });

  it('needs a session and a city', async () => {
    expect((await ctx.app.inject({ method: 'GET', url: '/api/city' })).statusCode).toBe(401);
    ({ cookie } = await registerPlayer(ctx.app, 'tanpa_kota'));
    const response = await ctx.app.inject({ method: 'GET', url: '/api/city', headers: { cookie } });
    expect(response.statusCode).toBe(409);
    expect(response.json()).toEqual({ error: 'no_city' });
  });
});

describe('upgrades', () => {
  it('charges the cost, queues one upgrade with a TIME_SCALE timer, and completes it', async () => {
    await setup();
    const response = await upgrade('hq');
    expect(response.statusCode).toBe(200);
    const city = cityStateSchema.parse(response.json());
    expect(city.resources).toMatchObject({ food: 1520, obsidian: 1520 });
    const duration = upgradeDurationMs('hq', 2, null, TIME_SCALE, IDLE);
    expect(upgradeDurationMs('hq', 2, null, TIME_SCALE)).toBe(8_700);
    expect(duration).toBe(8_500); // 87 s / 1.02 → 85 s, / TIME_SCALE
    expect(city.queues[0]).toEqual({
      slot: 1,
      speedupMs: 0,
      buildingId: city.buildings.find((b) => b.key === 'hq')?.id,
      plotId: 'hq',
      buildingKey: 'hq',
      toLevel: 2,
      startsAt: T0.toISOString(),
      endsAt: new Date(T0.getTime() + duration).toISOString(),
    });

    advance(duration - 1);
    expect(await ctx.app.scheduler.runOnce()).toBe(0);
    expect(levelIn((await getCity()).buildings, 'hq')).toBe(1);

    advance(1);
    expect(await ctx.app.scheduler.runOnce()).toBe(1);
    const done = await getCity();
    expect(levelIn(done.buildings, 'hq')).toBe(2);
    expect(done.queues).toEqual([]);
  });

  it('applies the Obsidian Order upgrade-time bonus', async () => {
    await setup('obsidian_order');
    const city = cityStateSchema.parse((await upgrade('hq')).json());
    expect(Date.parse(city.queues[0]!.endsAt) - T0.getTime()).toBe(7_700); // 87 s × 0.9 / 1.02 → 77 s, / 10
  });

  it('allows only one upgrade at a time', async () => {
    await setup();
    expect((await upgrade('hq')).statusCode).toBe(200);
    const second = await build('spear_barracks');
    expect(second.statusCode).toBe(409);
    expect(second.json()).toEqual({ error: 'upgrade_blocked', reason: 'no_free_slot' });
  });

  it('never lets a building exceed the HQ level', async () => {
    await setup();
    const response = await upgrade('ash_farm');
    expect(response.statusCode).toBe(409);
    expect(response.json()).toEqual({ error: 'upgrade_blocked', reason: 'exceeds_hq' });
  });

  it('unlocks the Sulfur Refinery plots at HQ 2 and production shows up after building one', async () => {
    await setup();
    expect((await build('sulfur_refinery_1')).json()).toEqual({ error: 'upgrade_blocked', reason: 'locked' });

    await upgrade('hq');
    advance(8_700);
    await ctx.app.scheduler.runOnce();

    const queued = cityStateSchema.parse((await build('sulfur_refinery_1')).json());
    expect(queued.queues[0]).toMatchObject({ buildingKey: 'sulfur_refinery', plotId: 'sulfur_refinery_1', toLevel: 1 });
    // The plot under construction holds a level-0 instance.
    expect(queued.buildings.find((b) => b.plotId === 'sulfur_refinery_1')).toMatchObject({ key: 'sulfur_refinery', level: 0 });
    expect(queued.productionPerHour.sulfur).toBe(0);

    advance(upgradeDurationMs('sulfur_refinery', 1, null, TIME_SCALE));
    await ctx.app.scheduler.runOnce();
    const built = await getCity();
    expect(levelIn(built.buildings, 'sulfur_refinery')).toBe(1);
    expect(built.productionPerHour.sulfur).toBe(PRODUCTION_TABLES.sulfur_refinery[0]?.perHour);
  });

  it('rejects upgrades the player cannot afford, unknown buildings and unknown plots', async () => {
    await setup();
    await setResources({ food: 100 });
    expect((await upgrade('hq')).json()).toEqual({ error: 'upgrade_blocked', reason: 'insufficient_resources' });
    const unknown = await ctx.app.inject({ method: 'POST', url: '/api/city/buildings/nope/upgrade', headers: { cookie } });
    expect(unknown.json()).toEqual({ error: 'upgrade_blocked', reason: 'not_found' });
    expect((await build('castle')).json()).toEqual({ error: 'upgrade_blocked', reason: 'not_found' });
  });

  it('settles production at the completion instant, even when the job runs much later (server was down)', async () => {
    await setup();
    await setResources({ food: 1000, obsidian: 1000 });
    await upgrade('hq'); // pays 480/480 → 520/520, done at +8.7 s
    await ctx.app.scheduler.runOnce(); // nothing due yet
    await ctx.app.close(); // "server stops"

    // Downtime: nothing runs until long after the upgrade was due.
    advance(8_700 + HOUR / TIME_SCALE);

    // "Server starts again": a brand-new app on the same database; its first scheduler run catches up.
    const restarted = await buildApp({ prisma: ctx.prisma, timeScale: TIME_SCALE, jwtSecret: TEST_JWT_SECRET, now: () => clock });
    ctx.app = restarted;
    expect(await restarted.scheduler.runOnce()).toBe(1);
    const city = await getCity();
    expect(levelIn(city.buildings, 'hq')).toBe(2);
    // Production never stopped: 520 + farm #1 × (8.7 s × 10 + 1 h) of game time.
    const gameHours = (8_700 * TIME_SCALE) / HOUR + 1;
    expect(city.resources.food).toBeCloseTo(520 + farm(1) * gameHours, 6);
  });

  it('uses the new production rate only after the upgrade completes', async () => {
    await setup();
    // Reach HQ 2 so farm #1 may go to level 2.
    await upgrade('hq');
    advance(8_700);
    await ctx.app.scheduler.runOnce();

    await setResources({ food: 1000, obsidian: 1000 });
    const queued = cityStateSchema.parse((await upgrade('ash_farm')).json());
    const endsAt = Date.parse(queued.queues[0]!.endsAt);
    const duration = endsAt - clock.getTime();
    const foodAfterPaying = queued.resources.food;

    advance(duration + HOUR / TIME_SCALE); // finish, then one more game hour
    const city = await getCity(); // request-time catch-up completes it, no scheduler needed
    expect(levelIn(city.buildings, 'ash_farm')).toBe(2);
    expect(city.productionPerHour.food).toBeCloseTo(farm(2));
    const beforeHours = (duration * TIME_SCALE) / HOUR;
    expect(city.resources.food).toBeCloseTo(foodAfterPaying + farm(1) * beforeHours + farm(2) * 1, 6);
  });

  it('pushes city:updated to the player when the scheduler completes an upgrade', async () => {
    await setup();
    const events: { city: CityState; completed: unknown[] }[] = [];
    ctx.app.notifyPlayer = (_playerId, event) => events.push(event);
    await upgrade('hq');
    advance(8_700);
    await ctx.app.scheduler.runOnce();
    expect(events).toHaveLength(1);
    expect(events[0]?.completed).toEqual([{ kind: 'building', buildingKey: 'hq', plotId: 'hq', level: 2, slot: 1 }]);
    expect(levelIn(events[0]?.city.buildings ?? [], 'hq')).toBe(2);
  });
});

describe('cancel', () => {
  it('refunds 50% of what was paid and frees the queue', async () => {
    await setup();
    await upgrade('hq'); // 2000 → 1520
    const response = await cancel();
    expect(response.statusCode).toBe(200);
    const city = cityStateSchema.parse(response.json());
    expect(city.queues).toEqual([]);
    expect(city.resources).toMatchObject({ food: 1760, obsidian: 1760 });
    expect(levelIn(city.buildings, 'hq')).toBe(1);
    expect((await build('spear_barracks')).statusCode).toBe(200);
  });

  it('cancelling a construction empties the plot again', async () => {
    await setup();
    await build('ash_farm_2');
    const city = cityStateSchema.parse((await cancel()).json());
    expect(city.buildings.some((b) => b.plotId === 'ash_farm_2')).toBe(false);
    expect((await build('ash_farm_2')).statusCode).toBe(200);
  });

  it('cannot cancel an empty queue or an upgrade that has already finished', async () => {
    await setup();
    expect((await cancel()).json()).toEqual({ error: 'queue_empty' });

    await upgrade('hq');
    advance(8_700);
    const late = await cancel();
    expect(late.statusCode).toBe(409);
    expect(late.json()).toEqual({ error: 'queue_empty' });
    expect(levelIn((await getCity()).buildings, 'hq')).toBe(2);
  });
});

describe('plots and several production instances (Phase 11A-1)', () => {
  it('builds farm #2 on its plot and sums the production of both farms', async () => {
    await setup();
    const queued = cityStateSchema.parse((await build('ash_farm_2')).json());
    expect(queued.resources).toMatchObject({ food: 2000 - (FARM[0]?.cost.food ?? 0), obsidian: 2000 - (FARM[0]?.cost.obsidian ?? 0) });
    advance(upgradeDurationMs('ash_farm', 1, null, TIME_SCALE));
    const city = await getCity();
    expect(city.buildings.filter((b) => b.key === 'ash_farm').map((b) => [b.plotId, b.level])).toEqual([
      ['ash_farm_1', 1],
      ['ash_farm_2', 1],
    ]);
    expect(city.productionPerHour.food).toBe(2 * farm(1));
    // Occupied now; farm #3 opens at HQ 3; ruins cannot be built.
    expect((await build('ash_farm_2')).json()).toEqual({ error: 'upgrade_blocked', reason: 'plot_occupied' });
    expect((await build('ash_farm_3')).json()).toEqual({ error: 'upgrade_blocked', reason: 'locked' });
    expect((await build('cavalry_stable')).json()).toEqual({ error: 'upgrade_blocked', reason: 'plot_unavailable' });
  });

  it('upgrades one instance at a time, each capped by the HQ', async () => {
    await setup();
    await upgrade('hq');
    advance(8_700);
    await build('ash_farm_2');
    advance(upgradeDurationMs('ash_farm', 1, null, TIME_SCALE));
    expect((await upgrade('ash_farm', 2)).statusCode).toBe(200);
    advance(upgradeDurationMs('ash_farm', 2, null, TIME_SCALE));
    const city = await getCity();
    expect([levelIn(city.buildings, 'ash_farm', 1), levelIn(city.buildings, 'ash_farm', 2)]).toEqual([1, 2]);
    expect(city.productionPerHour.food).toBe(farm(1) + farm(2));
    expect((await upgrade('ash_farm', 2)).json()).toEqual({ error: 'upgrade_blocked', reason: 'exceeds_hq' });
  });

  it('Obsidian Order: −10% build time on the production tables', async () => {
    await setup('obsidian_order');
    const city = cityStateSchema.parse((await build('obsidian_mine_2')).json());
    const seconds = MINE[0]?.durationSec ?? 0;
    expect(Date.parse(city.queues[0]!.endsAt) - T0.getTime()).toBe((Math.round(seconds * 0.9 * IDLE) * 1000) / TIME_SCALE);
  });

  it('Ember Clan: +10% food on every farm instance', async () => {
    await setup('ember_clan');
    await build('ash_farm_2');
    advance(upgradeDurationMs('ash_farm', 1, null, TIME_SCALE));
    const city = await getCity();
    expect(city.productionPerHour.food).toBeCloseTo(2 * farm(1) * 1.1);
    expect(city.productionPerHour.obsidian).toBe(MINE[0]?.perHour);
  });
});
