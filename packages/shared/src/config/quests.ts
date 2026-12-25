import type { BuildingKey } from './buildings';
import type { ItemStack } from './items';
import type { ResourceKey } from './resources';

/**
 * Chapter quests (Phase 11E-1, plan docs/RENCANA_FASE_11E.txt). Progress is ALWAYS computed from
 * stored data (city state, reports, ledgers, ActivityLog); events only trigger a re-check.
 *
 * Goals:
 * - STATE goals look at the city as it is now (no start time);
 * - COUNT goals count stored rows from the moment the quest became active (never retroactive).
 *
 * `required` quests gate the chapter: the next chapter opens and the chapter reward can be claimed
 * once every required quest is done. Optional quests (a play style: war zone, alliance, camps only,
 * gathering only) can be done and claimed at any time.
 *
 * Adding a quest: add it here with an i18n key `quests.quest.<id>` (title) and, for a new goal kind,
 * a case in `formulas/progress.ts` (`goalProgress`) plus the stored source in the server
 * (`quests/sources.ts`).
 */

/** Zone tier of a city: the PvP-safe starting zones, or a war zone (not island names: the map changes in v1.2). */
export type ZoneTier = 'start' | 'war';

export type QuestGoal =
  // State goals.
  /** A building at a level: a given plot (`plotId`), or the highest instance of `key`. Level 1 on an empty plot = "build". */
  | { kind: 'building'; key: BuildingKey; level: number; plotId?: string }
  /** At least `count` instances of `key` at `minLevel` or higher. */
  | { kind: 'building_count'; key: BuildingKey; count: number; minLevel: number }
  /** Survivors working in buildings. */
  | { kind: 'workers'; count: number }
  /** Member of an alliance (created or joined). */
  | { kind: 'alliance' }
  /** City in a zone of this tier. */
  | { kind: 'zone_tier'; tier: ZoneTier }
  // Count goals (rows since the quest became active).
  /** Ash Walker camps defeated (attacker won), optionally at `minLevel` or higher. */
  | { kind: 'camps_defeated'; count: number; minLevel?: number }
  /** Units delivered home from gathering (one resource, or all). */
  | { kind: 'gathered'; amount: number; resource?: ResourceKey }
  /** Gathering marches home from an Eruption Material point. */
  | { kind: 'material_gathered'; count: number }
  /** Survivors gained from camps and gathering. */
  | { kind: 'survivors_gained'; count: number }
  /** Market trades. */
  | { kind: 'market_trades'; count: number }
  /** Building upgrades (and builds) completed. */
  | { kind: 'upgrades_completed'; count: number }
  /** Units trained. */
  | { kind: 'units_trained'; count: number }
  /** Units healed. */
  | { kind: 'units_healed'; count: number }
  /** Speedup used, in game minutes. */
  | { kind: 'speedup_minutes'; minutes: number };

export type QuestGoalKind = QuestGoal['kind'];
export const STATE_GOAL_KINDS = ['building', 'building_count', 'workers', 'alliance', 'zone_tier'] as const satisfies readonly QuestGoalKind[];
export const COUNT_GOAL_KINDS = [
  'camps_defeated',
  'gathered',
  'material_gathered',
  'survivors_gained',
  'market_trades',
  'upgrades_completed',
  'units_trained',
  'units_healed',
  'speedup_minutes',
] as const satisfies readonly QuestGoalKind[];
export const QUEST_GOAL_KINDS = [...STATE_GOAL_KINDS, ...COUNT_GOAL_KINDS] as const;

/**
 * Goal kinds every play style reaches (builder, gatherer, raider), also staying in the safe zone and
 * without an alliance: only these may be REQUIRED (rule 2026-12-12, tested). Camps, gathering,
 * Material, healing, Market trades, survivors from camps/gathering, war zone and alliance are optional.
 * Speedups count: every player gets speedup items (starter pack, quest rewards).
 */
export const STYLE_NEUTRAL_GOAL_KINDS = ['building', 'building_count', 'workers', 'upgrades_completed', 'units_trained', 'speedup_minutes'] as const satisfies readonly QuestGoalKind[];

export const isStateGoal = (goal: QuestGoal): boolean => (STATE_GOAL_KINDS as readonly string[]).includes(goal.kind);

/** A reward: items (resources come as resource-pack items, decision K5) and optional survivors. */
export interface QuestReward {
  items: readonly ItemStack[];
  survivors?: number;
}

