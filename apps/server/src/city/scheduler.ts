import type { FastifyBaseLogger } from 'fastify';
import type { CityUpdatedEvent } from '@nusantarax/shared';
import type { PrismaClient } from '../generated/prisma/client';
import { syncCity } from './engine';

export const SCHEDULER_INTERVAL_MS = 1000;

export interface SchedulerOptions {
  prisma: PrismaClient;
  timeScale: number;
  now: () => Date;
  notify: (playerId: string, event: CityUpdatedEvent) => void;
  log: FastifyBaseLogger;
}

export interface UpgradeScheduler {
  /** Processes every due queue item (building, training, healing) once; resolves to the number completed. */
  runOnce: () => Promise<number>;
  /** Runs immediately (catches up anything that finished while the server was down), then every interval. */
  start: (intervalMs?: number) => void;
  stop: () => void;
}

/**
 * Job scheduler for timed actions. Finished upgrades are found by `endsAt <= now`, so nothing is
 * lost while the server is down. Correctness does not depend on this loop: every city request
 * also catches up first. The loop only makes completions (and their socket events) timely.
 */
export function createUpgradeScheduler(options: SchedulerOptions): UpgradeScheduler {
  let running = false;
  let timer: NodeJS.Timeout | undefined;

  async function runOnce(): Promise<number> {
    if (running) return 0;
    running = true;
    try {
      const now = options.now();
      const due = { where: { endsAt: { lte: now } }, select: { cityId: true } } as const;
      const rows = await Promise.all([
        options.prisma.buildingUpgrade.findMany(due),
        options.prisma.trainingQueue.findMany(due),
        options.prisma.healingQueue.findMany(due),
      ]);
      const cityIds = [...new Set(rows.flat().map((row) => row.cityId))];

      let completed = 0;
      for (const cityId of cityIds) {
        try {
          const { caught, state } = await syncCity(options.prisma, cityId, now, options.timeScale);
          if (caught.completed.length > 0) {
            completed += caught.completed.length;
            options.notify(caught.playerId, { city: state, completed: caught.completed });
          }
        } catch (error) {
          options.log.error({ err: error, cityId }, 'failed to complete upgrade');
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
