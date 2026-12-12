import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { CHAPTERS, chapterById, devQuestSourcesSchema, goalProgress, questById, questClaimRequestSchema, type InventoryChangedEvent } from '@nusantarax/shared';
import { requirePlayer } from '../auth/session';
import { parseInput, sendError } from '../http';
import { readInventory } from '../items/store';
import { createCityHandler, refused, type CityRouteDeps } from '../routes/cityMutation';
import { claimQuestReward, evaluateQuests, questsView, startQuestsForNewCity } from './engine';
import { progressSourceRows, progressState } from './sources';

/**
 * Quest routes (Phase 11E-1), through createCityHandler (world + city catch-up first, so building
 * levels are current), then evaluation from stored data:
 * - GET  /api/quests                         → { city, quests }
 * - POST /api/quests/claim { kind, id, idempotencyKey } → { city, items, survivors, quests }
 */
export function registerQuestRoutes(app: FastifyInstance, deps: CityRouteDeps): void {
  const handle = createCityHandler(app, deps);

  app.get('/api/quests', async (request, reply) =>
    handle(request, reply, async ({ tx, playerId, at }) => {
      await evaluateQuests(tx, playerId, at);
      return { ok: true, extra: { quests: await questsView(tx, playerId) } };
    }),
  );

  app.post('/api/quests/claim', async (request, reply) => {
    const body = parseInput(questClaimRequestSchema, request.body, reply);
    if (!body) return reply;
    return handle(request, reply, async ({ tx, playerId, cityId, at, afterCommit }) => {
      await evaluateQuests(tx, playerId, at);
      const outcome = await claimQuestReward(tx, playerId, cityId, body.kind, body.id, at);
      if (!outcome.ok) {
        return refused(409, {
          error: 'quest_blocked',
          reason: outcome.reason,
          ...(outcome.survivors !== undefined ? { survivors: outcome.survivors } : {}),
          ...(outcome.room !== undefined ? { room: outcome.room } : {}),
        });
      }
      if (outcome.items.length > 0) {
        const inventory = await readInventory(tx, playerId);
        const event: InventoryChangedEvent = { added: outcome.items, removed: [], source: 'quest', unseen: inventory.unseen };
        afterCommit(() => app.notifyInventory(playerId, event));
      }
      return { ok: true, extra: { items: outcome.items, survivors: outcome.survivors, quests: await questsView(tx, playerId) } };
    });
  });
}

const questIdSchema = z.object({ questId: z.string().min(1).max(64) });
const chapterIdSchema = z.object({ chapterId: z.string().min(1).max(64) });

/** Development only (devTools): complete or reset quests, open a chapter, see a quest's sources. */
export function registerDevQuestRoutes(app: FastifyInstance, deps: CityRouteDeps): void {
  const handle = createCityHandler(app, deps);
  const { prisma } = deps;

  app.post('/api/dev/quests/complete', async (request, reply) => {
    const body = parseInput(questIdSchema, request.body, reply);
    if (!body) return reply;
    return handle(request, reply, async ({ tx, playerId, at }) => {
      await tx.questState.updateMany({ where: { playerId, questId: body.questId, completedAt: null }, data: { completedAt: at } });
      await evaluateQuests(tx, playerId, at);
      return { ok: true, extra: { quests: await questsView(tx, playerId) } };
    });
  });

  app.post('/api/dev/quests/reset', async (request, reply) =>
    handle(request, reply, async ({ tx, playerId, at }) => {
      await tx.questState.deleteMany({ where: { playerId } });
      await tx.chapterState.deleteMany({ where: { playerId } });
      await startQuestsForNewCity(tx, playerId, at);
      await evaluateQuests(tx, playerId, at);
      return { ok: true, extra: { quests: await questsView(tx, playerId) } };
    }),
  );

  /** Opens a chapter: earlier chapters are marked done without rewards (like a migration). */
  app.post('/api/dev/quests/open-chapter', async (request, reply) => {
    const body = parseInput(chapterIdSchema, request.body, reply);
    if (!body) return reply;
    const target = chapterById(body.chapterId);
    if (!target) return sendError(reply, 400, 'validation_failed');
    return handle(request, reply, async ({ tx, playerId, at }) => {
      await tx.questState.deleteMany({ where: { playerId } });
      await tx.chapterState.deleteMany({ where: { playerId } });
      for (const chapter of CHAPTERS) {
        const before = CHAPTERS.indexOf(chapter) < CHAPTERS.indexOf(target);
        await tx.chapterState.create({ data: { playerId, chapterId: chapter.id, openedAt: at, ...(before ? { completedAt: at, migrated: true } : {}) } });
        for (const quest of chapter.quests) {
          await tx.questState.create({ data: { playerId, questId: quest.id, chapterId: chapter.id, activatedAt: at, ...(before ? { completedAt: at, migrated: true } : {}) } });
        }
        if (!before) break;
      }
      await evaluateQuests(tx, playerId, at);
      return { ok: true, extra: { quests: await questsView(tx, playerId) } };
    });
  });

  app.get('/api/dev/quests/:questId/sources', async (request, reply) => {
    const player = await requirePlayer(prisma, request, reply);
    if (!player) return reply;
    const params = parseInput(questIdSchema, request.params, reply);
    if (!params) return reply;
    const def = questById(params.questId);
    const state = await prisma.questState.findUnique({ where: { playerId_questId: { playerId: player.id, questId: params.questId } } });
    const found = await progressState(prisma, player.id);
    if (!def || !state || !found) return sendError(reply, 404, 'not_found');
    const rows = await progressSourceRows(prisma, player.id, found.cityId, state.activatedAt);
    const p = goalProgress(def.goal, found.state, rows.map((r) => r.row), state.activatedAt.getTime());
    const counted = rows.filter((r) => goalProgress(def.goal, found.state, [r.row], state.activatedAt.getTime()).value > 0);
    return reply.send(
      devQuestSourcesSchema.parse({
        questId: def.id,
        since: state.activatedAt.toISOString(),
        value: p.value,
        target: p.target,
        rows: counted.map((r) => ({ kind: r.source, at: new Date(r.row.at).toISOString(), detail: r.detail })),
      }),
    );
  });
}
