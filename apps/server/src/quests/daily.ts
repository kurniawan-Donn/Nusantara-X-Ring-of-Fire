import {
  DAILY,
  dailyProgress,
  gameDayIndex,
  gameDayStart,
  gameTimeAt,
  levelOf,
  realTimeAt,
  selectDailyMissions,
  type DailyPick,
  type DailyProgress,
  type GameClock,
  type ItemStack,
  type DailyView,
} from '@nusantarax/shared';
import type { Db } from '../city/engine';
import { grantItems } from '../items/store';
import { gameClockOf } from '../market/clock';
import { createReport } from '../march/common';
import { progressRows, progressState } from './sources';

/**
 * Daily missions (Phase 11E-2). The day is `gameDayIndex` on the game clock (reset 00.00 WIB, like
 * the Market quota). The day's list is chosen deterministically (player + day + the HQ level stored
 * at the day's first check) and progress is counted from stored rows inside the day's window, so a
 * lost event or a restart changes nothing. Milestones are claimed with the fixed key
 * `daily:{day}:{milestone}`; those reached but not claimed are granted automatically once the day
 * is over (same key, so never twice). Milestone rewards are items only.
 */

export interface DailyDay {
  day: number;
  picks: DailyPick[];
  progress: DailyProgress;
  claimed: number[];
  /** Real time the day ends (the next reset). */
  resetsAt: Date;
}

const parseList = <T>(json: string): T[] => {
  try {
    const v: unknown = JSON.parse(json);
    return Array.isArray(v) ? (v as T[]) : [];
  } catch {
    return [];
  }
};

/** The day's row: created at the first check of the day with the HQ level of that moment (decision K4). */
async function dayRow(db: Db, playerId: string, day: number, clock: GameClock) {
  const existing = await db.dailyState.findUnique({ where: { playerId_gameDay: { playerId, gameDay: day } } });
  if (existing) return existing;
  const city = await db.city.findUnique({ where: { playerId }, select: { buildings: { select: { key: true, level: true } } } });
  const hq = levelOf((city?.buildings ?? []).map((b) => ({ key: b.key as 'hq', level: b.level })), 'hq') || 1;
  return db.dailyState.create({
    data: { playerId, gameDay: day, windowStart: new Date(realTimeAt(clock, gameDayStart(day))), hqLevel: hq, claimed: '[]' },
  });
}

async function evaluateDay(db: Db, playerId: string, cityId: string, row: { gameDay: number; windowStart: Date; hqLevel: number; claimed: string }, clock: GameClock): Promise<DailyDay> {
  const picks = selectDailyMissions(playerId, row.gameDay, row.hqLevel);
  const end = realTimeAt(clock, gameDayStart(row.gameDay + 1));
  const found = await progressState(db, playerId);
  const rows = await progressRows(db, playerId, cityId, row.windowStart);
  const progress = dailyProgress(picks, found?.state ?? { buildings: [], zone: 'lombok_west', inAlliance: false }, rows, { start: row.windowStart.getTime(), end });
  return { day: row.gameDay, picks, progress, claimed: parseList<number>(row.claimed), resetsAt: new Date(end) };
}

/**
 * Today's missions (evaluated from stored data), after granting the milestones of earlier days that
 * were reached but not claimed. Returns what the automatic grant gave (for a push).
 */
export async function dailyToday(db: Db, playerId: string, at: Date, timeScale: number): Promise<{ today: DailyDay; autoGranted: ItemStack[]; crossed: number[] } | null> {
  const city = await db.city.findUnique({ where: { playerId }, select: { id: true } });
  if (!city) return null;
  const clock = await gameClockOf(db, at, timeScale);
  const day = gameDayIndex(gameTimeAt(clock, at.getTime()));
  const autoGranted: ItemStack[] = [];
  const past = await db.dailyState.findMany({ where: { playerId, gameDay: { lt: day }, autoGranted: false } });
  for (const row of past) {
    const done = await evaluateDay(db, playerId, city.id, row, clock);
    const open = done.progress.reached.filter((m) => !done.claimed.includes(m));
    const items = open.flatMap((m) => [...(DAILY.milestoneRewards[m] ?? [])]);
    for (const m of open) await grantItems(db, playerId, DAILY.milestoneRewards[m] ?? [], 'daily', at, { idempotencyKey: `daily:${row.gameDay}:${m}`, reference: `day ${row.gameDay}` });
    if (items.length > 0) {
      await createReport(db, playerId, { kind: 'item_grant', source: 'daily', items }, at);
      autoGranted.push(...items);
    }
    await db.dailyState.update({ where: { id: row.id }, data: { autoGranted: true, claimed: JSON.stringify([...done.claimed, ...open]), points: done.progress.points } });
  }
  const row = await dayRow(db, playerId, day, clock);
  const today = await evaluateDay(db, playerId, city.id, row, clock);
  // Milestones newly reached since the cached points (for a toast); the cache is then updated.
  const crossed = today.progress.reached.filter((m) => (DAILY.milestones[m] ?? Infinity) > row.points);
  if (today.progress.points !== row.points) await db.dailyState.update({ where: { id: row.id }, data: { points: today.progress.points } });
  return { today, autoGranted, crossed };
}

export type DailyClaimOutcome = { ok: true; items: ItemStack[] } | { ok: false; reason: 'unknown' | 'not_done' | 'already_claimed' };

/** Claims a milestone of today (index into DAILY.milestones). */
export async function claimDailyMilestone(db: Db, playerId: string, milestone: number, at: Date, timeScale: number): Promise<DailyClaimOutcome> {
  if (!Number.isInteger(milestone) || milestone < 0 || milestone >= DAILY.milestones.length) return { ok: false, reason: 'unknown' };
  const result = await dailyToday(db, playerId, at, timeScale);
  if (!result) return { ok: false, reason: 'unknown' };
  const { today } = result;
  if (today.claimed.includes(milestone)) return { ok: false, reason: 'already_claimed' };
  if (!today.progress.reached.includes(milestone)) return { ok: false, reason: 'not_done' };
  const items = [...(DAILY.milestoneRewards[milestone] ?? [])];
  await grantItems(db, playerId, items, 'daily', at, { idempotencyKey: `daily:${today.day}:${milestone}`, reference: `day ${today.day}` });
  await db.dailyState.update({ where: { playerId_gameDay: { playerId, gameDay: today.day } }, data: { claimed: JSON.stringify([...today.claimed, milestone]) } });
  return { ok: true, items };
}

/** The API view of a day (GET /api/quests → daily). */
export function dailyView(day: DailyDay): DailyView {
  return {
    day: day.day,
    resetsAt: day.resetsAt.toISOString(),
    points: day.progress.points,
    missions: day.progress.missions.map((m) => ({ id: m.id, style: m.style, points: m.points, goal: m.goal, value: m.value, target: m.target, done: m.done })),
    milestones: DAILY.milestones.map((points, i) => ({ points, reached: day.progress.reached.includes(i), claimed: day.claimed.includes(i) })),
  };
}
