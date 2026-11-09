import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  addResources,
  buildingKeySchema,
  cancelRefund,
  checkUpgrade,
  FACTIONS,
  subtractResources,
  upgradeDurationMs,
  type CityState,
  type UpgradeBlockReason,
} from '@nusantarax/shared';
import type { PrismaClient } from '../generated/prisma/client';
import { requirePlayer } from '../auth/session';
import { catchUpCity, readCityState, syncCity, type CatchUpResult } from '../city/engine';
import { parseInput, sendError } from '../http';

export interface CityRouteDeps {
  prisma: PrismaClient;
  timeScale: number;
  now: () => Date;
}

const upgradeParamsSchema = z.object({ key: buildingKeySchema });

type Outcome =
  | { kind: 'ok'; state: CityState; caught: CatchUpResult }
  | { kind: 'no_city' }
  | { kind: 'queue_empty' }
  | { kind: 'blocked'; reason: UpgradeBlockReason };

export function registerCityRoutes(app: FastifyInstance, deps: CityRouteDeps): void {
  const { prisma, timeScale, now } = deps;

  /** Pushes the new state to the player's other tabs when a request completed an upgrade. */
  function publishCompletion(state: CityState, caught: CatchUpResult) {
    if (caught.completed) app.notifyPlayer(caught.playerId, { city: state, completed: caught.completed });
  }

  async function cityIdOf(playerId: string): Promise<string | null> {
    const city = await prisma.city.findUnique({ where: { playerId }, select: { id: true } });
    return city?.id ?? null;
  }

  app.get('/api/city', async (request, reply) => {
    const player = await requirePlayer(prisma, request, reply);
    if (!player) return reply;
    const cityId = await cityIdOf(player.id);
    if (!cityId) return sendError(reply, 409, 'no_city');

    const { caught, state } = await syncCity(prisma, cityId, now(), timeScale);
    publishCompletion(state, caught);
    return reply.send(state);
  });

  /** Intent only: the client names the building; cost, level and timer are decided here. */
  app.post('/api/city/buildings/:key/upgrade', async (request, reply) => {
    const player = await requirePlayer(prisma, request, reply);
    if (!player) return reply;
    const params = parseInput(upgradeParamsSchema, request.params, reply);
    if (!params) return reply;
    const cityId = await cityIdOf(player.id);
    if (!cityId) return sendError(reply, 409, 'no_city');

    const at = now();
    const outcome = await prisma.$transaction(async (tx): Promise<Outcome> => {
      const caught = await catchUpCity(tx, cityId, at, timeScale);
      const current = await readCityState(tx, cityId, at, timeScale);
      const check = checkUpgrade(
        { levels: current.buildings, queueBusy: current.queue !== null, amounts: current.resources },
        params.key,
      );
      if (!check.ok) return { kind: 'blocked', reason: check.reason };

      const durationMs = upgradeDurationMs(params.key, check.targetLevel, FACTIONS[current.faction].bonuses, timeScale);
      await tx.resources.update({ where: { cityId }, data: subtractResources(current.resources, check.cost) });
      await tx.buildingUpgrade.create({
        data: {
          cityId,
          buildingKey: params.key,
          toLevel: check.targetLevel,
          startsAt: at,
          endsAt: new Date(at.getTime() + durationMs),
          paidFood: check.cost.food,
          paidObsidian: check.cost.obsidian,
          paidSulfur: check.cost.sulfur,
          paidGeothermal: check.cost.geothermal,
        },
      });
      return { kind: 'ok', state: await readCityState(tx, cityId, at, timeScale), caught };
    });

    if (outcome.kind === 'blocked') {
      return reply.code(409).send({ error: 'upgrade_blocked', reason: outcome.reason });
    }
    if (outcome.kind !== 'ok') return sendError(reply, 409, outcome.kind);
    publishCompletion(outcome.state, outcome.caught);
    return reply.send(outcome.state);
  });

  /** Cancels the queued upgrade and refunds part of what was paid. */
  app.post('/api/city/queue/cancel', async (request, reply) => {
    const player = await requirePlayer(prisma, request, reply);
    if (!player) return reply;
    const cityId = await cityIdOf(player.id);
    if (!cityId) return sendError(reply, 409, 'no_city');

    const at = now();
    const outcome = await prisma.$transaction(async (tx): Promise<Outcome> => {
      // Catch-up first: an upgrade that already finished is completed, not cancelled.
      const caught = await catchUpCity(tx, cityId, at, timeScale);
      const upgrade = await tx.buildingUpgrade.findUnique({ where: { cityId } });
      if (!upgrade) return { kind: 'queue_empty' };

      const removed = await tx.buildingUpgrade.deleteMany({ where: { id: upgrade.id } });
      if (removed.count !== 1) return { kind: 'queue_empty' };

      const resources = await tx.resources.findUniqueOrThrow({ where: { cityId } });
      const refund = cancelRefund({
        food: upgrade.paidFood,
        obsidian: upgrade.paidObsidian,
        sulfur: upgrade.paidSulfur,
        geothermal: upgrade.paidGeothermal,
      });
      await tx.resources.update({ where: { cityId }, data: addResources(resources, refund) });
      return { kind: 'ok', state: await readCityState(tx, cityId, at, timeScale), caught };
    });

    if (outcome.kind !== 'ok') return sendError(reply, 409, outcome.kind === 'blocked' ? 'upgrade_blocked' : outcome.kind);
    publishCompletion(outcome.state, outcome.caught);
    return reply.send(outcome.state);
  });
}
