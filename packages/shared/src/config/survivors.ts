import type { BuildingKey } from './buildings';

/**
 * Survivors and the Survivor Lodge (Phase 11C, GDD §5 "Penyintas"). Every number lives here.
 *
 * Principles: survivors only give BONUSES (buildings run at 100% without workers), eat nothing,
 * are always fewer than the work slots (the player picks priorities), and are never lost.
 * Sources: natural arrival up to `naturalShare` of the Lodge capacity, rescues from Ash Walker
 * camps, finds on gathering marches, quests (11E). All durations are GAME time.
 *
 * Calibration targets (decision 2026-11-17): filling the upper half of the capacity (above the
 * natural limit) takes ±1–2 game days of active play at every Lodge level, for raiders and
 * gatherers alike (raider ÷ gatherer 0.8–1.2); natural arrivals are rare (hours); "lodge full"
 * rejections stay rare for a player who raises the Lodge. Report: BALANCING_REPORT "Fase 11C".
 */
export const SURVIVORS = {
  /** Capacity per Lodge level 1–10. */
  lodgeCapacity: [4, 6, 8, 10, 12, 15, 18, 22, 26, 30] as readonly number[],
  /** Natural arrivals stop at floor(capacity × naturalShare). */
  naturalShare: 0.5,
  /** One natural arrival every this many game seconds while below the natural limit. */
  naturalIntervalSeconds: 3 * 3600,
  /** Work slots per instance by level band (index = level − 1). */
  slotsByLevel: [1, 1, 1, 2, 2, 2, 2, 3, 3, 3] as readonly number[],
  /** Buildings with work slots (v1.3: every separate Barracks gets its own; Wall and Scout Tower are candidates). */
  slotBuildings: ['ash_farm', 'obsidian_mine', 'sulfur_refinery', 'geothermal_well', 'barracks', 'field_hospital'] as readonly BuildingKey[],
  /** +share of the instance's production per worker (calibration band 0.06–0.10; candidate C 2026-11-18). */
  productionBonusPerWorker: 0.09,
  /** −share of training time per Barracks worker, −share of healing time per Hospital worker. */
  trainingTimeReductionPerWorker: 0.05,
  healingTimeReductionPerWorker: 0.05,
  /** Idle survivors are builders: +share build speed each, up to the max (both build queues). */
  idleBuildSpeedPerSurvivor: 0.01,
  idleBuildSpeedMax: 0.1,
  /**
   * Expected survivors rescued per camp victory, by camp level 1–8 (floor + remainder as a chance,
   * decision K3). Rises with the level (per win and per stamina).
   */
  // Phase 11C balance (2026-11-17): sources × 0.75 of the draft (lv6 slightly up) so the upper half
  // of each Lodge level fills in ±1.5–2 active days and "Lodge full" refusals stay at 0% in the simulation.
  rescuePerWin: [0.03, 0.03, 0.05, 0.1, 0.19, 0.3, 0.38, 0.45] as readonly number[],
  /** A gathering march home finds one survivor with chance min(maxChance, delivered load ÷ loadForFull). */
  found: { loadForFull: 55_000, maxChance: 0.3 },
  /** A brand-new city: Lodge level 1 and this many idle survivors. */
  // "Atur ulang otomatis" (11C-2, decision 2026-11-20): ON for brand-new cities, OFF for older cities
  // (migration default) so their manual assignments are never overwritten.
  newCity: { lodgeLevel: 1, survivors: 2, grantKey: 'new_city', autoReassign: true },
  /** Cities from before v1.1-11C get the Lodge at level 1 and this many survivors, once. */
  update: { lodgeLevel: 1, survivors: 4, grantKey: 'update_v1_1_survivors' },
} as const;

export const SURVIVOR_SOURCES = ['natural', 'camp', 'gather', 'quest', 'achievement', 'update', 'dev'] as const;
export type SurvivorSource = (typeof SURVIVOR_SOURCES)[number];

/**
 * Priorities of "Atur otomatis". 'scarcest' (the default, Phase 11C-2) = the resource the next HQ
 * upgrade waits on longest (formulas/scarcity.ts); the balance report "Fase 11C" shows why Balanced
 * is slower: it spreads workers over resources that are not the bottleneck.
 */
export const AUTO_ASSIGN_PRIORITIES = ['scarcest', 'balanced', 'military', 'food', 'obsidian', 'sulfur', 'geothermal'] as const;
export type AutoAssignPriority = (typeof AUTO_ASSIGN_PRIORITIES)[number];
/** A priority planAutoAssign works with ('scarcest' resolved to a resource, or 'balanced'). */
export type ResolvedAutoPriority = Exclude<AutoAssignPriority, 'scarcest'>;
export const DEFAULT_AUTO_PRIORITY: AutoAssignPriority = 'scarcest';

/** Lodge panel: show the "far from the priority" hint when the plan would move at least this many workers. */
export const SURVIVOR_HINT_MIN_MOVES = 2;
