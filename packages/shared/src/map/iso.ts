export interface ScreenPoint {
  x: number;
  y: number;
}

/**
 * Projects a tile coordinate to the screen position of the tile's top corner
 * (2:1 diamond projection). Tile (0,0) sits at screen (0,0); +col goes down-right, +row down-left.
 */
export function tileToScreen(col: number, row: number, tileWidth: number, tileHeight: number): ScreenPoint {
  return {
    x: (col - row) * (tileWidth / 2),
    y: (col + row) * (tileHeight / 2),
  };
}

/**
 * Inverse of tileToScreen: the tile (col = x, row = y) whose diamond contains a screen point.
 * May return coordinates outside the map; callers check bounds.
 */
export function screenToTile(sx: number, sy: number, tileWidth: number, tileHeight: number): { col: number; row: number } {
  const a = sx / (tileWidth / 2);
  const b = sy / (tileHeight / 2);
  return { col: Math.floor((a + b) / 2), row: Math.floor((b - a) / 2) };
}

/** The four corners of a tile's diamond, clockwise from the top corner. */
export function tileDiamond(
  col: number,
  row: number,
  tileWidth: number,
  tileHeight: number,
): [ScreenPoint, ScreenPoint, ScreenPoint, ScreenPoint] {
  const top = tileToScreen(col, row, tileWidth, tileHeight);
  const halfW = tileWidth / 2;
  const halfH = tileHeight / 2;
  return [
    top,
    { x: top.x + halfW, y: top.y + halfH },
    { x: top.x, y: top.y + tileHeight },
    { x: top.x - halfW, y: top.y + halfH },
  ];
}
