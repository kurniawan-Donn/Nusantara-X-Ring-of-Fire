import {
  CHAPTERS,
  chapterById,
  chapterComplete,
  goalProgress,
  goalTarget,
  lodgeCapacity,
  migrationSkips,
  questById,
  type ChapterDef,
  type ItemStack,
  type QuestBlockReason,
  type QuestReward,
  type QuestsResponse,
  type DailyView,
  type AchievementView,
} from '@nusantarax/shared';
import type { Db } from '../city/engine';
import { grantItems } from '../items/store';
import { grantSurvivors, lodgeLevelOf } from '../survivors/store';
import { progressRows, progressState } from './sources';

/**
 * Chapter quests (Phase 11E-1). Rules:
 * - progress comes from stored data only (quests/sources.ts); `progress` columns are a cache;
 * - count goals count rows from `activatedAt` (the chapter opening), never earlier;
 * - a chapter completes when every REQUIRED quest is done (change 1); that opens the next chapter
 *   and its reward; optional quests can be done and claimed at any time;
 * - rewards are claimed by hand with fixed idempotency keys (`quest:{id}`, `chapter:{id}`).
 */

export type NewlyDone = { kind: 'quest' | 'chapter'; id: string }[];

/** Opens a chapter: its state row and every quest, active from `at`. */
async function openChapter(db: Db, playerId: string, chapter: ChapterDef, at: Date): Promise<void> {
  await db.chapterState.create({ data: { playerId, chapterId: chapter.id, openedAt: at } });
  // Quests an old city had already met at migration exist already (done, no reward): keep them.
  const existing = new Set((await db.questState.findMany({ where: { playerId, chapterId: chapter.id }, select: { questId: true } })).map((q) => q.questId));
  for (const quest of chapter.quests) {
    if (!existing.has(quest.id)) await db.questState.create({ data: { playerId, questId: quest.id, chapterId: chapter.id, activatedAt: at } });
  }
}

/** A new city (after 11E): Chapter 1 opens at once (called next to planNewCity). */
export async function startQuestsForNewCity(db: Db, playerId: string, at: Date): Promise<void> {
  if ((await db.chapterState.count({ where: { playerId } })) > 0) return;
  await openChapter(db, playerId, CHAPTERS[0]!, at);
}

export interface MigrationSummary {
  playerId: string;
  /** Chapter the player is in after migration (null = every chapter skipped). */
  chapter: string | null;
  skippedChapters: string[];
  /** Quests marked done without a reward. */
  autoDone: string[];
  /** What would have been given if those rewards were paid. */
  unrewarded: { items: ItemStack[]; survivors: number };
}

const addReward = (sum: { items: ItemStack[]; survivors: number }, reward: QuestReward) => {
  for (const stack of reward.items) {
    const found = sum.items.find((s) => s.itemId === stack.itemId);
    if (found) found.count += stack.count;
    else sum.items.push({ ...stack });
  }
  sum.survivors += reward.survivors ?? 0;
};

/**
 * An old city (no quest state, existed before 11E; decision K6 with change 1): a chapter whose
 * REQUIRED quests are all state goals met now is skipped without reward (its count and optional
 * quests too); in the first chapter that is not skipped, state quests met now are done without
 * reward and the rest start now. State quests of LATER chapters met now are also stored as done
 * without reward (their chapter opens later with them already done). Idempotent: does nothing when
 * the player has quest state.
 */
export async function migrateOldPlayer(db: Db, playerId: string, at: Date): Promise<MigrationSummary | null> {
  if ((await db.chapterState.count({ where: { playerId } })) > 0) return null;
  const found = await progressState(db, playerId);
  if (!found) return null;
  const summary: MigrationSummary = { playerId, chapter: null, skippedChapters: [], autoDone: [], unrewarded: { items: [], survivors: 0 } };
  for (const chapter of CHAPTERS) {
    const { skipped, metNow } = migrationSkips(chapter, found.state);
    await db.chapterState.create({
      data: { playerId, chapterId: chapter.id, openedAt: at, ...(skipped ? { completedAt: at, migrated: true } : {}) },
    });
    for (const quest of chapter.quests) {
      const done = skipped || metNow.includes(quest.id);
      await db.questState.create({
        data: { playerId, questId: quest.id, chapterId: chapter.id, activatedAt: at, ...(done ? { completedAt: at, migrated: true, progress: goalTarget(quest.goal) } : {}) },
      });
      if (done) {
        summary.autoDone.push(quest.id);
        addReward(summary.unrewarded, quest.reward);
      }
    }
    if (!skipped) {
      summary.chapter = chapter.id;
      for (const later of CHAPTERS.slice(CHAPTERS.indexOf(chapter) + 1)) {
        for (const id of migrationSkips(later, found.state).metNow) {
          const quest = later.quests.find((q) => q.id === id)!;
          await db.questState.create({ data: { playerId, questId: id, chapterId: later.id, activatedAt: at, completedAt: at, migrated: true, progress: goalTarget(quest.goal) } });
          summary.autoDone.push(id);
          addReward(summary.unrewarded, quest.reward);
        }
      }
      return summary;
    }
    summary.skippedChapters.push(chapter.id);
    addReward(summary.unrewarded, chapter.reward);
  }
  return summary;
}

