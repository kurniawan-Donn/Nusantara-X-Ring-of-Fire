import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cancelRefund, cityStateSchema, PRODUCTION_TABLES, QUEUES, type CityState, type CompletedItem } from '@nusantarax/shared';
import { levelIn, plotOf, setBuilding } from '../test/buildings';
import { createTestContext, registerPlayer, type TestContext } from '../test/context';

/**
 * Phase 11B-2: two build slots, speedups and free finish (TIME_SCALE 10: 1 game hour = 6 real min,
 * 5 game min = 30 real s). The starter pack gives speed_any_5m ×5, speed_any_15m ×3, speed_any_1h ×2,
 * speed_build_15m ×3, speed_train_15m ×2, speed_heal_15m ×2.
 */

const T0 = new Date('2026-11-17T10:00:00.000Z');
const TIME_SCALE = 10;
const MIN = 60_000;
const RICH = { food: 5e6, obsidian: 5e6, sulfur: 5e6, geothermal: 5e6 };

let ctx: TestContext;
let cookie: string;
let clock: Date;
let cityId: string;
let playerId: string;
let events: { city: CityState; completed: CompletedItem[] }[];

const advance = (ms: number) => {
  clock = new Date(clock.getTime() + ms);
};
const at = (ms: number) => new Date(clock.getTime() + ms);

async function setup(options: { hq?: number; unlocked?: boolean; resources?: Partial<typeof RICH> } = {}) {
  ({ cookie } = await registerPlayer(ctx.app));
  expect((await ctx.app.inject({ method: 'POST', url: '/api/me/faction', headers: { cookie }, payload: { faction: 'krakatau_league' } })).statusCode).toBe(201);
  // Production checks without survivor workers ("Atur ulang otomatis" is on for new cities since 11C-2).
  await ctx.prisma.city.updateMany({ data: { autoReassign: false } });
  const city = await ctx.prisma.city.findFirstOrThrow();
  cityId = city.id;
  playerId = city.playerId;
  if (options.hq) await setBuilding(ctx.prisma, cityId, 'hq', options.hq);
  if (options.unlocked !== undefined) await ctx.prisma.city.update({ where: { id: cityId }, data: { secondQueueUnlocked: options.unlocked } });
  await ctx.prisma.resources.updateMany({ data: { ...RICH, ...options.resources, lastUpdatedAt: clock } });
  events = [];
  ctx.app.notifyPlayer = (_id, event) => events.push(event as { city: CityState; completed: CompletedItem[] });
}

const post = (url: string, payload?: object) => ctx.app.inject({ method: 'POST', url, headers: { cookie }, ...(payload ? { payload } : {}) });
async function getCity(): Promise<CityState> {
  return cityStateSchema.parse((await ctx.app.inject({ method: 'GET', url: '/api/city', headers: { cookie } })).json());
}
async function idOf(plotId: string) {
  return (await ctx.prisma.building.findFirstOrThrow({ where: { cityId, plotId } })).id;
}
const upgrade = async (plotId: string) => post(`/api/city/buildings/${await idOf(plotId)}/upgrade`);
const build = (plotId: string) => post(`/api/city/plots/${plotId}/build`);
const count = async (itemId: string) => (await ctx.prisma.inventoryItem.findFirst({ where: { playerId, itemId } }))?.quantity ?? 0;
const setEnds = (slot: number, endsAt: Date) => ctx.prisma.buildingUpgrade.updateMany({ where: { cityId, slot }, data: { endsAt } });
let keyN = 0;
const key = () => `test-key-${++keyN}-${Date.now()}`;

beforeEach(async () => {
  clock = T0;
  ctx = await createTestContext({ timeScale: TIME_SCALE, now: () => clock });
});
afterEach(async () => {
  await ctx.close();
});

