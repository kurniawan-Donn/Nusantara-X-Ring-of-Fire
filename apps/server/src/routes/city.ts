import type { FastifyInstance } from 'fastify';
import {
  addResources,
  buildingParamsSchema,
  buildQueueInput,
  buildSlotParamsSchema,
  freeBuildSlot,
  cancelRefund,
  checkBuild,
  checkHealing,
  checkTraining,
  checkUpgrade,
  FACTIONS,
  healingDurationMs,
  healRequestSchema,
  levelOf,
  plotParamsSchema,
  subtractResources,
  trainingDurationMs,
  trainRequestSchema,
  upgradeDurationMs,
  effectiveWorkers,
  healingTimeMultiplier,
  idleBuildDurationMultiplier,
  trainingTimeMultiplier,
  type ResourceAmounts,
  type UpgradeCheck,
} from '@nusantarax/shared';
import type { CityState } from '@nusantarax/shared';
import type { Db } from '../city/engine';
import { parseInput } from '../http';
import { createCityHandler, refused, type CityRouteDeps } from './cityMutation';

export type { CityRouteDeps } from './cityMutation';

type Paid = { paidFood: number; paidObsidian: number; paidSulfur: number; paidGeothermal: number };

function paidColumns(cost: ResourceAmounts): Paid {
  return { paidFood: cost.food, paidObsidian: cost.obsidian, paidSulfur: cost.sulfur, paidGeothermal: cost.geothermal };
}

function paidAmounts(row: Paid): ResourceAmounts {
  return { food: row.paidFood, obsidian: row.paidObsidian, sulfur: row.paidSulfur, geothermal: row.paidGeothermal };
}

/** Workers (within slots) of the single instance of a building type. */
function workersOf(state: CityState, key: 'barracks' | 'field_hospital'): number {
  const b = state.buildings.find((x) => x.key === key);
  return b ? effectiveWorkers(b.key, b.level, b.workers) : 0;
}

/** Gives back the cancel refund share of what a queue item cost. */
async function refund(tx: Db, cityId: string, paid: ResourceAmounts): Promise<void> {
  const resources = await tx.resources.findUniqueOrThrow({ where: { cityId } });
  await tx.resources.update({ where: { cityId }, data: addResources(resources, cancelRefund(paid)) });
}

