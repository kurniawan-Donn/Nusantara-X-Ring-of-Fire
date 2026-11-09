import type { FastifyBaseLogger } from 'fastify';
import type { CityUpdatedEvent, CompletedItem, Rng, TilePoint, World } from '@nusantarax/shared';
import type { PrismaClient } from '../generated/prisma/client';
import { catchUpMarches, processRespawns, type MarchContext } from '../march/engine';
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
  log: FastifyBaseLogger;
}

export interface UpgradeScheduler {
  /** Processes every due item once (city queues, marches, fog along moving marches, respawns). Resolves to the number of completed events. */
  runOnce: () => Promise<number>;
  /** Runs immediately (catches up anything that finished while the server was down), then every interval. */
  start: (intervalMs?: number) => void;
  stop: () => void;
}

/**
 * Job scheduler for timed actions. Due work is found by `endsAt <= now`, so nothing is lost while
 * the server is down. Correctness does not depend on this loop: every city request also catches
 * up first. The loop makes completions, fog reveals and their socket events timely, batched per player.
 */
export function createUpgradeScheduler(options: SchedulerOptions): UpgradeScheduler {
  let running = false;
  let timer: NodeJS.Timeout | undefined;
  const marchContext: MarchContext = { world: options.world, timeScale: options.timeScale, rng: options.rng };

  async function runOnce(): Promise<number> {
    if (running) return 0;
    running = true;
    try {
      const now = options.now();
      const prisma = options.prisma;
      const due = { where: { endsAt: { lte: now } }, select: { cityId: true } } as const;
      const [upgrades, trainings, healings, marches] = await Promise.all([
        prisma.buildingUpgrade.findMany(due),
        prisma.trainingQueue.findMany(due),
        prisma.healingQueue.findMany(due),
        // Due marches, plus marches on the move (their fog opens step by step).
        prisma.march.findMany({
          where: { OR: [{ endsAt: { lte: now } }, { status: { in: ['outbound', 'returning'] } }] },
          select: { cityId: true },
        }),
      ]);
      const cityIds = [...new Set([...upgrades, ...trainings, ...healings, ...marches].map((row) => row.cityId))];

      let completed = 0;
      for (const cityId of cityIds) {
        try {
          const result = await prisma.$transaction(async (tx) => {
            const city = await tx.city.findUniqueOrThrow({ where: { id: cityId }, select: { playerId: true } });
            const marchResult = await catchUpMarches(tx, city.playerId, now, marchContext);
            const cityResult = await catchUpCity(tx, cityId, now, options.timeScale);
            const items: CompletedItem[] = [...marchResult.completed, ...cityResult.completed];
            return {
              playerId: city.playerId,
              items,
              revealed: marchResult.revealed,
              state: items.length > 0 ? await readCityState(tx, cityId, now, options.timeScale) : null,
            };
          });
          if (result.state) {
            completed += result.items.length;
            options.notify(result.playerId, { city: result.state, completed: result.items });
          }
          if (result.revealed.length > 0) options.notifyFog(result.playerId, result.revealed);
        } catch (error) {
          options.log.error({ err: error, cityId }, 'failed to process due city/march events');
        }
      }

      try {
        await prisma.$transaction((tx) => processRespawns(tx, now, marchContext));
      } catch (error) {
        options.log.error({ err: error }, 'failed to respawn resource points');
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