describe('second build slot', () => {
  it('opens for good when an HQ upgrade reaches level 4, and stays open if the HQ is lowered', async () => {
    await setup({ hq: 3 });
    expect((await getCity()).secondQueueUnlocked).toBe(false);
    expect((await upgrade('hq')).statusCode).toBe(200);
    // Locked: one slot only.
    expect((await build('spear_barracks')).json()).toEqual({ error: 'upgrade_blocked', reason: 'no_free_slot' });
    await setEnds(1, clock);
    const city = await getCity();
    expect(levelIn(city.buildings, 'hq')).toBe(4);
    expect(city.secondQueueUnlocked).toBe(true);
    await setBuilding(ctx.prisma, cityId, 'hq', 2);
    expect((await getCity()).secondQueueUnlocked).toBe(true);
  });

  it('runs two builds at once, never the same instance, capped at the CURRENT HQ level', async () => {
    await setup({ hq: 4, unlocked: true });
    await setBuilding(ctx.prisma, cityId, 'ash_farm', 4);
    expect((await upgrade('hq')).statusCode).toBe(200);
    // Same instance in the other slot: refused by the rule…
    expect((await upgrade('hq')).json()).toEqual({ error: 'upgrade_blocked', reason: 'same_building' });
    // …and HQ 4 → 5 does not count yet: the farm stays at 4.
    expect((await upgrade(plotOf('ash_farm'))).json()).toEqual({ error: 'upgrade_blocked', reason: 'exceeds_hq' });
    const second = cityStateSchema.parse((await upgrade(plotOf('obsidian_mine'))).json());
    expect(second.queues.map((q) => [q.slot, q.buildingKey])).toEqual([
      [1, 'hq'],
      [2, 'obsidian_mine'],
    ]);
    expect((await build('spear_barracks')).json()).toEqual({ error: 'upgrade_blocked', reason: 'no_free_slot' });
    // …and by the database (unique buildingId).
    const hq = await idOf('hq');
    await expect(
      ctx.prisma.buildingUpgrade.create({ data: { cityId, slot: 3, buildingId: hq, toLevel: 6, startsAt: clock, endsAt: clock, paidFood: 0, paidObsidian: 0, paidSulfur: 0, paidGeothermal: 0 } }),
    ).rejects.toThrow();
  });

  it('checks cost and Warehouse per slot when it starts', async () => {
    await setup({ hq: 9, unlocked: true, resources: { food: 100, obsidian: 100, sulfur: 100, geothermal: 100 } });
    await setBuilding(ctx.prisma, cityId, 'obsidian_mine', 2);
    // Something cheap in slot 1 is not the point: the HQ 10 cost does not fit Warehouse 1.
    expect((await upgrade('hq')).json()).toMatchObject({ error: 'upgrade_blocked', reason: 'warehouse_too_small' });
  });

  it('cancels per slot: the other slot keeps running', async () => {
    await setup({ hq: 4, unlocked: true });
    await upgrade('hq');
    await upgrade(plotOf('obsidian_mine'));
    const after = cityStateSchema.parse((await post('/api/city/queue/1/cancel')).json());
    expect(after.queues.map((q) => q.slot)).toEqual([2]);
    // A new build takes the lowest free slot again.
    const again = cityStateSchema.parse((await upgrade('hq')).json());
    expect(again.queues.map((q) => [q.slot, q.buildingKey])).toEqual([
      [1, 'hq'],
      [2, 'obsidian_mine'],
    ]);
  });

  it('two slots finishing at the same instant complete in slot order', async () => {
    await setup({ hq: 4, unlocked: true });
    await upgrade(plotOf('obsidian_mine'));
    await upgrade(plotOf('ash_farm'));
    await setEnds(1, at(MIN));
    await setEnds(2, at(MIN));
    advance(MIN);
    await ctx.app.scheduler.runOnce();
    const completed = events.flatMap((e) => e.completed).filter((c) => c.kind === 'building');
    expect(completed.map((c) => c.kind === 'building' && [c.slot, c.buildingKey])).toEqual([
      [1, 'obsidian_mine'],
      [2, 'ash_farm'],
    ]);
  });

  it('a long catch-up over several completions in both slots settles production per segment', async () => {
    await setup({ hq: 4, unlocked: true });
    // Slot 1: farm #1 1 → 2 (ends at +1 h game), slot 2: farm #2 0 → 1 (ends at +2 h game).
    await upgrade(plotOf('ash_farm'));
    await build(plotOf('ash_farm', 2));
    // Below capacity so production never stops.
    await ctx.prisma.resources.updateMany({ data: { food: 1_000, lastUpdatedAt: clock } });
    const start = await ctx.prisma.resources.findFirstOrThrow();
    const realHour = 3_600_000 / TIME_SCALE;
    await setEnds(1, at(realHour));
    await setEnds(2, at(2 * realHour));
    advance(3 * realHour);
    const city = await getCity();
    expect(levelIn(city.buildings, 'ash_farm')).toBe(2);
    expect(levelIn(city.buildings, 'ash_farm', 2)).toBe(1);
    const farm = (level: number) => PRODUCTION_TABLES.ash_farm[level - 1]?.perHour ?? 0;
    // Hour 1: farm #1 lv1; hour 2: lv2; hour 3: lv2 + farm #2 lv1.
    expect(city.resources.food).toBeCloseTo(start.food + farm(1) + farm(2) + farm(2) + farm(1), 4);
  });
});

