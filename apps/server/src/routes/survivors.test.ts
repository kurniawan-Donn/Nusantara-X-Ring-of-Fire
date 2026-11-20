import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  campGarrison,
  cityStateSchema,
  generateWorld,
  idleBuildDurationMultiplier,
  naturalIntervalRealMs,
  PRODUCTION_TABLES,
  reportsResponseSchema,
  SURVIVORS,
  trainingDurationMs,
  trainingTimeMultiplier,
  upgradeDurationMs,
  zoneAt,
  type CityState,
  type CompletedItem,
  type UnitStack,
} from '@nusantarax/shared';
import type { GameEvent } from '../events/gameEvents';
import { setBuilding, plotOf, withoutSurvivorWorkers } from '../test/buildings';
import { createTestContext, registerPlayer, type TestContext } from '../test/context';
import { syncWorld } from '../world/sync';
import { grantSurvivors } from '../survivors/store';
import { syncSurvivors } from '../survivors/sync';

/**
 * Phase 11C: survivors and the Survivor Lodge. TIME_SCALE 10; the rng always returns 0, so every
 * chance (rescue, find, item drops) succeeds. A new city: Lodge lv1, 2 idle survivors.
 */

const world = generateWorld();
const T0 = new Date('2026-11-17T10:00:00.000Z');
const TIME_SCALE = 10;
const HOUR = 3_600_000;
const INTERVAL = naturalIntervalRealMs(TIME_SCALE);

let ctx: TestContext;
let cookie: string;
let clock: Date;
let cityId: string;
let playerId: string;
let pushed: { city: CityState; completed: CompletedItem[] }[];
let events: GameEvent[];

const advance = (ms: number) => {
  clock = new Date(clock.getTime() + ms);
};
const post = (url: string, payload?: object) => ctx.app.inject({ method: 'POST', url, headers: { cookie }, ...(payload ? { payload } : {}) });
async function getCity(): Promise<CityState> {
  return cityStateSchema.parse((await ctx.app.inject({ method: 'GET', url: '/api/city', headers: { cookie } })).json());
}
const idOf = async (plotId: string) => (await ctx.prisma.building.findFirstOrThrow({ where: { cityId, plotId } })).id;
let keyN = 0;
const key = () => `surv-key-${++keyN}-x`;
const inf = (count: number): UnitStack => ({ unitType: 'infantry', tier: 1, count });

beforeEach(async () => {
  clock = T0;
  ctx = await createTestContext({ world, rng: () => 0, timeScale: TIME_SCALE, now: () => clock, devTools: true }, { seededWorld: true });
  await syncWorld({ prisma: ctx.prisma, world, rng: () => 0.5 });
  ({ cookie } = await registerPlayer(ctx.app));
  expect((await post('/api/me/faction', { faction: 'krakatau_league' })).statusCode).toBe(201);
  const city = await ctx.prisma.city.findFirstOrThrow();
  cityId = city.id;
  playerId = city.playerId;
  pushed = [];
  events = [];
  const original = ctx.app.notifyPlayer;
  ctx.app.notifyPlayer = (id, event) => {
    pushed.push(event as { city: CityState; completed: CompletedItem[] });
    original(id, event);
  };
  ctx.app.gameEvents.on((e) => events.push(e));
  await ctx.prisma.resources.updateMany({ data: { food: 9_000, obsidian: 9_000, sulfur: 9_000, geothermal: 9_000, lastUpdatedAt: clock } });
  // Most tests start from idle survivors and set the option themselves (new cities plan at creation).
  await withoutSurvivorWorkers(ctx.prisma);
});
afterEach(async () => {
  await ctx.close();
});

