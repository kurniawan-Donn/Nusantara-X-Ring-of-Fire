import { describe, expect, it } from 'vitest';
import { DAILY, DAILY_MAX_TOTAL, DAILY_MISSIONS, DAILY_PROFILE_POINTS } from '../config/dailyMissions';
import { isItemId } from '../config/items';
import { GAME_DAY_MS, gameDayIndex, gameTimeAt, reanchorClock, type GameClock } from './gameDay';
import { dailyProgress, dailyWindow, reachablePoints, selectDailyMissions } from './daily';
import type { ProgressRow } from './progress';

const state = { buildings: [], zone: 'lombok_west' as const, inAlliance: false };

describe('daily missions (11E-2)', () => {
  it('selection is deterministic for (player, game day, HQ) and differs between days', () => {
    expect(selectDailyMissions('p1', 100, 5)).toEqual(selectDailyMissions('p1', 100, 5));
    const days = new Set(Array.from({ length: 20 }, (_, d) => selectDailyMissions('p1', d, 5).map((x) => x.id).join()));
    expect(days.size).toBeGreaterThan(1);
  });

  // One test per HQ level: tens of thousands of checks in one test came near the 5 s limit (11F).
  it.each([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])('a pure raider and a pure gatherer reach 115–120 points and keep 100 after skipping their smallest mission, every day and player, HQ %i (property)', (hq) => {
    for (let p = 0; p < 20; p++) {
      for (let day = 0; day < 20; day++) {
        const picks = selectDailyMissions(`player-${p}`, day, hq);
        expect(picks).toHaveLength(7);
        expect(new Set(picks.map((x) => x.id)).size).toBe(7);
        for (const style of ['raider', 'gatherer'] as const) {
          const mine = picks.filter((x) => x.style === 'shared' || x.style === style);
          const reach = reachablePoints(picks, style);
          expect(reach, `${style} p${p} d${day} hq${hq}`).toBeGreaterThanOrEqual(DAILY_PROFILE_POINTS.min);
          expect(reach).toBeLessThanOrEqual(DAILY_PROFILE_POINTS.max);
          expect(reach - Math.min(...mine.map((x) => x.points)), `${style} skips one`).toBeGreaterThanOrEqual(100);
        }
        const total = picks.reduce((s, x) => s + x.points, 0);
        expect(total).toBeLessThanOrEqual(DAILY_MAX_TOTAL);
        for (const x of picks) expect(hq).toBeGreaterThanOrEqual(DAILY_MISSIONS.find((d) => d.id === x.id)!.minHq ?? 1);
      }
    }
  });

  it('milestone rewards hold items only, never survivors (change 2)', () => {
    expect(DAILY.milestoneRewards).toHaveLength(DAILY.milestones.length);
    for (const reward of DAILY.milestoneRewards) {
      expect(reward.length).toBeGreaterThan(0);
      for (const stack of reward) expect(isItemId(stack.itemId)).toBe(true);
      expect(Object.keys(reward)).not.toContain('survivors');
    }
  });

  it('counts only rows inside the game day window, at any TIME_SCALE and across a re-anchor', () => {
    const clock: GameClock = { realAnchorMs: 0, gameAnchorMs: 0, timeScale: 60 };
    const day = gameDayIndex(gameTimeAt(clock, 10 * 60_000));
    const w = dailyWindow(clock, day);
    expect(w.end - w.start).toBe(GAME_DAY_MS / 60);
    const picks = [{ id: 'd_camps', style: 'raider' as const, points: 25, goal: { kind: 'camps_defeated' as const, count: 2 } }];
    const rows: ProgressRow[] = [
      { kind: 'camp_win', at: w.start - 1, level: 1 },
      { kind: 'camp_win', at: w.start, level: 1 },
      { kind: 'camp_win', at: w.end - 1, level: 1 },
      { kind: 'camp_win', at: w.end, level: 1 },
    ];
    expect(dailyProgress(picks, state, rows, w)).toMatchObject({ points: 25, reached: [0] });
    // TIME_SCALE changes mid-day: the clock is re-anchored at "now"; the current day goes on.
    const now = w.start + (w.end - w.start) / 2;
    const slower = reanchorClock(clock, now, 10);
    expect(gameDayIndex(gameTimeAt(slower, now))).toBe(day);
    // The day now ends later (slower clock); its START is the one stored at the day's first check
    // (DailyState.windowStart), not recomputed backwards with the new rate.
    expect(dailyWindow(slower, day).end).toBeGreaterThan(w.end);
  });
});
