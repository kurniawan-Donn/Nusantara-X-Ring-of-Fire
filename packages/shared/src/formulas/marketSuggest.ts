import type { ResourceAmounts, ResourceKey } from '../config/resources';
import { RESOURCE_KEYS } from '../config/resources';
import { amountForReceive, checkTrade, MARKET_PARAMS, type MarketParams } from './market';
import { cardAllowed, pickSuggestion, recommendUpgrades, type Recommendation, type RecommendInput } from './recommend';
import { nextHqGoal, scarcestResource } from './scarcity';

/**
 * Trade suggestion (Phase 11D, plan §4), pure. Shared by the queue card, the Market panel ("Isi untuk
 * kebutuhan berikutnya"), the bots and the balance simulation.
 *
 * - Goal: the upgrade the suggestions are waiting for (the first allowed card when nothing can start).
 * - Buys the BOTTLENECK of the goal (balance 11D, rule "penghambat"): the missing resource that
 *   waits longest at the current production (`scarcestResource`, the same rule as Atur otomatis and
 *   the suggestion cards), even when another resource is short too (that one is still waited for).
 * - Never sells what the goal OR the step after it needs (the next card once the goal is bought, or
 *   the next HQ): the player must not trade back and pay the fee twice.
 * - The minimum amount that covers the whole shortfall of the bottleneck (decision K5: no partial
 *   trades; balance 11D was decided with whole trades), from the resource with the largest surplus
 *   value, within today's quota and the Warehouse capacity.
 * - Nothing without a Market, with the quota used up, or without a surplus.
 */

export interface TradeContext extends RecommendInput {
  /** Warehouse capacity per resource. */
  capacity: number;
  /** Market level (0 = not built) and output value already traded today. */
  market: { level: number; usedValue: number };
  /** Is the HQ in a build queue (pickSuggestion's anchor rule). */
  hqBusy?: boolean;
  /** Free build slots (default 1). With none free, the goal is the first allowed card not yet affordable. */
  freeSlots?: number;
}

export interface TradeSuggestion {
  from: ResourceKey;
  to: ResourceKey;
  amount: number;
  received: number;
  /** What the trade is for (card of the suggestions). */
  goal: { plotId: string; key: Recommendation['key']; toLevel: number; action: Recommendation['action'] };
}

/** Why there is no suggestion (v1.1.1: shown under the disabled "Isi untuk kebutuhan berikutnya"). */
export const NO_TRADE_REASONS = ['no_market', 'affordable', 'no_goal', 'no_surplus', 'quota', 'warehouse'] as const;
export type NoTradeReason = (typeof NO_TRADE_REASONS)[number];
/** `resource` = the bottleneck that would have to be bought. */
export type TradeAdvice = { trade: TradeSuggestion } | { trade: null; reason: NoTradeReason; resource?: ResourceKey };

const add = (a: ResourceAmounts, b: ResourceAmounts): ResourceAmounts => Object.fromEntries(RESOURCE_KEYS.map((r) => [r, a[r] + b[r]])) as ResourceAmounts;

/** The goal: the card pickSuggestion waits for, or (nothing to start) the first allowed card. 'affordable' when a card can start now, null without any card. */
function tradeGoal(suggestions: readonly Recommendation[], hqBusy: boolean, perHour: ResourceAmounts, freeSlots: number): Recommendation | 'affordable' | null {
  if (freeSlots <= 0) {
    // Every slot busy: nothing can start now; trade for the next card that the stock cannot pay.
    const waiting = suggestions.findIndex((r, i) => !r.affordable && cardAllowed(suggestions, i, hqBusy));
    if (waiting >= 0) return suggestions[waiting]!;
    return suggestions.length > 0 ? 'affordable' : null;
  }
  const chosen = pickSuggestion(suggestions, hqBusy, perHour);
  if (chosen && !chosen.wait) return 'affordable';
  if (chosen) return suggestions[chosen.index]!;
  const first = suggestions.findIndex((_, i) => cardAllowed(suggestions, i, hqBusy));
  return first >= 0 ? suggestions[first]! : null;
}