describe('new city and natural arrivals', () => {
  it('starts with the Lodge lv1 and 2 idle survivors at the natural limit; ledger starts at 2', async () => {
    const city = await getCity();
    expect(city.survivors).toMatchObject({ total: 2, idle: 2, capacity: 4, naturalCap: 2, nextArrivalAt: null, idleBuildBonus: 0.02 });
    expect(await ctx.prisma.survivorLedger.findMany({ where: { cityId }, select: { delta: true, source: true } })).toEqual([{ delta: 2, source: 'natural' }]);
  });

  it('arrives every interval up to 50% of the capacity, even after a very long catch-up; one ledger row per catch-up', async () => {
    await setBuilding(ctx.prisma, cityId, 'hq', 10);
    await setBuilding(ctx.prisma, cityId, 'survivor_lodge', 10); // capacity 30, natural limit 15
    await ctx.prisma.city.update({ where: { id: cityId }, data: { survivorsNextAt: new Date(clock.getTime() + INTERVAL) } });
    advance(INTERVAL * 3);
    expect((await getCity()).survivors.total).toBe(5);
    advance(INTERVAL * 1000); // server down for weeks
    const city = await getCity();
    expect(city.survivors).toMatchObject({ total: 15, naturalCap: 15, nextArrivalAt: null });
    const natural = await ctx.prisma.survivorLedger.findMany({ where: { cityId, source: 'natural' }, orderBy: { createdAt: 'asc' } });
    expect(natural.map((r) => r.delta)).toEqual([2, 3, 10]);
  });

  it('a Lodge upgrade finishing mid catch-up raises the limit and schedules arrivals from that moment', async () => {
    await setBuilding(ctx.prisma, cityId, 'hq', 3);
    expect((await post(`/api/city/buildings/${await idOf('survivor_lodge')}/upgrade`)).statusCode).toBe(200);
    const row = await ctx.prisma.buildingUpgrade.findFirstOrThrow();
    // Lodge lv2 (natural limit 3) done at endsAt; the first arrival one interval later.
    advance(row.endsAt.getTime() - clock.getTime() + INTERVAL + 1);
    expect((await getCity()).survivors).toMatchObject({ total: 3, capacity: 6, naturalCap: 3, nextArrivalAt: null });
    expect(events).toContainEqual({ type: 'pondok_upgraded', playerId, level: 2 });
  });
});

describe('workers', () => {
  it('validates slots and survivors; production is settled before the change', async () => {
    const farm = await idOf(plotOf('ash_farm'));
    expect((await post('/api/city/survivors/assign', { buildingId: farm, workers: 2, idempotencyKey: key() })).json()).toEqual({ error: 'survivors_blocked', reason: 'over_slots' });
    expect((await post('/api/city/survivors/assign', { buildingId: await idOf('hq'), workers: 1, idempotencyKey: key() })).json()).toEqual({ error: 'survivors_blocked', reason: 'no_slots' });
    await setBuilding(ctx.prisma, cityId, 'obsidian_mine', 4);
    await setBuilding(ctx.prisma, cityId, 'hq', 4);
    const mine = await idOf(plotOf('obsidian_mine'));
    expect((await post('/api/city/survivors/assign', { buildingId: mine, workers: 2, idempotencyKey: key() })).statusCode).toBe(200);
    expect((await post('/api/city/survivors/assign', { buildingId: farm, workers: 1, idempotencyKey: key() })).json()).toEqual({ error: 'survivors_blocked', reason: 'not_enough_survivors' });

    // Settle: one game hour at the old rate, then one at the new one.
    await ctx.prisma.resources.updateMany({ data: { food: 0, lastUpdatedAt: clock } });
    const farmRate = PRODUCTION_TABLES.ash_farm[0]!.perHour;
    advance(HOUR / TIME_SCALE);
    await ctx.prisma.building.update({ where: { id: mine }, data: { workers: 1 } }); // free one survivor
    const assigned = cityStateSchema.parse((await post('/api/city/survivors/assign', { buildingId: farm, workers: 1, idempotencyKey: key() })).json());
    expect(assigned.resources.food).toBeCloseTo(farmRate, 4);
    advance(HOUR / TIME_SCALE);
    const later = await getCity();
    expect(later.resources.food).toBeCloseTo(farmRate + farmRate * (1 + SURVIVORS.productionBonusPerWorker), 4);
    expect(later.survivors).toMatchObject({ total: 2, idle: 0 });
    expect(events.filter((e) => e.type === 'survivor_assigned')).toHaveLength(2);
  });

  it('auto assign: balanced spreads, a single resource fills it first, reserve keeps builders idle; same request twice = same city', async () => {
    await setBuilding(ctx.prisma, cityId, 'hq', 6);
    await setBuilding(ctx.prisma, cityId, 'survivor_lodge', 6);
    for (const k of ['ash_farm', 'obsidian_mine', 'sulfur_refinery', 'geothermal_well'] as const) await setBuilding(ctx.prisma, cityId, k, 5);
    await ctx.prisma.city.update({ where: { id: cityId }, data: { survivors: 6 } });
    const workers = async () => Object.fromEntries((await getCity()).buildings.filter((b) => b.workers > 0).map((b) => [b.plotId, b.workers]));

    const k1 = key();
    await post('/api/city/survivors/auto', { priority: 'balanced', reserveIdle: 0, idempotencyKey: k1 });
    const balanced = await workers();
    expect(Object.values(balanced).reduce((a, b) => a + b, 0)).toBe(6);
    expect(Object.keys(balanced).some((p) => p.startsWith('ash_farm'))).toBe(true);
    expect(Object.keys(balanced).some((p) => p.startsWith('geothermal_well'))).toBe(true);
    await post('/api/city/survivors/auto', { priority: 'balanced', reserveIdle: 0, idempotencyKey: k1 });
    expect(await workers()).toEqual(balanced);

    await post('/api/city/survivors/auto', { priority: 'geothermal', reserveIdle: 2, idempotencyKey: key() });
    const geo = await workers();
    expect(geo).toMatchObject({ geothermal_well_1: 2 });
    expect(Object.values(geo).reduce((a, b) => a + b, 0)).toBe(4);
    expect((await getCity()).survivors).toMatchObject({ idle: 2, idleBuildBonus: 0.02 });
  });
});

