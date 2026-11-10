import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cityStateSchema, upgradeDurationMs, type CityState } from '@nusantarax/shared';
import { buildApp } from '../app';
import { createTestContext, registerPlayer, TEST_JWT_SECRET, type TestContext } from '../test/context';

const T0 = new Date('2026-11-09T10:00:00.000Z');
const TIME_SCALE = 10;
const HOUR = 3_600_000;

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
}

async function getCity(): Promise<CityState> {
  const response = await ctx.app.inject({ method: 'GET', url: '/api/city', headers: { cookie } });
  expect(response.statusCode).toBe(200);
  return cityStateSchema.parse(response.json());
}

const upgrade = (key: string) =>
  ctx.app.inject({ method: 'POST', url: `/api/city/buildings/${key}/upgrade`, headers: { cookie } });
const cancel = () => ctx.app.inject({ method: 'POST', url: '/api/city/queue/cancel', headers: { cookie } });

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
      // Phase 10B-2: Obsidian Mine 650/h at lv1 (was 500).
      productionPerHour: { food: 600, obsidian: 650, sulfur: 0, geothermal: 0 },
      capacity: 10_000,
      protectedAmount: 2_000,
      queue: null,
      timeScale: TIME_SCALE,
      serverTime: T0.toISOString(),
    });
  });

  it('produces lazily, TIME_SCALE times faster, and stops at warehouse capacity', async () => {
    await setup();
    advance(HOUR / TIME_SCALE); // one game hour
    // One game hour: +600 food, +650 obsidian (Phase 10B-2: was +500).
    expect((await getCity()).resources).toMatchObject({ food: 2600, obsidian: 2650 });

    advance(20 * HOUR); // far beyond capacity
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
    const duration = upgradeDurationMs('hq', 2, null, TIME_SCALE);
    expect(duration).toBe(8_700);
    expect(city.queue).toEqual({
      buildingKey: 'hq',
      toLevel: 2,
      startsAt: T0.toISOString(),
      endsAt: new Date(T0.getTime() + duration).toISOString(),
    });

    advance(duration - 1);
    expect(await ctx.app.scheduler.runOnce()).toBe(0);
    expect((await getCity()).buildings.hq).toBe(1);

    advance(1);
    expect(await ctx.app.scheduler.runOnce()).toBe(1);
    const done = await getCity();
    expect(done.buildings.hq).toBe(2);
    expect(done.queue).toBeNull();
  });

  it('applies the Obsidian Order upgrade-time bonus', async () => {
    await setup('obsidian_order');
    const city = cityStateSchema.parse((await upgrade('hq')).json());
    expect(Date.parse(city.queue!.endsAt) - T0.getTime()).toBe(7_800); // 78 s / 10
  });

  it('allows only one upgrade at a time', async () => {
    await setup();
    expect((await upgrade('hq')).statusCode).toBe(200);
    const second = await upgrade('barracks');
    expect(second.statusCode).toBe(409);
    expect(second.json()).toEqual({ error: 'upgrade_blocked', reason: 'queue_busy' });
  });

  it('never lets a building exceed the HQ level', async () => {
    await setup();
    const response = await upgrade('ash_farm');
    expect(response.statusCode).toBe(409);
    expect(response.json()).toEqual({ error: 'upgrade_blocked', reason: 'exceeds_hq' });
  });

  it('unlocks the Sulfur Refinery at HQ 2 and its production shows up after building it', async () => {
    await setup();
    expect((await upgrade('sulfur_refinery')).json()).toEqual({ error: 'upgrade_blocked', reason: 'locked' });

    await upgrade('hq');
    advance(8_700);
    await ctx.app.scheduler.runOnce();

    const queued = cityStateSchema.parse((await upgrade('sulfur_refinery')).json());
    expect(queued.queue).toMatchObject({ buildingKey: 'sulfur_refinery', toLevel: 1 });
    expect(queued.productionPerHour.sulfur).toBe(0);

    advance(3_000); // 30 s / 10
    await ctx.app.scheduler.runOnce();
    const built = await getCity();
    expect(built.buildings.sulfur_refinery).toBe(1);
    expect(built.productionPerHour.sulfur).toBe(250);
  });

  it('rejects upgrades the player cannot afford, and unknown buildings', async () => {
    await setup();
    await setResources({ food: 100 });
    expect((await upgrade('hq')).json()).toEqual({ error: 'upgrade_blocked', reason: 'insufficient_resources' });
    const unknown = await upgrade('castle');
    expect(unknown.statusCode).toBe(400);
    expect(unknown.json()).toEqual({
      error: 'validation_failed',
      issues: [{ path: 'key', message: 'validation.building.invalid' }],
    });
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
    expect(city.buildings.hq).toBe(2);
    // Production never stopped: 520 + 600/h × (8.7 s × 10 + 1 h) of game time.
    const gameHours = (8_700 * TIME_SCALE) / HOUR + 1;
    expect(city.resources.food).toBeCloseTo(520 + 600 * gameHours, 6);
  });

  it('uses the new production rate only after the upgrade completes', async () => {
    await setup();
    // Reach HQ 2 so the Ash Farm may go to level 2.
    await upgrade('hq');
    advance(8_700);
    await ctx.app.scheduler.runOnce();

    await setResources({ food: 1000, obsidian: 1000 });
    const queued = cityStateSchema.parse((await upgrade('ash_farm')).json());
    const endsAt = Date.parse(queued.queue!.endsAt);
    const duration = endsAt - clock.getTime();
    const foodAfterPaying = queued.resources.food;

    advance(duration + HOUR / TIME_SCALE); // finish, then one more game hour
    const city = await getCity(); // request-time catch-up completes it, no scheduler needed
    expect(city.buildings.ash_farm).toBe(2);
    expect(city.productionPerHour.food).toBeCloseTo(780);
    const beforeHours = (duration * TIME_SCALE) / HOUR;
    expect(city.resources.food).toBeCloseTo(foodAfterPaying + 600 * beforeHours + 780 * 1, 6);
  });

  it('pushes city:updated to the player when the scheduler completes an upgrade', async () => {
    await setup();
    const events: unknown[] = [];
    ctx.app.notifyPlayer = (_playerId, event) => events.push(event);
    await upgrade('hq');
    advance(8_700);
    await ctx.app.scheduler.runOnce();
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      completed: [{ kind: 'building', buildingKey: 'hq', level: 2 }],
      city: { buildings: { hq: 2 } },
    });
  });
});

describe('cancel', () => {
  it('refunds 50% of what was paid and frees the queue', async () => {
    await setup();
    await upgrade('hq'); // 2000 → 1520
    const response = await cancel();
    expect(response.statusCode).toBe(200);
    const city = cityStateSchema.parse(response.json());
    expect(city.queue).toBeNull();
    expect(city.resources).toMatchObject({ food: 1760, obsidian: 1760 });
    expect(city.buildings.hq).toBe(1);
    expect((await upgrade('barracks')).statusCode).toBe(200);
  });

  it('cannot cancel an empty queue or an upgrade that has already finished', async () => {
    await setup();
    expect((await cancel()).json()).toEqual({ error: 'queue_empty' });

    await upgrade('hq');
    advance(8_700);
    const late = await cancel();
    expect(late.statusCode).toBe(409);
    expect(late.json()).toEqual({ error: 'queue_empty' });
    expect((await getCity()).buildings.hq).toBe(2);
  });
});
