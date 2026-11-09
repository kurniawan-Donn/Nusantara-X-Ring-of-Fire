import { describe, expect, it } from 'vitest';
import { tileDiamond, tileToScreen } from './iso';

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