export interface QuestDef {
  id: string;
  required: boolean;
  /** Shown by the tracker before every other running quest (v1.1.1: the Hospital, before the first camp attack). */
  priority?: true;
  goal: QuestGoal;
  reward: QuestReward;
}

export interface ChapterDef {
  id: string;
  /** HQ range the chapter is written for (display and simulation only). */
  hq: readonly [number, number];
  quests: readonly QuestDef[];
  reward: QuestReward;
}

const q = (id: string, required: boolean, goal: QuestGoal, reward: QuestReward): QuestDef => ({ id, required, goal, reward });
const items = (...stacks: [ItemStack['itemId'], number][]): QuestReward['items'] => stacks.map(([itemId, count]) => ({ itemId, count }));

/**
 * Chapters 1–6 (plan §2, required/optional §2.4; 2026-12-12: camps and gathering in Chapter 2 and
 * survivors from camps/gathering in Chapter 3 made optional — they depend on the play style, and pure
 * builders/gatherers were stuck in Chapter 2 in the 11E-1 bot test). Targets checked with the "quest follower" simulation
 * (tools/balance quests11e.ts: ≤ 2% slower than the suggestion follower to HQ 6/8/10; Warehouse lv3
 * in Chapter 2, not lv4, which pulled the Warehouse ahead of the HQ). Rewards: candidate B "sedang"
 * (decision 2026-12-12, report "Fase 11E-3"): the temporary 11E-1 rewards halved per item.
 */
