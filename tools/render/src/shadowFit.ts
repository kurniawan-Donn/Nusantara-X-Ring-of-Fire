import { PX_PER_BU } from './spec';

/**
 * Does a building and its shadow fit a sprite canvas? (Phase 11A-3, sun angle decision.)
 * Geometry of ASSET_SPEC.md: 2× file px relative to the anchor; tile (u, v) at height z (BU) →
 * x = 64(u − v), y = 32(u + v) − z · PX_PER_BU · cos 30°; the sun shines from tile −x, so the shadow
 * of (u, v, z) lies on the ground at (u + z / tan(elevation), v).
 */

/** File px per BU of height (≈ 78.4). */
export const PX_PER_BU_UP = PX_PER_BU * Math.cos(Math.PI / 6);

export interface Block {
  /** Half size of the square block in tiles (centred on the plot centre). */
  half: number;
  /** Height in BU. */
  height: number;
}

export interface Canvas {
  w: number;
  h: number;
  anchor: { x: number; y: number };
  /** Border that must stay transparent (px). */
  border: number;
}

export const CANVAS_512: Canvas = { w: 512, h: 512, anchor: { x: 256, y: 384 }, border: 2 };
export const CANVAS_1024: Canvas = { w: 1024, h: 1024, anchor: { x: 512, y: 640 }, border: 2 };

const project = (u: number, v: number, z: number) => ({ x: 64 * (u - v), y: 32 * (u + v) - z * PX_PER_BU_UP });

/** Extent (file px relative to the anchor) of a set of blocks with their shadows. */
export function extent(blocks: readonly Block[], elevationDeg: number): { left: number; right: number; top: number; bottom: number } {
  const t = Math.tan((elevationDeg * Math.PI) / 180);
  let left = 0;
  let right = 0;
  let top = 0;
  let bottom = 0;
  for (const b of blocks) {
    for (const [u, v] of [
      [-b.half, -b.half],
      [b.half, -b.half],
      [b.half, b.half],
      [-b.half, b.half],
    ] as const) {
      for (const p of [project(u, v, 0), project(u, v, b.height), project(u + b.height / t, v, 0)]) {
        left = Math.min(left, p.x);
        right = Math.max(right, p.x);
        top = Math.min(top, p.y);
        bottom = Math.max(bottom, p.y);
      }
    }
  }
  return { left, right, top, bottom };
}

/** Free px on each side (negative = clipped). */
export function margins(blocks: readonly Block[], elevationDeg: number, canvas: Canvas): { left: number; right: number; top: number; bottom: number; fits: boolean } {
  const e = extent(blocks, elevationDeg);
  const m = {
    left: canvas.anchor.x + e.left - canvas.border,
    right: canvas.w - canvas.border - (canvas.anchor.x + e.right),
    top: canvas.anchor.y + e.top - canvas.border,
    bottom: canvas.h - canvas.border - (canvas.anchor.y + e.bottom),
  };
  return { ...m, fits: m.left >= 0 && m.right >= 0 && m.top >= 0 && m.bottom >= 0 };
}

/** Tallest block of half size `half` whose shadow and top still fit (BU, 0.01 steps). */
export function maxHeight(half: number, elevationDeg: number, canvas: Canvas): number {
  let lo = 0;
  let hi = 20;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (margins([{ half, height: mid }], elevationDeg, canvas).fits) lo = mid;
    else hi = mid;
  }
  return Math.floor(lo * 100) / 100;
}

/** Lowest sun elevation (whole degrees) at which the blocks fit, or null up to 89°. */
export function minElevation(blocks: readonly Block[], canvas: Canvas): number | null {
  for (let e = 20; e < 90; e++) if (margins(blocks, e, canvas).fits) return e;
  return null;
}
