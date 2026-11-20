import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { battlePreviewRequestSchema, battlePreviewResponseSchema, reportDataSchema, sendMarchRequestSchema, type Report } from '@nusantarax/shared';
import { requirePlayer } from '../auth/session';
import { parseInput, sendError } from '../http';
import { recallMarch, sendMarch } from '../march/engine';
import { battlePreview, PreviewLimiter } from '../march/preview';
import { createCityHandler, refused, type CityRouteDeps } from './cityMutation';

const marchParams = z.object({ id: z.string().min(1).max(64) });
const REPORT_PAGE = 50;

export function registerMarchRoutes(app: FastifyInstance, deps: CityRouteDeps): void {
  const handle = createCityHandler(app, deps);

  /** Intent: kind, target tile and troops. Path, timings and cargo are decided here. Returns CityState. */
  app.post('/api/marches', async (request, reply) => {
    const body = parseInput(sendMarchRequestSchema, request.body, reply);
    if (!body) return reply;
    return handle(request, reply, async ({ tx, playerId, at, march, touchIncoming }) => {
      const outcome = await sendMarch(tx, playerId, body, at, march);
      if (!outcome.ok) return refused(409, { error: 'march_blocked', reason: outcome.reason });
      for (const id of outcome.notify) touchIncoming(id);
      return { ok: true };
    });
  });

  /** Calls a march home (refused when it is already returning). Returns CityState. */
  app.post('/api/marches/:id/recall', async (request, reply) => {
    const params = parseInput(marchParams, request.params, reply);
    if (!params) return reply;
    return handle(request, reply, async ({ tx, playerId, at, march, touchIncoming }) => {
      const outcome = await recallMarch(tx, playerId, params.id, at, march);
      if (!outcome.ok) return refused(outcome.error === 'march_not_found' ? 404 : 409, { error: outcome.error });
      for (const id of outcome.notify) touchIncoming(id);
      return { ok: true };
    });
  });

  /**
   * Phase 11C-UI: win-chance preview of an attack. Read only (no catch-up, no change); the defenders
   * come from the public camp table or the player's own latest scout report of the same target.
   */
  const limiter = new PreviewLimiter();
  app.post('/api/marches/battle-preview', async (request, reply) => {
    const body = parseInput(battlePreviewRequestSchema, request.body, reply);
    if (!body) return reply;
    const player = await requirePlayer(deps.prisma, request, reply);
    if (!player) return reply;
    const outcome = await battlePreview(deps.prisma, limiter, player.id, body, deps.now(), deps);
    if (!outcome.ok) return reply.code(outcome.status).send(outcome.body);
    return reply.send(battlePreviewResponseSchema.parse(outcome.value));
  });

  // ---------- Reports ----------

  app.get('/api/reports', async (request, reply) => {
    const player = await requirePlayer(deps.prisma, request, reply);
    if (!player) return reply;
    const [rows, unread] = await Promise.all([
      deps.prisma.report.findMany({ where: { playerId: player.id }, orderBy: { createdAt: 'desc' }, take: REPORT_PAGE }),
      deps.prisma.report.count({ where: { playerId: player.id, read: false } }),
    ]);
    const reports: Report[] = [];
    for (const row of rows) {
      const data = reportDataSchema.safeParse(JSON.parse(row.data));
      if (data.success) reports.push({ id: row.id, createdAt: row.createdAt.toISOString(), read: row.read, data: data.data });
    }
    return reply.send({ reports, unread });
  });

  app.post('/api/reports/:id/read', async (request, reply) => {
    const player = await requirePlayer(deps.prisma, request, reply);
    if (!player) return reply;
    const params = parseInput(marchParams, request.params, reply);
    if (!params) return reply;
    const updated = await deps.prisma.report.updateMany({ where: { id: params.id, playerId: player.id }, data: { read: true } });
    if (updated.count === 0) return sendError(reply, 404, 'report_not_found');
    return reply.code(204).send();
  });
}
