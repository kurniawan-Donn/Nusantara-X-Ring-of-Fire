import type { ItemStack } from './items';
import type { QuestGoal } from './quests';

/**
 * Daily missions (Phase 11E-2, plan docs/RENCANA_FASE_11E.txt §3). A game day is `gameDayIndex`
 * (reset 00.00 WIB, same clock as the Market quota). Every day a fixed set of SLOTS is filled
 * deterministically from the pool (player + game day + the HQ level stored at the day's first
 * check), so re-evaluating always gives the same list:
 * - shared slots (building, training, speedups) count for every play style;
 * - raider slots (camps, healing) and gatherer slots (gathering, Market, survivors).
 * Points (adjusted 2026-12-10): shared 30 + 25 + 15, raider 25 + 20, gatherer 25 + 20.
 * A pure raider and a pure gatherer can each reach 115: the 100 milestone still holds after
 * skipping the small 15-point mission. The day offers 160 in all (before: 155, profiles 105).
 *
 * Milestone rewards hold ITEMS ONLY (never survivors: change 2 of the plan approval — a reward
 * granted automatically at reset could not be refused for a full Lodge).
 */

export type DailyStyle = 'shared' | 'raider' | 'gatherer';

/** HQ bands for mission targets (index into each mission's `targets`). */
export const DAILY_HQ_BANDS = [
  [1, 3],
  [4, 5],
  [6, 7],
  [8, 10],
] as const;

export interface DailyMissionDef {
  id: string;
  style: DailyStyle;
  /** Count goal kind; the target comes from `targets[band]`. */
  goal: (target: number) => QuestGoal;
  /** Target per HQ band (DAILY_HQ_BANDS). */
  targets: readonly [number, number, number, number];
  /** Lowest HQ level the mission can appear at. */
  minHq?: number;
}

const m = (id: string, style: DailyStyle, goal: DailyMissionDef['goal'], targets: DailyMissionDef['targets'], minHq?: number): DailyMissionDef => ({
  id,
  style,
  goal,
  targets,
  ...(minHq ? { minHq } : {}),
});

/** The pool. Targets per HQ band; points and milestone rewards checked in the report "Fase 11E-3". */
export const DAILY_MISSIONS: readonly DailyMissionDef[] = [
  // Shared.
  m('d_upgrades', 'shared', (n) => ({ kind: 'upgrades_completed', count: n }), [3, 3, 2, 2]),
  m('d_train', 'shared', (n) => ({ kind: 'units_trained', count: n }), [50, 150, 300, 500]),
  m('d_speedup', 'shared', (n) => ({ kind: 'speedup_minutes', minutes: n }), [15, 30, 60, 90]),
  // Raider.
  m('d_camps', 'raider', (n) => ({ kind: 'camps_defeated', count: n }), [2, 3, 3, 4]),
  m('d_camp_high', 'raider', (n) => ({ kind: 'camps_defeated', count: 1, minLevel: n }), [2, 3, 5, 6]),
  m('d_heal', 'raider', (n) => ({ kind: 'units_healed', count: n }), [20, 50, 100, 200]),
  // Gatherer.
  m('d_gather', 'gatherer', (n) => ({ kind: 'gathered', amount: n }), [5_000, 15_000, 40_000, 80_000]),
  m('d_gather_food', 'gatherer', (n) => ({ kind: 'gathered', amount: n, resource: 'food' }), [3_000, 8_000, 20_000, 40_000]),
  m('d_trade', 'gatherer', (n) => ({ kind: 'market_trades', count: n }), [1, 1, 2, 2], 5),
  m('d_survivors', 'gatherer', (n) => ({ kind: 'survivors_gained', count: n }), [1, 1, 1, 2]),
];

/** Slots of a day: [style, points]. The first shared slot is always `d_upgrades`. */
export const DAILY_SLOTS: readonly { style: DailyStyle; points: number; fixed?: string }[] = [
  { style: 'shared', points: 30, fixed: 'd_upgrades' },
  { style: 'shared', points: 25 },
  { style: 'shared', points: 15 },
  { style: 'raider', points: 25 },
  { style: 'raider', points: 20 },
  { style: 'gatherer', points: 25 },
  { style: 'gatherer', points: 20 },
];

/** Points a pure profile should reach (property-tested): room to skip the smallest mission, not more. */
export const DAILY_PROFILE_POINTS = { min: 115, max: 120 } as const;
/** Upper bound on a day's total points (keeps the day from getting generous). */
export const DAILY_MAX_TOTAL = 160;

export const DAILY = {
  /** Points of the milestones (claimable once reached; unclaimed ones are granted at the reset). */
  milestones: [20, 40, 60, 80, 100] as readonly number[],
  /** Rewards per milestone: items only (no survivors). Candidate B "sedang" (decision 2026-12-12, report "Fase 11E-3"). */
  milestoneRewards: [
    [{ itemId: 'speed_any_5m', count: 2 }],
    [{ itemId: 'speed_build_15m', count: 1 }, { itemId: 'res_food_s', count: 1 }],
    [{ itemId: 'speed_train_15m', count: 1 }, { itemId: 'res_obsidian_s', count: 1 }],
    [{ itemId: 'speed_any_15m', count: 2 }, { itemId: 'stamina_s', count: 1 }],
    [{ itemId: 'speed_any_1h', count: 1 }, { itemId: 'chest_ash', count: 1 }],
  ] as readonly (readonly ItemStack[])[],
} as const;

export const dailyMissionById = (id: string) => DAILY_MISSIONS.find((x) => x.id === id);
