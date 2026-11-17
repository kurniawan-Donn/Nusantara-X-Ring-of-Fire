import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  armyPower,
  cityStateSchema,
  devWoundedResponseSchema,
  healingDurationMs,
  trainingDurationMs,
  upgradeDurationMs,
  type CityState,
  type UnitStack,
} from '@nusantarax/shared';
import { buildApp } from '../app';
import { addWounded } from '../city/military';
import { createTestContext, registerPlayer, TEST_JWT_SECRET, type TestContext } from '../test/context';
import { setBuilding } from '../test/buildings';
import { levelIn } from '../test/buildings';

const T0 = new Date('2026-11-09T10:00:00.000Z');
const TIME_SCALE = 10;
const RICH = { food: 1_000_000, obsidian: 1_000_000, sulfur: 1_000_000, geothermal: 1_000_000 };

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

const post = (url: string, payload?: object) =>
  ctx.app.inject({ method: 'POST', url, headers: { cookie }, ...(payload ? { payload } : {}) });

async function getCity(): Promise<CityState> {
  return cityStateSchema.parse((await ctx.app.inject({ method: 'GET', url: '/api/city', headers: { cookie } })).json());
}

/** Test setup shortcut: set building levels directly (real players go through upgrades). */
async function setLevels(levels: Partial<Record<'hq' | 'barracks' | 'field_hospital', number>>) {
  for (const [key, level] of Object.entries(levels)) {
    await setBuilding(ctx.prisma, cityId, key as 'hq' | 'barracks' | 'field_hospital', level);
  }
}

async function addDevResources(amounts = RICH) {
  expect((await post('/api/dev/resources', amounts)).statusCode).toBe(200);
}

const train = (unitType: string, tier: number, count: number) => post('/api/city/training', { unitType, tier, count });

