/**
 * Upgrade recommendations (Phase 11C-UI, plan 1.1, decision K2). Scores of every reason, the
 * affordability adjustments and how many cards are shown. Formula: formulas/recommend.ts.
 */
export const RECOMMEND = {
  // Phase 11C-UI balance (2026-11-20, report "Saran upgrade"): the order of the diligent player of
  // tools/balance (new production plots, then instances behind the HQ, then the HQ; the Lodge first
  // once natural arrivals stop), so a player who follows the cards is at least as fast. Before:
  // Warehouse 100, HQ 90, new plot 70, Lodge 35, behind 20 — the HQ ran ahead of the production.
  scores: {
    /** The Lodge once natural arrivals stopped (survivors ≥ natural limit, Lodge below HQ − 1). */
    lodge_room: 96,
    /** An open, empty production plot. */
    new_plot: 95,
    /** A production instance two or more levels behind the HQ (lowest level, then scarcest resource first). */
    keep_up: 92,
    /** The Warehouse the next HQ upgrade needs (warehouse_too_small), right before the HQ. */
    warehouse_for_hq: 91,
    /** The next HQ level: the anchor — cards below it wait until the HQ is queued (pickSuggestion). */
    hq_next: 90,
    /** Lowest instance of the resource the goal waits on longest (+ up to `scarceBonusMax`). */
    scarce_resource: 60,
    /** An upgrade that adds a work slot while survivors are idle beyond the builders kept. */
    worker_slots: 40,
    /**
     * Phase 11D: build the Ember Market once its plot opens, keep it within `marketBelowHq` of the HQ,
     * raise it when today's quota is used up. Balance 11D: just below the HQ anchor (90), checked with the
     * follower profile (BALANCING_REPORT "Saran upgrade").
     */
    market_open: 89,
    market_quota: 45,
    market_behind: 92,
  },
  /** scarce_resource: + scarceBonusMax × min(1, wait ÷ scarceFullWaitHours) (game hours). */
  scarceBonusMax: 15,
  scarceFullWaitHours: 8,
  /** keep_up: instances at least this many levels below the HQ. */
  keepUpBehind: 2,
  /** lodge_room: only while the Lodge is at least this many levels below the HQ (the HQ goes first; balance rule C). */
  lodgeBelowHq: 1,
  /** + when affordable now; − when the shortfall needs more than `slowShortfallHours` of production. */
  affordableBonus: 10,
  slowShortfallPenalty: 20,
  slowShortfallHours: 2,
  /**
   * Never penalised for a slow shortfall: the goal itself. Phase 11C-UI fix (balance report
   * "Saran upgrade"): a penalised HQ card fell below the affordable production cards, which then
   * took the build slots the HQ was waiting for.
   */
  slowShortfallExempt: ['hq_next', 'warehouse_for_hq'] as readonly string[],
  /** market_quota: suggested once this share of today's quota is used. */
  marketQuotaUsedShare: 0.9,
  /** market_behind: the Market more than this many levels below the HQ (the diligent player's rule, balance 11D). */
  marketBelowHq: 2,
  /** Cards per empty build slot in the queue list, and suggestions returned at most. */
  cardsPerSlot: 2,
  maxSuggestions: 3,
} as const;

export const RECOMMEND_REASONS = ['warehouse_for_hq', 'hq_next', 'new_plot', 'scarce_resource', 'scarce_for_training', 'worker_slots', 'lodge_room', 'keep_up', 'market_open', 'market_quota', 'market_behind'] as const;
export type RecommendReason = (typeof RECOMMEND_REASONS)[number];
