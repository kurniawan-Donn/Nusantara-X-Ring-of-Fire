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
     * Phase 10B-2 (decided): 2,500/h, so one early march (100 T1 at a lv2 point) brings about
     * 1.2× the city's whole production at that stage (was 6,000/h ≈ 2.5×; GDD first said 300/h).
     * See docs/BALANCING_REPORT.md sections a and e.
     */
    baseRatePerHour: 2500,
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
