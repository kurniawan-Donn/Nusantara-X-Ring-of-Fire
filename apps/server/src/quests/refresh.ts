import type { PrismaClient } from '../generated/prisma/client';
import type { QuestsChangedEvent } from '@nusantarax/shared';
import { serverMetrics } from '../metrics';
import { evaluateQuests, questsView } from './engine';
import { dailyToday, dailyView } from './daily';

/**
 * Debounced quest re-evaluation per player (Phase 11E). Triggers (game events, city pushes, finished
 * requests) only schedule a check; the check reads stored data, so a lost trigger changes nothing —
 * the next one (or login, or opening the panel) gives the same result. Several triggers within
 * `delayMs` become one evaluation. Pushes `quests:changed` when something became done.
 */
export interface QuestRefresher {
  schedule(playerId: string): void;
  /** Runs every pending check now (tests, shutdown). */
  flush(): Promise<void>;
  stop(): void;
}

export function createQuestRefresher(deps: {
  prisma: PrismaClient;
  now: () => Date;
  timeScale: number;
  emit: (playerId: string, event: QuestsChangedEvent) => void;
  delayMs?: number;
  log?: { warn: (obj: unknown, msg: string) => void };
}): QuestRefresher {
  const delay = deps.delayMs ?? 500;
  const pending = new Map<string, ReturnType<typeof setTimeout>>();
  const running = new Map<string, Promise<void>>();

  const run = async (playerId: string): Promise<void> => {
    pending.delete(playerId);
    const started = performance.now();
    try {
      const result = await deps.prisma.$transaction(async (tx) => {
        const at = deps.now();
        const newlyDone: QuestsChangedEvent['newlyDone'] = await evaluateQuests(tx, playerId, at);
        const daily = await dailyToday(tx, playerId, at, deps.timeScale);
        for (const m of daily?.crossed ?? []) newlyDone.push({ kind: 'daily', id: String(m) });
        if (newlyDone.length === 0 && !(daily && daily.autoGranted.length > 0)) return null;
        return { newlyDone, claimable: (await questsView(tx, playerId, daily ? dailyView(daily.today) : null)).claimable };
      });
      if (result) deps.emit(playerId, result);
    } catch (err) {
      deps.log?.warn({ err, playerId }, 'quest evaluation failed (retried on the next trigger)');
    } finally {
      serverMetrics.questEval.record(performance.now() - started);
    }
  };

  return {
    schedule(playerId) {
      if (pending.has(playerId)) return;
      pending.set(
        playerId,
        setTimeout(() => {
          const p = (running.get(playerId) ?? Promise.resolve()).then(() => run(playerId));
          running.set(playerId, p);
          void p.finally(() => {
            if (running.get(playerId) === p) running.delete(playerId);
          });
        }, delay),
      );
    },
    async flush() {
      const ids = [...pending.keys()];
      for (const id of ids) {
        clearTimeout(pending.get(id));
        await run(id);
      }
      await Promise.all(running.values());
    },
    stop() {
      for (const t of pending.values()) clearTimeout(t);
      pending.clear();
    },
  };
}
