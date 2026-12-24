import type { BuildingKey } from '../config/buildings';
import { isStateGoal, type ChapterDef, type QuestDef, type QuestGoal, type ZoneTier } from '../config/quests';
import type { ResourceKey } from '../config/resources';
import type { ZoneKey } from '../config/zones';
import { isPvpSafeZone } from './combat';

/**
 * Progress evaluation (Phase 11E), pure. The server reads the city state and the stored rows
 * (reports, ledgers, ActivityLog) and turns them into `ProgressRow`s; everything here is a function
 * of that data, so re-evaluating from scratch always gives the same result (events are only triggers).
 */

/** The city as it is now (state goals). */
export interface ProgressState {
  buildings: readonly { key: BuildingKey; plotId: string; level: number; workers?: number }[];
  zone: ZoneKey;
  inAlliance: boolean;
}

/** One stored fact that count goals add up (`at` = epoch ms of the row). */
export type ProgressRow =
  | { kind: 'camp_win'; at: number; level: number }
  | { kind: 'gathered'; at: number; resource: ResourceKey; amount: number; material: boolean }
  | { kind: 'survivors'; at: number; count: number }
  | { kind: 'market_trade'; at: number; value: number }
  | { kind: 'upgrade'; at: number; key: BuildingKey }
  | { kind: 'trained'; at: number; count: number }
  | { kind: 'healed'; at: number; count: number }
  | { kind: 'speedup'; at: number; minutes: number };

export type ProgressRowKind = ProgressRow['kind'];

export interface GoalProgress {
  value: number;
  target: number;
  done: boolean;
}

export const zoneTierOf = (zone: ZoneKey): ZoneTier => (isPvpSafeZone(zone) ? 'start' : 'war');

const highest = (state: Pick<ProgressState, 'buildings'>, key: BuildingKey) => state.buildings.reduce((m, b) => (b.key === key ? Math.max(m, b.level) : m), 0);

/** Rows a count goal adds up, and how much each one adds. */
function rowValue(goal: QuestGoal, row: ProgressRow): number {
  switch (goal.kind) {
    case 'camps_defeated':
      return row.kind === 'camp_win' && row.level >= (goal.minLevel ?? 1) ? 1 : 0;
    case 'gathered':
      return row.kind === 'gathered' && (!goal.resource || row.resource === goal.resource) ? row.amount : 0;
    case 'material_gathered':
      return row.kind === 'gathered' && row.material ? 1 : 0;
    case 'survivors_gained':
      return row.kind === 'survivors' ? row.count : 0;
    case 'market_trades':
      return row.kind === 'market_trade' ? 1 : 0;
    case 'upgrades_completed':
      return row.kind === 'upgrade' ? 1 : 0;
    case 'units_trained':
      return row.kind === 'trained' ? row.count : 0;
    case 'units_healed':
      return row.kind === 'healed' ? row.count : 0;
    case 'speedup_minutes':
      return row.kind === 'speedup' ? row.minutes : 0;
    default:
      return 0;
  }
}

/** Target of a goal (state goals: 1 for yes/no goals). */
export function goalTarget(goal: QuestGoal): number {
  switch (goal.kind) {
    case 'building':
      return goal.level;
    case 'building_count':
      return goal.count;
    case 'workers':
      return goal.count;
    case 'alliance':
    case 'zone_tier':
      return 1;
    case 'gathered':
      return goal.amount;
    case 'speedup_minutes':
      return goal.minutes;
    default:
      return goal.count;
  }
}

/** Sum of a count goal over the rows in [since, until). */
export function countGoalValue(goal: QuestGoal, rows: readonly ProgressRow[], since: number, until = Infinity): number {
  let sum = 0;
  for (const row of rows) if (row.at >= since && row.at < until) sum += rowValue(goal, row);
  return sum;
}

/**
 * Progress of one goal. State goals read `state`; count goals add up `rows` from `since` (the moment
 * the quest became active, or the start of the game day) to `until`. Rows before `since` never count.
 */