describe('"Atur otomatis" settings and "Atur ulang otomatis" (11C-2)', () => {
  const workersOn = async (prefix: string) => (await getCity()).buildings.filter((b) => b.plotId.startsWith(prefix)).reduce((n, b) => n + b.workers, 0);
  const working = async () => (await getCity()).buildings.reduce((n, b) => n + b.workers, 0);
  beforeEach(async () => {
    await setBuilding(ctx.prisma, cityId, 'hq', 6);
    await setBuilding(ctx.prisma, cityId, 'survivor_lodge', 6);
    await setBuilding(ctx.prisma, cityId, 'warehouse', 6);
    for (const k of ['ash_farm', 'obsidian_mine', 'sulfur_refinery', 'geothermal_well'] as const) await setBuilding(ctx.prisma, cityId, k, 3);
    // Only Food is missing for HQ 7: "scarcest" means Food.
    await ctx.prisma.resources.updateMany({ data: { food: 0, obsidian: 90_000, sulfur: 90_000, geothermal: 90_000, lastUpdatedAt: clock } });
  });

  it('defaults to "scarcest"; the choice is remembered per city; scarcest puts workers on the bottleneck', async () => {
    await ctx.prisma.city.update({ where: { id: cityId }, data: { survivors: 3 } });
    expect((await post('/api/city/survivors/auto', { priority: 'scarcest', reserveIdle: 1, idempotencyKey: key() })).statusCode).toBe(200);
    expect(await workersOn('ash_farm')).toBe(1); // one farm at lv3 = 1 slot, then spread
    expect(await working()).toBe(2);
    expect((await getCity()).survivors.auto).toEqual({ priority: 'scarcest', reserveIdle: 1, reassign: false });
  });

  it('a new city starts with "scarcest" and "Atur ulang otomatis" ON and plans at creation; an older city (migration default) has it OFF', async () => {
    const fresh = await registerPlayer(ctx.app, 'pemain_baru');
    expect((await ctx.app.inject({ method: 'POST', url: '/api/me/faction', headers: { cookie: fresh.cookie }, payload: { faction: 'ember_clan' } })).statusCode).toBe(201);
    const city = cityStateSchema.parse((await ctx.app.inject({ method: 'GET', url: '/api/city', headers: { cookie: fresh.cookie } })).json());
    // The 2 starting survivors work from the first second: no "idle" dot in the HUD.
    expect(city.survivors).toMatchObject({ total: 2, idle: 0, auto: { priority: 'scarcest', reserveIdle: 0, reassign: true } });
    expect(city.buildings.reduce((n, b) => n + b.workers, 0)).toBe(2);
    // The first trigger re-plans as usual.
    await ctx.prisma.city.update({ where: { id: cityId }, data: { autoReassign: true } });
    expect((await post('/api/dev/survivors', { delta: 1 })).statusCode).toBe(200);
    expect(await working()).toBe(3); // 3 survivors, 4 free slots: all at work
    // Rows created without the new-city fields get the column default (cities from before 11C-2).
    await registerPlayer(ctx.app, 'pemain_lama');
    const oldPlayer = await ctx.prisma.player.findFirstOrThrow({ where: { username: 'pemain_lama' } });
    const old = await ctx.prisma.city.create({ data: { playerId: oldPlayer.id, zone: 'lombok_west' }, select: { autoReassign: true, autoAssignPriority: true } });
    expect(old).toEqual({ autoReassign: false, autoAssignPriority: 'scarcest' });
  });

  it('off: arrivals stay idle; on: plans at once, then re-plans at each natural arrival', async () => {
    await ctx.prisma.city.update({ where: { id: cityId }, data: { survivors: 2, survivorsNextAt: new Date(clock.getTime() + INTERVAL) } });
    advance(INTERVAL);
    expect(await working()).toBe(0);
    expect((await getCity()).survivors.total).toBe(3);
    expect((await post('/api/city/survivors/auto-settings', { priority: 'scarcest', reserveIdle: 0, reassign: true, idempotencyKey: key() })).statusCode).toBe(200);
    expect(await working()).toBe(3);
    advance(INTERVAL * 2);
    // 4 work slots (four lv3 instances): the 4th arrival works, the 5th stays idle (builder).
    expect((await getCity()).survivors).toMatchObject({ total: 5, idle: 1, auto: { reassign: true } });
    expect(await working()).toBe(4);
  });

  it('on: survivors granted outside catch-up re-plan; manual changes are allowed and overwritten at the next trigger', async () => {
    await ctx.prisma.city.update({ where: { id: cityId }, data: { survivors: 1 } });
    await post('/api/city/survivors/auto-settings', { priority: 'food', reserveIdle: 0, reassign: true, idempotencyKey: key() });
    expect(await workersOn('ash_farm')).toBe(1);
    const geo = (await getCity()).buildings.find((b) => b.key === 'geothermal_well')!;
    await post('/api/city/survivors/assign', { buildingId: (await getCity()).buildings.find((b) => b.key === 'ash_farm' && b.workers > 0)!.id, workers: 0, idempotencyKey: key() });
    expect((await post('/api/city/survivors/assign', { buildingId: geo.id, workers: 1, idempotencyKey: key() })).statusCode).toBe(200);
    expect(await workersOn('geothermal_well')).toBe(1);
    await post('/api/dev/survivors', { delta: 1 });
    expect(await workersOn('ash_farm')).toBeGreaterThanOrEqual(1);
    expect(await working()).toBe(2);
  });

  it('on: an upgrade of a building with work slots finishing re-plans (the new slot gets a worker)', async () => {
    await ctx.prisma.city.update({ where: { id: cityId }, data: { survivors: 30 } });
    await setBuilding(ctx.prisma, cityId, 'survivor_lodge', 10);
    await post('/api/city/survivors/auto-settings', { priority: 'food', reserveIdle: 0, reassign: true, idempotencyKey: key() });
    const before = await working();
    const farm = (await getCity()).buildings.find((b) => b.key === 'ash_farm' && b.level === 3)!;
    await ctx.prisma.resources.updateMany({ data: { food: 90_000 } });
    expect((await post(`/api/city/buildings/${farm.id}/upgrade`)).statusCode).toBe(200);
    const row = await ctx.prisma.buildingUpgrade.findFirstOrThrow();
    advance(row.endsAt.getTime() - clock.getTime() + 1);
    const city = await getCity();
    expect(city.buildings.find((b) => b.id === farm.id)).toMatchObject({ level: 4, workers: 2 });
    expect(await working()).toBe(before + 1);
  });
});

