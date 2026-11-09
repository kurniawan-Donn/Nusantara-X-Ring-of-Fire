import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { ApiErrorBody, CityState, Rng, World } from '@nusantarax/shared';
import type { PrismaClient } from '../generated/prisma/client';
import { requirePlayer } from '../auth/session';
import { catchUpCity, readCityState, type Db } from '../city/engine';
import { sendError } from '../http';
import { catchUpMarches, type MarchContext } from '../march/engine';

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
 * Shared flow for every city endpoint: session → city → transaction { march catch-up → city
 * catch-up → mutation → fresh state }. Marches come first because a march arriving home settles
 * the city up to its arrival time. Catch-up is committed even when the mutation is refused, and
 * anything that finished during catch-up (and newly revealed fog) is pushed to the player.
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
      const marches = await catchUpMarches(tx, player.id, at, marchContext);
      const caught = await catchUpCity(tx, cityId, at, timeScale);
      let result: MutationResult = { ok: true };
      if (mutate) {
        result = await mutate({ tx, playerId: player.id, cityId, at, state: await readCityState(tx, cityId, at, timeScale), march: marchContext });
      }
      return { completed: [...marches.completed, ...caught.completed], revealed: marches.revealed, result, state: await readCityState(tx, cityId, at, timeScale) };
    });

    if (outcome.completed.length > 0) app.notifyPlayer(player.id, { city: outcome.state, completed: outcome.completed });
    if (outcome.revealed.length > 0) app.notifyFog(player.id, outcome.revealed);
    if (!outcome.result.ok) return reply.code(outcome.result.status).send(outcome.result.body);
    return reply.send(outcome.result.extra ? { city: outcome.state, ...outcome.result.extra } : outcome.state);
  };
}

export const refused = (status: number, body: ApiErrorBody): MutationResult => ({ ok: false, status, body });
