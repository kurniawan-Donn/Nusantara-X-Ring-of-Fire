import { describe, expect, it } from 'vitest';
import { GAME_DAY_MS, gameDayIndex, gameDayStart, gameTimeAt, msUntilReset, reanchorClock, realTimeAt } from './gameDay';

const H = 3_600_000;
/** 2026-11-20 00:00 WIB = 2026-11-19 17:00 UTC. */
const MIDNIGHT_WIB = Date.UTC(2026, 10, 19, 17, 0, 0);

describe('game days (11D): reset at 00.00 WIB', () => {
  it('TIME_SCALE 1: the day changes exactly at 00.00 WIB', () => {
    const clock = reanchorClock(null, MIDNIGHT_WIB - 5 * H, 1);
    const before = gameDayIndex(gameTimeAt(clock, MIDNIGHT_WIB - 1));
    const after = gameDayIndex(gameTimeAt(clock, MIDNIGHT_WIB));
    expect(after).toBe(before + 1);
    expect(gameDayStart(after)).toBe(MIDNIGHT_WIB);
    expect(msUntilReset(clock, MIDNIGHT_WIB - 30 * 60_000)).toBe(30 * 60_000);
  });

  it('TIME_SCALE 10 / 60: a game day lasts 2 h 24 m / 24 m of real time', () => {
    for (const scale of [10, 60]) {
      const clock = reanchorClock(null, MIDNIGHT_WIB, scale);
      const day = gameDayIndex(gameTimeAt(clock, MIDNIGHT_WIB));
      const realDay = GAME_DAY_MS / scale;
      expect(gameDayIndex(gameTimeAt(clock, MIDNIGHT_WIB + realDay - 1))).toBe(day);
      expect(gameDayIndex(gameTimeAt(clock, MIDNIGHT_WIB + realDay))).toBe(day + 1);
      expect(msUntilReset(clock, MIDNIGHT_WIB + realDay / 2)).toBeCloseTo(realDay / 2, 6);
      expect(realTimeAt(clock, gameTimeAt(clock, MIDNIGHT_WIB + 12345))).toBeCloseTo(MIDNIGHT_WIB + 12345, 6);
    }
  });

  it('a restart with another TIME_SCALE re-anchors: game time continues, no day skipped or repeated', () => {
    const slow = reanchorClock(null, MIDNIGHT_WIB, 10);
    const restartAt = MIDNIGHT_WIB + 30 * 60_000; // 5 game hours later
    const gameThen = gameTimeAt(slow, restartAt);
    const fast = reanchorClock(slow, restartAt, 60);
    expect(gameTimeAt(fast, restartAt)).toBe(gameThen);
    expect(gameDayIndex(gameTimeAt(fast, restartAt))).toBe(gameDayIndex(gameThen));
    // 19 game hours left in the day = 19 min real at ×60.
    expect(msUntilReset(fast, restartAt)).toBeCloseTo((19 * H) / 60, 6);
    // The same speed keeps the anchor untouched.
    expect(reanchorClock(fast, restartAt + H, 60)).toBe(fast);
  });

  it('a long jump (server down for weeks) moves the index by whole days only', () => {
    const clock = reanchorClock(null, MIDNIGHT_WIB, 10);
    const day0 = gameDayIndex(gameTimeAt(clock, MIDNIGHT_WIB));
    const weeks = 3 * 7 * 24 * H; // real
    expect(gameDayIndex(gameTimeAt(clock, MIDNIGHT_WIB + weeks))).toBe(day0 + 3 * 7 * 10);
  });
});
