import type { Rgba } from './image';

/**
 * Ash fog at the edge of the city background (Phase 11A-3): the background fades into the dark
 * of the game canvas on purpose, like ash haze around the city. Pure and deterministic.
 * The amount rises from 0 at `band` px from the edge to `max` at the edge, with a soft value noise
 * so the fog line is not a straight frame.
 */
export interface FogOptions {
  /** Width of the fog band (file px). */
  band: number;
  /** Fog strength at the very edge (0–1). */
  max: number;
  /** Fog colour (sRGB 0xRRGGBB): the canvas background colour. */
  color: number;
  /** Size of a noise cell (file px). */
  cell: number;
  /** How much the noise moves the fog line (share of the band). */
  wobble: number;
  seed: number;
}

export const EDGE_FOG: FogOptions = { band: 420, max: 0.9, color: 0x15130f, cell: 160, wobble: 0.35, seed: 11 };

const hash = (x: number, y: number, seed: number) => {
  let h = (x * 374761393 + y * 668265263 + seed * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
};
const smooth = (t: number) => t * t * (3 - 2 * t);

/** Smooth value noise in [0, 1]. */
export function valueNoise(x: number, y: number, seed: number): number {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = smooth(x - x0);
  const fy = smooth(y - y0);
  const a = hash(x0, y0, seed);
  const b = hash(x0 + 1, y0, seed);
  const c = hash(x0, y0 + 1, seed);
  const d = hash(x0 + 1, y0 + 1, seed);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}

/** Fog amount (0–1) at a pixel of a width × height image. */
export function fogAmount(x: number, y: number, width: number, height: number, o: FogOptions = EDGE_FOG): number {
  const edge = Math.min(x + 0.5, y + 0.5, width - x - 0.5, height - y - 0.5);
  const reach = o.band * (1 - o.wobble + o.wobble * valueNoise(x / o.cell, y / o.cell, o.seed));
  if (edge >= reach) return 0;
  return o.max * smooth(1 - edge / reach);
}

/** Applies the edge fog in place (opaque image). */
export function applyEdgeFog(img: Rgba, o: FogOptions = EDGE_FOG): void {
  const r = (o.color >> 16) & 0xff;
  const g = (o.color >> 8) & 0xff;
  const b = o.color & 0xff;
  for (let y = 0; y < img.height; y++)
    for (let x = 0; x < img.width; x++) {
      const f = fogAmount(x, y, img.width, img.height, o);
      if (f <= 0) continue;
      const i = (y * img.width + x) * 4;
      img.data[i] = Math.round((img.data[i] as number) * (1 - f) + r * f);
      img.data[i + 1] = Math.round((img.data[i + 1] as number) * (1 - f) + g * f);
      img.data[i + 2] = Math.round((img.data[i + 2] as number) * (1 - f) + b * f);
    }
}

/**
 * Seam check: mean absolute step (per channel) across the seam between two pieces, and the mean
 * step between neighbouring columns (or rows) up to `span` px on both sides of it. A seam line shows
 * up as a step clearly larger than the steps around it.
 */
export function seamStep(left: Rgba, right: Rgba, axis: 'x' | 'y', span = 8): { seam: number; around: number } {
  const n = axis === 'x' ? left.height : left.width;
  const at = (img: Rgba, along: number, across: number, c: number) => {
    const x = axis === 'x' ? across : along;
    const y = axis === 'x' ? along : across;
    return img.data[(y * img.width + x) * 4 + c] as number;
  };
  const last = (axis === 'x' ? left.width : left.height) - 1;
  let seam = 0;
  let around = 0;
  for (let k = 0; k < n; k++)
    for (let c = 0; c < 3; c++) {
      seam += Math.abs(at(left, k, last, c) - at(right, k, 0, c));
      for (let d = 1; d <= span; d++) around += (Math.abs(at(left, k, last - d, c) - at(left, k, last - d + 1, c)) + Math.abs(at(right, k, d, c) - at(right, k, d - 1, c))) / 2;
    }
  return { seam: seam / (n * 3), around: around / (n * 3 * span) };
}
