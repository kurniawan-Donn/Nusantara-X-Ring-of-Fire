/** Barracks & field hospital numbers (GDD §5–§7). */
export const MILITARY = {
  /** Max units per training batch = this × Barracks level. */
  trainingBatchPerBarracksLevel: 50,
  /** Wounded capacity = this × Field Hospital level (0 when not built). */
  woundedCapacityPerHospitalLevel: 200,
  /** Healing costs this share of the training cost. DESIGN-TODO: rounded up per stack. */
  healCostShare: 0.5,
  /** Healing takes this share of the BASE training time (before trainingTimeMultiplier). DESIGN-TODO: rounded to whole seconds, min 1 s. */
  healTimeShare: 0.3,
  /**
   * Phase 11B-1b (2026-11-13): training ×4 and healing ×3 against the v1.0 times, so a lost battle
   * costs hours to recover from (fortress rhythm) and speedups for training / healing matter.
   */
  trainingTimeMultiplier: 4,
  healingTimeMultiplier: 3,
} as const;
