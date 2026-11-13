import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { devItemsRequestSchema, devStarterPackRequestSchema, isItemId, ITEM_SOURCES, STARTER_PACK, usernameKey, type DevItemLedgerResponse, type ItemSource } from '@nusantarax/shared';
import { requirePlayer } from '../auth/session';
import { parseInput, sendError } from '../http';
import type { PrismaClient } from '../generated/prisma/client';
import { changeItem, grantItems, itemCount, readInventory } from './store';

const ledgerQuerySchema = z.object({ username: z.string().min(1).max(32).optional() });

/**
 * Developer item tools (Phase 11B-1, only with devTools): add/remove items of any account (bots
 * included), give the starter pack again, read the ledger. Every change is written to the ledger
 * as a "dev" operation.
 */
export function registerDevItemRoutes(app: FastifyInstance, deps: { prisma: PrismaClient; now: () => Date }): void {
  const { prisma, now } = deps;

  /** The named account, or the caller. */
  async function target(request: Parameters<typeof requirePlayer>[1], reply: Parameters<typeof requirePlayer>[2], username?: string) {
    const me = await requirePlayer(prisma, request, reply);
    if (!me) return null;
    if (!username) return { id: me.id, username: me.username };
    const player = await prisma.player.findUnique({ where: { usernameKey: usernameKey(username) }, select: { id: true, username: true } });
    if (!player) {
      await sendError(reply, 404, 'not_found');
      return null;
    }
    return player;
  }

  app.post('/api/dev/items', async (request, reply) => {
    const body = parseInput(devItemsRequestSchema, request.body, reply);
    if (!body) return reply;
    const player = await target(request, reply, body.username);
    if (!player) return reply;
    const inventory = await prisma.$transaction(async (tx) => {
      const at = now();
      // Removing never goes below zero.
      const delta = body.delta < 0 ? -Math.min(-body.delta, await itemCount(tx, player.id, body.itemId)) : body.delta;
      if (delta !== 0) {
        const op = await tx.itemOperation.create({ data: { playerId: player.id, kind: 'dev', source: 'dev', result: JSON.stringify({ itemId: body.itemId, delta }), createdAt: at } });
        await changeItem(tx, player.id, body.itemId, delta, op.id, at);
      }
      return readInventory(tx, player.id);
    });
    if (body.delta > 0) app.notifyInventory(player.id, { added: [{ itemId: body.itemId, count: body.delta }], removed: [], source: 'dev', unseen: inventory.unseen });
    return reply.send({ username: player.username, ...inventory });
  });

  app.post('/api/dev/items/starter-pack', async (request, reply) => {
    const body = parseInput(devStarterPackRequestSchema, request.body, reply);
    if (!body) return reply;
    const player = await target(request, reply, body.username);
    if (!player) return reply;
    const inventory = await prisma.$transaction(async (tx) => {
      // No idempotency key: dev may give it again and again (the real grant key stays untouched).
      await grantItems(tx, player.id, STARTER_PACK, 'starter_pack', now(), { kind: 'grant' });
      return readInventory(tx, player.id);
    });
    app.notifyInventory(player.id, { added: [...STARTER_PACK], removed: [], source: 'starter_pack', unseen: inventory.unseen });
    return reply.send({ username: player.username, ...inventory });
  });

  app.get('/api/dev/items/ledger', async (request, reply) => {
    const query = parseInput(ledgerQuerySchema, request.query, reply);
    if (!query) return reply;
    const player = await target(request, reply, query.username);
    if (!player) return reply;
    const rows = await prisma.itemLedger.findMany({ where: { playerId: player.id }, include: { operation: true }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 100 });
    const body: DevItemLedgerResponse = {
      username: player.username,
      entries: rows
        .filter((r) => isItemId(r.itemId))
        .map((r) => ({
          at: r.createdAt.toISOString(),
          itemId: r.itemId as never,
          delta: r.delta,
          balance: r.balance,
          source: ((ITEM_SOURCES as readonly string[]).includes(r.operation.source) ? r.operation.source : 'dev') as ItemSource,
          reference: r.operation.reference,
        })),
    };
    return reply.send(body);
  });
}
