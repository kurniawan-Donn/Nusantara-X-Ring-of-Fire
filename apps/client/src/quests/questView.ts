import {
  CHAPTERS,
  chapterById,
  pickSuggestion,
  plotsOfType,
  questById,
  trackedQuest,
  speedupStock,
  trackedOptional,
  type BuildingKey,
  type CityState,
  type QuestDef,
  type QuestGoal,
  type QuestsResponse,
  type QuestView,
  type Recommendation,
  type ResourceAmounts,
  type SpeedupQueue,
  type WorldResponse,
} from '@nusantarax/shared';
import type { PanelTab } from '../city/panelTarget';

/** Quests in the client (Phase 11E-1), pure: what the tracker shows and where "Pergi" goes. */

export type TrackerEntry =
  | { kind: 'claim_quest'; quest: QuestView; def: QuestDef }
  | { kind: 'claim_chapter'; chapterId: string }
  | { kind: 'quest'; quest: QuestView; def: QuestDef };

/** Quests of the player's view that are still running. */
export function openQuests(view: QuestsResponse): { quest: QuestView; def: QuestDef }[] {
  return view.quests.flatMap((quest) => {
    const def = quest.status === 'active' ? questById(quest.id) : undefined;
    return def ? [{ quest, def }] : [];
  });
}

/**
 * The tracker line (decision K7): a reward ready to claim first (quest, then chapter), else the
 * running quest that matches the upgrade suggestions best (`trackedQuest`, shared with the bots).
 */
export function trackerEntry(view: QuestsResponse, recs: readonly Recommendation[], hqBusy: boolean, perHour: ResourceAmounts): TrackerEntry | null {
  for (const quest of view.quests) {
    const def = quest.status === 'done' ? questById(quest.id) : undefined;
    if (def) return { kind: 'claim_quest', quest, def };
  }
  const chapter = view.chapters.find((c) => c.status === 'complete');
  if (chapter) return { kind: 'claim_chapter', chapterId: chapter.id };
  const open = openQuests(view);
  if (open.length === 0) return null;
  const chosen = pickSuggestion(recs, hqBusy, perHour);
  const top = chosen ? recs[chosen.index] : recs[0];
  const def = trackedQuest(
    open.map((o) => o.def),
    top ? { plotId: top.plotId, key: top.key, toLevel: top.toLevel } : null,
    recs.map((r) => ({ plotId: r.plotId, key: r.key, toLevel: r.toLevel })),
  );
  const hit = open.find((o) => o.def.id === def?.id);
  return hit ? { kind: 'quest', ...hit } : null;
}

/**
 * The tracker's second, smaller line (v1.1.1): an optional quest to do beside the required one. Only
 * under a running required quest — a reward to claim comes alone.
 */
export function optionalEntry(view: QuestsResponse, main: TrackerEntry | null, buildings: CityState['buildings']): { quest: QuestView; def: QuestDef } | null {
  if (main?.kind !== 'quest' || !main.def.required) return null;
  const open = openQuests(view);
  const def = trackedOptional(
    open.map((o) => o.def),
    buildings,
  );
  return open.find((o) => o.def.id === def?.id) ?? null;
}

/** The chapter the panel opens on: the first one open and not complete, else the last one reached. */
export function currentChapter(view: QuestsResponse): string {
  const open = view.chapters.find((c) => c.status === 'open');
  if (open) return open.id;
  const reached = [...view.chapters].reverse().find((c) => c.status !== 'locked');
  return reached?.id ?? CHAPTERS[0]!.id;
}

/** What a find on the map looks for (camps from a level, a resource point, Eruption Material). */
export type MapFind = { kind: 'camp'; minLevel: number } | { kind: 'resource'; material: boolean };

export type GoTarget =
  | { kind: 'plot'; plotId: string; tab: PanelTab }
  | { kind: 'alliance' }
  | { kind: 'migrate' }
  | { kind: 'speedup' }
  | { kind: 'map'; find: MapFind };

/** The plot to look at for a building goal: the named plot, else the lowest instance (or the first empty plot) of the key. */
function plotFor(key: BuildingKey, buildings: readonly { key: string; plotId: string; level: number }[], below?: number): string {
  const own = buildings.filter((b) => b.key === key && (below === undefined || b.level < below)).sort((a, b) => a.level - b.level);
  if (own[0]) return own[0].plotId;
  const empty = plotsOfType(key).find((p) => !buildings.some((b) => b.plotId === p.id));
  return empty?.id ?? plotsOfType(key)[0]?.id ?? key;
}