/** Start-up (index.ts): every city without quest state is an old city → migrate. Safe to run again. */
export async function syncQuests(db: Db, at: Date): Promise<MigrationSummary[]> {
  const players = await db.player.findMany({ where: { city: { isNot: null }, chapterStates: { none: {} } }, select: { id: true } });
  const out: MigrationSummary[] = [];
  for (const p of players) {
    const summary = await migrateOldPlayer(db, p.id, at);
    if (summary) out.push(summary);
  }
  return out;
}

/**
 * Start-up (index.ts), after syncQuests: brings players in a running chapter onto the current quest
 * config (v1.1.1). Quests added to an OPEN chapter get their row (active from now); chapters already
 * completed are left alone, so nobody moves back or loses a reward. Then every player with an open
 * chapter is re-evaluated, so a new state quest already met, or a lowered target already passed, is
 * done (and claimable) at once. Safe to run again.
 */
export async function syncOpenChapters(db: Db, at: Date): Promise<{ added: number; done: NewlyDone }> {
  const open = await db.chapterState.findMany({ where: { completedAt: null }, select: { playerId: true, chapterId: true } });
  let added = 0;
  const done: NewlyDone = [];
  for (const { playerId, chapterId } of open) {
    const chapter = chapterById(chapterId);
    if (!chapter) continue;
    const existing = new Set((await db.questState.findMany({ where: { playerId, chapterId }, select: { questId: true } })).map((q) => q.questId));
    for (const quest of chapter.quests) {
      if (existing.has(quest.id)) continue;
      await db.questState.create({ data: { playerId, questId: quest.id, chapterId, activatedAt: at } });
      added++;
    }
  }
  for (const playerId of new Set(open.map((c) => c.playerId))) done.push(...(await evaluateQuests(db, playerId, at)));
  return { added, done };
}

/**
 * Re-evaluates a player's quests from stored data: caches progress, marks quests done, completes
 * chapters whose required quests are done and opens the next one (its state quests may be done at
 * once). Never gives rewards. Returns what became done.
 */
export async function evaluateQuests(db: Db, playerId: string, at: Date): Promise<NewlyDone> {
  const found = await progressState(db, playerId);
  if (!found) return [];
  // Safety net: a city without quest state is an old city (start-up sync not run yet).
  if ((await db.chapterState.count({ where: { playerId } })) === 0) await migrateOldPlayer(db, playerId, at);
  const newlyDone: NewlyDone = [];
  for (let guard = 0; guard <= CHAPTERS.length; guard++) {
    const quests = await db.questState.findMany({ where: { playerId } });
    const open = quests.filter((s) => s.completedAt === null);
    const since = open.reduce((m, s) => Math.min(m, s.activatedAt.getTime()), Infinity);
    const rows = Number.isFinite(since) ? await progressRows(db, playerId, found.cityId, new Date(since)) : [];
    const done = new Set(quests.filter((s) => s.completedAt !== null).map((s) => s.questId));
    for (const s of open) {
      const def = questById(s.questId);
      if (!def) continue;
      const p = goalProgress(def.goal, found.state, rows, s.activatedAt.getTime(), at.getTime() + 1);
      if (p.done) {
        await db.questState.update({ where: { id: s.id }, data: { progress: p.value, completedAt: at } });
        done.add(s.questId);
        newlyDone.push({ kind: 'quest', id: s.questId });
      } else if (p.value !== s.progress) await db.questState.update({ where: { id: s.id }, data: { progress: p.value } });
    }
    const chapters = await db.chapterState.findMany({ where: { playerId } });
    let opened = false;
    for (const c of chapters) {
      if (c.completedAt !== null) continue;
      const def = chapterById(c.chapterId);
      if (!def || !chapterComplete(def, (id) => done.has(id))) continue;
      await db.chapterState.update({ where: { id: c.id }, data: { completedAt: at } });
      newlyDone.push({ kind: 'chapter', id: c.chapterId });
      const next = CHAPTERS[CHAPTERS.indexOf(def) + 1];
      if (next && !chapters.some((x) => x.chapterId === next.id)) {
        await openChapter(db, playerId, next, at);
        opened = true;
      }
    }
    if (!opened) break;
  }
  return newlyDone;
}