/** The step after the goal: the next allowed card once the goal is bought, or the next HQ. */
function stepAfter(ctx: TradeContext, goal: Recommendation): ResourceAmounts {
  const bought = goal.action === 'build'
    ? [...ctx.buildings, { id: `planned:${goal.plotId}`, plotId: goal.plotId, key: goal.key, level: 1, workers: 0 }]
    : ctx.buildings.map((b) => (b.id === goal.buildingId ? { ...b, level: goal.toLevel } : b));
  const left = Object.fromEntries(RESOURCE_KEYS.map((r) => [r, Math.max(0, ctx.amounts[r] - goal.cost[r])])) as ResourceAmounts;
  const after = recommendUpgrades({ ...ctx, buildings: bought, amounts: left, limit: Infinity });
  const hqBusy = ctx.hqBusy ?? false;
  const next = after.find((_, i) => cardAllowed(after, i, hqBusy));
  if (next) return next.cost;
  return nextHqGoal(bought)?.cost ?? { food: 0, obsidian: 0, sulfur: 0, geothermal: 0 };
}

export interface TradeAmountInput {
  from: ResourceKey;
  to: ResourceKey;
  /** Units of `to` still missing. */
  need: number;
  /** Units of `from` that may be sold (stock beyond what must be kept). */
  surplus: number;
  level: number;
  amounts: ResourceAmounts;
  capacity: number;
  usedValue: number;
}

/**
 * Amount to trade for a shortfall (pure; suggestTrade and the balance simulation): the minimum that
 * covers `need` from the surplus, within today's quota and the Warehouse room. Null when it does not fit.
 */
export function tradeAmountFor(i: TradeAmountInput, p: MarketParams = MARKET_PARAMS): { amount: number; received: number } | null {
  const amount = amountForReceive(i.from, i.to, i.need, i.level, p);
  if (!Number.isFinite(amount) || amount > Math.floor(i.surplus)) return null;
  const check = checkTrade({ level: i.level, amounts: i.amounts, capacity: i.capacity, usedValue: i.usedValue, from: i.from, to: i.to, amount }, p);
  return check.ok ? { amount, received: check.received } : null;
}

export const suggestTrade = (ctx: TradeContext, p: MarketParams = MARKET_PARAMS): TradeSuggestion | null => tradeAdvice(ctx, p).trade;

/** The suggestion, or why there is none. */
export function tradeAdvice(ctx: TradeContext, p: MarketParams = MARKET_PARAMS): TradeAdvice {
  if (ctx.market.level <= 0) return { trade: null, reason: 'no_market' };
  const suggestions = recommendUpgrades({ ...ctx, limit: Infinity });
  const goal = tradeGoal(suggestions, ctx.hqBusy ?? false, ctx.perHour, ctx.freeSlots ?? 1);
  if (!goal) return { trade: null, reason: 'no_goal' };
  if (goal === 'affordable' || !goal.missing) return { trade: null, reason: 'affordable' };
  const bottleneck = scarcestResource(goal.cost, ctx.amounts, ctx.perHour);
  if (!bottleneck) return { trade: null, reason: 'affordable' };
  const to = bottleneck.resource;
  const need = goal.missing[to];
  if (need <= 0) return { trade: null, reason: 'affordable' };
  const keep = add(goal.cost, stepAfter(ctx, goal));
  const surplus = RESOURCE_KEYS.filter((r) => r !== to)
    .map((r) => ({ r, units: Math.floor(ctx.amounts[r]) - keep[r] }))
    .filter((s) => s.units > 0)
    .sort((a, b) => b.units * p.values[b.r] - a.units * p.values[a.r]);
  // Without a fit: a surplus that was large enough but refused by quota or Warehouse says more than "no surplus".
  let reason: NoTradeReason = 'no_surplus';
  for (const { r, units } of surplus) {
    const t = tradeAmountFor({ from: r, to, need, surplus: units, level: ctx.market.level, amounts: ctx.amounts, capacity: ctx.capacity, usedValue: ctx.market.usedValue }, p);
    if (t) return { trade: { from: r, to, ...t, goal: { plotId: goal.plotId, key: goal.key, toLevel: goal.toLevel, action: goal.action } } };
    const amount = amountForReceive(r, to, need, ctx.market.level, p);
    if (reason === 'no_surplus' && Number.isFinite(amount) && amount <= units) {
      const check = checkTrade({ level: ctx.market.level, amounts: ctx.amounts, capacity: ctx.capacity, usedValue: ctx.market.usedValue, from: r, to, amount }, p);
      if (!check.ok && check.reason === 'quota_exceeded') reason = 'quota';
      if (!check.ok && check.reason === 'warehouse_full') reason = 'warehouse';
    }
  }
  return { trade: null, reason, resource: to };
}
