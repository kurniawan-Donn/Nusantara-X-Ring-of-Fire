import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { ApiErrorBody, CityState } from '@nusantarax/shared';
import type { PrismaClient } from '../generated/prisma/client';
import { requirePlayer } from '../auth/session';
import { catchUpCity, readCityState, type Db } from '../city/engine';
import { sendError } from '../http';

export interface CityRouteDeps {
  prisma: PrismaClient;
  timeScale: number;
  now: () => Date;
}

export interface MutationContext {
  tx: Db;
  cityId: string;
  at: Date;
  /** City state right after catch-up, before this mutation. */
  state: CityState;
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
 * Shared flow for every city endpoint: session → city → transaction { catch-up → mutation →
 * fresh state }. Catch-up is committed even when the mutation is refused, and anything that
 * finished during catch-up is pushed to the player's other tabs.
 */
export function createCityHandler(app: FastifyInstance, deps: CityRouteDeps): CityHandler {
  const { prisma, timeScale, now } = deps;

  return async (request, reply, mutate) => {
    const player = await requirePlayer(prisma, request, reply);
    if (!player) return reply;
    const city = await prisma.city.findUnique({ where: { playerId: player.id }, select: { id: true } });
    if (!city) return sendError(reply, 409, 'no_city');
    const cityId = city.id;

    const at = now();
    const outcome = await prisma.$transaction(async (tx) => {
      const caught = await catchUpCity(tx, cityId, at, timeScale);
      let result: MutationResult = { ok: true };
      if (mutate) {
        result = await mutate({ tx, cityId, at, state: await readCityState(tx, cityId, at, timeScale) });
      }
      return { caught, result, state: await readCityState(tx, cityId, at, timeScale) };
    });

    if (outcome.caught.completed.length > 0) {
      app.notifyPlayer(outcome.caught.playerId, { city: outcome.state, completed: outcome.caught.completed });
    }
    if (!outcome.result.ok) return reply.code(outcome.result.status).send(outcome.result.body);
    return reply.send(outcome.result.extra ? { city: outcome.state, ...outcome.result.extra } : outcome.state);
  };
}

export const refused = (status: number, body: ApiErrorBody): MutationResult => ({ ok: false, status, body });
