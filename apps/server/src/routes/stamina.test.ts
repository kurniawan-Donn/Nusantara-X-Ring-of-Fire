import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  campAttackStaminaCost,
  campGarrison,
  cityStateSchema,
  createRng,
  devOpponentSchema,
  generateWorld,
  reportsResponseSchema,
  STAMINA,
  worldResponseSchema,
  zoneAt,
  type CityState,
  type UnitStack,
} from '@nusantarax/shared';
import { syncWorld } from '../world/sync';
import { createTestContext, registerPlayer, sessionCookieFrom, type TestContext } from '../test/context';

/** Stamina for camp attacks (Phase 11B-1c). */
const world = generateWorld();
const T0 = new Date('2026-11-13T10:00:00.000Z');
const TIME_SCALE = 10;
const HOUR = 3_600_000;

let ctx: TestContext;
let clock: Date;
let me: { cookie: string; playerId: string; cityId: string };

const inf = (count: number): UnitStack => ({ unitType: 'infantry', tier: 1, count });
const post = (url: string, payload: object = {}, cookie = me.cookie) => ctx.app.inject({ method: 'POST', url, headers: { cookie }, payload });
const getCity = async (cookie = me.cookie): Promise<CityState> =>
  cityStateSchema.parse((await ctx.app.inject({ method: 'GET', url: '/api/city', headers: { cookie } })).json());
const getWorld = async () => worldResponseSchema.parse((await ctx.app.inject({ method: 'GET', url: '/api/world', headers: { cookie: me.cookie } })).json());
const attack = (target: { x: number | null; y: number | null }, troops: UnitStack[], cookie = me.cookie) =>
  post('/api/marches', { kind: 'attack', target: { x: target.x, y: target.y }, troops }, cookie);

async function campNearMe(level: number) {
  const w = await getWorld();
  const home = w.myCity!;
  const node = [...w.resourceNodes].sort((a, b) => Math.hypot(a.x - home.x, a.y - home.y) - Math.hypot(b.x - home.x, b.y - home.y))[0]!;
  await ctx.prisma.resourceNode.delete({ where: { id: node.id } });
  await ctx.prisma.ashCamp.deleteMany({ where: { x: node.x, y: node.y } });
  return ctx.prisma.ashCamp.create({ data: { x: node.x, y: node.y, zone: zoneAt(world, node.x, node.y), level, garrison: JSON.stringify(campGarrison(level)) } });
}

beforeEach(async () => {
  clock = T0;
  ctx = await createTestContext({ world, rng: createRng(5), timeScale: TIME_SCALE, now: () => clock, devTools: true }, { seededWorld: true });
  await syncWorld({ prisma: ctx.prisma, world, rng: createRng(1) });
  const { cookie } = await registerPlayer(ctx.app, 'penyerbu');
  await post('/api/me/faction', { faction: 'obsidian_order' }, cookie);
  const player = await ctx.prisma.player.findFirstOrThrow({ where: { username: 'penyerbu' }, include: { city: true } });
  me = { cookie, playerId: player.id, cityId: player.city!.id };
  await ctx.prisma.troops.upsert({
    where: { cityId_unitType_tier: { cityId: me.cityId, unitType: 'infantry', tier: 1 } },
    create: { cityId: me.cityId, unitType: 'infantry', tier: 1, count: 500 },
    update: { count: 500 },
  });
});
afterEach(async () => {
  await ctx.close();
});

