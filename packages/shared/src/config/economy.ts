/** Economy constants (GDD §4–§5). Production buildings: see PRODUCTION_TABLES (per instance). Starting values for balancing; change here, never in logic. */
export const ECONOMY = {
  /** Cost of level n = baseCost × costGrowth^(n−1), rounded to the nearest costRounding. */
  costGrowth: 1.6,
  costRounding: 10,
  /** Duration of level n = baseDuration × durationGrowth^(n−1) seconds (before faction bonus & TIME_SCALE). */
  durationGrowth: 1.45,
  /** Every building is level 1–10. */
  maxBuildingLevel: 10,
  warehouse: {
    /** Capacity per resource at level n = baseCapacity × capacityGrowth^(n−1). */
    baseCapacity: 10_000,
    capacityGrowth: 1.5,
    /** Share of capacity that cannot be plundered. */
    protectedShare: 0.2,
  },
  /**
   * Upgrades to level ≥ fromLevel also cost Geothermal = share × Obsidian cost.
   * DESIGN-TODO: rounded to the nearest costRounding like every other cost.
   */
  geothermalRequirement: {
    fromLevel: 5,
    shareOfObsidianCost: 0.1,
  },
  /**
   * Share of the paid cost returned when an upgrade is cancelled.
   * DESIGN-TODO: rounded down; a refund may push a resource above warehouse capacity.
   */
  cancelRefundShare: 0.5,
} as const;

/** A level curve: ×1 up to `keepUpTo`, then rising to ×`atTen` at level 10 (see buildCurveMultiplier). */
export interface BuildCurve {
  keepUpTo: number;
  atTen: number;
  /** 1 = geometric; below 1 the middle levels take a larger share of the rise. */
  shape?: number;
}

/**
 * Phase 11B-1b (P5, decided 2026-11-13): time and resources both matter at high levels. Levels 1–5
 * keep their v1.1 durations and costs; from level 6 both rise (DURATIONS ×4.6 / ×8.6 / ×13.9 / ×20.9
 * / ×30, COSTS ×1.35 / ×1.83 / ×2.47 / ×3.33 / ×4.5 at levels 6–10). Applies to every building:
 * the formula buildings here (HQ, Warehouse, Barracks, Field Hospital) and, through the generated
 * PRODUCTION_TABLES, the production instances, whose build time is also ×`productionDurationFactor`
 * at every level (they were the shortest builds; a second queue needs work beside the HQ).
 * Production per hour is unchanged. Study: docs/STUDI_DURASI_11B-1b.md.
 */
export const BUILD_CURVES = {
  duration: { keepUpTo: 5, atTen: 30, shape: 0.5 } satisfies BuildCurve,
  cost: { keepUpTo: 5, atTen: 4.5 } satisfies BuildCurve,
  productionDurationFactor: 6,
} as const;

/**
 * v1.0 numbers of the production buildings (one building per type), FROZEN (Phase 11A-1).
 * Used only as the reference of the v1.1 tables (tools/balance), by the city migration
 * (production settled up to the migration with these, and "before" production), and by reports.
 * Level n: cost = baseCost × costGrowth^(n−1) rounded to 10 (+ Geothermal rule from level 5),
 * duration = baseDurationSec × durationGrowth^(n−1), production = basePerHour × productionGrowth^(n−1).
 */
export const LEGACY_V1_PRODUCTION = {
  costGrowth: 1.6,
  costRounding: 10,
  durationGrowth: 1.45,
  productionGrowth: 1.3,
  geothermalRequirement: { fromLevel: 5, shareOfObsidianCost: 0.1 },
  buildings: {
    ash_farm: { baseCost: { food: 50, obsidian: 80, sulfur: 0, geothermal: 0 }, baseDurationSec: 20, basePerHour: 600, requiredHqLevel: 1 },
    // Phase 10B-2: 650 (was 500).
    obsidian_mine: { baseCost: { food: 80, obsidian: 50, sulfur: 0, geothermal: 0 }, baseDurationSec: 20, basePerHour: 650, requiredHqLevel: 1 },
    sulfur_refinery: { baseCost: { food: 100, obsidian: 100, sulfur: 0, geothermal: 0 }, baseDurationSec: 30, basePerHour: 250, requiredHqLevel: 2 },
    geothermal_well: { baseCost: { food: 200, obsidian: 200, sulfur: 100, geothermal: 0 }, baseDurationSec: 45, basePerHour: 100, requiredHqLevel: 4 },
  },
} as const;

/** Moving v1.0 cities onto the plot layout (Phase 11A-1, GDD §5). */
export const CITY_MIGRATION = {
  /** Production after migration must stay within [minRatio, maxRatio] × before, per resource. */
  minRatio: 0.99,
  maxRatio: 1.1,
  /** A remaining shortfall is paid once as resources = shortfall per hour × this many game hours. */
  compensationHours: 24,
} as const;
