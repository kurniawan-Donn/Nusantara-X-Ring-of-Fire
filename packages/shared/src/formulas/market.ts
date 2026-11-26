import { MARKET, type MarketBlockReason } from '../config/market';
import type { ResourceAmounts, ResourceKey } from '../config/resources';

/**
 * Ember Market trades (Phase 11D), pure. received = floor(amount × value[from] ÷ value[to] × (1 − fee)).
 *
 * No arbitrage: the value ratios of any loop (A→B→A, A→B→C→A, …) multiply to exactly 1, so a loop
 * returns at most amount × Π(1 − fee) < amount (every fee > 0), and flooring at each step only lowers
 * it. Locked by property tests over every pair, loops of three and four resources, and every level.
 */

export type MarketValues = Readonly<Record<ResourceKey, number>>;

/** The numbers a trade uses (the config, or a balance what-if). */
export interface MarketParams {
  values: MarketValues;
  feeByLevel: readonly number[];
  dailyQuotaByLevel: readonly number[];
}
export const MARKET_PARAMS: MarketParams = MARKET;

const at = (table: readonly number[], level: number) => table[Math.min(table.length, Math.max(1, Math.floor(level))) - 1] ?? 0;
export const marketFee = (level: number, p: MarketParams = MARKET_PARAMS) => at(p.feeByLevel, level);
export const marketDailyQuota = (level: number, p: MarketParams = MARKET_PARAMS) => (level <= 0 ? 0 : at(p.dailyQuotaByLevel, level));

/** Units of `to` received for `amount` units of `from` at Market `level`. */
export function marketReceive(from: ResourceKey, to: ResourceKey, amount: number, level: number, p: MarketParams = MARKET_PARAMS): number {
  if (from === to || amount <= 0 || level <= 0) return 0;
  // A tiny epsilon keeps exact ratios (e.g. 100 × 0.78 ÷ 0.78) from flooring one unit short.
  return Math.max(0, Math.floor(amount * (p.values[from] / p.values[to]) * (1 - marketFee(level, p)) + 1e-9));
}

/** Output value of a trade (what the daily quota counts). */
export const tradeValue = (to: ResourceKey, received: number, p: MarketParams = MARKET_PARAMS) => received * p.values[to];

/** Smallest amount of `from` that yields at least `want` units of `to` (Infinity when impossible). */
export function amountForReceive(from: ResourceKey, to: ResourceKey, want: number, level: number, p: MarketParams = MARKET_PARAMS): number {
  if (want <= 0) return 0;
  if (from === to || level <= 0) return Infinity;
  const rate = (p.values[from] / p.values[to]) * (1 - marketFee(level, p));
  let amount = Math.max(1, Math.ceil(want / rate - 1e-9));
  while (marketReceive(from, to, amount, level, p) < want) amount++;
  while (amount > 1 && marketReceive(from, to, amount - 1, level, p) >= want) amount--;
  return amount;
}

/** Largest amount of `from` whose result stays at or below `maxReceived` units of `to` (0 when not even one unit fits). */
export function maxAmountFor(from: ResourceKey, to: ResourceKey, maxReceived: number, level: number, p: MarketParams = MARKET_PARAMS): number {
  if (maxReceived < 1) return 0;
  const next = amountForReceive(from, to, Math.floor(maxReceived) + 1, level, p);
  return Number.isFinite(next) ? next - 1 : 0;
}

export interface TradeInput {
  level: number;
  /** Stock now (may be above capacity, e.g. from packs: that may be sold). */
  amounts: ResourceAmounts;
  capacity: number;
  /** Output value already traded this game day. */
  usedValue: number;
  from: ResourceKey;
  to: ResourceKey;
  amount: number;
}

export type TradeCheck =
  | { ok: true; received: number; value: number; feeValue: number }
  | { ok: false; reason: MarketBlockReason; received?: number; quotaLeft?: number; maxAmount?: number };

/** Whether a trade can happen now; the server decides with it and the client explains with it. */
export function checkTrade(input: TradeInput, p: MarketParams = MARKET_PARAMS): TradeCheck {
  const { level, amounts, capacity, usedValue, from, to } = input;
  const amount = Math.floor(input.amount);
  if (level <= 0) return { ok: false, reason: 'no_market' };
  if (from === to) return { ok: false, reason: 'same_resource' };
  if (amount <= 0 || amount > Math.floor(amounts[from])) return { ok: false, reason: 'not_enough' };
  const received = marketReceive(from, to, amount, level, p);
  if (received <= 0) return { ok: false, reason: 'too_small', received };
  const quotaLeft = Math.max(0, marketDailyQuota(level, p) - usedValue);
  const value = tradeValue(to, received, p);
  if (value > quotaLeft + 1e-9) return { ok: false, reason: 'quota_exceeded', received, quotaLeft, maxAmount: maxAmountFor(from, to, quotaLeft / p.values[to], level, p) };
  // Refused before the transaction (never thrown away): the result must fit the Warehouse.
  const room = Math.max(0, capacity - Math.floor(amounts[to]));
  if (received > room) return { ok: false, reason: 'warehouse_full', received, maxAmount: maxAmountFor(from, to, room, level, p) };
  return { ok: true, received, value, feeValue: amount * p.values[from] - value };
}