/** The player's quest view (GET /api/quests and pushes): chapters, quests of open chapters, claimable count. */
export async function questsView(db: Db, playerId: string, daily: DailyView | null = null, achievements: AchievementView[] = []): Promise<QuestsResponse> {
  const [chapters, quests] = await Promise.all([db.chapterState.findMany({ where: { playerId } }), db.questState.findMany({ where: { playerId } })]);
  const byChapter = new Map(chapters.map((c) => [c.chapterId, c]));
  // Quests of chapters not open yet (met before 11E by an old city) stay hidden until their chapter opens.
  const visible = quests.filter((s) => byChapter.has(s.chapterId));
  let claimable = 0;
  const chapterViews = CHAPTERS.map((def) => {
    const c = byChapter.get(def.id);
    const status = !c ? 'locked' : c.claimedAt ? 'claimed' : c.migrated ? 'migrated' : c.completedAt ? 'complete' : 'open';
    if (status === 'complete') claimable++;
    return { id: def.id, status, openedAt: c ? c.openedAt.toISOString() : null } as const;
  });
  const questViews = visible.flatMap((s) => {
    const def = questById(s.questId);
    if (!def) return [];
    const status = s.claimedAt ? 'claimed' : s.migrated ? 'migrated' : s.completedAt ? 'done' : 'active';
    if (status === 'done') claimable++;
    const target = goalTarget(def.goal);
    return [{ id: s.questId, chapterId: s.chapterId, status, value: s.completedAt ? target : s.progress, target, activatedAt: s.activatedAt.toISOString() } as const];
  });
  questViews.sort((a, b) => QUEST_ORDER.get(a.id)! - QUEST_ORDER.get(b.id)!);
  if (daily) claimable += daily.milestones.filter((m) => m.reached && !m.claimed).length;
  for (const a of achievements) claimable += a.tiers.filter((t) => t.reached && !t.claimed).length;
  return { chapters: chapterViews, quests: questViews, claimable, daily, achievements };
}

const QUEST_ORDER = new Map(CHAPTERS.flatMap((c) => c.quests.map((q) => q.id)).map((id, i) => [id, i]));

export type ClaimOutcome =
  | { ok: true; items: ItemStack[]; survivors: number }
  | { ok: false; reason: QuestBlockReason; survivors?: number; room?: number };

/**
 * Claims a quest or chapter reward (after evaluateQuests in the same transaction). Survivors that do
 * not fit the Lodge refuse the whole claim (`lodge_full`, change 2): nothing is given, it can be
 * claimed later. Items and survivors are granted with the fixed key `{kind}:{id}`.
 */
export async function claimQuestReward(db: Db, playerId: string, cityId: string, kind: 'quest' | 'chapter', id: string, at: Date): Promise<ClaimOutcome> {
  const def = kind === 'quest' ? questById(id) : chapterById(id);
  if (!def) return { ok: false, reason: 'unknown' };
  const row = kind === 'quest' ? await db.questState.findUnique({ where: { playerId_questId: { playerId, questId: id } } }) : await db.chapterState.findUnique({ where: { playerId_chapterId: { playerId, chapterId: id } } });
  if (!row) return { ok: false, reason: 'locked' };
  if (row.claimedAt) return { ok: false, reason: 'already_claimed' };
  if (row.migrated) return { ok: false, reason: 'migrated_no_reward' };
  if (!row.completedAt) return { ok: false, reason: 'not_done' };
  const reward = def.reward;
  const survivors = reward.survivors ?? 0;
  if (survivors > 0) {
    const city = await db.city.findUniqueOrThrow({ where: { id: cityId }, select: { survivors: true } });
    const room = Math.max(0, lodgeCapacity(await lodgeLevelOf(db, cityId)) - city.survivors);
    if (room < survivors) return { ok: false, reason: 'lodge_full', survivors, room };
  }
  const key = `${kind}:${id}`;
  if (reward.items.length > 0) await grantItems(db, playerId, reward.items, 'quest', at, { idempotencyKey: key, reference: id });
  if (survivors > 0) await grantSurvivors(db, cityId, survivors, 'quest', at, { idempotencyKey: key, reference: id });
  if (kind === 'quest') await db.questState.update({ where: { playerId_questId: { playerId, questId: id } }, data: { claimedAt: at } });
  else await db.chapterState.update({ where: { playerId_chapterId: { playerId, chapterId: id } }, data: { claimedAt: at } });
  return { ok: true, items: [...reward.items], survivors };
}
