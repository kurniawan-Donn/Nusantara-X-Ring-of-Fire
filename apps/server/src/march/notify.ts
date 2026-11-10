import type { CityState, CompletedItem, EruptionChangedEvent, IncomingAttack, TilePoint } from '@nusantarax/shared';
import { alliedPlayerIds } from '../alliance/store';
import { readCityState, readIncomingAttacks, type Db } from '../city/engine';
import type { MarchOutbox } from './common';

/** What to push to one player once the transaction has committed. */
export interface PlayerNotice {
  playerId: string;
  /** Fresh city state (null when the player has no city). */
  city: CityState | null;
  completed: CompletedItem[];
  revealed: TilePoint[];
  /** New list of incoming attacks when it changed, else null. */
  incoming: IncomingAttack[] | null;
  /** City state changed without a completion (eruption losses): push it anyway. */
  refresh: boolean;
}

/** Notices for players, plus the latest Ring of Fire stage change (for everyone). */
export type NoticeBatch = PlayerNotice[] & { eruption?: EruptionChangedEvent | null };

export interface Notifier {
  notifyPlayer: (playerId: string, event: { city: CityState; completed: CompletedItem[] }) => void;
  notifyFog: (playerId: string, tiles: TilePoint[]) => void;
  notifyIncoming: (playerId: string, attacks: IncomingAttack[]) => void;
  /** Broadcast to every connected socket. */
  notifyEruption: (event: EruptionChangedEvent) => void;
}

/**
 * Builds the notices for everyone a march catch-up touched (inside the transaction, so the city
 * state is consistent). `extra` adds completions for a player (e.g. the requester's city queue)
 * and `incoming` marks more players whose incoming-attack list changed.
 */
export async function buildNotices(
  db: Db,
  out: MarchOutbox,
  at: Date,
  timeScale: number,
  options: { extra?: { playerId: string; completed: CompletedItem[] }; incoming?: (string | null)[] } = {},
): Promise<NoticeBatch> {
  for (const id of options.incoming ?? []) if (id) out.incomingChanged.add(id);
  const ids = new Set<string>([...out.byPlayer.keys(), ...out.incomingChanged, ...out.refreshed]);
  if (options.extra && options.extra.completed.length > 0) ids.add(options.extra.playerId);

  const notices: PlayerNotice[] = [];
  for (const playerId of ids) {
    const events = out.of(playerId);
    const completed = [...events.completed, ...(options.extra?.playerId === playerId ? options.extra.completed : [])];
    const incomingChanged = out.incomingChanged.has(playerId);
    const refresh = out.refreshed.has(playerId);
    const needsCity = completed.length > 0 || incomingChanged || refresh;
    const city = needsCity ? await db.city.findUnique({ where: { playerId }, select: { id: true } }) : null;
    notices.push({
      playerId,
      city: city ? await readCityState(db, city.id, at, timeScale) : null,
      completed,
      revealed: events.revealed,
      incoming: incomingChanged ? await readIncomingAttacks(db, playerId) : null,
      refresh,
    });
  }
  // Shared fog: tiles one member revealed open up for every member of the alliance too.
  const byId = new Map(notices.map((n) => [n.playerId, n]));
  for (const notice of [...notices]) {
    if (notice.revealed.length === 0) continue;
    for (const allyId of await alliedPlayerIds(db, notice.playerId)) {
      if (allyId === notice.playerId) continue;
      let target = byId.get(allyId);
      if (!target) {
        target = { playerId: allyId, city: null, completed: [], revealed: [], incoming: null, refresh: false };
        byId.set(allyId, target);
        notices.push(target);
      }
      target.revealed.push(...notice.revealed);
    }
  }
  return Object.assign(notices, { eruption: out.eruption });
}

/** Pushes notices over Socket.IO (after commit). */
export function sendNotices(notifier: Notifier, notices: NoticeBatch): void {
  if (notices.eruption) notifier.notifyEruption(notices.eruption);
  for (const n of notices) {
    if (n.city && (n.completed.length > 0 || n.incoming !== null || n.refresh)) notifier.notifyPlayer(n.playerId, { city: n.city, completed: n.completed });
    if (n.revealed.length > 0) notifier.notifyFog(n.playerId, n.revealed);
    if (n.incoming !== null) notifier.notifyIncoming(n.playerId, n.incoming);
  }
}