export function goalProgress(goal: QuestGoal, state: ProgressState, rows: readonly ProgressRow[], since: number, until = Infinity): GoalProgress {
  const target = goalTarget(goal);
  let value: number;
  switch (goal.kind) {
    case 'building':
      value = goal.plotId ? (state.buildings.find((b) => b.plotId === goal.plotId)?.level ?? 0) : highest(state, goal.key);
      break;
    case 'building_count':
      value = state.buildings.filter((b) => b.key === goal.key && b.level >= goal.minLevel).length;
      break;
    case 'workers':
      value = state.buildings.reduce((s, b) => s + (b.workers ?? 0), 0);
      break;
    case 'alliance':
      value = state.inAlliance ? 1 : 0;
      break;
    case 'zone_tier':
      value = zoneTierOf(state.zone) === goal.tier ? 1 : 0;
      break;
    default:
      value = countGoalValue(goal, rows, since, until);
  }
  return { value: Math.min(value, target), target, done: value >= target };
}

/** Whether every required quest of a chapter is done (opens the next chapter and its reward, change 1). */
export function chapterComplete(chapter: ChapterDef, done: (questId: string) => boolean): boolean {
  return chapter.quests.every((quest) => !quest.required || done(quest.id));
}

/**
 * Migration of old cities (decision K6 with change 1): a chapter is skipped (no reward) when every
 * REQUIRED quest of it is a state goal that is met now. Returns the quests met now, and whether the
 * chapter is skipped as a whole.
 */
export function migrationSkips(chapter: ChapterDef, state: ProgressState): { skipped: boolean; metNow: string[] } {
  const metNow = chapter.quests.filter((quest) => isStateGoal(quest.goal) && goalProgress(quest.goal, state, [], 0).done).map((quest) => quest.id);
  const skipped = chapter.quests.every((quest) => !quest.required || metNow.includes(quest.id));
  return { skipped, metNow };
}

/** A suggestion card as the tracker sees it (plot and target level). */
export interface TrackerSuggestion {
  plotId: string;
  key: BuildingKey;
  toLevel: number;
}

/** Whether a quest's building goal is advanced by upgrading/building this card. */
export function questMatchesCard(quest: QuestDef, card: TrackerSuggestion): boolean {
  const g = quest.goal;
  if (g.kind === 'building') return g.key === card.key && (g.plotId === undefined || g.plotId === card.plotId) && card.toLevel <= g.level;
  if (g.kind === 'building_count') return g.key === card.key && card.toLevel <= g.minLevel;
  return false;
}

/**
 * The quest the HUD tracker highlights (decision K7, order checked with the "quest follower"
 * simulation so quests never pull the player off the suggestion order), among the active quests.
 * v1.1.1: a `priority` quest first, and optional quests only when no required one is running (they
 * have their own line, `trackedOptional`). Then:
 * 1. the one the top allowed suggestion card advances; 2. a count (activity) quest — it runs beside
 * the build queue; 3. a building quest a suggestion card advances (it comes in the suggestion order);
 * 4. the first one.
 */
export function trackedQuest(open: readonly QuestDef[], top: TrackerSuggestion | null, suggestions: readonly TrackerSuggestion[]): QuestDef | null {
  if (open.length === 0) return null;
  const priority = open.find((x) => x.priority);
  if (priority) return priority;
  const required = open.filter((x) => x.required);
  const ordered = required.length > 0 ? required : open;
  if (top) {
    const hit = ordered.find((quest) => questMatchesCard(quest, top));
    if (hit) return hit;
  }
  const activity = ordered.find((quest) => !isStateGoal(quest.goal));
  if (activity) return activity;
  return ordered.find((quest) => suggestions.some((card) => questMatchesCard(quest, card))) ?? ordered[0]!;
}

/**
 * The optional quest shown on the tracker's second, smaller line (v1.1.1): the first one that can be
 * worked on now. Nothing while a `priority` quest is open (Hospital first, then camps).
 */
export function trackedOptional(open: readonly QuestDef[], buildings: ProgressState['buildings']): QuestDef | null {
  if (open.some((x) => x.priority)) return null;
  const possible = (goal: QuestGoal) =>
    goal.kind === 'market_trades' ? highest({ buildings }, 'ember_market') > 0 : goal.kind === 'units_healed' ? highest({ buildings }, 'field_hospital') > 0 : true;
  return open.find((x) => !x.required && possible(x.goal)) ?? null;
}
