import type { AllianceRole } from '@nusantarax/shared';
import type { Db } from '../city/engine';

export interface Membership {
  allianceId: string;
  role: AllianceRole;
}

/** The player's alliance and role, or null. */
export async function membershipOf(db: Db, playerId: string): Promise<Membership | null> {
  const row = await db.allianceMember.findUnique({ where: { playerId }, select: { allianceId: true, role: true } });
  return row ? { allianceId: row.allianceId, role: row.role === 'leader' ? 'leader' : 'member' } : null;
}

/** Every player sharing the alliance of `playerId`, including the player (just them when in none). */
export async function alliedPlayerIds(db: Db, playerId: string): Promise<string[]> {
  const membership = await membershipOf(db, playerId);
  if (!membership) return [playerId];
  const rows = await db.allianceMember.findMany({ where: { allianceId: membership.allianceId }, select: { playerId: true } });
  return rows.map((r) => r.playerId);
}

/** Are two (different) players in the same alliance? */
export async function areAllies(db: Db, a: string, b: string): Promise<boolean> {
  if (a === b) return false;
  const rows = await db.allianceMember.findMany({ where: { playerId: { in: [a, b] } }, select: { allianceId: true } });
  return rows.length === 2 && rows[0]?.allianceId === rows[1]?.allianceId;
}

/** Socket.IO room of an alliance (chat, alliance events). */
export function allianceRoom(allianceId: string): string {
  return `alliance:${allianceId}`;
}
