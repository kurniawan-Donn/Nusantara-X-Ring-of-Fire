import type { ResourceKey } from './resources';

/**
 * Ember Market / Pasar Bara (Phase 11D, plan docs/RENCANA_FASE_11D.txt). Trades with the NPC only:
 * received = floor(amount × value[from] ÷ value[to] × (1 − fee[level])). Every number lives here.
 *
 * DESIGN-TODO (11D balance, decision point 2): these are the TEMPORARY numbers of candidate "sedang"
 * (values from method C = geometric mean of production price and scarcity, see the plan §0.3) until the
 * balance report "Fase 11D" is decided.
 */
export const MARKET = {
  /** HQ level that opens the Market plot (candidates 3–5). */
  unlockHqLevel: 4,
  /** Value of one unit of each resource (Food = 1), derived from the P5 cost/production curves. */
  values: { food: 1, obsidian: 0.78, sulfur: 0.71, geothermal: 3.07 } as Readonly<Record<ResourceKey, number>>,
  /** Fee per Market level 1–10 (always > 0: no loop of trades can ever win, see formulas/market.ts). */
  feeByLevel: [0.3, 0.28, 0.27, 0.25, 0.23, 0.22, 0.2, 0.18, 0.17, 0.15] as readonly number[],
  /** Daily limit per Market level 1–10, in output VALUE (received × value[to]) per game day. */
  dailyQuotaByLevel: [4_000, 5_580, 7_790, 10_860, 15_160, 21_150, 29_510, 41_170, 57_440, 80_000] as readonly number[],
  /** Trades shown in the Market panel history. */
  recentTrades: 5,
  /** Largest single trade (units sold), a sanity limit for the API. */
  maxTradeAmount: 10_000_000,
} as const;

export const MARKET_BLOCK_REASONS = ['no_market', 'same_resource', 'not_enough', 'quota_exceeded', 'warehouse_full', 'too_small'] as const;
export type MarketBlockReason = (typeof MARKET_BLOCK_REASONS)[number];
