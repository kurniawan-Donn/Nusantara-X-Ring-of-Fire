import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  cityStateSchema,
  GAME_DAY_MS,
  gameDayIndex,
  gameTimeAt,
  marketDailyQuota,
  marketReceive,
  warehouseCapacity,
  type CityState,
} from '@nusantarax/shared';
import { gameClockOf, syncGameClock } from '../market/clock';
import { setBuilding, withoutSurvivorWorkers } from '../test/buildings';
import { createTestContext, registerPlayer, type TestContext } from '../test/context';

/** Phase 11D: Ember Market trades (TIME_SCALE 10: a game day = 2 h 24 m real). */

const T0 = new Date('2026-11-20T10:00:00.000Z');
const TIME_SCALE = 10;

let ctx: TestContext;
let cookie: string;
let clock: Date;
let cityId: string;
let keyN = 0;
const key = () => `market-key-${++keyN}`;
const advance = (ms: number) => {
  clock = new Date(clock.getTime() + ms);
};
const post = (url: string, payload?: object) => ctx.app.inject({ method: 'POST', url, headers: { cookie }, ...(payload ? { payload } : {}) });
async function city(): Promise<CityState> {
  return cityStateSchema.parse((await ctx.app.inject({ method: 'GET', url: '/api/city', headers: { cookie } })).json());
}
const trade = (from: string, to: string, amount: number, idempotencyKey = key()) => post('/api/city/market/trade', { from, to, amount, idempotencyKey });
const setStock = (food: number, obsidian: number, sulfur = 0, geothermal = 0) =>
  ctx.prisma.resources.updateMany({ where: { cityId }, data: { food, obsidian, sulfur, geothermal, lastUpdatedAt: clock } });

beforeEach(async () => {
  clock = T0;
  ctx = await createTestContext({ timeScale: TIME_SCALE, now: () => clock, devTools: true });
  ({ cookie } = await registerPlayer(ctx.app));
  expect((await post('/api/me/faction', { faction: 'krakatau_league' })).statusCode).toBe(201);
  cityId = (await ctx.prisma.city.findFirstOrThrow()).id;
  await withoutSurvivorWorkers(ctx.prisma);
  await setBuilding(ctx.prisma, cityId, 'hq', 5);
  await setBuilding(ctx.prisma, cityId, 'warehouse', 3); // 22,500 per resource
  await setBuilding(ctx.prisma, cityId, 'ember_market', 3);
  await setStock(1_000, 20_000);
});
afterEach(async () => {
  await ctx.close();
});

