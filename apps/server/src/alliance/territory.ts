import { NO_ZONE_BONUSES, ZONE_KEYS, zoneBonuses, type ZoneBonuses, type ZoneKey } from '@nusantarax/shared';
import type { Db } from '../city/engine';

const isZoneKey = (value: string): value is ZoneKey => (ZONE_KEYS as readonly string[]).includes(value);

/** Zones whose fortress an alliance owns. */
export async function ownedZonesOfAlliance(db: Db, allianceId: string): Promise<ZoneKey[]> {
  const forts = await db.fortress.findMany({ where: { ownerAllianceId: allianceId }, select: { zone: true } });
  return forts.map((f) => f.zone).filter(isZoneKey);
}

/** Territory bonuses a player gets right now (through their alliance). */
export async function bonusesForPlayer(db: Db, playerId: string): Promise<ZoneBonuses> {
  const member = await db.allianceMember.findUnique({ where: { playerId }, select: { allianceId: true } });
  if (!member) return NO_ZONE_BONUSES;
  return zoneBonuses(await ownedZonesOfAlliance(db, member.allianceId));
}

export async function memberIdsOf(db: Db, allianceId: string): Promise<string[]> {
  const rows = await db.allianceMember.findMany({ where: { allianceId }, select: { playerId: true } });
  return rows.map((r) => r.playerId);
}

/**
 * Settles the cities of `playerIds` up to `at` with the bonuses in force BEFORE a change
 * (fortress owner, alliance membership). Call it before writing the change; afterwards the new
 * bonuses apply from `at` on. Imported lazily to avoid an import cycle with city/engine.
 */
export async function settleCities(db: Db, playerIds: readonly string[], at: Date, timeScale: number): Promise<void> {
  if (playerIds.length === 0) return;
  const { catchUpCity } = await import('../city/engine');
  const cities = await db.city.findMany({ where: { playerId: { in: [...new Set(playerIds)] } }, select: { id: true } });
  for (const city of cities) await catchUpCity(db, city.id, at, timeScale);
}
