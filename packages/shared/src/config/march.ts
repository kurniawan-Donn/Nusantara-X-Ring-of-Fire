/** Marches (GDD §8–§9). Numbers are starting values for balancing. */
export const MARCH = {
  /** Base march speed in tiles per game minute (× slowest unit speed × terrain multiplier). */
  baseTilesPerMinute: 4,
  /**
   * Marches a player may have out at once, by HQ level: the last row whose fromHqLevel ≤ the HQ
   * level applies. Every kind counts (gather, scout, attack, garrison).
   */
  maxConcurrentByHqLevel: [
    { fromHqLevel: 1, max: 2 },
    { fromHqLevel: 6, max: 3 },
  ] as readonly { fromHqLevel: number; max: number }[],
  gather: {
    /**
     * Gathering speed per march = baseRatePerHour × rateGrowth^(pointLevel − 1) per game hour.
     * DESIGN-TODO: replaces the GDD's 300/h (too slow next to carry capacities); balancing value.
     */
    baseRatePerHour: 6000,
    rateGrowth: 1.15,
  },
  fogRevealRadius: {
    /** Revealed around every tile a march passes. */
    path: 3,
    /** Revealed at a scout's destination. */
    scoutTarget: 6,
  },
  /** A depleted resource point reappears elsewhere in its zone after this long (game time). */
  nodeRespawnMs: 10 * 60_000,
  /** Scout reports show every number × a random factor in [1 − spread, 1 + spread]. */
  scoutEstimateSpread: 0.1,
} as const;