describe('Ember Market trades (11D)', () => {
  it('moves resources, writes the ledger, and counts the output value against today\'s quota', async () => {
    const res = await trade('obsidian', 'food', 5_000);
    expect(res.statusCode).toBe(200);
    const got = marketReceive('obsidian', 'food', 5_000, 3);
    const c = cityStateSchema.parse(res.json());
    expect(Math.floor(c.resources.obsidian)).toBe(15_000);
    expect(Math.floor(c.resources.food)).toBe(1_000 + got);
    expect(c.market).toMatchObject({ level: 3, quotaValue: marketDailyQuota(3), usedValue: got });
    expect(c.market.recent[0]).toMatchObject({ from: 'obsidian', to: 'food', amount: 5_000, received: got });
    expect(await ctx.prisma.marketTrade.count()).toBe(1);
  });

  it('settles the production before trading (the stock of now, not of the last update)', async () => {
    // Stored 1,000 Obsidian an hour of game time ago; production since then makes 2,000 sellable now.
    await ctx.prisma.resources.updateMany({ where: { cityId }, data: { obsidian: 1_000, lastUpdatedAt: new Date(clock.getTime() - 3_600_000 / TIME_SCALE) } });
    expect((await trade('obsidian', 'food', 1_000)).statusCode).toBe(200);
    expect((await trade('obsidian', 'food', 1_000_000)).json()).toMatchObject({ error: 'market_blocked', reason: 'not_enough' });
  });

  it('the daily quota resets with the game day (TIME_SCALE 10: every 2 h 24 m real)', async () => {
    await setStock(1_000, 22_000, 22_000, 0);
    const quota = marketDailyQuota(3);
    let used = 0;
    let refusedAt = -1;
    // Spend the quota in small trades until the next one is refused.
    for (let i = 0; i < 80 && refusedAt < 0; i++) {
      const r = await trade('sulfur', 'food', 1_000);
      if (r.statusCode !== 200) {
        expect(r.json()).toMatchObject({ error: 'market_blocked', reason: 'quota_exceeded' });
        refusedAt = i;
      } else used += marketReceive('sulfur', 'food', 1_000, 3);
    }
    expect(refusedAt).toBeGreaterThan(0);
    expect(used).toBeLessThanOrEqual(quota);
    const day = (await city()).market.gameDay;
    const realDay = GAME_DAY_MS / TIME_SCALE;
    advance(realDay);
    const after = await city();
    expect(after.market.gameDay).toBe(day + 1);
    expect(after.market.usedValue).toBe(0);
    expect((await trade('sulfur', 'food', 500)).statusCode).toBe(200);
  });

  it('the result must fit the Warehouse: refused before the transaction; stock above capacity may be sold', async () => {
    const cap = warehouseCapacity(3);
    await setStock(cap - 100, 60_000); // Obsidian above capacity (e.g. a pack)
    const refusedTrade = await trade('obsidian', 'food', 5_000);
    expect(refusedTrade.json()).toMatchObject({ error: 'market_blocked', reason: 'warehouse_full' });
    const max = refusedTrade.json().maxAmount as number;
    const before = await city();
    expect(Math.floor(before.resources.obsidian)).toBe(60_000);
    expect(await ctx.prisma.marketTrade.count()).toBe(0);
    expect((await trade('obsidian', 'food', max)).statusCode).toBe(200);
  });

  it('idempotent: the same key twice trades once', async () => {
    const k = key();
    expect((await trade('obsidian', 'food', 1_000, k)).statusCode).toBe(200);
    const second = await trade('obsidian', 'food', 1_000, k);
    expect(second.statusCode).toBe(200);
    expect(Math.floor(cityStateSchema.parse(second.json()).resources.obsidian)).toBe(19_000);
    expect(await ctx.prisma.marketTrade.count()).toBe(1);
  });

  it('refusals: no Market, same resource', async () => {
    expect((await trade('obsidian', 'obsidian', 100)).json()).toMatchObject({ reason: 'same_resource' });
    await setBuilding(ctx.prisma, cityId, 'ember_market', 0);
    expect((await trade('obsidian', 'food', 100)).json()).toMatchObject({ error: 'market_blocked', reason: 'no_market' });
  });
});

describe('game clock (11D)', () => {
  it('health exposes it; a restart with another TIME_SCALE keeps the game time and the day', async () => {
    const health = (await ctx.app.inject({ method: 'GET', url: '/health' })).json();
    expect(health.gameClock).toMatchObject({ timeScale: TIME_SCALE });
    advance(30 * 60_000);
    const before = await gameClockOf(ctx.prisma, clock, TIME_SCALE);
    const gameNow = gameTimeAt(before, clock.getTime());
    const after = await syncGameClock(ctx.prisma, clock, 60);
    expect(gameTimeAt(after, clock.getTime())).toBe(gameNow);
    expect(gameDayIndex(gameTimeAt(after, clock.getTime()))).toBe(gameDayIndex(gameNow));
    expect(gameTimeAt(after, clock.getTime() + 60_000)).toBe(gameNow + 60 * 60_000);
  });
});

describe('dev market tools (11D)', () => {
  it('reset today\'s quota and read the ledger', async () => {
    await trade('obsidian', 'food', 1_000);
    const ledger = (await ctx.app.inject({ method: 'GET', url: '/api/dev/market/ledger', headers: { cookie } })).json();
    expect(ledger.entries).toHaveLength(1);
    expect((await post('/api/dev/market/reset')).statusCode).toBe(200);
    expect((await city()).market.usedValue).toBe(0);
  });

  it('are not registered without devTools (404)', async () => {
    const prod = await createTestContext({ timeScale: TIME_SCALE, now: () => clock });
    for (const [method, url] of [['POST', '/api/dev/market/reset'], ['GET', '/api/dev/market/ledger']] as const) {
      expect((await prod.app.inject({ method, url })).statusCode).toBe(404);
    }
    await prod.close();
  });
});
