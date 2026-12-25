import type { CityState, CompletedItem, EruptionChangedEvent, IncomingAttack, InventoryChangedEvent, TilePoint } from '@nusantarax/shared';
import { unseenCount } from '../items/store';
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
  /** Items earned (Phase 11B-1). */
  inventory: InventoryChangedEvent[];
}

/** Notices for players, plus the latest Ring of Fire stage change (for everyone). */
export type NoticeBatch = PlayerNotice[] & { eruption?: EruptionChangedEvent | null };

export interface Notifier {
  notifyPlayer: (playerId: string, event: { city: CityState; completed: CompletedItem[] }) => void;
  notifyFog: (playerId: string, tiles: TilePoint[]) => void;
  notifyIncoming: (playerId: string, attacks: IncomingAttack[]) => void;
  /** Broadcast to every connected socket. */
  notifyEruption: (event: EruptionChangedEvent) => void;
  /** Items added or used (Phase 11B-1). */
  notifyInventory?: (playerId: string, event: InventoryChangedEvent) => void;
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
  const ids = new Set<string>([...out.byPlayer.keys(), ...out.incomingChanged, ...out.refreshed, ...out.items.keys()]);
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
      inventory: await inventoryEvents(db, playerId, out.items.get(playerId) ?? []),
    });
  }
  // Shared fog: tiles one member revealed open up for every member of the alliance too.
  const byId = new Map(notices.map((n) => [n.playerId, n]));
  // Only what each member opened themself is passed on, never tiles that were passed on to them.
  const opened = notices.filter((n) => n.revealed.length > 0).map((n) => ({ playerId: n.playerId, tiles: n.revealed }));
  const known = new Map<PlayerNotice, Set<number>>();
  for (const { playerId, tiles } of opened) {
    for (const allyId of await alliedPlayerIds(db, playerId)) {
      if (allyId === playerId) continue;
      let target = byId.get(allyId);
      if (!target) {
        target = { playerId: allyId, city: null, completed: [], revealed: [], incoming: null, refresh: false, inventory: [] };
        byId.set(allyId, target);
        notices.push(target);
      }
      let seen = known.get(target);
      if (!seen) {
        seen = new Set(target.revealed.map(tileKey));
        known.set(target, seen);
        target.revealed = [...target.revealed];
      }
      for (const tile of tiles) {
        if (seen.has(tileKey(tile))) continue;
        seen.add(tileKey(tile));
        target.revealed.push(tile);
      }
    }
  }
  return Object.assign(notices, { eruption: out.eruption });
}

const tileKey = (t: { x: number; y: number }) => t.y * 65_536 + t.x;

/** Pushes notices over Socket.IO (after commit). */
export function sendNotices(notifier: Notifier, notices: NoticeBatch): void {
  if (notices.eruption) notifier.notifyEruption(notices.eruption);
  for (const n of notices) {
    if (n.city && (n.completed.length > 0 || n.incoming !== null || n.refresh)) notifier.notifyPlayer(n.playerId, { city: n.city, completed: n.completed });
    if (n.revealed.length > 0) notifier.notifyFog(n.playerId, n.revealed);
    if (n.incoming !== null) notifier.notifyIncoming(n.playerId, n.incoming);
    for (const event of n.inventory) notifier.notifyInventory?.(n.playerId, event);
  }
}

/** Socket events for items a player earned during a catch-up (badge count read inside the transaction). */
async function inventoryEvents(db: Db, playerId: string, gains: readonly { added: InventoryChangedEvent['added']; source: InventoryChangedEvent['source'] }[]): Promise<InventoryChangedEvent[]> {
  if (gains.length === 0) return [];
  const player = await db.player.findUnique({ where: { id: playerId }, select: { inventorySeenAt: true } });
  const unseen = await unseenCount(db, playerId, player?.inventorySeenAt ?? null);
  return gains.map((g) => ({ added: g.added, removed: [], source: g.source, unseen }));
}
