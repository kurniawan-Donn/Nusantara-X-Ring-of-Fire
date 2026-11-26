import { z } from 'zod';
import { MARKET, MARKET_BLOCK_REASONS } from '../config/market';
import { RESOURCE_KEYS } from '../config/resources';

/** Ember Market (Phase 11D) API types. */

const resource = z.enum(RESOURCE_KEYS, { error: 'validation.market.resource' });

export const marketTradeRequestSchema = z.object({
  from: resource,
  to: resource,
  amount: z.number({ error: 'validation.market.amount' }).int('validation.market.amount').min(1, 'validation.market.amount').max(MARKET.maxTradeAmount, 'validation.market.amount'),
  idempotencyKey: z.string().min(8).max(64).regex(/^[A-Za-z0-9_-]+$/),
});
export type MarketTradeRequest = z.infer<typeof marketTradeRequestSchema>;

export const marketTradeViewSchema = z.object({
  from: z.enum(RESOURCE_KEYS),
  to: z.enum(RESOURCE_KEYS),
  amount: z.number().int(),
  received: z.number().int(),
  /** ISO server time. */
  at: z.string(),
});
export type MarketTradeView = z.infer<typeof marketTradeViewSchema>;

/** CityState.market: the Market of this city and today's quota. */
export const marketViewSchema = z.object({
  /** 0 = not built (or under construction). */
  level: z.number().int(),
  /** Daily quota and what is used today (output value). */
  quotaValue: z.number(),
  usedValue: z.number(),
  /** gameDayIndex now, and the REAL time of the next reset (ISO). */
  gameDay: z.number().int(),
  resetsAt: z.string(),
  recent: z.array(marketTradeViewSchema),
});
export type MarketView = z.infer<typeof marketViewSchema>;

export const marketBlockedSchema = z.object({
  error: z.literal('market_blocked'),
  reason: z.enum(MARKET_BLOCK_REASONS),
  quotaLeft: z.number().optional(),
  maxAmount: z.number().int().optional(),
});

/** GET /health → gameClock (game days for the client; 11E missions). */
export const gameClockSchema = z.object({ realAnchor: z.string(), gameAnchor: z.string(), timeScale: z.number().positive() });
export type GameClockView = z.infer<typeof gameClockSchema>;

export const devMarketLedgerResponseSchema = z.object({
  gameDay: z.number().int(),
  entries: z.array(marketTradeViewSchema.extend({ gameDay: z.number().int(), value: z.number(), feeValue: z.number() })),
});
