import type { FastifyInstance } from 'fastify';
import { useItemRequestSchema, type InventoryChangedEvent, type ItemStack } from '@nusantarax/shared';
import { requirePlayer } from '../auth/session';
import { parseInput } from '../http';
import { createCityHandler, refused, type CityRouteDeps } from '../routes/cityMutation';
import { markInventorySeen, readInventory } from './store';
import { useItem } from './use';

/** A unique-index race on the idempotency key (two identical requests in parallel). */
const isDuplicateKey = (error: unknown) => (error as { code?: string } | null)?.code === 'P2002';

/**
 * Inventory routes (Phase 11B-1):
 * - GET  /api/inventory       items and badge count
 * - POST /api/inventory/seen  opened: the badge resets
 * - POST /api/inventory/use   resource packs and chests (speedups are used on a queue, 11B-2)
 */
export function registerItemRoutes(app: FastifyInstance, deps: CityRouteDeps): void {
  const { prisma, now, timeScale } = deps;
  const handle = createCityHandler(app, deps);

  app.get('/api/inventory', async (request, reply) => {
    const player = await requirePlayer(prisma, request, reply);
    if (!player) return reply;
    return reply.send(await readInventory(prisma, player.id));
  });

  app.post('/api/inventory/seen', async (request, reply) => {
    const player = await requirePlayer(prisma, request, reply);
    if (!player) return reply;
    await markInventorySeen(prisma, player.id, now());
    return reply.send(await readInventory(prisma, player.id));
  });

  app.post('/api/inventory/use', async (request, reply) => {
    const body = parseInput(useItemRequestSchema, request.body, reply);
    if (!body) return reply;
    const run = () =>
      handle(request, reply, async ({ tx, playerId, cityId, at, afterCommit }) => {
        const outcome = await useItem(tx, { playerId, cityId, at, timeScale, rng: deps.rng }, body);
        if (!outcome.ok) return refused(409, { error: 'item_blocked', reason: outcome.reason });
        const inventory = await readInventory(tx, playerId);
        if (!outcome.replayed) {
          const added: ItemStack[] = outcome.result.kind === 'chest' ? outcome.result.items : [];
          const event: InventoryChangedEvent = {
            added,
            removed: [{ itemId: outcome.itemId, count: outcome.count }],
            source: outcome.result.kind === 'chest' ? 'chest_open' : 'resource_pack',
            unseen: inventory.unseen,
          };
          afterCommit(() => app.notifyInventory(playerId, event));
        }
        return { ok: true, extra: { itemId: outcome.itemId, count: outcome.count, result: outcome.result, inventory, replayed: outcome.replayed } };
      });
    try {
      return await run();
    } catch (error) {
      // The same key committed by a parallel request first: replay its stored result.
      if (isDuplicateKey(error)) return run();
      throw error;
    }
  });
}
