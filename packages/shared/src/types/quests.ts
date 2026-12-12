import { z } from 'zod';
import { QUEST_BLOCK_REASONS } from '../config/quests';
import { itemStackSchema } from './items';

/** Quests, chapters (Phase 11E-1) API types. Definitions come from config/quests.ts; this is the per-player state. */

export const QUEST_STATUSES = ['active', 'done', 'claimed', 'migrated'] as const;
export type QuestStatus = (typeof QUEST_STATUSES)[number];
export const CHAPTER_STATUSES = ['locked', 'open', 'complete', 'claimed', 'migrated'] as const;
export type ChapterStatus = (typeof CHAPTER_STATUSES)[number];

export const questViewSchema = z.object({
  id: z.string(),
  chapterId: z.string(),
  status: z.enum(QUEST_STATUSES),
  value: z.number(),
  target: z.number(),
  /** ISO: count goals count stored rows from this moment. */
  activatedAt: z.string(),
});
export type QuestView = z.infer<typeof questViewSchema>;

export const chapterViewSchema = z.object({
  id: z.string(),
  status: z.enum(CHAPTER_STATUSES),
  openedAt: z.string().nullable(),
});
export type ChapterView = z.infer<typeof chapterViewSchema>;

export const questsResponseSchema = z.object({
  chapters: z.array(chapterViewSchema),
  /** Quests of the open chapters (and earlier ones not claimed yet). */
  quests: z.array(questViewSchema),
  /** Rewards ready to claim (badge). */
  claimable: z.number().int(),
});
export type QuestsResponse = z.infer<typeof questsResponseSchema>;

export const questClaimRequestSchema = z.object({
  kind: z.enum(['quest', 'chapter']),
  id: z.string().min(1).max(64),
  idempotencyKey: z.string().min(8).max(64).regex(/^[A-Za-z0-9_-]+$/),
});
export type QuestClaimRequest = z.infer<typeof questClaimRequestSchema>;

export const questClaimResponseSchema = z.object({
  items: z.array(itemStackSchema),
  survivors: z.number().int(),
  quests: questsResponseSchema,
});
export type QuestClaimResponse = z.infer<typeof questClaimResponseSchema>;

export const questBlockedSchema = z.object({
  error: z.literal('quest_blocked'),
  reason: z.enum(QUEST_BLOCK_REASONS),
  /** lodge_full: survivors in the reward and room left in the Lodge. */
  survivors: z.number().int().optional(),
  room: z.number().int().optional(),
});

/** Socket `quests:changed`: something became done or claimable; refetch GET /api/quests. */
export interface QuestsChangedEvent {
  /** Quests and chapters newly done (for toasts). */
  newlyDone: { kind: 'quest' | 'chapter'; id: string }[];
  claimable: number;
}

/** Development: where a quest's progress comes from (the rows counted). */
export const devQuestSourcesSchema = z.object({
  questId: z.string(),
  since: z.string(),
  value: z.number(),
  target: z.number(),
  rows: z.array(z.object({ kind: z.string(), at: z.string(), detail: z.string() })),
});
