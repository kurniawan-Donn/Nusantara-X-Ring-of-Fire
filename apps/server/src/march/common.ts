import {
  FACTION_KEYS,
  FACTIONS,
  MARCH,
  reportDataSchema,
  scaleDuration,
  type CompletedItem,
  type EruptionChangedEvent,
  type FactionBonuses,
  type ItemSource,
  type ItemStack,
  type ReportDataInput,
  type Rng,
  type TilePoint,
  type World,
} from '@nusantarax/shared';
import type { Db } from '../city/engine';
import type { MarchRecord } from './store';

export interface MarchContext {
  world: World;
  timeScale: number;
  rng: Rng;
}

/** Per-player results of a catch-up, pushed to clients after the transaction commits. */
export interface PlayerEvents {
  /** Events finished during this catch-up (for toasts / city:updated). */
  completed: CompletedItem[];
  /** Tiles newly revealed for the player (for world:fog). */
  revealed: TilePoint[];
}

/** Collects what happened to whom during a (world-wide) march catch-up. */
export class MarchOutbox {
  readonly byPlayer = new Map<string, PlayerEvents>();
  /** Players whose list of incoming attacks changed. */
  readonly incomingChanged = new Set<string>();
  /** Players whose city state changed without a completion (e.g. eruption losses on a march). */
  readonly refreshed = new Set<string>();
  /** Latest Ring of Fire stage change in this catch-up (broadcast to everyone). */
  eruption: EruptionChangedEvent | null = null;
  /** Items earned in this catch-up (camp drops, Eruption Material; Phase 11B-1), pushed after commit. */
  readonly items = new Map<string, { added: ItemStack[]; source: ItemSource }[]>();

  gainItems(playerId: string, added: readonly ItemStack[], source: ItemSource): void {
    if (added.length === 0) return;
    const list = this.items.get(playerId) ?? [];
    list.push({ added: [...added], source });
    this.items.set(playerId, list);
  }

  refresh(playerId: string): void {
    this.refreshed.add(playerId);
  }

  private entry(playerId: string): PlayerEvents {
    let events = this.byPlayer.get(playerId);
    if (!events) {
      events = { completed: [], revealed: [] };
      this.byPlayer.set(playerId, events);
    }
    return events;
  }

  complete(playerId: string, item: CompletedItem): void {
    this.entry(playerId).completed.push(item);
  }

  reveal(playerId: string, tiles: readonly TilePoint[]): void {
    if (tiles.length === 0) return;
    const { revealed } = this.entry(playerId);
    for (const tile of tiles) revealed.push(tile);
  }

  /** Events of one player (empty when nothing happened to them). */
  of(playerId: string): PlayerEvents {
    return this.byPlayer.get(playerId) ?? { completed: [], revealed: [] };
  }

  /** Every player with completed events or incoming-attack changes (city state should be pushed). */
  playersToNotify(): string[] {
    const ids = new Set<string>([...this.incomingChanged, ...this.refreshed]);
    for (const [id, events] of this.byPlayer) if (events.completed.length > 0) ids.add(id);
    return [...ids];
  }
}

export function bonusesOf(faction: string | null): FactionBonuses | null {
  return faction !== null && (FACTION_KEYS as readonly string[]).includes(faction) ? FACTIONS[faction as keyof typeof FACTIONS].bonuses : null;
}

/** Nearest whole tile of a (possibly fractional) path point. */
export const roundTile = (p: { x: number; y: number }): TilePoint => ({ x: Math.round(p.x), y: Math.round(p.y) });

/** Is the (2×2-drawn) city standing on or covering this tile? */
export const coversCity = (city: { x: number | null; y: number | null }, t: TilePoint) =>
  city.x !== null && city.y !== null && t.x - city.x >= 0 && t.x - city.x <= 1 && t.y - city.y >= 0 && t.y - city.y <= 1;

/** Turns the march around: `route` becomes its leg home. `extra` = other columns to set. */
export async function startReturn(db: Db, m: MarchRecord, at: Date, route: { path: TilePoint[]; times: number[] }, extra: object = {}) {
  await db.march.update({
    where: { id: m.id },
    data: {
      status: 'returning',
      path: JSON.stringify(route.path),
      times: JSON.stringify(route.times),
      startsAt: at,
      endsAt: new Date(at.getTime() + (route.times[route.times.length - 1] ?? 0)),
      revealedIndex: 0,
      ...extra,
    },
  });
}

/** Removes `amount` from a resource point; a depleted point disappears and respawns later in its zone. */
export async function drainNode(db: Db, nodeId: string, amount: number, at: Date, ctx: MarchContext): Promise<void> {
  const node = await db.resourceNode.findUnique({ where: { id: nodeId } });
  if (!node || amount <= 0) return;
  const left = node.amount - amount;
  if (left > 0) {
    await db.resourceNode.update({ where: { id: nodeId }, data: { amount: left } });
    return;
  }
  await db.resourceNode.delete({ where: { id: nodeId } });
  // Eruption Material is not replaced.
  if (node.eruptionId !== null) return;
  await db.nodeRespawn.create({ data: { kind: 'resource', zone: node.zone, dueAt: new Date(at.getTime() + scaleDuration(MARCH.nodeRespawnMs, ctx.timeScale)) } });
}

export async function createReport(db: Db, playerId: string, data: ReportDataInput, at?: Date): Promise<void> {
  const valid = reportDataSchema.parse(data);
  // `at` = server time of the event (scout reports: battle previews show the age of the data).
  await db.report.create({ data: { playerId, kind: valid.kind, data: JSON.stringify(valid), ...(at ? { createdAt: at } : {}) } });
}
