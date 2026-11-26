import type { ResourceKey } from './resources';

/**
 * Ember Market / Pasar Bara (Phase 11D, plan docs/RENCANA_FASE_11D.txt). Trades with the NPC only:
 * received = floor(amount × value[from] ÷ value[to] × (1 − fee[level])). Every number lives here.
 *
 * Balance 11D (2026-11-26, candidate "Sedang" with the bottleneck trade rule; BALANCING_REPORT.md
 * "Fase 11D: Pasar Bara"): values (D) = geometric mean of (A) production price and (C), fee 30% → 15%
 * linear, quota 4,000 → 80,000 value geometric, plot open at HQ 5.
 */
export const MARKET = {
  /** HQ level that opens the Market plot (balance 11D). */
  unlockHqLevel: 5,
  /** Value of one unit of each resource (Food = 1), derived from the P5 cost/production curves. */
  values: { food: 1, obsidian: 0.74, sulfur: 1.5, geothermal: 8.3 } as Readonly<Record<ResourceKey, number>>,
  /** Fee per Market level 1–10 (always > 0: no loop of trades can ever win, see formulas/market.ts). */
  feeByLevel: [0.3, 0.283, 0.267, 0.25, 0.233, 0.217, 0.2, 0.183, 0.167, 0.15] as readonly number[],
  /** Daily limit per Market level 1–10, in output VALUE (received × value[to]) per game day. */
  dailyQuotaByLevel: [4_000, 5_580, 7_780, 10_860, 15_150, 21_130, 29_470, 41_110, 57_350, 80_000] as readonly number[],
  /** Trades shown in the Market panel history. */
  recentTrades: 5,
  /** Largest single trade (units sold), a sanity limit for the API. */
  maxTradeAmount: 10_000_000,
} as const;

export const MARKET_BLOCK_REASONS = ['no_market', 'same_resource', 'not_enough', 'quota_exceeded', 'warehouse_full', 'too_small'] as const;
export type MarketBlockReason = (typeof MARKET_BLOCK_REASONS)[number];
