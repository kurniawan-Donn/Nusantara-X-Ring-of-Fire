import type { CompletedItem } from '@nusantarax/shared';

/**
 * In-process game event bus (Phase 11C, decision K5): triggers for quests and daily missions (11E).
 * Events are emitted AFTER the transaction committed and are not stored. They can be lost if the
 * server stops right after a commit, so 11E must compute progress from stored data (ledgers,
 * building levels, reports) and use events only to refresh it.
 */
export type GameEvent =
  | { type: 'survivor_rescued'; playerId: string; count: number }
  | { type: 'survivor_found'; playerId: string; count: number }
  | { type: 'survivor_assigned'; playerId: string; buildingId: string | null; workers: number | null }
  | { type: 'pondok_upgraded'; playerId: string; level: number };

export type GameEventListener = (event: GameEvent) => void;

export class GameEventBus {
  private readonly listeners = new Set<GameEventListener>();

  on(listener: GameEventListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  emit(event: GameEvent): void {
    for (const listener of this.listeners) {
      try {
        listener(event);
      } catch {
        // A listener never breaks the game flow.
      }
    }
  }
}

/** Events carried by a `city:updated` push (rescues, finds, Lodge upgrades). */
export function eventsFromCompleted(playerId: string, completed: readonly CompletedItem[]): GameEvent[] {
  const out: GameEvent[] = [];
  for (const item of completed) {
    if (item.kind === 'survivors' && item.count > 0) out.push({ type: item.source === 'camp' ? 'survivor_rescued' : 'survivor_found', playerId, count: item.count });
    if (item.kind === 'building' && item.buildingKey === 'survivor_lodge') out.push({ type: 'pondok_upgraded', playerId, level: item.level });
  }
  return out;
}
