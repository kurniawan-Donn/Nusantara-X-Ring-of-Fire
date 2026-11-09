import type { FastifyBaseLogger } from 'fastify';
import type { CityUpdatedEvent, IncomingAttack, Rng, TilePoint, World } from '@nusantarax/shared';
import type { PrismaClient } from '../generated/prisma/client';
import { MarchOutbox, type MarchContext } from '../march/common';
import { catchUpMarches, hasDueMarches, processRespawns, revealMoving } from '../march/engine';
import { buildNotices, sendNotices } from '../march/notify';
import { catchUpCity, readCityState } from './engine';

export const SCHEDULER_INTERVAL_MS = 1000;

export interface SchedulerOptions {
  prisma: PrismaClient;
  timeScale: number;
  now: () => Date;
  world: World;
  rng: Rng;
  notify: (playerId: string, event: CityUpdatedEvent) => void;
  notifyFog: (playerId: string, tiles: TilePoint[]) => void;
  notifyIncoming: (playerId: string, attacks: IncomingAttack[]) => void;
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
  const notifier = { notifyPlayer: options.notify, notifyFog: options.notifyFog, notifyIncoming: options.notifyIncoming };

  async function runOnce(): Promise<number> {
    if (running) return 0;
    running = true;
    try {
      const now = options.now();
      const prisma = options.prisma;
      let completed = 0;

      try {
        const notices = await prisma.$transaction(async (tx) => {
          const out = new MarchOutbox();
          if (await hasDueMarches(tx, now)) await catchUpMarches(tx, now, marchContext, out);
          await revealMoving(tx, now, marchContext, out);
          return buildNotices(tx, out, now, options.timeScale);
        });
        completed += notices.reduce((sum, n) => sum + n.completed.length, 0);
        sendNotices(notifier, notices);
      } catch (error) {
        options.log.error({ err: error }, 'failed to process due march events');
      }

      try {
        await prisma.$transaction((tx) => processRespawns(tx, now, marchContext));
      } catch (error) {
        options.log.error({ err: error }, 'failed to respawn resource points / camps');
      }

      const due = { where: { endsAt: { lte: now } }, select: { cityId: true } } as const;
      const [upgrades, trainings, healings] = await Promise.all([
        prisma.buildingUpgrade.findMany(due),
        prisma.trainingQueue.findMany(due),
        prisma.healingQueue.findMany(due),
      ]);
      const cityIds = [...new Set([...upgrades, ...trainings, ...healings].map((row) => row.cityId))];
      for (const cityId of cityIds) {
        try {
          const result = await prisma.$transaction(async (tx) => {
            const caught = await catchUpCity(tx, cityId, now, options.timeScale);
            return { caught, state: caught.completed.length > 0 ? await readCityState(tx, cityId, now, options.timeScale) : null };
          });
          if (result.state) {
            completed += result.caught.completed.length;
            options.notify(result.caught.playerId, { city: result.state, completed: result.caught.completed });
          }
        } catch (error) {
          options.log.error({ err: error, cityId }, 'failed to process due city events');
        }
      }
      return completed;
    } finally {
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
