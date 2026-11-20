import {
  BATTLE_PREVIEW,
  campGarrison,
  combatStacks,
  COMBAT,
  isRevealed,
  previewBattle,
  previewScenarios,
  reportDataSchema,
  type BattlePreviewRequest,
  type BattlePreviewResponse,
  type MarchBlockReason,
  type UnitStack,
  type World,
} from '@nusantarax/shared';
import type { PrismaClient } from '../generated/prisma/client';
import { isTier, isUnitType } from '../city/engine';
import { loadVisibleFog } from '../world/fog';
import { modsOf } from './battle';
import { coversCity } from './common';

/**
 * Win-chance preview of an attack (Phase 11C-UI, plan 2). Read only: no change, no world catch-up.
 * Information rule (locked by tests): the defenders of a city or fortress are known ONLY from the
 * player's own latest scout report of that same target — the live garrison is never read. A camp's
 * garrison per level is public (config) and used in full (damage from other attacks is not leaked).
 */

export type PreviewOutcome = { ok: true; value: BattlePreviewResponse } | { ok: false; status: number; body: { error: string; reason?: MarchBlockReason } };

interface Entry {
  at: number;
  value: BattlePreviewResponse;
}

/** Per-process rate limit and cache (one instance per app). */
export class PreviewLimiter {
  private readonly hits = new Map<string, number[]>();
  private readonly cache = new Map<string, Entry>();

  /** Counts a request; false when the player is over the limit. */
  allow(playerId: string, now: number): boolean {
    const { requests, windowMs } = BATTLE_PREVIEW.rateLimit;
    const recent = (this.hits.get(playerId) ?? []).filter((t) => now - t < windowMs);
    if (recent.length >= requests) {
      this.hits.set(playerId, recent);
      return false;
    }
    recent.push(now);
    this.hits.set(playerId, recent);
    return true;
  }

  get(key: string, now: number): BattlePreviewResponse | null {
    const hit = this.cache.get(key);
    if (!hit || now - hit.at >= BATTLE_PREVIEW.cacheMs) return null;
    return hit.value;
  }

  set(key: string, now: number, value: BattlePreviewResponse): void {
    if (this.cache.size > 2_000) for (const [k, e] of this.cache) if (now - e.at >= BATTLE_PREVIEW.cacheMs) this.cache.delete(k);
    this.cache.set(key, { at: now, value });
  }
}

const blocked = (reason: MarchBlockReason): PreviewOutcome => ({ ok: false, status: 409, body: { error: 'march_blocked', reason } });
const UNKNOWN: BattlePreviewResponse = { known: false };
const troopKey = (troops: readonly UnitStack[]) =>
  combatStacks(troops)
    .map((s) => `${s.unitType}${s.tier}:${s.count}`)
    .sort()
    .join(',');

/** The player's latest scout report that matches `pick` (newest first; a bounded scan). */
async function latestScout<T>(db: PrismaClient, playerId: string, needle: string, pick: (data: ReturnType<typeof reportDataSchema.parse>) => T | null) {
  const rows = await db.report.findMany({ where: { playerId, kind: 'scout', data: { contains: needle } }, orderBy: { createdAt: 'desc' }, take: 20 });
  for (const row of rows) {
    const parsed = reportDataSchema.safeParse(JSON.parse(row.data));
    if (!parsed.success) continue;
    const value = pick(parsed.data);
    if (value) return { row, value };
  }
  return null;
}

export async function battlePreview(
  db: PrismaClient,
  limiter: PreviewLimiter,
  playerId: string,
  request: BattlePreviewRequest,
  at: Date,
  deps: { world: World; timeScale: number },
): Promise<PreviewOutcome> {
  const now = at.getTime();
  if (!limiter.allow(playerId, now)) return { ok: false, status: 429, body: { error: 'preview_rate_limited' } };

  const city = await db.city.findUnique({ where: { playerId }, include: { troops: true, player: { select: { faction: true } } } });
  if (!city) return { ok: false, status: 409, body: { error: 'no_city' } };

  // Troops: combat units the city really has (same rule as sending the march).
  const troops = combatStacks(request.troops);
  if (troops.length === 0) return blocked('no_troops');
  for (const s of troops) {
    const have = city.troops.find((t) => t.unitType === s.unitType && t.tier === s.tier && isUnitType(t.unitType) && isTier(t.tier))?.count ?? 0;
    if (s.count > have) return blocked('exceeds_available');
  }

  const { x, y } = request.target;
  const fog = await loadVisibleFog(db, playerId, deps.world);
  if (!isRevealed(fog, deps.world, x, y)) return blocked('not_visible');

  const attackerMods = modsOf(city.player.faction);
  const fort = await db.fortress.findFirst({ where: { x, y } });
  const camp = fort ? null : await db.ashCamp.findUnique({ where: { x_y: { x, y } } });
  const cities = fort || camp ? [] : await db.city.findMany({ where: { x: { gte: x - 1, lte: x }, y: { gte: y - 1, lte: y } } });
  const targetCity = cities.find((c) => coversCity(c, { x, y })) ?? null;
  if (targetCity && targetCity.id === city.id) return blocked('own_target');
  if (!fort && !camp && !targetCity) return blocked('nothing_to_attack');

  // Camp: public garrison of its level, one exact scenario.
  if (camp) {
    const key = `${playerId}|${x},${y}|camp${camp.level}|${troopKey(troops)}`;
    const cached = limiter.get(key, now);
    if (cached) return { ok: true, value: cached };
    const outcome = previewBattle(troops, previewScenarios(campGarrison(camp.level), true), attackerMods, modsOf(null), COMBAT.woundedShare.attackerPve);
    const value: BattlePreviewResponse = { known: true, basis: 'config', ...outcome };
    limiter.set(key, now, value);
    return { ok: true, value };
  }

  // City or fortress: only the player's own latest scout report of the SAME target.
  const scout = targetCity
    ? await latestScout(db, playerId, `"cityId":"${targetCity.id}"`, (d) =>
        d.kind === 'scout' && d.city?.cityId === targetCity.id ? { stacks: d.city.troops, faction: d.city.faction as string | null, playerHeld: true } : null,
      )
    : await latestScout(db, playerId, `"zone":"${fort!.zone}"`, (d) =>
        d.kind === 'scout' && d.fortress?.zone === fort!.zone ? { stacks: d.fortress.garrison, faction: null, playerHeld: d.fortress.owner !== null } : null,
      );
  if (!scout) return { ok: true, value: UNKNOWN };

  const key = `${playerId}|${x},${y}|${scout.row.id}|${troopKey(troops)}`;
  const cached = limiter.get(key, now);
  if (cached) return { ok: true, value: cached };
  const woundedShare = scout.value.playerHeld ? COMBAT.woundedShare.attackerPvp : COMBAT.woundedShare.attackerPve;
  const outcome = previewBattle(troops, previewScenarios(scout.value.stacks, false), attackerMods, modsOf(scout.value.faction), woundedShare);
  const value: BattlePreviewResponse = {
    known: true,
    basis: 'scout',
    scoutedAt: scout.row.createdAt.toISOString(),
    stale: (now - scout.row.createdAt.getTime()) * deps.timeScale > BATTLE_PREVIEW.staleAfterGameMs,
    ...outcome,
  };
  limiter.set(key, now, value);
  return { ok: true, value };
}