describe('speedups', () => {
  it('converts game time with TIME_SCALE: 1 h of speedup moves endsAt 6 real minutes', async () => {
    await setup({ hq: 4, unlocked: true });
    await upgrade('hq');
    await setEnds(1, at(60 * MIN));
    const response = await post('/api/city/speedup', { queue: { kind: 'build', slot: 1 }, items: [{ itemId: 'speed_any_1h', count: 1 }], idempotencyKey: key() });
    expect(response.statusCode).toBe(200);
    const body = response.json() as { city: CityState; preview: { remainingGameMsAfter: number; wasteGameMs: number } };
    expect(Date.parse(body.city.queues[0]!.endsAt) - clock.getTime()).toBe(54 * MIN);
    expect(body.city.queues[0]!.speedupMs).toBe(3_600_000);
    expect(body.preview).toMatchObject({ remainingGameMsAfter: 540 * MIN, wasteGameMs: 0 });
    expect(await count('speed_any_1h')).toBe(1);
  });

  it('catches up first: a queue that already finished uses no item', async () => {
    await setup({ hq: 4, unlocked: true });
    await upgrade('hq');
    await setEnds(1, at(MIN));
    advance(2 * MIN);
    const response = await post('/api/city/speedup', { queue: { kind: 'build', slot: 1 }, items: [{ itemId: 'speed_any_5m', count: 1 }], idempotencyKey: key() });
    expect(response.json()).toEqual({ error: 'speedup_blocked', reason: 'queue_finished' });
    expect(await count('speed_any_5m')).toBe(5);
    expect(levelIn((await getCity()).buildings, 'hq')).toBe(5);
  });

  it('pushes completions in time order: catch-up first, then the sped-up queue (marked via speedup)', async () => {
    await setup({ hq: 4, unlocked: true });
    await setBuilding(ctx.prisma, cityId, 'barracks', 1);
    await upgrade('hq');
    await upgrade(plotOf('obsidian_mine'));
    expect((await post('/api/city/training', { unitType: 'infantry', tier: 1, count: 1 })).statusCode).toBe(200);
    await ctx.prisma.trainingQueue.updateMany({ data: { endsAt: at(MIN) } });
    await setEnds(2, at(2 * MIN));
    await setEnds(1, at(20 * MIN));
    advance(3 * MIN);
    // Slot 1 has 17 real min = 170 game min left: 2 × 1 h + 3 × 15 m + 5 m, one request.
    events = [];
    const used = await post('/api/city/speedup', {
      queue: { kind: 'build', slot: 1 },
      items: [
        { itemId: 'speed_any_1h', count: 2 },
        { itemId: 'speed_any_15m', count: 3 },
        { itemId: 'speed_any_5m', count: 1 },
      ],
      idempotencyKey: key(),
    });
    expect(used.statusCode).toBe(200);
    expect(events).toHaveLength(1);
    const completed = events.flatMap((e) => e.completed);
    expect(completed.map((c) => [c.kind, c.kind === 'building' ? c.slot : null, 'via' in c ? (c.via ?? null) : null])).toEqual([
      ['training', null, null],
      ['building', 2, null],
      ['building', 1, 'speedup'],
    ]);
  });

  it('refuses items of another queue and items the player does not own', async () => {
    await setup({ hq: 4, unlocked: true });
    await upgrade('hq');
    await setEnds(1, at(60 * MIN));
    const wrong = await post('/api/city/speedup', { queue: { kind: 'build', slot: 1 }, items: [{ itemId: 'speed_train_15m', count: 1 }], idempotencyKey: key() });
    expect(wrong.json()).toEqual({ error: 'speedup_blocked', reason: 'wrong_target' });
    const none = await post('/api/city/speedup', { queue: { kind: 'build', slot: 1 }, items: [{ itemId: 'speed_any_8h', count: 1 }], idempotencyKey: key() });
    expect(none.json()).toEqual({ error: 'speedup_blocked', reason: 'not_owned' });
    const notSpeedup = await post('/api/city/speedup', { queue: { kind: 'build', slot: 1 }, items: [{ itemId: 'res_food_s', count: 1 }], idempotencyKey: key() });
    expect(notSpeedup.json()).toEqual({ error: 'speedup_blocked', reason: 'not_speedup' });
  });

  it('cancel after a speedup refunds the resource share only; items do not come back', async () => {
    await setup({ hq: 4, unlocked: true });
    await upgrade('hq');
    const row = await ctx.prisma.buildingUpgrade.findFirstOrThrow();
    await setEnds(1, at(60 * MIN));
    await post('/api/city/speedup', { queue: { kind: 'build', slot: 1 }, items: [{ itemId: 'speed_any_15m', count: 2 }], idempotencyKey: key() });
    const before = await ctx.prisma.resources.findFirstOrThrow();
    const cancelled = cityStateSchema.parse((await post('/api/city/queue/1/cancel')).json());
    const refund = cancelRefund({ food: row.paidFood, obsidian: row.paidObsidian, sulfur: row.paidSulfur, geothermal: row.paidGeothermal });
    expect(cancelled.resources.food).toBeCloseTo(before.food + refund.food, 4);
    expect(await count('speed_any_15m')).toBe(1);
  });

  it('is idempotent: the same key twice uses the items once and replays the result', async () => {
    await setup({ hq: 4, unlocked: true });
    await upgrade('hq');
    await setEnds(1, at(60 * MIN));
    const k = key();
    const payload = { queue: { kind: 'build', slot: 1 }, items: [{ itemId: 'speed_any_5m', count: 2 }], idempotencyKey: k };
    const first = (await post('/api/city/speedup', payload)).json() as { preview: unknown; replayed: boolean };
    const second = (await post('/api/city/speedup', payload)).json() as { preview: unknown; replayed: boolean };
    expect(first.replayed).toBe(false);
    expect(second).toMatchObject({ replayed: true, preview: first.preview });
    expect(await count('speed_any_5m')).toBe(3);
    const ends = (await ctx.prisma.buildingUpgrade.findFirstOrThrow()).endsAt.getTime();
    expect(ends - clock.getTime()).toBe(59 * MIN);
  });

  it('auto: finish and no_waste pick from the server stock; a changed plan uses nothing', async () => {
    await setup({ hq: 4, unlocked: true });
    await upgrade('hq');
    await setEnds(1, at(3.2 * MIN)); // 32 game min left
    const finish = (await post('/api/city/speedup/preview', { queue: { kind: 'build', slot: 1 }, mode: 'finish' })).json() as { preview: { items: unknown[]; wasteGameMs: number } };
    // 15 + 15 (build) + 5 (any) = 35 min: 3 min waste, specific items first.
    expect(finish.preview.items).toEqual([
      { itemId: 'speed_build_15m', count: 2 },
      { itemId: 'speed_any_5m', count: 1 },
    ]);
    const noWaste = (await post('/api/city/speedup/preview', { queue: { kind: 'build', slot: 1 }, mode: 'no_waste' })).json() as { preview: { items: unknown[]; wasteGameMs: number } };
    expect(noWaste.preview).toMatchObject({ items: [{ itemId: 'speed_build_15m', count: 2 }], wasteGameMs: 0 });
    const stale = await post('/api/city/speedup/auto', { queue: { kind: 'build', slot: 1 }, mode: 'finish', expect: [{ itemId: 'speed_any_1h', count: 1 }], idempotencyKey: key() });
    expect(stale.json()).toMatchObject({ error: 'speedup_blocked', reason: 'plan_changed', preview: { items: finish.preview.items } });
    expect(await count('speed_build_15m')).toBe(3);
    const used = await post('/api/city/speedup/auto', { queue: { kind: 'build', slot: 1 }, mode: 'no_waste', expect: noWaste.preview.items, idempotencyKey: key() });
    expect(used.statusCode).toBe(200);
    expect(await count('speed_build_15m')).toBe(1);
  });

  it('auto: a pick that is part of the confirmed preview is used at once (time passed, fewer items needed)', async () => {
    await setup({ hq: 4, unlocked: true });
    await upgrade('hq');
    await setEnds(1, at(3.2 * MIN)); // 32 game min left
    const preview = (await post('/api/city/speedup/preview', { queue: { kind: 'build', slot: 1 }, mode: 'finish' })).json() as { preview: { items: { itemId: string; count: number }[] } };
    expect(preview.preview.items).toEqual([
      { itemId: 'speed_build_15m', count: 2 },
      { itemId: 'speed_any_5m', count: 1 },
    ]);
    advance(12_000); // 2 game minutes later: 30 min left, 2 × 15 m is enough
    const used = await post('/api/city/speedup/auto', { queue: { kind: 'build', slot: 1 }, mode: 'finish', expect: preview.preview.items, idempotencyKey: key() });
    expect(used.statusCode).toBe(200);
    expect((used.json() as { preview: { items: unknown[]; finishes: boolean } }).preview).toMatchObject({ items: [{ itemId: 'speed_build_15m', count: 2 }], finishes: true });
    expect(await count('speed_build_15m')).toBe(1);
    expect(await count('speed_any_5m')).toBe(5);
  });

  it('auto: a pick with more items than the confirmed preview is refused and uses nothing', async () => {
    await setup({ hq: 4, unlocked: true });
    await upgrade('hq');
    await setEnds(1, at(1.5 * MIN)); // 15 game min left
    const preview = (await post('/api/city/speedup/preview', { queue: { kind: 'build', slot: 1 }, mode: 'finish' })).json() as { preview: { items: { itemId: string; count: number }[] } };
    expect(preview.preview.items).toEqual([{ itemId: 'speed_build_15m', count: 1 }]);
    await setEnds(1, at(3.2 * MIN)); // the queue now needs more than the preview
    const refused = await post('/api/city/speedup/auto', { queue: { kind: 'build', slot: 1 }, mode: 'finish', expect: preview.preview.items, idempotencyKey: key() });
    expect(refused.json()).toMatchObject({ error: 'speedup_blocked', reason: 'plan_changed', preview: { items: [{ itemId: 'speed_build_15m', count: 2 }, { itemId: 'speed_any_5m', count: 1 }] } });
    expect(await count('speed_build_15m')).toBe(3);
    expect(await count('speed_any_5m')).toBe(5);
  });

  it('speeds up training and healing too, with their own items', async () => {
    await setup({ hq: 4, unlocked: true });
    await setBuilding(ctx.prisma, cityId, 'barracks', 1);
    await post('/api/city/training', { unitType: 'infantry', tier: 1, count: 10 });
    await ctx.prisma.trainingQueue.updateMany({ data: { endsAt: at(10 * MIN) } });
    const r = await post('/api/city/speedup', { queue: { kind: 'train' }, items: [{ itemId: 'speed_train_15m', count: 1 }], idempotencyKey: key() });
    expect(r.statusCode).toBe(200);
    expect((await ctx.prisma.trainingQueue.findFirstOrThrow()).endsAt.getTime() - clock.getTime()).toBe(8.5 * MIN);
    const heal = await post('/api/city/speedup', { queue: { kind: 'heal' }, items: [{ itemId: 'speed_heal_15m', count: 1 }], idempotencyKey: key() });
    expect(heal.json()).toEqual({ error: 'speedup_blocked', reason: 'queue_finished' });
  });
});

