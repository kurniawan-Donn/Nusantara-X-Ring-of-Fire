import { ACHIEVEMENTS, achievementById, achievementsProgress, type AchievementView, type ItemStack } from '@nusantarax/shared';
import type { Db } from '../city/engine';
import { grantItems } from '../items/store';
import { progressRows } from './sources';

/**
 * Achievements (Phase 11E-3): lifetime counters from stored rows (all of them, `since` = epoch);
 * claims stored in AchievementClaim, rewards granted with the fixed key `achv:{id}:{tier}`.
 * Evaluated on GET /api/quests and on claims only (not in the debounced refresh: lifetime rows).
 */
export async function achievementsView(db: Db, playerId: string, cityId: string): Promise<AchievementView[]> {
  const rows = await progressRows(db, playerId, cityId, new Date(0));
  const claims = await db.achievementClaim.findMany({ where: { playerId }, select: { achievementId: true, tier: true } });
  const claimed = new Set(claims.map((c) => `${c.achievementId}:${c.tier}`));
  return achievementsProgress(rows).map((p) => {
    const def = achievementById(p.id)!;
    return { id: p.id, value: p.value, tiers: def.tiers.map((t, i) => ({ target: t.target, reached: p.reached.includes(i), claimed: claimed.has(`${p.id}:${i}`) })) };
  });
}

export type AchievementClaimOutcome = { ok: true; items: ItemStack[] } | { ok: false; reason: 'unknown' | 'not_done' | 'already_claimed' | 'locked' };

/** Claims `<id>:<tier>`; tiers are claimed in order (an earlier unclaimed tier → `locked`). */
export async function claimAchievement(db: Db, playerId: string, cityId: string, ref: string, at: Date): Promise<AchievementClaimOutcome> {
  const [id, tierText] = ref.split(':');
  const def = id ? achievementById(id) : undefined;
  const tier = Number(tierText);
  if (!def || !Number.isInteger(tier) || tier < 0 || tier >= def.tiers.length) return { ok: false, reason: 'unknown' };
  const view = (await achievementsView(db, playerId, cityId)).find((a) => a.id === def.id)!;
  const state = view.tiers[tier]!;
  if (state.claimed) return { ok: false, reason: 'already_claimed' };
  if (!state.reached) return { ok: false, reason: 'not_done' };
  if (view.tiers.slice(0, tier).some((t) => !t.claimed)) return { ok: false, reason: 'locked' };
  const items = [...def.tiers[tier]!.reward];
  await db.achievementClaim.create({ data: { playerId, achievementId: def.id, tier, claimedAt: at } });
  await grantItems(db, playerId, items, 'achievement', at, { idempotencyKey: `achv:${def.id}:${tier}`, reference: `${def.id} tier ${tier + 1}` });
  return { ok: true, items };
}

export const ACHIEVEMENT_COUNT = ACHIEVEMENTS.length;
