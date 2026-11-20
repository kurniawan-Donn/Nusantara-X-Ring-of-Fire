/**
 * Upgrade recommendations (Phase 11C-UI, plan 1.1, decision K2). Scores of every reason, the
 * affordability adjustments and how many cards are shown. Formula: formulas/recommend.ts.
 */
export const RECOMMEND = {
  scores: {
    /** The Warehouse the next HQ upgrade needs (warehouse_too_small). */
    warehouse_for_hq: 100,
    /** The next HQ level. */
    hq_next: 90,
    /** An open, empty production plot. */
    new_plot: 70,
    /** Lowest instance of the resource the goal waits on longest (+ up to `scarceBonusMax`). */
    scarce_resource: 60,
    /** An upgrade that adds a work slot while survivors are idle beyond the builders kept. */
    worker_slots: 40,
    /** The Lodge once natural arrivals stopped (survivors ≥ natural limit). */
    lodge_room: 35,
    /** A production instance two or more levels behind the HQ. */
    keep_up: 20,
  },
  /** scarce_resource: + scarceBonusMax × min(1, wait ÷ scarceFullWaitHours) (game hours). */
  scarceBonusMax: 15,
  scarceFullWaitHours: 8,
  /** keep_up: instances at least this many levels below the HQ. */
  keepUpBehind: 2,
  /** + when affordable now; − when the shortfall needs more than `slowShortfallHours` of production. */
  affordableBonus: 10,
  slowShortfallPenalty: 20,
  slowShortfallHours: 2,
  /** Cards per empty build slot in the queue list, and suggestions returned at most. */
  cardsPerSlot: 2,
  maxSuggestions: 3,
} as const;

export const RECOMMEND_REASONS = ['warehouse_for_hq', 'hq_next', 'new_plot', 'scarce_resource', 'scarce_for_training', 'worker_slots', 'lodge_room', 'keep_up'] as const;
export type RecommendReason = (typeof RECOMMEND_REASONS)[number];
