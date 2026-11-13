import type { Rgba } from './image';
import { alphaBox, type Box } from './measure';

/**
 * Calibration checks (Phase 11A-3): flat diamonds rendered by Blender must land exactly where the
 * game draws plots (apps/client/src/game/cityGeometry.ts: tile (x, y) top corner at 1× world
 * (32(x − y), 16(x + y)); 2× file px in the background = origin + 2 × that).
 */

/** Expected box (inclusive file px) of an n×n diamond centred on the sprite anchor. */
export function spriteDiamondBox(n: number, anchor = { x: 256, y: 384 }): Box {
  return { x0: anchor.x - 64 * n, y0: anchor.y - 32 * n, x1: anchor.x + 64 * n - 1, y1: anchor.y + 32 * n - 1 };
}

/** Expected box (inclusive file px) of a plot diamond in the whole 2× background. */
export function backgroundPlotBox(plot: { x: number; y: number; size: number }, origin: { x: number; y: number }): Box {
  const cx = plot.x + plot.size / 2;
  const cy = plot.y + plot.size / 2;
  const x = origin.x + 64 * (cx - cy);
  const y = origin.y + 32 * (cx + cy);
  return { x0: x - 64 * plot.size, y0: y - 32 * plot.size, x1: x + 64 * plot.size - 1, y1: y + 32 * plot.size - 1 };
}

/** Same colours as render.py `calibration_colors`. */
export function calibrationColors(n: number): [number, number, number][] {
  return Array.from({ length: n }, (_, i) => [(40 + i * 7) % 256, (250 - i * 7) % 256, (i * 53 + 17) % 256]);
}

/** Box of the pixels of one colour (±tolerance per channel, alpha > 128). */
export function colorBox(img: Rgba, rgb: readonly number[], tolerance = 3): Box | null {
  let box: Box | null = null;
  const d = img.data;
  for (let y = 0; y < img.height; y++)
    for (let x = 0; x < img.width; x++) {
      const i = (y * img.width + x) * 4;
      if ((d[i + 3] as number) < 128) continue;
      if (Math.abs((d[i] as number) - (rgb[0] as number)) > tolerance || Math.abs((d[i + 1] as number) - (rgb[1] as number)) > tolerance || Math.abs((d[i + 2] as number) - (rgb[2] as number)) > tolerance) continue;
      if (!box) box = { x0: x, y0: y, x1: x, y1: y };
      else {
        box.x0 = Math.min(box.x0, x);
        box.x1 = Math.max(box.x1, x);
        box.y0 = Math.min(box.y0, y);
        box.y1 = Math.max(box.y1, y);
      }
    }
  return box;
}

/** Largest corner difference (px) between two boxes; Infinity when one is missing. */
export function boxError(got: Box | null, want: Box): number {
  if (!got) return Infinity;
  return Math.max(Math.abs(got.x0 - want.x0), Math.abs(got.y0 - want.y0), Math.abs(got.x1 - want.x1), Math.abs(got.y1 - want.y1));
}

export const spriteBox = (img: Rgba): Box | null => alphaBox(img, 128);
