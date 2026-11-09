import { describe, expect, it } from 'vitest';
import { screenToTile, tileDiamond, tileToScreen } from './iso';

describe('tileToScreen', () => {
  it('places the origin tile at (0,0)', () => {
    expect(tileToScreen(0, 0, 64, 32)).toEqual({ x: 0, y: 0 });
  });

  it('moves down-right along columns and down-left along rows', () => {
    expect(tileToScreen(1, 0, 64, 32)).toEqual({ x: 32, y: 16 });
    expect(tileToScreen(0, 1, 64, 32)).toEqual({ x: -32, y: 16 });
    expect(tileToScreen(3, 3, 64, 32)).toEqual({ x: 0, y: 96 });
  });
});

describe('tileDiamond', () => {
  it('returns top, right, bottom, left corners', () => {
    expect(tileDiamond(0, 0, 64, 32)).toEqual([
      { x: 0, y: 0 },
      { x: 32, y: 16 },
      { x: 0, y: 32 },
      { x: -32, y: 16 },
    ]);
  });
});

describe('screenToTile', () => {
  it('inverts tileToScreen for points inside each diamond', () => {
    for (const [col, row] of [[0, 0], [5, 3], [159, 63], [12, 40]] as const) {
      const top = tileToScreen(col, row, 64, 32);
      // centre of the diamond
      expect(screenToTile(top.x, top.y + 16, 64, 32)).toEqual({ col, row });
      // near each corner, still inside
      expect(screenToTile(top.x, top.y + 1, 64, 32)).toEqual({ col, row });
      expect(screenToTile(top.x + 30, top.y + 16, 64, 32)).toEqual({ col, row });
      expect(screenToTile(top.x - 30, top.y + 16, 64, 32)).toEqual({ col, row });
      expect(screenToTile(top.x, top.y + 31, 64, 32)).toEqual({ col, row });
    }
  });
});
