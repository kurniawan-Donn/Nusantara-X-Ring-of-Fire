import type { FastifyBaseLogger } from 'fastify';
import type { CityUpdatedEvent, EruptionChangedEvent, IncomingAttack, Rng, TilePoint, World, InventoryChangedEvent } from '@nusantarax/shared';
import type { PrismaClient } from '../generated/prisma/client';
import { MarchOutbox, type MarchContext } from '../march/common';
import { catchUpMarches, hasDueMarches, processRespawns, revealMoving } from '../march/engine';
import { buildNotices, sendNotices } from '../march/notify';
import { emptyTimings, SLOW_TICK_MS, serverMetrics } from '../metrics';
import { catchUpCity, readCityState } from './engine';

export const SCHEDULER_INTERVAL_MS = 1000;
/** Work per march/eruption transaction before it commits and lets requests in. */
export const CATCH_UP_BUDGET_MS = 500;

export interface SchedulerOptions {
  prisma: PrismaClient;
  timeScale: number;
  now: () => Date;
  world: World;
  rng: Rng;
  notify: (playerId: string, event: CityUpdatedEvent) => void;
  notifyFog: (playerId: string, tiles: TilePoint[]) => void;
  notifyIncoming: (playerId: string, attacks: IncomingAttack[]) => void;
  notifyEruption: (event: EruptionChangedEvent) => void;
  notifyInventory?: (playerId: string, event: InventoryChangedEvent) => void;
  log: FastifyBaseLogger;
}

export interface UpgradeScheduler {
  /** Processes every due item once (marches world-wide, fog along moving marches, respawns, city queues). Resolves to the number of completed events. */
  runOnce: () => Promise<number>;
  /** Runs immediately (catches up anything that finished while the server was down), then every interval. */
  start: (intervalMs?: number) => void;
  stop: () => void;
}

/**
 * Job scheduler for timed actions. Due work is found by `endsAt <= now`, so nothing is lost while
 * the server is down. Correctness does not depend on this loop: every request also catches up
 * first. The loop makes completions, battles, fog reveals and their socket events timely.
 *
 * Order: (1) all due march events world-wide in endsAt → id order plus fog along every moving
 * march, (2) resource point / camp respawns, (3) each city's due queues.
 */
export function createUpgradeScheduler(options: SchedulerOptions): UpgradeScheduler {
  let running = false;
  let timer: NodeJS.Timeout | undefined;
  const marchContext: MarchContext = { world: options.world, timeScale: options.timeScale, rng: options.rng };
  const notifier = { notifyPlayer: options.notify, notifyFog: options.notifyFog, notifyIncoming: options.notifyIncoming, notifyEruption: options.notifyEruption, notifyInventory: options.notifyInventory };

  async function runOnce(): Promise<number> {
    if (running) return 0;
    running = true;
    const started = performance.now();
    const parts = emptyTimings();
    try {
      const now = options.now();
      const prisma = options.prisma;
      let completed = 0;

      let phaseStart = performance.now();
      try {
        // A long backlog is worked off in several short transactions, so requests get their turn
        // in between and no transaction runs into Prisma's 5 s limit (Phase 11F).
        for (let more = true; more; ) {
          const asked = performance.now();
          let handed = asked;
          const { notices, left } = await prisma.$transaction(async (tx) => {
            parts.wait += performance.now() - asked;
            const out = new MarchOutbox();
            let left = false;
            if (await hasDueMarches(tx, now)) {
              const t0 = performance.now();
              await catchUpMarches(tx, now, marchContext, out, { budgetMs: CATCH_UP_BUDGET_MS, timings: parts });
              serverMetrics.catchUp.record(performance.now() - t0);
              left = await hasDueMarches(tx, now);
            }
            const fogStart = performance.now();
            if (!left) await revealMoving(tx, now, marchContext, out);
            handed = performance.now();
            parts.fog += handed - fogStart;
            return { notices: await buildNotices(tx, out, now, options.timeScale), left };
          });
          parts.commit += performance.now() - handed;
          completed += notices.reduce((sum, n) => sum + n.completed.length, 0) + (notices.eruption ? 1 : 0);
          sendNotices(notifier, notices);
          more = left;
          if (left) await new Promise((resolve) => setImmediate(resolve));
        }
      } catch (error) {
        options.log.error({ err: error }, 'failed to process due march events');
      }

      serverMetrics.phases.marches.record(performance.now() - phaseStart);

      phaseStart = performance.now();
      try {
        if ((await prisma.nodeRespawn.count({ where: { dueAt: { lte: now } } })) > 0) {
          await prisma.$transaction((tx) => processRespawns(tx, now, marchContext));
        }
      } catch (error) {
        options.log.error({ err: error }, 'failed to respawn resource points / camps');
      }
      parts.respawn = performance.now() - phaseStart;
      serverMetrics.phases.respawns.record(parts.respawn);
      phaseStart = performance.now();

      const due = { where: { endsAt: { lte: now } }, select: { cityId: true } } as const;
      const [upgrades, trainings, healings] = await Promise.all([
        prisma.buildingUpgrade.findMany(due),
        prisma.trainingQueue.findMany(due),
        prisma.healingQueue.findMany(due),
      ]);
      const cityIds = [...new Set([...upgrades, ...trainings, ...healings].map((row) => row.cityId))];
      const settle = async (tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0], cityId: string) => {
        const caught = await catchUpCity(tx, cityId, now, options.timeScale);
        return { caught, state: caught.completed.length > 0 ? await readCityState(tx, cityId, now, options.timeScale) : null };
      };
      const deliver = (results: Awaited<ReturnType<typeof settle>>[]) => {
        for (const result of results) {
          if (!result.state) continue;
          completed += result.caught.completed.length;
          options.notify(result.caught.playerId, { city: result.state, completed: result.caught.completed });
        }
      };
      const cityAsked = performance.now();
      let cityWait = 0;
      if (cityIds.length > 0) {
        try {
          // All due cities in ONE transaction (one commit per tick instead of one per city).
          deliver(
            await prisma.$transaction(async (tx) => {
              cityWait = performance.now() - cityAsked;
              const results = [];
              for (const cityId of cityIds) results.push(await settle(tx, cityId));
              return results;
            }),
          );
        } catch (error) {
          // One bad city must not block the others: retry them one by one.
          options.log.error({ err: error }, 'batched city catch-up failed; retrying per city');
          for (const cityId of cityIds) {
            try {
              deliver([await prisma.$transaction((tx) => settle(tx, cityId))]);
            } catch (err) {
              options.log.error({ err, cityId }, 'failed to process due city events');
            }
          }
        }
      }
      parts.wait += cityWait;
      parts.city = performance.now() - phaseStart - cityWait;
      serverMetrics.phases.cities.record(performance.now() - phaseStart);
      return completed;
    } finally {
      const ms = performance.now() - started;
      serverMetrics.recordTick(ms, parts);
      if (ms > SLOW_TICK_MS) {
        serverMetrics.slowTicks++;
        options.log.warn({ tickMs: Math.round(ms), parts: Object.fromEntries(Object.entries(parts).map(([k, v]) => [k, Math.round(v)])) }, `slow scheduler tick (> ${SLOW_TICK_MS} ms)`);
      }
      running = false;
    }
  }

  return {
    runOnce,
    start(intervalMs = SCHEDULER_INTERVAL_MS) {
      if (timer) return;
      void runOnce();
      timer = setInterval(() => void runOnce(), intervalMs);
      timer.unref();
    },
    stop() {
      if (timer) clearInterval(timer);
      timer = undefined;
    },
  };
}