describe('time bonuses are locked when a queue starts', () => {
  it('build: idle builders at the start; moving workers later does not change endsAt', async () => {
    await setBuilding(ctx.prisma, cityId, 'hq', 4);
    await ctx.prisma.city.update({ where: { id: cityId }, data: { survivors: 4 } });
    await setBuilding(ctx.prisma, cityId, 'survivor_lodge', 2);
    const sent = cityStateSchema.parse((await post(`/api/city/buildings/${await idOf('hq')}/upgrade`)).json());
    const endsAt = sent.queues[0]!.endsAt;
    expect(Date.parse(endsAt) - clock.getTime()).toBe(upgradeDurationMs('hq', 5, null, TIME_SCALE, idleBuildDurationMultiplier(4)));
    await setBuilding(ctx.prisma, cityId, 'obsidian_mine', 4);
    await post('/api/city/survivors/assign', { buildingId: await idOf(plotOf('obsidian_mine')), workers: 2, idempotencyKey: key() });
    expect((await getCity()).queues[0]!.endsAt).toBe(endsAt);
    expect((await ctx.prisma.buildingUpgrade.findFirstOrThrow()).buildSpeedMultiplier).toBeCloseTo(idleBuildDurationMultiplier(4), 10);
  });

  it('training: Barracks workers at the start (−5% each)', async () => {
    await setBuilding(ctx.prisma, cityId, 'hq', 4);
    await setBuilding(ctx.prisma, cityId, 'barracks', 4);
    await post('/api/city/survivors/assign', { buildingId: await idOf('spear_barracks'), workers: 2, idempotencyKey: key() });
    const sent = cityStateSchema.parse((await post('/api/city/training', inf(10))).json());
    expect(Date.parse(sent.trainingQueue!.endsAt) - clock.getTime()).toBe(trainingDurationMs('infantry', 1, 10, TIME_SCALE, trainingTimeMultiplier(2)));
    await post('/api/city/survivors/assign', { buildingId: await idOf('spear_barracks'), workers: 0, idempotencyKey: key() });
    expect((await getCity()).trainingQueue!.endsAt).toBe(sent.trainingQueue!.endsAt);
  });
});