export const CHAPTERS: readonly ChapterDef[] = [
  {
    id: 'c1',
    hq: [1, 3],
    quests: [
      q('c1_ash_farm_2', true, { kind: 'building', key: 'ash_farm', level: 1, plotId: 'ash_farm_2' }, { items: items(['speed_build_5m', 1], ['res_food_s', 1]) }),
      q('c1_obsidian_mine_2', true, { kind: 'building', key: 'obsidian_mine', level: 1, plotId: 'obsidian_mine_2' }, { items: items(['speed_build_5m', 1], ['res_obsidian_s', 1]) }),
      q('c1_lodge_2', true, { kind: 'building', key: 'survivor_lodge', level: 2 }, { items: items(['speed_any_5m', 1]) }),
      q('c1_workers_2', true, { kind: 'workers', count: 2 }, { items: items(['speed_any_5m', 1]) }),
      q('c1_hq_3', true, { kind: 'building', key: 'hq', level: 3 }, { items: items(['speed_build_5m', 1]) }),
    ],
    reward: { items: items(['speed_any_15m', 1], ['res_food_s', 1], ['res_obsidian_s', 1]) },
  },
  {
    id: 'c2',
    hq: [3, 5],
    quests: [
      // v1.1.1: without beds every wounded unit dies, and no suggestion card offers the Hospital.
      { ...q('c2_hospital', true, { kind: 'building', key: 'field_hospital', level: 1 }, { items: items(['speed_heal_15m', 1]) }), priority: true },
      q('c2_camps_2', false, { kind: 'camps_defeated', count: 2 }, { items: items(['speed_train_15m', 1]) }),
      q('c2_gather_8k', false, { kind: 'gathered', amount: 8000 }, { items: items(['res_food_s', 1]) }),
      // v1.1.1: 100 → 50 (competed with HQ 4 for resources). The id stays: it is stored with progress and claims.
      q('c2_train_100', true, { kind: 'units_trained', count: 50 }, { items: items(['speed_train_15m', 1]) }),
      q('c2_hq_4', true, { kind: 'building', key: 'hq', level: 4 }, { items: items(['speed_build_5m', 1]) }),
      q('c2_warehouse_3', true, { kind: 'building', key: 'warehouse', level: 3 }, { items: items(['speed_build_5m', 1]) }),
    ],
    reward: { items: items(['speed_any_15m', 2], ['res_food_s', 2]) },
  },
  {
    id: 'c3',
    hq: [5, 6],
    quests: [
      q('c3_market', true, { kind: 'building', key: 'ember_market', level: 1 }, { items: items(['speed_build_5m', 1]) }),
      q('c3_trade_1', false, { kind: 'market_trades', count: 1 }, { items: items(['res_obsidian_s', 1]) }),
      // v1.1.1: 4 → 3 (survivors arrive every 3 game hours, so it was a pure wait). The id stays.
      q('c3_workers_4', true, { kind: 'workers', count: 3 }, { items: items(['speed_any_5m', 1]) }),
      q('c3_survivors_2', false, { kind: 'survivors_gained', count: 2 }, { items: items(['speed_any_5m', 1]) }),
      q('c3_lodge_4', true, { kind: 'building', key: 'survivor_lodge', level: 4 }, { items: items(['speed_build_5m', 1]) }),
      q('c3_hq_6', true, { kind: 'building', key: 'hq', level: 6 }, { items: items(['speed_build_15m', 2]) }),
    ],
    reward: { items: items(['speed_any_1h', 1], ['speed_any_15m', 2]), survivors: 1 },
  },
  {
    id: 'c4',
    hq: [6, 7],
    quests: [
      q('c4_war_zone', false, { kind: 'zone_tier', tier: 'war' }, { items: items(['speed_any_15m', 2]) }),
      q('c4_camp_lv5', false, { kind: 'camps_defeated', count: 1, minLevel: 5 }, { items: items(['speed_heal_15m', 2]) }),
      q('c4_gather_30k', false, { kind: 'gathered', amount: 30_000 }, { items: items(['res_food_s', 2]) }),
      // v1.1.1: lv6 → lv3 (lv6 made quest followers 4–6% slower to HQ 8). The id stays: it is stored per player.
      q('c4_hospital_6', true, { kind: 'building', key: 'field_hospital', level: 3 }, { items: items(['speed_build_15m', 2]) }),
      q('c4_hq_7', true, { kind: 'building', key: 'hq', level: 7 }, { items: items(['speed_build_15m', 2]) }),
    ],
    reward: { items: items(['speed_any_1h', 1], ['speed_any_15m', 2], ['stamina_s', 1]) },
  },
  {
    id: 'c5',
    hq: [7, 8],
    quests: [
      q('c5_alliance', false, { kind: 'alliance' }, { items: items(['speed_any_15m', 2]) }),
      q('c5_heal_100', false, { kind: 'units_healed', count: 100 }, { items: items(['speed_heal_15m', 2]) }),
      q('c5_speedup_60', true, { kind: 'speedup_minutes', minutes: 60 }, { items: items(['speed_any_15m', 2]) }),
      q('c5_market_5', true, { kind: 'building', key: 'ember_market', level: 5 }, { items: items(['speed_build_15m', 2]) }),
      q('c5_hq_8', true, { kind: 'building', key: 'hq', level: 8 }, { items: items(['speed_build_15m', 2]) }),
    ],
    reward: { items: items(['speed_any_3h', 1], ['speed_any_1h', 1]), survivors: 1 },
  },
  {
    id: 'c6',
    hq: [8, 10],
    quests: [
      q('c6_camp_lv7', false, { kind: 'camps_defeated', count: 1, minLevel: 7 }, { items: items(['stamina_s', 1]) }),
      q('c6_material', false, { kind: 'material_gathered', count: 1 }, { items: items(['res_geo_s', 2]) }),
      q('c6_ash_farms_8', true, { kind: 'building_count', key: 'ash_farm', count: 3, minLevel: 8 }, { items: items(['speed_build_1h', 1]) }),
      q('c6_lodge_7', true, { kind: 'building', key: 'survivor_lodge', level: 7 }, { items: items(['speed_build_15m', 2]) }),
      q('c6_hq_10', true, { kind: 'building', key: 'hq', level: 10 }, { items: items(['speed_any_1h', 1], ['speed_any_15m', 2]) }),
    ],
    reward: { items: items(['chest_ash', 2], ['speed_any_3h', 1], ['speed_any_1h', 1]) },
  },
];

export const CHAPTER_IDS = CHAPTERS.map((c) => c.id);
export const QUESTS: readonly (QuestDef & { chapterId: string })[] = CHAPTERS.flatMap((c) => c.quests.map((quest) => ({ ...quest, chapterId: c.id })));
export const questById = (id: string) => QUESTS.find((x) => x.id === id);
export const chapterById = (id: string) => CHAPTERS.find((c) => c.id === id);

/** Reasons a quest/chapter/daily/achievement claim is refused (`quest_blocked`). */
export const QUEST_BLOCK_REASONS = ['unknown', 'locked', 'not_done', 'already_claimed', 'migrated_no_reward', 'lodge_full'] as const;
export type QuestBlockReason = (typeof QUEST_BLOCK_REASONS)[number];