describe('training', () => {
  it('needs a built Barracks', async () => {
    const response = await train('infantry', 1, 5);
    expect(response.statusCode).toBe(409);
    expect(response.json()).toEqual({ error: 'training_blocked', reason: 'barracks_required' });
  });

  it('trains every T1 unit; power rises when the batch finishes, not before', async () => {
    await setLevels({ barracks: 1 });
    await addDevResources();
    const expectedPower = armyPower([
      { unitType: 'infantry', tier: 1, count: 10 },
      { unitType: 'vehicle', tier: 1, count: 10 },
      { unitType: 'artillery', tier: 1, count: 10 },
    ]);

    for (const unitType of ['infantry', 'vehicle', 'artillery', 'scout'] as const) {
      const started = cityStateSchema.parse((await train(unitType, 1, 10)).json());
      expect(started.trainingQueue).toMatchObject({ unitType, tier: 1, count: 10 });
      expect(armyPower(started.troops)).toBeCloseTo(
        armyPower(started.troops.filter((t) => t.unitType !== unitType)),
      );
      advance(trainingDurationMs(unitType, 1, 10, TIME_SCALE));
      expect(await ctx.app.scheduler.runOnce()).toBe(1);
    }

    const city = await getCity();
    expect(city.trainingQueue).toBeNull();
    expect(city.troops.map((t) => [t.unitType, t.tier, t.count])).toEqual([
      ['infantry', 1, 10],
      ['vehicle', 1, 10],
      ['artillery', 1, 10],
      ['scout', 1, 10],
    ]);
    // Scouts do not add power.
    expect(armyPower(city.troops)).toBeCloseTo(expectedPower, 6);
  });

  it('charges tier costs and unlocks T2 at Barracks 4', async () => {
    await setLevels({ hq: 4, barracks: 3 });
    await addDevResources();
    expect((await train('infantry', 2, 1)).json()).toEqual({ error: 'training_blocked', reason: 'tier_locked' });
    expect((await train('scout', 2, 1)).json()).toEqual({ error: 'training_blocked', reason: 'scout_tier' });

    await setLevels({ barracks: 4 });
    const before = await getCity();
    const started = cityStateSchema.parse((await train('infantry', 2, 10)).json());
    // 10 × T2 food 47 (30 × 1.55, rounded; Phase 10B-2: was 54 with ×1.8).
    expect(before.resources.food - started.resources.food).toBeCloseTo(470, 6);
    expect(before.resources.geothermal - started.resources.geothermal).toBeCloseTo(50, 6);
    // T2 takes ×1.5, all training ×4 (11B-1b): 10 × 36 s = 360 s → 36 s at TIME_SCALE 10.
    expect(Date.parse(started.trainingQueue!.endsAt) - clock.getTime()).toBe(36_000);
  });

  it('enforces the batch limit (50 × Barracks level)', async () => {
    await setLevels({ barracks: 1 });
    await addDevResources();
    expect((await train('infantry', 1, 51)).json()).toEqual({ error: 'training_blocked', reason: 'batch_limit' });
    expect((await train('infantry', 1, 50)).statusCode).toBe(200);
  });

  it('has its own single queue that runs alongside a building upgrade; a Barracks upgrade does not stop it', async () => {
    await setLevels({ hq: 3, barracks: 1 });
    await addDevResources();
    expect((await train('infantry', 1, 50)).statusCode).toBe(200);
    expect((await train('infantry', 1, 1)).json()).toEqual({ error: 'training_blocked', reason: 'queue_busy' });

    const barracksId = (await getCity()).buildings.find((b) => b.key === 'barracks')?.id;
    const upgraded = cityStateSchema.parse((await post(`/api/city/buildings/${barracksId}/upgrade`)).json());
    expect(upgraded.queues[0]).toMatchObject({ buildingKey: 'barracks', toLevel: 2 });
    expect(upgraded.trainingQueue).toMatchObject({ count: 50 });

    // Barracks finishes first (43.5 s → 44 s → 4.4 s); training (1,200 s → 120 s, ×4 since 11B-1b) keeps going.
    const barracksMs = upgradeDurationMs('barracks', 2, null, TIME_SCALE);
    expect(barracksMs).toBe(4_400);
    advance(barracksMs);
    await ctx.app.scheduler.runOnce();
    const mid = await getCity();
    expect(levelIn(mid.buildings, 'barracks')).toBe(2);
    expect(mid.trainingQueue).toMatchObject({ count: 50 });

    advance(120_000 - barracksMs);
    await ctx.app.scheduler.runOnce();
    const done = await getCity();
    expect(done.trainingQueue).toBeNull();
    expect(done.troops).toEqual([{ unitType: 'infantry', tier: 1, count: 50, wounded: 0 }]);
  });

  it('cancel refunds 50%', async () => {
    await setLevels({ barracks: 1 });
    const before = await getCity();
    await train('infantry', 1, 10); // 300 / 200
    const cancelled = cityStateSchema.parse((await post('/api/city/training/cancel')).json());
    expect(cancelled.trainingQueue).toBeNull();
    expect(before.resources.food - cancelled.resources.food).toBeCloseTo(150, 6);
    expect(before.resources.obsidian - cancelled.resources.obsidian).toBeCloseTo(100, 6);
    expect((await post('/api/city/training/cancel')).json()).toEqual({ error: 'queue_empty' });
  });

  it('a batch that finished while the server was down is credited on startup', async () => {
    await setLevels({ barracks: 1 });
    await train('vehicle', 1, 5);
    await ctx.app.close();
    advance(10 * 60_000);

    const restarted = await buildApp({ prisma: ctx.prisma, timeScale: TIME_SCALE, jwtSecret: TEST_JWT_SECRET, now: () => clock });
    ctx.app = restarted;
    expect(await restarted.scheduler.runOnce()).toBe(1);
    expect((await getCity()).troops).toEqual([{ unitType: 'vehicle', tier: 1, count: 5, wounded: 0 }]);
  });

  it('validates the request', async () => {
    const response = await post('/api/city/training', { unitType: 'dragon', tier: 4, count: 0 });
    expect(response.statusCode).toBe(400);
    expect(response.json().issues.map((i: { message: string }) => i.message)).toEqual([
      'validation.unit.invalid',
      'validation.tier.invalid',
      'validation.count.invalid',
    ]);
  });
});

