import {
  buildQueueInput,
  checkTrade,
  levelOf,
  marketFee,
  maxAmountFor,
  MARKET,
  tradeAdvice,
  type CityState,
  type ResourceAmounts,
  type ResourceKey,
  type TradeCheck,
  type TradeAdvice,
  type TradeSuggestion,
} from '@nusantarax/shared';

/** Ember Market in the client (Phase 11D), pure: the same shared rules the server decides with. */

export interface MarketPrefill {
  from: ResourceKey;
  to: ResourceKey;
  amount: number;
}

/** The trade suggestion for this city now (queue card, "Isi untuk kebutuhan berikutnya", bots). */
export const cityTradeSuggestion = (city: CityState, amounts: ResourceAmounts): TradeSuggestion | null => cityTradeAdvice(city, amounts).trade;

/** The same, with the reason when there is none (v1.1.1: a disabled button says why). */
export function cityTradeAdvice(city: CityState, amounts: ResourceAmounts): TradeAdvice {
  return tradeAdvice({
    buildings: city.buildings,
    busyBuildingIds: city.queues.map((q) => q.buildingId),
    amounts,
    perHour: city.productionPerHour,
    survivors: { ...city.survivors, reserveIdle: city.survivors.auto.reserveIdle },
    capacity: city.capacity,
    market: { level: city.market.level, usedValue: city.market.usedValue },
    hqBusy: city.queues.some((q) => q.buildingKey === 'hq'),
    freeSlots: buildQueueInput(city).freeSlots,
  });
}

/** What a trade would give now, and why it is refused (the panel's live preview). */
export function previewTrade(city: CityState, amounts: ResourceAmounts, from: ResourceKey, to: ResourceKey, amount: number): TradeCheck {
  return checkTrade({ level: levelOf(city.buildings, 'ember_market'), amounts, capacity: city.capacity, usedValue: city.market.usedValue, from, to, amount });
}

/** Rate shown in the panel: units of `to` per unit of `from` after the fee. */
export function shownRate(from: ResourceKey, to: ResourceKey, level: number): number {
  return (MARKET.values[from] / MARKET.values[to]) * (1 - marketFee(level));
}

/** Largest amount of `from` that fits today's quota and the Warehouse, and the stock. */
export function maxTradable(city: CityState, amounts: ResourceAmounts, from: ResourceKey, to: ResourceKey): number {
  const level = levelOf(city.buildings, 'ember_market');
  if (level <= 0 || from === to) return 0;
  const quotaLeft = Math.max(0, city.market.quotaValue - city.market.usedValue);
  const room = Math.max(0, city.capacity - Math.floor(amounts[to]));
  const byQuota = maxAmountFor(from, to, quotaLeft / MARKET.values[to], level);
  const byRoom = maxAmountFor(from, to, room, level);
  return Math.max(0, Math.min(Math.floor(amounts[from]), byQuota, byRoom));
}

export const NO_MAX_REASONS = ['same_resource', 'nothing_to_sell', 'quota', 'warehouse'] as const;
/** Why nothing at all can be traded between two resources now (null = something can). */
export function noMaxReason(city: CityState, amounts: ResourceAmounts, from: ResourceKey, to: ResourceKey): (typeof NO_MAX_REASONS)[number] | null {
  if (maxTradable(city, amounts, from, to) > 0) return null;
  if (from === to) return 'same_resource';
  if (Math.floor(amounts[from]) < 1) return 'nothing_to_sell';
  return city.capacity - Math.floor(amounts[to]) < 1 ? 'warehouse' : 'quota';
}

/** Real ms until today's quota resets (decision K3: countdowns are real time). */
export const msUntilQuotaReset = (city: CityState, serverNow: number) => Math.max(0, Date.parse(city.market.resetsAt) - serverNow);
