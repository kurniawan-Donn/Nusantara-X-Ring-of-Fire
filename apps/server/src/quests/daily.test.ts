import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DAILY, questsResponseSchema, type QuestsResponse } from '@nusantarax/shared';
import { setBuilding } from '../test/buildings';
import { createTestContext, registerPlayer, type TestContext } from '../test/context';

/** Phase 11E-2: daily missions from stored data, milestones, automatic grant after the day. */

const T0 = new Date('2026-12-12T03:00:00.000Z'); // 10.00 WIB
const TIME_SCALE = 10;
const GAME_DAY_REAL_MS = (24 * 3_600_000) / TIME_SCALE;
let ctx: TestContext;
let cookie: string;
let clock: Date;
let cityId: string;
let playerId: string;
let keyN = 0;
const key = () => `daily-key-${++keyN}`;
const advance = (ms: number) => {
  clock = new Date(clock.getTime() + ms);
};
const post = (url: string, payload?: object) => ctx.app.inject({ method: 'POST', url, headers: { cookie }, ...(payload ? { payload } : {}) });
async function quests(): Promise<QuestsResponse> {
  const res = await ctx.app.inject({ method: 'GET', url: '/api/quests', headers: { cookie } });
  expect(res.statusCode).toBe(200);
  return questsResponseSchema.parse(res.json().quests);
}
const claimDaily = (milestone: number, idempotencyKey = key()) => post('/api/quests/claim', { kind: 'daily', id: String(milestone), idempotencyKey });
const upgradeDone = (at: Date) => ctx.prisma.activityLog.create({ data: { playerId, cityId, kind: 'building_completed', key: 'ash_farm', level: 2, count: 1, at } });
const itemCount = async (itemId: string) => (await ctx.prisma.inventoryItem.findMany({ where: { playerId, itemId } })).reduce((s, r) => s + r.quantity, 0);

beforeEach(async () => {
  clock = T0;
  ctx = await createTestContext({ timeScale: TIME_SCALE, now: () => clock, devTools: true });
  ({ cookie } = await registerPlayer(ctx.app));
  expect((await post('/api/me/faction', { faction: 'krakatau_league' })).statusCode).toBe(201);
  const city = await ctx.prisma.city.findFirstOrThrow();
  cityId = city.id;
  playerId = city.playerId;
});
afterEach(async () => {
  ctx.app.questRefresh.stop();
  await ctx.close();
});

describe('daily missions (11E-2)', () => {
  it('the day has 7 missions chosen once: the same list all day, even when the HQ level changes', async () => {
    const first = (await quests()).daily!;
    expect(first.missions).toHaveLength(7);
    expect(first.missions[0]).toMatchObject({ id: 'd_upgrades', style: 'shared', points: 30 });
    expect(first.milestones.map((m) => m.points)).toEqual([...DAILY.milestones]);
    await setBuilding(ctx.prisma, cityId, 'hq', 8);
    advance(60_000);
    const later = (await quests()).daily!;
    expect(later.day).toBe(first.day);
    expect(later.missions.map((m) => [m.id, m.target])).toEqual(first.missions.map((m) => [m.id, m.target]));
  });

  it('counts only stored rows inside the day window; milestones are claimed once, items only', async () => {
    const day = (await quests()).daily!;
    const target = day.missions[0]!.target;
    await upgradeDone(new Date(new Date(day.resetsAt).getTime() - 2 * GAME_DAY_REAL_MS)); // yesterday: never counts
    expect((await quests()).daily!.points).toBe(0);
    expect((await claimDaily(0)).json()).toMatchObject({ error: 'quest_blocked', reason: 'not_done' });
    for (let i = 0; i < target; i++) {
      advance(1000);
      await upgradeDone(clock);
    }
    const q = await quests();
    expect(q.daily!.missions[0]!.done).toBe(true);
    expect(q.daily!.points).toBe(30);
    expect(q.daily!.milestones[0]).toEqual({ points: 20, reached: true, claimed: false });
    expect(q.claimable).toBeGreaterThanOrEqual(1);

    const survivorsBefore = (await ctx.prisma.city.findUniqueOrThrow({ where: { id: cityId } })).survivors;
    const before = await itemCount('speed_any_5m');
    const sameKey = key();
    const res = await claimDaily(0, sameKey);
    expect(res.statusCode).toBe(200);
    expect(res.json().survivors).toBe(0);
    expect(await itemCount('speed_any_5m')).toBe(before + 2);
    expect((await claimDaily(0, sameKey)).json()).toMatchObject({ reason: 'already_claimed' });
    expect((await claimDaily(0)).json()).toMatchObject({ reason: 'already_claimed' });
    expect((await claimDaily(1)).json()).toMatchObject({ reason: 'not_done' });
    expect((await claimDaily(9)).json()).toMatchObject({ reason: 'unknown' });
    expect(await itemCount('speed_any_5m')).toBe(before + 2);
    expect((await ctx.prisma.city.findUniqueOrThrow({ where: { id: cityId } })).survivors).toBe(survivorsBefore);
    expect((await quests()).daily!.milestones[0]!.claimed).toBe(true);
  });

  it('after the reset (00.00 WIB) a reached but unclaimed milestone is granted automatically, exactly once', async () => {
    const day = (await quests()).daily!;
    for (let i = 0; i < day.missions[0]!.target; i++) {
      advance(1000);
      await upgradeDone(clock);
    }
    expect((await quests()).daily!.milestones[0]!.reached).toBe(true);
    const before = await itemCount('speed_any_5m');
    clock = new Date(new Date(day.resetsAt).getTime() + 1000);
    const next = (await quests()).daily!;
    expect(next.day).toBe(day.day + 1);
    expect(next.points).toBe(0);
    expect(await itemCount('speed_any_5m')).toBe(before + 2);
    const op = await ctx.prisma.itemOperation.findUnique({ where: { playerId_idempotencyKey: { playerId, idempotencyKey: `daily:${day.day}:0` } } });
    expect(op?.source).toBe('daily');
    expect(await ctx.prisma.report.count({ where: { playerId, kind: 'item_grant' } })).toBeGreaterThanOrEqual(1);
    // Again: nothing more; yesterday's milestone cannot be claimed by hand any more.
    advance(1000);
    await quests();
    expect(await itemCount('speed_any_5m')).toBe(before + 2);
    expect((await ctx.prisma.dailyState.findUniqueOrThrow({ where: { playerId_gameDay: { playerId, gameDay: day.day } } })).autoGranted).toBe(true);
  });

  it('the next reset is at most one game day away', async () => {
    const day = (await quests()).daily!;
    const reset = new Date(day.resetsAt).getTime();
    expect(reset).toBeGreaterThan(clock.getTime());
    expect(reset - clock.getTime()).toBeLessThanOrEqual(GAME_DAY_REAL_MS);
  });

  it('dev endpoints are not registered without devTools', async () => {
    const plain = await createTestContext({ timeScale: TIME_SCALE });
    expect((await plain.app.inject({ method: 'POST', url: '/api/dev/daily/reset' })).statusCode).toBe(404);
    expect((await plain.app.inject({ method: 'POST', url: '/api/dev/game-day/advance', payload: { days: 1 } })).statusCode).toBe(404);
    plain.app.questRefresh.stop();
    await plain.close();
  });

  it('dev: advancing the game day starts a new day', async () => {
    const day = (await quests()).daily!;
    const res = await post('/api/dev/game-day/advance', { days: 1 });
    expect(res.statusCode).toBe(200);
    expect((await quests()).daily!.day).toBe(day.day + 1);
  });
});

