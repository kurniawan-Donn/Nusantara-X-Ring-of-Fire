import { scaleDuration, SHIELD } from '@nusantarax/shared';
import type { Db } from './engine';

/** Sets a city's shield to end at `until`. */
export async function setShield(db: Db, cityId: string, until: Date): Promise<void> {
  await db.city.update({ where: { id: cityId }, data: { shieldUntil: until } });
}

/** Removes a city's shield (e.g. its owner attacked another player). */
export async function clearShield(db: Db, cityId: string): Promise<void> {
  await db.city.update({ where: { id: cityId }, data: { shieldUntil: null } });
}

/**
 * Newcomer shield after migrating to Sumbawa (GDD §10): SHIELD.newcomerMs of game time from `at`.
 * Ready for Phase 7 (migration); not called anywhere yet.
 */
export async function grantNewcomerShield(db: Db, cityId: string, at: Date, timeScale: number): Promise<Date> {
  const until = new Date(at.getTime() + scaleDuration(SHIELD.newcomerMs, timeScale));
  await setShield(db, cityId, until);
  return until;
}
