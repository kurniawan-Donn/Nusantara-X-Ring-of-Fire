import {
  FORTRESS,
  isFortressZone,
  returnRoute,
  scaleDuration,
  unitCount,
  type UnitStack,
} from '@nusantarax/shared';
import type { Fortress } from '../generated/prisma/client';
import { memberIdsOf, settleCities } from '../alliance/territory';
import type { Db } from '../city/engine';
import { startReturn, type MarchContext } from '../march/common';
import { parseMarch, parseStacks, type MarchRecord } from '../march/store';

/** A garrison march stays at its fortress; its endsAt is never due. */
export const GARRISON_ENDS_AT = new Date('9999-12-31T00:00:00.000Z');

/**
 * NPC garrison of a fortress at `at`: none when an alliance owns it or while the NPC garrison
 * is away after a disband; the damaged garrison until FORTRESS.npcRecoverMs has passed since the
 * last battle; the full config garrison otherwise.
 */
export function npcGarrisonAt(fort: Pick<Fortress, 'zone' | 'ownerAllianceId' | 'npcGarrison' | 'lastBattleAt' | 'npcReturnsAt'>, at: Date, timeScale: number): UnitStack[] {
  if (fort.ownerAllianceId || !isFortressZone(fort.zone)) return [];
  if (fort.npcReturnsAt && at.getTime() < fort.npcReturnsAt.getTime()) return [];
  const full = FORTRESS.npcGarrison[fort.zone].map((g) => ({ ...g }));
  if (!fort.lastBattleAt || fort.npcGarrison === null) return full;
  const recovered = at.getTime() - fort.lastBattleAt.getTime() >= scaleDuration(FORTRESS.npcRecoverMs, timeScale);
  return recovered ? full : parseStacks(fort.npcGarrison);
}

/** Garrison marches stationed at a fortress (status garrison). */
export async function stationedGarrisons(db: Db, fortressId: string): Promise<MarchRecord[]> {
  const rows = await db.march.findMany({ where: { targetKind: 'fortress', targetId: fortressId, status: 'garrison' }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] });
  return rows.map(parseMarch);
}

/** Units at a fortress plus garrison marches already on their way (for the capacity check). */
export async function garrisonUnitsIncludingOutbound(db: Db, fortressId: string): Promise<number> {
  const rows = await db.march.findMany({
    where: { targetKind: 'fortress', targetId: fortressId, OR: [{ status: 'garrison' }, { kind: 'garrison', status: 'outbound' }] },
  });
  return rows.reduce((sum, row) => sum + unitCount(parseStacks(row.troops)), 0);
}

/**
 * Sends garrison marches home now: stationed ones along their whole path, garrison marches still
 * on the way from where they are. Used when a member leaves / is kicked / the alliance disbands,
 * or a fortress changes hands through the dev tools.
 */
export async function recallGarrisons(db: Db, where: { playerIds?: string[]; fortressId?: string }, at: Date): Promise<number> {
  const rows = await db.march.findMany({
    where: {
      targetKind: 'fortress',
      ...(where.playerIds ? { playerId: { in: where.playerIds } } : {}),
      ...(where.fortressId ? { targetId: where.fortressId } : {}),
      OR: [{ status: 'garrison' }, { kind: 'garrison', status: 'outbound' }],
    },
  });
  for (const row of rows) {
    const m = parseMarch(row);
    const elapsed = m.status === 'garrison' ? (m.times[m.times.length - 1] ?? 0) : at.getTime() - m.startsAt.getTime();
    await startReturn(db, m, at, returnRoute(m.path, m.times, elapsed), { recalled: true });
  }
  return rows.length;
}

/**
 * Changes a fortress owner at `at`. Members of the old and new alliance have their cities settled
 * first (production bonus changes from `at`), and garrisons of the old owner go home.
 * `npc` (for neutral): 'now' = full NPC garrison at once; 'later' = back after FORTRESS.npcReturnMs.
 */
export async function setFortressOwner(
  db: Db,
  fort: Pick<Fortress, 'id' | 'ownerAllianceId'>,
  allianceId: string | null,
  at: Date,
  ctx: MarchContext,
  options: { npc?: 'now' | 'later'; keepGarrisons?: boolean } = {},
): Promise<void> {
  const affected = [
    ...(fort.ownerAllianceId ? await memberIdsOf(db, fort.ownerAllianceId) : []),
    ...(allianceId ? await memberIdsOf(db, allianceId) : []),
  ];
  await settleCities(db, affected, at, ctx.timeScale);
  if (!options.keepGarrisons && fort.ownerAllianceId !== allianceId) await recallGarrisons(db, { fortressId: fort.id }, at);
  await db.fortress.update({
    where: { id: fort.id },
    data: {
      ownerAllianceId: allianceId,
      capturedAt: allianceId ? at : null,
      npcGarrison: null,
      lastBattleAt: null,
      npcReturnsAt: allianceId === null && options.npc === 'later' ? new Date(at.getTime() + scaleDuration(FORTRESS.npcReturnMs, ctx.timeScale)) : null,
    },
  });
}