describe('rescues and finds', () => {
  async function campNearMe(level: number) {
    const city = await ctx.prisma.city.findUniqueOrThrow({ where: { id: cityId } });
    const node = (await ctx.prisma.resourceNode.findMany()).sort((a, b) => Math.hypot(a.x - city.x!, a.y - city.y!) - Math.hypot(b.x - city.x!, b.y - city.y!))[0]!;
    await ctx.prisma.resourceNode.delete({ where: { id: node.id } });
    return ctx.prisma.ashCamp.create({ data: { x: node.x, y: node.y, zone: zoneAt(world, node.x, node.y), level, garrison: JSON.stringify(campGarrison(level)) } });
  }
  async function attackCamp(level: number) {
    await ctx.prisma.troops.create({ data: { cityId, unitType: 'infantry', tier: 1, count: 500 } });
    await setBuilding(ctx.prisma, cityId, 'field_hospital', 3);
    const camp = await campNearMe(level);
    const sent = await post('/api/marches', { kind: 'attack', target: { x: camp.x, y: camp.y }, troops: [inf(300)] });
    expect(sent.statusCode).toBe(200);
    const march = cityStateSchema.parse(sent.json()).marches[0]!;
    advance(Date.parse(march.endsAt) - clock.getTime());
    await ctx.app.scheduler.runOnce();
  }
  const lastReport = async (kind: string) =>
    reportsResponseSchema.parse((await ctx.app.inject({ method: 'GET', url: '/api/reports', headers: { cookie } })).json()).reports.find((r) => r.data.kind === kind)!;

  it('a camp victory rescues survivors, shown in the report and pushed', async () => {
    await attackCamp(1);
    expect((await getCity()).survivors.total).toBe(3);
    expect((await lastReport('battle')).data).toMatchObject({ survivors: { count: 1, rejected: 0 } });
    expect(pushed.flatMap((p) => p.completed)).toContainEqual({ kind: 'survivors', source: 'camp', count: 1, rejected: 0 });
    expect(events).toContainEqual({ type: 'survivor_rescued', playerId, count: 1 });
  });

  it('a full Lodge refuses the rescue and the report says so', async () => {
    await ctx.prisma.city.update({ where: { id: cityId }, data: { survivors: 4 } });
    await attackCamp(1);
    expect((await getCity()).survivors.total).toBe(4);
    expect((await lastReport('battle')).data).toMatchObject({ survivors: { count: 0, rejected: 1 } });
  });

  it('a gathering march home finds a survivor from its load', async () => {
    await ctx.prisma.troops.create({ data: { cityId, unitType: 'infantry', tier: 1, count: 300 } });
    const city = await ctx.prisma.city.findUniqueOrThrow({ where: { id: cityId } });
    const node = (await ctx.prisma.resourceNode.findMany({ where: { resource: 'food' } })).sort((a, b) => Math.hypot(a.x - city.x!, a.y - city.y!) - Math.hypot(b.x - city.x!, b.y - city.y!))[0]!;
    const sent = await post('/api/marches', { kind: 'gather', target: { x: node.x, y: node.y }, troops: [inf(50)] });
    expect(sent.statusCode).toBe(200);
    for (let i = 0; i < 6; i++) {
      advance(HOUR);
      await ctx.app.scheduler.runOnce();
    }
    expect((await getCity()).survivors.total).toBe(3);
    expect((await lastReport('gather')).data).toMatchObject({ survivors: { count: 1, rejected: 0 } });
    expect(events).toContainEqual({ type: 'survivor_found', playerId, count: 1 });
  });
});

