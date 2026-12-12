import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { ApiErrorBody, CityState, CompletedItem, Rng, World } from '@nusantarax/shared';
import type { PrismaClient } from '../generated/prisma/client';
import { requirePlayer } from '../auth/session';
import { catchUpCity, readCityState, type Db } from '../city/engine';
import { sendError } from '../http';
import { serverMetrics } from '../metrics';
import { MarchOutbox, type MarchContext } from '../march/common';
import { catchUpMarches, hasDueMarches, revealMoving } from '../march/engine';
import { buildNotices, sendNotices } from '../march/notify';

export interface CityRouteDeps {
  prisma: PrismaClient;
  timeScale: number;
  now: () => Date;
  world: World;
  rng: Rng;
}

export interface MutationContext {
  tx: Db;
  playerId: string;
  cityId: string;
  at: Date;
  /** City state right after catch-up, before this mutation. */
  state: CityState;
  march: MarchContext;
  /** Mark another player whose incoming-attack list this mutation changed (they get a push). */
  touchIncoming: (playerId: string | null) => void;
  /** Runs after the transaction committed (socket rooms, pushes that must not precede the commit). */
  afterCommit: (fn: () => void | Promise<void>) => void;
  /**
   * Queue items this mutation finished (speedup, free finish): pushed in `city:updated` after
   * everything the catch-up before the mutation finished (Phase 11B-2).
   */
  addCompleted: (items: CompletedItem[]) => void;
}

export type MutationResult =
  | { ok: true; /** Extra response fields; the city state then goes under `city`. */ extra?: Record<string, unknown> }
  | { ok: false; status: number; body: ApiErrorBody };

export type CityHandler = (
  request: FastifyRequest,
  reply: FastifyReply,
  mutate?: (context: MutationContext) => Promise<MutationResult>,
) => Promise<FastifyReply>;

/**
 * World-wide march catch-up (only when some event is due — a quick indexed check) plus fog along
 * the given player's moving marches. Shared by every request path.
 */
export async function catchUpWorld(tx: Db, at: Date, ctx: MarchContext, playerId: string): Promise<MarchOutbox> {
  const out = new MarchOutbox();
  if (await hasDueMarches(tx, at)) {
    const started = performance.now();
    await catchUpMarches(tx, at, ctx, out);
    serverMetrics.catchUp.record(performance.now() - started);
  }
  await revealMoving(tx, at, ctx, out, playerId);
  return out;
}

/**
 * Shared flow for every city endpoint: session → city → transaction { world march catch-up →
 * city catch-up → mutation → fresh state }. Marches come first because a march arriving home
 * settles its city up to the arrival time, and battles touch other players. Catch-up is committed
 * even when the mutation is refused; everything that happened (to anyone) is pushed afterwards.
 */
export function createCityHandler(app: FastifyInstance, deps: CityRouteDeps): CityHandler {
  const { prisma, timeScale, now } = deps;
  const marchContext: MarchContext = { world: deps.world, timeScale, rng: deps.rng };

  return async (request, reply, mutate) => {
    const player = await requirePlayer(prisma, request, reply);
    if (!player) return reply;
    const city = await prisma.city.findUnique({ where: { playerId: player.id }, select: { id: true } });
    if (!city) return sendError(reply, 409, 'no_city');
    const cityId = city.id;

    const at = now();
    const outcome = await prisma.$transaction(async (tx) => {
      const out = await catchUpWorld(tx, at, marchContext, player.id);
      const caught = await catchUpCity(tx, cityId, at, timeScale);
      const touched: (string | null)[] = [];
      const after: (() => void | Promise<void>)[] = [];
      let result: MutationResult = { ok: true };
      if (mutate) {
        result = await mutate({
          tx,
          playerId: player.id,
          cityId,
          at,
          state: await readCityState(tx, cityId, at, timeScale),
          march: marchContext,
          touchIncoming: (id) => touched.push(id),
          afterCommit: (fn) => after.push(fn),
          addCompleted: (items) => caught.completed.push(...items),
        });
      }
      const notices = await buildNotices(tx, out, at, timeScale, { extra: { playerId: player.id, completed: caught.completed }, incoming: touched });
      return { notices, result, after, state: await readCityState(tx, cityId, at, timeScale) };
    });

    sendNotices(app, outcome.notices);
    for (const fn of outcome.after) await fn();
    // Phase 11E: any committed request may advance a quest (trade, migration, workers...): schedule a check.
    app.questRefresh?.schedule(player.id);
    if (!outcome.result.ok) return reply.code(outcome.result.status).send(outcome.result.body);
    return reply.send(outcome.result.extra ? { city: outcome.state, ...outcome.result.extra } : outcome.state);
  };
}

export const refused = (status: number, body: ApiErrorBody): MutationResult => ({ ok: false, status, body });
