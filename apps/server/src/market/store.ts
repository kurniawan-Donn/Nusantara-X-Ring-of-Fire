import {
  gameDayIndex,
  gameTimeAt,
  levelOf,
  MARKET,
  marketDailyQuota,
  msUntilReset,
  RESOURCE_KEYS,
  type BuildingInstance,
  type MarketTradeView,
  type MarketView,
  type ResourceKey,
} from '@nusantarax/shared';
import type { Db } from '../city/engine';
import { gameClockOf } from './clock';

/** Ember Market storage (Phase 11D): today's game day, quota used, recent trades. */

const isResource = (v: string): v is ResourceKey => (RESOURCE_KEYS as readonly string[]).includes(v);

export async function currentGameDay(db: Db, now: Date, timeScale: number) {
  const clock = await gameClockOf(db, now, timeScale);
  return { clock, day: gameDayIndex(gameTimeAt(clock, now.getTime())) };
}

/** Output value traded by a city on a game day (what the quota counts). */
export async function usedValueOn(db: Db, cityId: string, day: number): Promise<number> {
  const sum = await db.marketTrade.aggregate({ where: { cityId, gameDay: day }, _sum: { value: true } });
  return sum._sum.value ?? 0;
}

export const tradeView = (row: { fromResource: string; toResource: string; amount: number; received: number; createdAt: Date }): MarketTradeView | null =>
  isResource(row.fromResource) && isResource(row.toResource)
    ? { from: row.fromResource, to: row.toResource, amount: row.amount, received: row.received, at: row.createdAt.toISOString() }
    : null;

/** CityState.market. */
export async function marketView(db: Db, cityId: string, buildings: readonly BuildingInstance[], now: Date, timeScale: number): Promise<MarketView> {
  const { clock, day } = await currentGameDay(db, now, timeScale);
  const level = levelOf(buildings, 'ember_market');
  const rows = await db.marketTrade.findMany({ where: { cityId }, orderBy: { createdAt: 'desc' }, take: MARKET.recentTrades });
  return {
    level,
    quotaValue: marketDailyQuota(level),
    usedValue: await usedValueOn(db, cityId, day),
    gameDay: day,
    resetsAt: new Date(now.getTime() + msUntilReset(clock, now.getTime())).toISOString(),
    recent: rows.map(tradeView).filter((v): v is MarketTradeView => v !== null),
  };
}