/** Where "Pergi" goes for a goal. */
export function goTarget(goal: QuestGoal, buildings: readonly { key: string; plotId: string; level: number }[]): GoTarget {
  switch (goal.kind) {
    case 'building':
      return { kind: 'plot', plotId: goal.plotId ?? plotFor(goal.key, buildings, goal.level), tab: 'building' };
    case 'building_count':
      return { kind: 'plot', plotId: plotFor(goal.key, buildings, goal.minLevel), tab: 'building' };
    case 'workers':
      return { kind: 'plot', plotId: 'survivor_lodge', tab: 'building' };
    case 'alliance':
      return { kind: 'alliance' };
    case 'zone_tier':
      return { kind: 'migrate' };
    case 'camps_defeated':
      return { kind: 'map', find: { kind: 'camp', minLevel: goal.minLevel ?? 1 } };
    case 'survivors_gained':
      return { kind: 'map', find: { kind: 'camp', minLevel: 1 } };
    case 'gathered':
      return { kind: 'map', find: { kind: 'resource', material: false } };
    case 'material_gathered':
      return { kind: 'map', find: { kind: 'resource', material: true } };
    case 'market_trades':
      return { kind: 'plot', plotId: 'ember_market', tab: 'building' };
    case 'units_trained':
      return { kind: 'plot', plotId: plotFor('barracks', buildings), tab: 'train' };
    case 'units_healed':
      return { kind: 'plot', plotId: plotFor('field_hospital', buildings), tab: 'heal' };
    case 'upgrades_completed':
      return { kind: 'plot', plotId: 'hq', tab: 'building' };
    case 'speedup_minutes':
      return { kind: 'speedup' };
  }
}

/**
 * Speedup quests (v1.1.1): the running queue whose picker opens — the first one with a matching item
 * in stock. Null = open the inventory instead (nothing runs, or no item fits).
 */
export function speedupQueue(city: Pick<CityState, 'queues' | 'trainingQueue' | 'healingQueue'>, items: Parameters<typeof speedupStock>[0]): SpeedupQueue | null {
  const running: SpeedupQueue[] = [...city.queues].sort((a, b) => a.slot - b.slot).map((q) => ({ kind: 'build', slot: q.slot }));
  if (city.trainingQueue) running.push({ kind: 'train' });
  if (city.healingQueue) running.push({ kind: 'heal' });
  return running.find((q) => speedupStock(items, q.kind).length > 0) ?? null;
}

/**
 * The map object for a find (visible ones only: the server sends what this player has revealed).
 * Camps: the lowest level that counts, then the nearest (v1.1.1: a new player was sent to a lv3 camp
 * next to a lv1 one). Resource points: the nearest.
 */
export function findOnMap(data: Pick<WorldResponse, 'myCity' | 'camps' | 'resourceNodes'>, find: MapFind): { x: number; y: number } | null {
  const origin = data.myCity ?? { x: 0, y: 0 };
  const candidates =
    find.kind === 'camp'
      ? data.camps.filter((c) => c.level >= find.minLevel)
      : data.resourceNodes.filter((n) => (find.material ? n.material !== null : n.material === null) && !n.occupiedBy);
  let best: { x: number; y: number } | null = null;
  let bestLevel = Infinity;
  let bestD = Infinity;
  for (const c of candidates) {
    const d = Math.hypot(c.x - origin.x, c.y - origin.y);
    const level = find.kind === 'camp' ? c.level : 0;
    if (level < bestLevel || (level === bestLevel && d < bestD)) {
      bestLevel = level;
      bestD = d;
      best = { x: c.x, y: c.y };
    }
  }
  return best;
}

/** Placeholders for a goal's i18n text (`quests.goal.<kind>`). */
export function goalParams(goal: QuestGoal): Record<string, string | number> {
  switch (goal.kind) {
    case 'building':
      return { level: goal.level, key: goal.key, instance: goal.plotId ? (plotsOfType(goal.key).find((p) => p.id === goal.plotId)?.instanceIndex ?? 1) : 0 };
    case 'building_count':
      return { count: goal.count, level: goal.minLevel, key: goal.key };
    case 'camps_defeated':
      return { count: goal.count, level: goal.minLevel ?? 1 };
    case 'gathered':
      return { amount: goal.amount };
    case 'speedup_minutes':
      return { minutes: goal.minutes };
    case 'zone_tier':
    case 'alliance':
      return {};
    default:
      return { count: goal.count };
  }
}

export const chapterOf = (id: string) => chapterById(id);