describe('free finish', () => {
  it('works at exactly 5 game minutes left (30 real s at TIME_SCALE 10), not one second above', async () => {
    expect(QUEUES.freeFinishSeconds).toBe(300);
    await setup({ hq: 4, unlocked: true });
    await upgrade('hq');
    await setEnds(1, at(31_000));
    const early = await post('/api/city/queue/1/free-finish', { idempotencyKey: key() });
    expect(early.json()).toMatchObject({ error: 'speedup_blocked', reason: 'free_finish_too_early' });
    advance(1_000);
    events = [];
    const ok = await post('/api/city/queue/1/free-finish', { idempotencyKey: key() });
    expect(ok.statusCode).toBe(200);
    const city = (ok.json() as { city: CityState }).city;
    expect(city.queues).toEqual([]);
    expect(levelIn(city.buildings, 'hq')).toBe(5);
    expect(events.flatMap((e) => e.completed)).toEqual([{ kind: 'building', buildingKey: 'hq', plotId: 'hq', level: 5, slot: 1, via: 'free_finish' }]);
  });

  it('only builds, and is idempotent', async () => {
    await setup({ hq: 4, unlocked: true });
    await upgrade('hq');
    await setEnds(1, at(10_000));
    const k = key();
    expect((await post('/api/city/queue/1/free-finish', { idempotencyKey: k })).statusCode).toBe(200);
    const again = await post('/api/city/queue/1/free-finish', { idempotencyKey: k });
    expect(again.json()).toMatchObject({ replayed: true });
    expect((await post('/api/city/queue/2/free-finish', { idempotencyKey: key() })).json()).toEqual({ error: 'speedup_blocked', reason: 'queue_finished' });
  });
});
