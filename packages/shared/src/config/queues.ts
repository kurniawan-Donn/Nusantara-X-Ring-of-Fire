/**
 * Build queues, speedups and free finish (Phase 11B-2, GDD §5 "Antrean bangun").
 * All durations are GAME time; the server converts them to real time with scaleDuration.
 */
export const QUEUES = {
  /** Build queue slots a city can ever have. */
  maxBuildSlots: 2,
  /** The second build slot opens for good when the HQ reaches this level. */
  secondBuildQueueHqLevel: 4,
  /**
   * A build with at most this much GAME time left can be finished for free (build queue only).
   * Candidate for a research bonus in v1.3.
   */
  freeFinishSeconds: 5 * 60,
  /** The speedup picker warns when the waste is above this share of the items used… */
  wasteWarnShare: 0.25,
  /** …and above this many game seconds. */
  wasteWarnSeconds: 5 * 60,
  /** Test bots: auto speedup (no_waste) on an HQ upgrade only when more than this is left. */
  botAutoSpeedupMinSeconds: 60 * 60,
} as const;

/** Queues an item can speed up. */
export const QUEUE_KINDS = ['build', 'train', 'heal'] as const;
export type QueueKind = (typeof QUEUE_KINDS)[number];

/** Tie-break order of queues that finish at the same instant (then slot, then id). */
export const QUEUE_ORDER: Record<QueueKind, number> = { build: 0, train: 1, heal: 2 };