describe('grants and the update', () => {
  it('grantSurvivors: one entry, idempotent with a key, refuses above capacity', async () => {
    const first = await ctx.prisma.$transaction((tx) => grantSurvivors(tx, cityId, 5, 'quest', clock, { idempotencyKey: 'quest-1' }));
    expect(first).toMatchObject({ granted: 2, rejected: 3, total: 4, replayed: false });
    const again = await ctx.prisma.$transaction((tx) => grantSurvivors(tx, cityId, 5, 'quest', clock, { idempotencyKey: 'quest-1' }));
    expect(again).toMatchObject({ replayed: true, total: 4 });
    expect((await ctx.prisma.city.findUniqueOrThrow({ where: { id: cityId } })).survivors).toBe(4);
  });

  it('syncSurvivors: older cities get the Lodge lv1 and 4 survivors once; new cities are skipped', async () => {
    // An "old" city: no Lodge, no survivors, no ledger.
    await ctx.prisma.survivorLedger.deleteMany({ where: { cityId } });
    await ctx.prisma.building.deleteMany({ where: { cityId, key: 'survivor_lodge' } });
    await ctx.prisma.city.update({ where: { id: cityId }, data: { survivors: 0 } });
    const { cookie: other } = await registerPlayer(ctx.app, 'pemain_baru');
    await ctx.app.inject({ method: 'POST', url: '/api/me/faction', headers: { cookie: other }, payload: { faction: 'ember_clan' } });

    const first = await syncSurvivors({ prisma: ctx.prisma, timeScale: TIME_SCALE, now: () => clock });
    const second = await syncSurvivors({ prisma: ctx.prisma, timeScale: TIME_SCALE, now: () => clock });
    expect(first).toEqual({ granted: 1, skipped: 1 });
    expect(second).toEqual({ granted: 0, skipped: 2 });
    const city = await getCity();
    expect(city.survivors).toMatchObject({ total: 4, capacity: 4 });
    expect(city.buildings.find((b) => b.key === 'survivor_lodge')?.level).toBe(1);
  });
});