describe('field hospital', () => {
  const infantry = (count: number): UnitStack => ({ unitType: 'infantry', tier: 1, count });

  it('addWounded admits up to free beds (counting units being healed) and returns the dead', async () => {
    await setLevels({ field_hospital: 1 }); // 200 beds
    const first = await ctx.prisma.$transaction((tx) => addWounded(tx, cityId, [infantry(150)]));
    expect(first).toEqual({ admitted: [infantry(150)], died: [] });

    await addDevResources();
    expect((await post('/api/city/healing', { items: [infantry(100)] })).statusCode).toBe(200);
    // 50 waiting + 100 being healed = 150 used → 50 free.
    const second = await ctx.prisma.$transaction((tx) =>
      addWounded(tx, cityId, [infantry(40), { unitType: 'vehicle', tier: 1, count: 40 }]),
    );
    expect(second.admitted).toEqual([infantry(25), { unitType: 'vehicle', tier: 1, count: 25 }]);
    expect(second.died).toEqual([infantry(15), { unitType: 'vehicle', tier: 1, count: 15 }]);
    expect((await getCity()).hospital).toEqual({ capacity: 200, used: 200 });
  });

  it('without a hospital every wounded unit dies', async () => {
    const response = await post('/api/dev/wounded', infantry(30));
    const body = devWoundedResponseSchema.parse(response.json());
    expect(body.died).toEqual([infantry(30)]);
    expect(body.city.troops).toEqual([]);
    expect(body.city.hospital).toEqual({ capacity: 0, used: 0 });
  });

  it('heals part of the wounded at 50% cost and 30% time; healed units rejoin the army', async () => {
    await setLevels({ field_hospital: 1 });
    await post('/api/dev/wounded', infantry(30));
    await post('/api/dev/wounded', { unitType: 'artillery', tier: 1, count: 4 });
    const before = await getCity();
    expect(before.troops).toEqual([
      { unitType: 'infantry', tier: 1, count: 0, wounded: 30 },
      { unitType: 'artillery', tier: 1, count: 0, wounded: 4 },
    ]);

    const started = cityStateSchema.parse((await post('/api/city/healing', { items: [infantry(10)] })).json());
    expect(before.resources.food - started.resources.food).toBeCloseTo(150, 6); // 10 × 30 × 50%
    expect(started.healingQueue).toMatchObject({ items: [infantry(10)] });
    expect(started.hospital).toEqual({ capacity: 200, used: 34 });
    const duration = healingDurationMs([infantry(10)], TIME_SCALE);
    expect(duration).toBe(5_400); // 60 s × 30% × 3 (11B-1b) = 54 s → 5.4 s
    expect(Date.parse(started.healingQueue!.endsAt) - clock.getTime()).toBe(duration);
    expect((await post('/api/city/healing', { items: [infantry(1)] })).json()).toEqual({
      error: 'healing_blocked',
      reason: 'queue_busy',
    });

    advance(duration);
    expect(await ctx.app.scheduler.runOnce()).toBe(1);
    const healed = await getCity();
    expect(healed.troops).toEqual([
      { unitType: 'infantry', tier: 1, count: 10, wounded: 20 },
      { unitType: 'artillery', tier: 1, count: 0, wounded: 4 },
    ]);
    expect(healed.hospital.used).toBe(24);
    expect(armyPower(healed.troops)).toBe(300);
  });

  it('cannot heal more than are waiting; cancel returns them and refunds 50%', async () => {
    await setLevels({ field_hospital: 1 });
    await post('/api/dev/wounded', infantry(10));
    expect((await post('/api/city/healing', { items: [infantry(11)] })).json()).toEqual({
      error: 'healing_blocked',
      reason: 'exceeds_wounded',
    });

    const before = await getCity();
    await post('/api/city/healing', { items: [infantry(10)] }); // pays 150 / 100
    const cancelled = cityStateSchema.parse((await post('/api/city/healing/cancel')).json());
    expect(cancelled.healingQueue).toBeNull();
    expect(cancelled.troops).toEqual([{ unitType: 'infantry', tier: 1, count: 0, wounded: 10 }]);
    expect(before.resources.food - cancelled.resources.food).toBeCloseTo(75, 6);
  });
});

describe('dev endpoints', () => {
  it('add resources beyond warehouse capacity', async () => {
    const city = cityStateSchema.parse((await post('/api/dev/resources', { food: 50_000 })).json());
    expect(city.resources.food).toBeCloseTo(52_000, 6);
    expect(city.capacity).toBe(10_000);
    expect((await post('/api/dev/resources', { food: -5 })).statusCode).toBe(400);
  });

  it('do not exist outside development', async () => {
    const production = await buildApp({ prisma: ctx.prisma, timeScale: 1, jwtSecret: TEST_JWT_SECRET });
    try {
      for (const url of ['/api/dev/resources', '/api/dev/wounded']) {
        const response = await production.inject({ method: 'POST', url, headers: { cookie }, payload: {} });
        expect(response.statusCode).toBe(404);
      }
    } finally {
      await production.close();
    }
  });
});
