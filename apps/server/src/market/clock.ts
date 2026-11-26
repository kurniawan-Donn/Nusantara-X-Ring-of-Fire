import { reanchorClock, type GameClock, type GameClockView } from '@nusantarax/shared';
import type { Db } from '../city/engine';

/**
 * The continuous game clock (Phase 11D; table GameClock, one row with id 1).
 * - `syncGameClock` runs at server start: creates the clock, or re-anchors it when TIME_SCALE changed
 *   (game time continues at the new speed; no game day is skipped or repeated).
 * - `gameClockOf` reads it inside a request (creating it on first use, e.g. in tests).
 */
const ID = 1;

const fromRow = (row: { realAnchor: Date; gameAnchor: Date; timeScale: number }): GameClock => ({
  realAnchorMs: row.realAnchor.getTime(),
  gameAnchorMs: row.gameAnchor.getTime(),
  timeScale: row.timeScale,
});

async function write(db: Db, clock: GameClock): Promise<void> {
  const data = { realAnchor: new Date(clock.realAnchorMs), gameAnchor: new Date(clock.gameAnchorMs), timeScale: clock.timeScale };
  await db.gameClock.upsert({ where: { id: ID }, create: { id: ID, ...data }, update: data });
}

export async function syncGameClock(db: Db, now: Date, timeScale: number): Promise<GameClock> {
  const row = await db.gameClock.findUnique({ where: { id: ID } });
  const before = row ? fromRow(row) : null;
  const clock = reanchorClock(before, now.getTime(), timeScale);
  if (clock !== before) await write(db, clock);
  return clock;
}

export async function gameClockOf(db: Db, now: Date, timeScale: number): Promise<GameClock> {
  const row = await db.gameClock.findUnique({ where: { id: ID } });
  if (row) return fromRow(row);
  return syncGameClock(db, now, timeScale);
}

export const gameClockView = (clock: GameClock): GameClockView => ({
  realAnchor: new Date(clock.realAnchorMs).toISOString(),
  gameAnchor: new Date(clock.gameAnchorMs).toISOString(),
  timeScale: clock.timeScale,
});
