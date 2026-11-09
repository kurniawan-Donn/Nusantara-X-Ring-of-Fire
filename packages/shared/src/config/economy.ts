/** Economy constants (GDD §4–§5). Starting values for balancing; change here, never in logic. */
export const ECONOMY = {
  /** Cost of level n = baseCost × costGrowth^(n−1), rounded to the nearest costRounding. */
  costGrowth: 1.6,
  costRounding: 10,
  /** Duration of level n = baseDuration × durationGrowth^(n−1) seconds (before faction bonus & TIME_SCALE). */
  durationGrowth: 1.45,
  /** Production at level n = baseProduction × productionGrowth^(n−1) per hour. */
  productionGrowth: 1.3,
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
