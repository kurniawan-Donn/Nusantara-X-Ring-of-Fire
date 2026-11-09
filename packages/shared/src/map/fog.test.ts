import { describe, expect, it } from 'vitest';
import { circleTiles, countRevealed, createFog, decodeFog, encodeFog, fogByteLength, isRevealed, revealTiles } from './fog';

const size = { width: 160, height: 64 };

describe('fog bitset', () => {
  it('is 1,280 bytes for the 160 × 64 map and starts fully fogged', () => {
    expect(fogByteLength(size)).toBe(1280);
    const fog = createFog(size);
    expect(countRevealed(fog)).toBe(0);
    expect(isRevealed(fog, size, 0, 0)).toBe(false);
  });

  it('reveals tiles and reports only the newly revealed ones', () => {
    const fog = createFog(size);
    expect(revealTiles(fog, size, [{ x: 3, y: 2 }, { x: 159, y: 63 }])).toHaveLength(2);
    expect(revealTiles(fog, size, [{ x: 3, y: 2 }, { x: 4, y: 2 }])).toEqual([{ x: 4, y: 2 }]);
    expect(isRevealed(fog, size, 3, 2)).toBe(true);
    expect(isRevealed(fog, size, 159, 63)).toBe(true);
    expect(isRevealed(fog, size, 2, 2)).toBe(false);
    expect(countRevealed(fog)).toBe(3);
  });

  it('ignores out-of-bounds tiles', () => {
    const fog = createFog(size);
    expect(revealTiles(fog, size, [{ x: -1, y: 0 }, { x: 160, y: 0 }, { x: 0, y: 64 }])).toEqual([]);
    expect(isRevealed(fog, size, -1, 0)).toBe(false);
  });

  it('reveals a Euclidean circle of radius 10 (clipped at the edges)', () => {
    const circle = circleTiles({ x: 50, y: 30 }, 10, size);
    expect(circle).toHaveLength(317); // lattice points with dx² + dy² ≤ 100
    expect(circle).toContainEqual({ x: 60, y: 30 });
    expect(circle).not.toContainEqual({ x: 58, y: 37 }); // 8² + 7² = 113 > 100
    expect(circleTiles({ x: 0, y: 0 }, 10, size).every((t) => t.x >= 0 && t.y >= 0)).toBe(true);
  });

  it('round-trips through base64', () => {
    const fog = createFog(size);
    revealTiles(fog, size, circleTiles({ x: 20, y: 20 }, 10, size));
    const encoded = encodeFog(fog);
    expect(decodeFog(encoded, size)).toEqual(fog);
    expect(() => decodeFog('AAAA', size)).toThrow();
  });

  it('matches standard base64', () => {
    expect(encodeFog(Uint8Array.from([77, 97, 110]))).toBe('TWFu');
    expect(encodeFog(Uint8Array.from([77, 97]))).toBe('TWE=');
    expect(encodeFog(Uint8Array.from([77]))).toBe('TQ==');
  });
});
