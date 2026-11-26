import type { FastifyInstance } from 'fastify';
import { checkTrade, devMarketLedgerResponseSchema, levelOf, marketTradeRequestSchema } from '@nusantarax/shared';
import { requirePlayer } from '../auth/session';
import { parseInput, sendError } from '../http';
import { createCityHandler, refused, type CityRouteDeps } from '../routes/cityMutation';
import { currentGameDay, tradeView, usedValueOn } from './store';

/**
 * Ember Market routes (Phase 11D). One transaction (createCityHandler): world + city catch-up (the
 * production is settled to now) → checks (Market, quota of today's game day, stock, Warehouse room)
 * → resources moved → ledger row. A repeated idempotency key returns the city without trading again.
 * - POST /api/city/market/trade { from, to, amount, idempotencyKey }
 */
export function registerMarketRoutes(app: FastifyInstance, deps: CityRouteDeps): void {
  const handle = createCityHandler(app, deps);

  app.post('/api/city/market/trade', async (request, reply) => {
    const body = parseInput(marketTradeRequestSchema, request.body, reply);
    if (!body) return reply;
    return handle(request, reply, async ({ tx, state, cityId, at }) => {
      if (await tx.marketTrade.findUnique({ where: { cityId_idempotencyKey: { cityId, idempotencyKey: body.idempotencyKey } } })) return { ok: true };
      const { day } = await currentGameDay(tx, at, deps.timeScale);
      const check = checkTrade({
        level: levelOf(state.buildings, 'ember_market'),
        amounts: state.resources,
        capacity: state.capacity,
        usedValue: await usedValueOn(tx, cityId, day),
        from: body.from,
        to: body.to,
        amount: body.amount,
      });
      if (!check.ok) {
        return refused(409, {
          error: 'market_blocked',
          reason: check.reason,
          ...(check.quotaLeft !== undefined ? { quotaLeft: check.quotaLeft } : {}),
          ...(check.maxAmount !== undefined ? { maxAmount: check.maxAmount } : {}),
        });
      }
      await tx.resources.update({
        where: { cityId },
        data: { [body.from]: { decrement: body.amount }, [body.to]: { increment: check.received } },
      });
      await tx.marketTrade.create({
        data: {
          cityId,
          gameDay: day,
          fromResource: body.from,
          toResource: body.to,
          amount: body.amount,
          received: check.received,
          value: check.value,
          feeValue: check.feeValue,
          idempotencyKey: body.idempotencyKey,
          createdAt: at,
        },
      });
      return { ok: true };
    });
  });
}

/** Development only (devTools): reset today's quota, read the ledger. */
export function registerDevMarketRoutes(app: FastifyInstance, deps: CityRouteDeps): void {
  const handle = createCityHandler(app, deps);
  const { prisma } = deps;

  app.post('/api/dev/market/reset', async (request, reply) =>
    handle(request, reply, async ({ tx, cityId, at }) => {
      const { day } = await currentGameDay(tx, at, deps.timeScale);
      await tx.marketTrade.deleteMany({ where: { cityId, gameDay: day } });
      return { ok: true };
    }),
  );

  app.get('/api/dev/market/ledger', async (request, reply) => {
    const player = await requirePlayer(prisma, request, reply);
    if (!player) return reply;
    const city = await prisma.city.findUnique({ where: { playerId: player.id }, select: { id: true } });
    if (!city) return sendError(reply, 409, 'no_city');
    const { day } = await currentGameDay(prisma, deps.now(), deps.timeScale);
    const rows = await prisma.marketTrade.findMany({ where: { cityId: city.id }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 100 });
    const entries = rows.flatMap((r) => {
      const v = tradeView(r);
      return v ? [{ ...v, gameDay: r.gameDay, value: r.value, feeValue: r.feeValue }] : [];
    });
    return reply.send(devMarketLedgerResponseSchema.parse({ gameDay: day, entries }));
  });
}

