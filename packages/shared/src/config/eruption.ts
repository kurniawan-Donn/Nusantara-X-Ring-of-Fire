import type { ResourceKey } from './resources';
import { WORLD } from './world';

const tambora = WORLD.landmarks.find((l) => l.key === 'tambora');
if (!tambora) throw new Error('eruption config: Tambora landmark missing');

/**
 * Ring of Fire's Wrath event (GDD §12). Every duration is game time and goes through
 * scaleDuration(). Cycle: warning → eruption → Eruption Material; the next eruption starts
 * `intervalMs` after the previous one started.
 */
export const ERUPTION = {
  /** From one eruption start to the next. */
  intervalMs: 60 * 60_000,
  /** Warning stage before each eruption. */
  warningMs: 5 * 60_000,
  /** Eruption stage. */
  eruptionMs: 10 * 60_000,
  /**
   * Eruption Material stays this long after the eruption ends. Phase 10B-2: 30 min (was 20), so a
   * raider from Sumbawa Barat (~17 min away) still finds gatherers and a full load still fits.
   */
  materialMs: 30 * 60_000,
  /** First eruption after the very first server start (no schedule in the database yet). */
  firstDelayMs: 60 * 60_000,
  /** Centre of the affected area: the Tambora caldera peak. */
  center: { x: tambora.x, y: tambora.y },
  /** Euclidean radius in tiles; land tiles only. */
  radius: 12,
  /** Losses are applied once per game minute of the eruption. */
  lossTickMs: 60_000,
  /** Share of a march's combat units lost per tick (they become wounded). Fractions carry over. */
  lossPerTick: 0.02,
  /** Production of cities inside the area during the eruption. */
  productionMultiplier: 0.5,
  /** Eruption Material: special resource points spawned in the area after the eruption. */
  material: {
    count: 6,
    /**
     * Level drives gathering speed (like a lv8 point). Phase 10B-2: kept at 8. The lower base
     * gathering rate (2,500/h) already makes a 3,000 load take ~27 min, longer than a raider's
     * trip (~17 min) and inside the 30-min window; level 4 would take ~47 min (never full).
     * DESIGN-TODO: count and amount are still balancing values.
     */
    level: 8,
    amount: 60_000,
    weights: { obsidian: 50, geothermal: 50 } satisfies Partial<Record<ResourceKey, number>>,
    /** Chebyshev spacing between Material points and from other points/camps. */
    minSpacing: 3,
  },
} as const;
