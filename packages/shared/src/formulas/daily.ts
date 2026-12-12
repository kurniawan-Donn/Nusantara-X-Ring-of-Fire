import { DAILY, DAILY_HQ_BANDS, DAILY_MISSIONS, DAILY_SLOTS, dailyMissionById, type DailyStyle } from '../config/dailyMissions';
import type { QuestGoal } from '../config/quests';
import { createRng } from '../map/random';
import { gameDayStart, realTimeAt, type GameClock } from './gameDay';
import { goalProgress, type ProgressRow, type ProgressState } from './progress';

/** Daily missions (Phase 11E-2), pure. */

export interface DailyPick {
  id: string;
  style: DailyStyle;
  points: number;
  goal: QuestGoal;
}

/** Index of the HQ band (targets per band). */
export function dailyBand(hq: number): number {
  const i = DAILY_HQ_BANDS.findIndex(([from, to]) => hq >= from && hq <= to);
  return i >= 0 ? i : DAILY_HQ_BANDS.length - 1;
}

/**
 * The day's missions, deterministic for (player, game day, HQ level): one mission per slot of
 * DAILY_SLOTS, drawn without repeats from the pool of that style that the HQ allows.
 */
export function selectDailyMissions(playerId: string, day: number, hq: number): DailyPick[] {
  const rng = createRng(`daily:${playerId}:${day}`);
  const band = dailyBand(hq);
  const used = new Set<string>();
  const out: DailyPick[] = [];
  for (const slot of DAILY_SLOTS) {
    const fixed = slot.fixed ? dailyMissionById(slot.fixed) : undefined;
    let def = fixed && !used.has(fixed.id) ? fixed : undefined;
    if (!def) {
      const pool = DAILY_MISSIONS.filter((x) => x.style === slot.style && !used.has(x.id) && hq >= (x.minHq ?? 1));
      if (pool.length === 0) continue;
      def = pool[Math.floor(rng() * pool.length)]!;
    }
    used.add(def.id);
    out.push({ id: def.id, style: def.style, points: slot.points, goal: def.goal(def.targets[band]!) });
  }
  return out;
}

/** Real-time window [start, end) of a game day with this clock (end = the next reset). */
export function dailyWindow(clock: GameClock, day: number): { start: number; end: number } {
  return { start: realTimeAt(clock, gameDayStart(day)), end: realTimeAt(clock, gameDayStart(day + 1)) };
}

export interface DailyProgress {
  missions: (DailyPick & { value: number; target: number; done: boolean })[];
  points: number;
  /** Milestones reached (indexes into DAILY.milestones). */
  reached: number[];
}

/** Progress of a day's missions from the rows inside its window. */
export function dailyProgress(picks: readonly DailyPick[], state: ProgressState, rows: readonly ProgressRow[], window: { start: number; end: number }): DailyProgress {
  const missions = picks.map((p) => ({ ...p, ...goalProgress(p.goal, state, rows, window.start, window.end) }));
  const points = missions.reduce((s, x) => s + (x.done ? x.points : 0), 0);
  return { missions, points, reached: DAILY.milestones.flatMap((need, i) => (points >= need ? [i] : [])) };
}

/** Points a player of one style can reach in a day (shared slots + that style's slots). */
export function reachablePoints(picks: readonly DailyPick[], style: Exclude<DailyStyle, 'shared'>): number {
  return picks.reduce((s, p) => s + (p.style === 'shared' || p.style === style ? p.points : 0), 0);
}