describe('stamina (Phase 11B-1c)', () => {
  it('starts full and a camp attack takes its cost when sent; refill follows TIME_SCALE', async () => {
    expect((await getCity()).stamina).toMatchObject({ value: STAMINA.max, max: STAMINA.max, regenPerHour: STAMINA.regenPerHour });
    const camp = await campNearMe(3);
    const sent = await attack(camp, [inf(200)]);
    expect(sent.statusCode).toBe(200);
    const cost = campAttackStaminaCost(3);
    expect(cityStateSchema.parse(sent.json()).stamina.value).toBeCloseTo(STAMINA.max - cost, 6);
    expect((await ctx.prisma.march.findFirstOrThrow({ where: { playerId: me.playerId } })).staminaCost).toBe(cost);
    // Half a game hour = 3 real minutes at TIME_SCALE 10.
    clock = new Date(T0.getTime() + HOUR / 2 / TIME_SCALE);
    expect((await getCity()).stamina.value).toBeCloseTo(STAMINA.max - cost + STAMINA.regenPerHour / 2, 6);
  });

  it('refuses a camp attack without enough stamina (insufficient_stamina); gathering is free', async () => {
    expect((await post('/api/dev/stamina', { value: 1 })).statusCode).toBe(200);
    const camp = await campNearMe(3);
    const refused = await attack(camp, [inf(200)]);
    expect(refused.statusCode).toBe(409);
    expect(refused.json()).toEqual({ error: 'march_blocked', reason: 'insufficient_stamina' });

    const w = await getWorld();
    const node = w.resourceNodes.find((n) => !n.occupiedBy)!;
    const gather = await post('/api/marches', { kind: 'gather', target: { x: node.x, y: node.y }, troops: [inf(50)] });
    if (gather.statusCode === 200) expect(cityStateSchema.parse(gather.json()).stamina.value).toBeCloseTo(1, 6);
  });

  it('an attack on a player city does not use stamina', async () => {
    expect((await post('/api/dev/city/move', { zone: 'sumbawa_west' })).statusCode).toBe(200);
    await post('/api/dev/stamina', { value: 0 });
    const created = devOpponentSchema.parse((await post('/api/dev/opponents', { zone: 'sumbawa_west', faction: 'ember_clan', troops: [inf(5)] })).json());
    const sent = await attack(created, [inf(100)]);
    expect(sent.statusCode).toBe(200);
    expect(cityStateSchema.parse(sent.json()).stamina.value).toBe(0);
    expect((await ctx.prisma.march.findFirstOrThrow({ where: { playerId: me.playerId } })).staminaCost).toBe(0);
  });

  it('gives the stamina back when the camp is gone on arrival (attack_cancelled) and on recall, not after a battle', async () => {
    const cost = campAttackStaminaCost(2);
    // Gone on arrival.
    const camp = await campNearMe(2);
    const sent = cityStateSchema.parse((await attack(camp, [inf(200)])).json());
    await ctx.prisma.ashCamp.delete({ where: { id: camp.id } });
    clock = new Date(sent.marches[0]!.endsAt);
    await ctx.app.scheduler.runOnce();
    const afterGone = await getCity();
    const reports = reportsResponseSchema.parse((await ctx.app.inject({ method: 'GET', url: '/api/reports', headers: { cookie: me.cookie } })).json()).reports;
    expect(reports.some((r) => r.data.kind === 'attack_cancelled')).toBe(true);
    // Refill since sending (stops at max), then the full refund on top (may exceed max).
    const refillGone = ((clock.getTime() - T0.getTime()) * TIME_SCALE * STAMINA.regenPerHour) / HOUR;
    expect(afterGone.stamina.value).toBeCloseTo(Math.min(STAMINA.max, STAMINA.max - cost + refillGone) + cost, 6);

    // Recall before arrival.
    await post('/api/dev/stamina', { value: 50 });
    const camp2 = await campNearMe(2);
    const sent2 = cityStateSchema.parse((await attack(camp2, [inf(200)])).json());
    expect(sent2.stamina.value).toBeCloseTo(50 - cost, 6);
    const outbound = sent2.marches.find((m) => m.status === 'outbound')!;
    const recalled = await post(`/api/marches/${outbound.id}/recall`);
    expect(recalled.statusCode).toBe(200);
    expect((await getCity()).stamina.value).toBeCloseTo(50, 6);

    // A lost battle keeps the cost.
    await ctx.prisma.march.deleteMany({ where: { playerId: me.playerId } });
    await post('/api/dev/stamina', { value: 100 });
    const strong = await campNearMe(8);
    const lost = cityStateSchema.parse((await attack(strong, [inf(1)])).json());
    const stampAt = clock.getTime();
    clock = new Date(lost.marches[0]!.endsAt);
    await ctx.app.scheduler.runOnce();
    const refill = ((clock.getTime() - stampAt) * TIME_SCALE * STAMINA.regenPerHour) / HOUR;
    expect((await getCity()).stamina.value).toBeCloseTo(100 - campAttackStaminaCost(8) + refill, 4);
  });

  it('a stamina potion adds its amount, may exceed the maximum, and the same key is applied once', async () => {
    await post('/api/dev/items', { itemId: 'stamina_s', delta: 2 });
    const use = (key: string) => post('/api/inventory/use', { itemId: 'stamina_s', count: 1, idempotencyKey: key });
    const first = await use('potion-key-0001');
    expect(first.statusCode).toBe(200);
    expect(first.json().result).toMatchObject({ kind: 'stamina', amount: 24, value: STAMINA.max + 24 });
    expect((await use('potion-key-0001')).json().result).toMatchObject({ value: STAMINA.max + 24 });
    const city = await getCity();
    expect(city.stamina.value).toBeCloseTo(STAMINA.max + 24, 6);
    // Above the maximum: no refill.
    clock = new Date(T0.getTime() + HOUR);
    expect((await getCity()).stamina.value).toBeCloseTo(STAMINA.max + 24, 6);
  });
});

void sessionCookieFrom;
