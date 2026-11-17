import type { FastifyInstance } from 'fastify';
import {
  buildSlotParamsSchema,
  freeFinishRequestSchema,
  speedupAutoRequestSchema,
  speedupPreviewRequestSchema,
  speedupRequestSchema,
  type InventoryChangedEvent,
} from '@nusantarax/shared';
import { freeFinish, previewSpeedup, useAutoSpeedup, useSpeedup, type SpeedupOutcome } from '../city/speedup';
import { readInventory } from '../items/store';
import { parseInput } from '../http';
import { createCityHandler, refused, type CityRouteDeps, type MutationContext, type MutationResult } from './cityMutation';

/** A unique-index race on the idempotency key (two identical requests in parallel). */
const isDuplicateKey = (error: unknown) => (error as { code?: string } | null)?.code === 'P2002';

/**
 * Speedups and free finish (Phase 11B-2):
 * - POST /api/city/speedup/preview        chosen items or an automatic mode; changes nothing
 * - POST /api/city/speedup                use chosen items on a queue
 * - POST /api/city/speedup/auto           server-chosen items (`expect` = confirmed preview)
 * - POST /api/city/queue/:slot/free-finish build with ≤ QUEUES.freeFinishSeconds game time left
 * Every one runs after the world and city catch-up of createCityHandler.
 */
export function registerSpeedupRoutes(app: FastifyInstance, deps: CityRouteDeps): void {
  const { timeScale } = deps;
  const handle = createCityHandler(app, deps);

  /** Applies an outcome: completions go out in `city:updated`, used items in `inventory:changed`. */
  async function finish(context: MutationContext, outcome: SpeedupOutcome, notifyItems: boolean): Promise<MutationResult> {
    if (!outcome.ok) return refused(409, { error: 'speedup_blocked', reason: outcome.reason, ...(outcome.preview ? { preview: outcome.preview } : {}) });
    context.addCompleted(outcome.completed);
    if (notifyItems && !outcome.replayed && outcome.preview.items.length > 0) {
      const inventory = await readInventory(context.tx, context.playerId);
      const event: InventoryChangedEvent = { added: [], removed: outcome.preview.items, source: 'speedup', unseen: inventory.unseen };
      context.afterCommit(() => app.notifyInventory(context.playerId, event));
    }
    return { ok: true, extra: { preview: outcome.preview, replayed: outcome.replayed } };
  }

  const retrying = async (run: () => Promise<unknown>) => {
    try {
      return await run();
    } catch (error) {
      // The same key committed by a parallel request first: replay its stored result.
      if (isDuplicateKey(error)) return run();
      throw error;
    }
  };

  app.post('/api/city/speedup/preview', async (request, reply) => {
    const body = parseInput(speedupPreviewRequestSchema, request.body, reply);
    if (!body) return reply;
    return handle(request, reply, async (context) => {
      const outcome = await previewSpeedup({ ...context, timeScale }, body.queue, 'mode' in body ? { mode: body.mode } : { items: body.items });
      return finish(context, outcome, false);
    });
  });

  app.post('/api/city/speedup', async (request, reply) => {
    const body = parseInput(speedupRequestSchema, request.body, reply);
    if (!body) return reply;
    return retrying(() =>
      handle(request, reply, async (context) => finish(context, await useSpeedup({ ...context, timeScale }, body.queue, body.items, body.idempotencyKey), true)),
    );
  });

  app.post('/api/city/speedup/auto', async (request, reply) => {
    const body = parseInput(speedupAutoRequestSchema, request.body, reply);
    if (!body) return reply;
    return retrying(() =>
      handle(request, reply, async (context) =>
        finish(context, await useAutoSpeedup({ ...context, timeScale }, body.queue, body.mode, body.expect, body.idempotencyKey), true),
      ),
    );
  });

  app.post('/api/city/queue/:slot/free-finish', async (request, reply) => {
    const params = parseInput(buildSlotParamsSchema, request.params, reply);
    if (!params) return reply;
    const body = parseInput(freeFinishRequestSchema, request.body, reply);
    if (!body) return reply;
    return retrying(() =>
      handle(request, reply, async (context) => finish(context, await freeFinish({ ...context, timeScale }, params.slot, body.idempotencyKey), false)),
    );
  });
}