describe('achievements (11E-3)', () => {
  const claimAchv = (ref: string, idempotencyKey = key()) => post('/api/quests/claim', { kind: 'achievement', id: ref, idempotencyKey });
  const campWin = (at: Date, level: number) =>
    ctx.prisma.report.create({
      data: { playerId, kind: 'battle', data: JSON.stringify({ kind: 'battle', role: 'attacker', targetKind: 'camp', campLevel: level, winner: 'attacker' }), createdAt: at },
    });

  it('lifetime counters from stored rows (also rows older than 11E); tiers claimed once, in order, items only', async () => {
    for (let i = 0; i < 5; i++) await campWin(new Date('2025-01-01T00:00:00Z'), i === 4 ? 5 : 2);
    let q = await quests();
    const hunter = q.achievements.find((a) => a.id === 'ash_hunter')!;
    expect(hunter.value).toBe(5);
    expect(hunter.tiers[0]).toEqual({ target: 5, reached: true, claimed: false });
    const high = q.achievements.find((a) => a.id === 'ash_hunter_high')!;
    expect(high.value).toBe(5);
    expect(high.tiers.map((t) => t.reached)).toEqual([true, true, false, false]);
    expect(q.claimable).toBeGreaterThanOrEqual(3);

    expect((await claimAchv('ash_hunter_high:1')).json()).toMatchObject({ error: 'quest_blocked', reason: 'locked' });
    expect((await claimAchv('ash_hunter:1')).json()).toMatchObject({ reason: 'not_done' });
    expect((await claimAchv('nope:0')).json()).toMatchObject({ reason: 'unknown' });
    const survivors = (await ctx.prisma.city.findUniqueOrThrow({ where: { id: cityId } })).survivors;
    const before = await itemCount('stamina_s');
    const same = key();
    const res = await claimAchv('ash_hunter:0', same);
    expect(res.statusCode).toBe(200);
    expect(res.json().survivors).toBe(0);
    expect(await itemCount('stamina_s')).toBe(before + 1);
    expect((await claimAchv('ash_hunter:0', same)).json()).toMatchObject({ reason: 'already_claimed' });
    expect(await itemCount('stamina_s')).toBe(before + 1);
    expect((await ctx.prisma.city.findUniqueOrThrow({ where: { id: cityId } })).survivors).toBe(survivors);
    expect((await claimAchv('ash_hunter_high:0')).statusCode).toBe(200);
    expect((await claimAchv('ash_hunter_high:1')).statusCode).toBe(200);
    q = await quests();
    expect(q.achievements.find((a) => a.id === 'ash_hunter_high')!.tiers.map((t) => t.claimed)).toEqual([true, true, false, false]);
    const op = await ctx.prisma.itemOperation.findUnique({ where: { playerId_idempotencyKey: { playerId, idempotencyKey: 'achv:ash_hunter:0' } } });
    expect(op?.source).toBe('achievement');
  });
});

