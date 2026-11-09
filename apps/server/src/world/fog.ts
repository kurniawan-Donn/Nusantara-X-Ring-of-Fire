import { circleTiles, createFog, fogByteLength, mergeFog, revealTiles, type FogSize, type TilePoint } from '@nusantarax/shared';
import { alliedPlayerIds } from '../alliance/store';
import type { Db } from '../city/engine';

/** A player's fog bitset (fully fogged when nothing is stored yet). */
export async function loadFog(db: Db, playerId: string, size: FogSize): Promise<Uint8Array> {
  const row = await db.playerFog.findUnique({ where: { playerId }, select: { bits: true } });
  if (row && row.bits.length === fogByteLength(size)) return Uint8Array.from(row.bits);
  return createFog(size);
}

/**
 * Fog a player SEES: the OR of the bitsets of every member of their alliance (their own when in
 * none). Computed on read; leaving the alliance falls back to the own bitset at once.
 * Writes (revealArea) always go to the player's own bitset.
 */
export async function loadVisibleFog(db: Db, playerId: string, size: FogSize): Promise<Uint8Array> {
  const ids = await alliedPlayerIds(db, playerId);
  if (ids.length === 1) return loadFog(db, playerId, size);
  const rows = await db.playerFog.findMany({ where: { playerId: { in: ids } }, select: { bits: true } });
  return mergeFog(rows.filter((r) => r.bits.length === fogByteLength(size)).map((r) => Uint8Array.from(r.bits)), size);
}

/**
 * Reveals tiles for a player and stores the result. Returns only the tiles that were newly
 * revealed, so callers (march in Phase 5) can push just the change to the client.
 */
export async function revealArea(db: Db, playerId: string, tiles: Iterable<TilePoint>, size: FogSize): Promise<TilePoint[]> {
  const fog = await loadFog(db, playerId, size);
  const changed = revealTiles(fog, size, tiles);
  if (changed.length > 0) {
    const bits = new Uint8Array(fog);
    await db.playerFog.upsert({ where: { playerId }, create: { playerId, bits }, update: { bits } });
  }
  return changed;
}

/** Reveals a Euclidean circle around a tile. */
export function revealCircle(db: Db, playerId: string, center: TilePoint, radius: number, size: FogSize): Promise<TilePoint[]> {
  return revealArea(db, playerId, circleTiles(center, radius, size), size);
}
