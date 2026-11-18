import type { FastifyInstance } from 'fastify';
import {
  assignWorkersRequestSchema,
  autoAssignPlan,
  autoAssignRequestSchema,
  autoSettingsRequestSchema,
  checkAssign,
  devSurvivorLedgerResponseSchema,
  devSurvivorNextRequestSchema,
  devSurvivorsRequestSchema,
  devWorkersRequestSchema,
  scaleDuration,
  type AutoAssignPriority,
  type CityState,
  type SurvivorLedgerEntry,
} from '@nusantarax/shared';
import type { Db } from '../city/engine';
import { requirePlayer } from '../auth/session';
import { parseInput, sendError } from '../http';
import { createCityHandler, refused, type CityRouteDeps } from '../routes/cityMutation';
import { changeSurvivorsDev } from './store';

/**
 * Survivor routes (Phase 11C). Both run inside createCityHandler, so the city is caught up (and its
 * production settled) to now before the workers change; the new rates apply from this instant.
 * Assignments are absolute targets (a count per instance; "auto" is rebuilt from zero), so a
 * repeated request gives the same city: the idempotency key is accepted for symmetry with the
 * other intents and needs no storage.
 * - POST /api/city/survivors/assign { buildingId, workers, idempotencyKey }
 * - POST /api/city/survivors/auto   { priority, reserveIdle, idempotencyKey } (the choice is remembered per city)
 * - POST /api/city/survivors/auto-settings { priority, reserveIdle, reassign, idempotencyKey }
 *   ("Atur ulang otomatis" on/off; turning it on plans at once)
 */
export function registerSurvivorRoutes(app: FastifyInstance, deps: CityRouteDeps): void {
  const handle = createCityHandler(app, deps);

  app.post('/api/city/survivors/assign', async (request, reply) => {
    const body = parseInput(assignWorkersRequestSchema, request.body, reply);
    if (!body) return reply;
    return handle(request, reply, async ({ tx, state, playerId, afterCommit }) => {
      const check = checkAssign(state.buildings, state.survivors.total, body.buildingId, body.workers);
      if (!check.ok) return refused(409, { error: 'survivors_blocked', reason: check.reason });
      await tx.building.update({ where: { id: body.buildingId }, data: { workers: body.workers } });
      afterCommit(() => app.gameEvents.emit({ type: 'survivor_assigned', playerId, buildingId: body.buildingId, workers: body.workers }));
      return { ok: true };
    });
  });

  app.post('/api/city/survivors/auto', async (request, reply) => {
    const body = parseInput(autoAssignRequestSchema, request.body, reply);
    if (!body) return reply;
    return handle(request, reply, async ({ tx, state, cityId, playerId, afterCommit }) => {
      await tx.city.update({ where: { id: cityId }, data: { autoAssignPriority: body.priority, autoAssignReserve: body.reserveIdle } });
      await applyPlan(tx, state, body.priority, body.reserveIdle);
      afterCommit(() => app.gameEvents.emit({ type: 'survivor_assigned', playerId, buildingId: null, workers: null }));
      return { ok: true };
    });
  });

  app.post('/api/city/survivors/auto-settings', async (request, reply) => {
    const body = parseInput(autoSettingsRequestSchema, request.body, reply);
    if (!body) return reply;
    return handle(request, reply, async ({ tx, state, cityId, playerId, afterCommit }) => {
      await tx.city.update({ where: { id: cityId }, data: { autoAssignPriority: body.priority, autoAssignReserve: body.reserveIdle, autoReassign: body.reassign } });
      if (body.reassign) {
        await applyPlan(tx, state, body.priority, body.reserveIdle);
        afterCommit(() => app.gameEvents.emit({ type: 'survivor_assigned', playerId, buildingId: null, workers: null }));
      }
      return { ok: true };
    });
  });
}

/** Applies the "Atur otomatis" plan to a caught-up city (weights from production without workers). */
async function applyPlan(tx: Db, state: CityState, priority: AutoAssignPriority, reserveIdle: number): Promise<void> {
  const { plan } = autoAssignPlan(state.buildings, state.survivors.total, priority, reserveIdle, state.resources);
  for (const b of state.buildings) {
    const target = plan.get(b.id) ?? 0;
    if (target !== b.workers) await tx.building.update({ where: { id: b.id }, data: { workers: target } });
  }
}

/** Development only (registered with devTools): survivors, next arrival, workers, ledger. */
export function registerDevSurvivorRoutes(app: FastifyInstance, deps: CityRouteDeps): void {
  const handle = createCityHandler(app, deps);
  const { prisma } = deps;

  app.post('/api/dev/survivors', async (request, reply) => {
    const body = parseInput(devSurvivorsRequestSchema, request.body, reply);
    if (!body) return reply;
    return handle(request, reply, async ({ tx, cityId, at }) => {
      await changeSurvivorsDev(tx, cityId, body.delta, at);
      return { ok: true };
    });
  });

  app.post('/api/dev/survivors/next', async (request, reply) => {
    const body = parseInput(devSurvivorNextRequestSchema, request.body, reply);
    if (!body) return reply;
    return handle(request, reply, async ({ tx, cityId, at }) => {
      const next = body.inGameSeconds === null ? null : new Date(at.getTime() + scaleDuration(body.inGameSeconds * 1000, deps.timeScale));
      await tx.city.update({ where: { id: cityId }, data: { survivorsNextAt: next } });
      return { ok: true };
    });
  });

  app.post('/api/dev/survivors/workers', async (request, reply) => {
    const body = parseInput(devWorkersRequestSchema, request.body, reply);
    if (!body) return reply;
    return handle(request, reply, async ({ tx, cityId }) => {
      const updated = await tx.building.updateMany({ where: { id: body.buildingId, cityId }, data: { workers: body.workers } });
      if (updated.count === 0) return refused(404, { error: 'not_found' });
      return { ok: true };
    });
  });

  app.get('/api/dev/survivors/ledger', async (request, reply) => {
    const player = await requirePlayer(prisma, request, reply);
    if (!player) return reply;
    const city = await prisma.city.findUnique({ where: { playerId: player.id }, select: { id: true } });
    if (!city) return sendError(reply, 409, 'no_city');
    const rows = await prisma.survivorLedger.findMany({ where: { cityId: city.id }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 200 });
    const entries: SurvivorLedgerEntry[] = rows.map((r) => ({
      at: r.createdAt.toISOString(),
      delta: r.delta,
      total: r.total,
      source: r.source as SurvivorLedgerEntry['source'],
      reference: r.reference,
    }));
    return reply.send(devSurvivorLedgerResponseSchema.parse({ entries }));
  });
}