export function registerCityRoutes(app: FastifyInstance, deps: CityRouteDeps): void {
  const { timeScale } = deps;
  const handle = createCityHandler(app, deps);

  app.get('/api/city', (request, reply) => handle(request, reply));

  // ---------- Buildings ----------

  /** Pays and queues an allowed check for one building instance. */
  async function enqueue(tx: Db, cityId: string, at: Date, state: CityState, buildingId: string, check: UpgradeCheck & { ok: true }) {
    // checkBuild/checkUpgrade already required a free slot; the lowest one is used.
    const slot = freeBuildSlot(state.queues.map((q) => q.slot), state.secondQueueUnlocked);
    if (slot === null) throw new Error('enqueue without a free build slot');
    // Phase 11C: idle builders' bonus is locked now; moving workers later does not change endsAt.
    const speed = idleBuildDurationMultiplier(state.survivors.idle);
    const durationMs = upgradeDurationMs(check.key, check.targetLevel, FACTIONS[state.faction].bonuses, timeScale, speed);
    await tx.resources.update({ where: { cityId }, data: subtractResources(state.resources, check.cost) });
    await tx.buildingUpgrade.create({
      data: {
        cityId,
        slot,
        buildingId,
        toLevel: check.targetLevel,
        buildSpeedMultiplier: speed,
        startsAt: at,
        endsAt: new Date(at.getTime() + durationMs),
        ...paidColumns(check.cost),
      },
    });
  }

  /**
   * Intent only: construct the building of an empty plot (level 0 → 1). The instance row is
   * created at level 0 with its queue item and reaches level 1 when the timer ends.
   */
  app.post('/api/city/plots/:plotId/build', async (request, reply) => {
    const params = parseInput(plotParamsSchema, request.params, reply);
    if (!params) return reply;
    return handle(request, reply, async ({ tx, cityId, at, state }) => {
      const check = checkBuild({ buildings: state.buildings, ...buildQueueInput(state), amounts: state.resources }, params.plotId);
      if (!check.ok) return refused(409, { error: 'upgrade_blocked', reason: check.reason });
      const building = await tx.building.create({ data: { cityId, plotId: params.plotId, key: check.key, level: 0 } });
      await enqueue(tx, cityId, at, state, building.id, check);
      return { ok: true };
    });
  });

  /** Intent only: raise one building instance a level; cost, level and timer are decided here. */
  app.post('/api/city/buildings/:buildingId/upgrade', async (request, reply) => {
    const params = parseInput(buildingParamsSchema, request.params, reply);
    if (!params) return reply;
    return handle(request, reply, async ({ tx, cityId, at, state }) => {
      const check = checkUpgrade({ buildings: state.buildings, ...buildQueueInput(state), amounts: state.resources }, params.buildingId);
      if (!check.ok) return refused(409, { error: 'upgrade_blocked', reason: check.reason });
      await enqueue(tx, cityId, at, state, params.buildingId, check);
      return { ok: true };
    });
  });

  /**
   * Cancels one build slot (decision K5) and refunds part of what was paid. Speedup items used on
   * it are not given back (Phase 11B-2); the other slot is not touched.
   */
  app.post('/api/city/queue/:slot/cancel', (request, reply) => {
    const params = parseInput(buildSlotParamsSchema, request.params, reply);
    if (!params) return reply;
    // Catch-up runs first: an upgrade that already finished is completed, not cancelled.
    return handle(request, reply, async ({ tx, cityId }) => {
      const upgrade = await tx.buildingUpgrade.findUnique({ where: { cityId_slot: { cityId, slot: params.slot } } });
      const removed = upgrade ? await tx.buildingUpgrade.deleteMany({ where: { id: upgrade.id } }) : { count: 0 };
      if (!upgrade || removed.count !== 1) return refused(409, { error: 'queue_empty' });
      await refund(tx, cityId, paidAmounts(upgrade));
      // A plot under construction becomes empty again.
      await tx.building.deleteMany({ where: { id: upgrade.buildingId, level: 0 } });
      return { ok: true };
    });
  });

  // ---------- Training ----------

  /** Starts a training batch at the Barracks (own queue, runs alongside building upgrades). */
  app.post('/api/city/training', async (request, reply) => {
    const body = parseInput(trainRequestSchema, request.body, reply);
    if (!body) return reply;
    return handle(request, reply, async ({ tx, cityId, at, state }) => {
      const check = checkTraining(
        { barracksLevel: levelOf(state.buildings, 'barracks'), queueBusy: state.trainingQueue !== null, amounts: state.resources },
        body,
      );
      if (!check.ok) return refused(409, { error: 'training_blocked', reason: check.reason });

      // Phase 11C: Barracks workers' bonus is locked when the batch starts.
      const timeMultiplier = trainingTimeMultiplier(workersOf(state, 'barracks'));
      const durationMs = trainingDurationMs(body.unitType, body.tier, body.count, timeScale, timeMultiplier);
      await tx.resources.update({ where: { cityId }, data: subtractResources(state.resources, check.cost) });
      await tx.trainingQueue.create({
        data: {
          cityId,
          unitType: body.unitType,
          tier: body.tier,
          count: body.count,
          timeMultiplier,
          startsAt: at,
          endsAt: new Date(at.getTime() + durationMs),
          ...paidColumns(check.cost),
        },
      });
      return { ok: true };
    });
  });

  app.post('/api/city/training/cancel', (request, reply) =>
    handle(request, reply, async ({ tx, cityId }) => {
      const training = await tx.trainingQueue.findUnique({ where: { cityId } });
      const removed = training ? await tx.trainingQueue.deleteMany({ where: { id: training.id } }) : { count: 0 };
      if (!training || removed.count !== 1) return refused(409, { error: 'queue_empty' });
      await refund(tx, cityId, paidAmounts(training));
      return { ok: true };
    }),
  );

  // ---------- Healing ----------

  /** Starts healing part or all of the wounded. They keep their beds until healed. */
  app.post('/api/city/healing', async (request, reply) => {
    const body = parseInput(healRequestSchema, request.body, reply);
    if (!body) return reply;
    return handle(request, reply, async ({ tx, cityId, at, state }) => {
      const wounded = state.troops.map((t) => ({ unitType: t.unitType, tier: t.tier, count: t.wounded }));
      const check = checkHealing({ wounded, queueBusy: state.healingQueue !== null, amounts: state.resources }, body.items);
      if (!check.ok) return refused(409, { error: 'healing_blocked', reason: check.reason });

      // Phase 11C: Hospital workers' bonus is locked when healing starts.
      const timeMultiplier = healingTimeMultiplier(workersOf(state, 'field_hospital'));
      const durationMs = healingDurationMs(check.stacks, timeScale, timeMultiplier);
      await tx.resources.update({ where: { cityId }, data: subtractResources(state.resources, check.cost) });
      for (const stack of check.stacks) {
        await tx.troops.update({
          where: { cityId_unitType_tier: { cityId, unitType: stack.unitType, tier: stack.tier } },
          data: { wounded: { decrement: stack.count } },
        });
      }
      await tx.healingQueue.create({
        data: {
          cityId,
          timeMultiplier,
          startsAt: at,
          endsAt: new Date(at.getTime() + durationMs),
          ...paidColumns(check.cost),
          items: { create: check.stacks },
        },
      });
      return { ok: true };
    });
  });

  /** Cancels healing: units go back to waiting wounded, part of the cost is refunded. */
  app.post('/api/city/healing/cancel', (request, reply) =>
    handle(request, reply, async ({ tx, cityId }) => {
      const healing = await tx.healingQueue.findUnique({ where: { cityId }, include: { items: true } });
      const removed = healing ? await tx.healingQueue.deleteMany({ where: { id: healing.id } }) : { count: 0 };
      if (!healing || removed.count !== 1) return refused(409, { error: 'queue_empty' });
      for (const item of healing.items) {
        await tx.troops.update({
          where: { cityId_unitType_tier: { cityId, unitType: item.unitType, tier: item.tier } },
          data: { wounded: { increment: item.count } },
        });
      }
      await refund(tx, cityId, paidAmounts(healing));
      return { ok: true };
    }),
  );
}
