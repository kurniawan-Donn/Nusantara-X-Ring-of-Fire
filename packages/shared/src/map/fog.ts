import type { TilePoint } from './world';

/**
 * Ash Fog (fog of war) as a bitset: bit (y * width + x) set = revealed.
 * 160 × 64 tiles = 1,280 bytes per player. Revealed tiles stay revealed (MVP).
 */
export interface FogSize {
  width: number;
  height: number;
}

export function fogByteLength(size: FogSize): number {
  return Math.ceil((size.width * size.height) / 8);
}

export function createFog(size: FogSize): Uint8Array {
  return new Uint8Array(fogByteLength(size));
}

export function isRevealed(fog: Uint8Array, size: FogSize, x: number, y: number): boolean {
  if (x < 0 || y < 0 || x >= size.width || y >= size.height) return false;
  const bit = y * size.width + x;
  return ((fog[bit >> 3] ?? 0) & (1 << (bit & 7))) !== 0;
}

/** Reveals tiles in place; returns only the tiles that were newly revealed (out-of-bounds ignored). */
export function revealTiles(fog: Uint8Array, size: FogSize, tiles: Iterable<TilePoint>): TilePoint[] {
  const changed: TilePoint[] = [];
  for (const { x, y } of tiles) {
    if (x < 0 || y < 0 || x >= size.width || y >= size.height) continue;
    const bit = y * size.width + x;
    const mask = 1 << (bit & 7);
    const byte = fog[bit >> 3] ?? 0;
    if ((byte & mask) === 0) {
      fog[bit >> 3] = byte | mask;
      changed.push({ x, y });
    }
  }
  return changed;
}

/** Tiles within Euclidean `radius` of a centre (clipped to the map). */
export function circleTiles(center: TilePoint, radius: number, size: FogSize): TilePoint[] {
  const tiles: TilePoint[] = [];
  const r = Math.floor(radius);
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      const x = center.x + dx;
      const y = center.y + dy;
      if (dx * dx + dy * dy > radius * radius) continue;
      if (x < 0 || y < 0 || x >= size.width || y >= size.height) continue;
      tiles.push({ x, y });
    }
  }
  return tiles;
}

export function countRevealed(fog: Uint8Array): number {
  let count = 0;
  for (const byte of fog) {
    let b = byte;
    while (b) {
      b &= b - 1;
      count++;
    }
  }
  return count;
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/** Standard base64 (environment-neutral: no Buffer/btoa needed). */
export function encodeFog(fog: Uint8Array): string {
  let out = '';
  for (let i = 0; i < fog.length; i += 3) {
    const a = fog[i] ?? 0;
    const b = fog[i + 1] ?? 0;
    const c = fog[i + 2] ?? 0;
    const n = (a << 16) | (b << 8) | c;
    out += B64[(n >> 18) & 63];
    out += B64[(n >> 12) & 63];
    out += i + 1 < fog.length ? B64[(n >> 6) & 63] : '=';
    out += i + 2 < fog.length ? B64[n & 63] : '=';
  }
  return out;
}

export function decodeFog(encoded: string, size: FogSize): Uint8Array {
  const clean = encoded.replace(/=+$/, '');
  const bytes: number[] = [];
  let buffer = 0;
  let bits = 0;
  for (const char of clean) {
    const value = B64.indexOf(char);
    if (value < 0) throw new Error('fog is not valid base64');
    buffer = (buffer << 6) | value;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((buffer >> bits) & 0xff);
    }
  }
  if (bytes.length !== fogByteLength(size)) throw new Error(`fog has ${bytes.length} bytes, expected ${fogByteLength(size)}`);
  return Uint8Array.from(bytes);
}

/**
 * Shared fog of an alliance: bitwise OR of several fog bitsets of the same size (the first one
 * is copied, never modified).
 */
export function mergeFog(fogs: readonly Uint8Array[], size: FogSize): Uint8Array {
  const out = createFog(size);
  for (const fog of fogs) {
    const n = Math.min(out.length, fog.length);
    for (let i = 0; i < n; i++) out[i] = (out[i] as number) | (fog[i] as number);
  }
  return out;
}
