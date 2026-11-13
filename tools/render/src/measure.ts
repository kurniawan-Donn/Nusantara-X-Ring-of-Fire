import { alphaAt, type Rgba } from './image';

/**
 * Sprite metadata and checks (Phase 11A-3). Pure functions over decoded images, shared by the
 * render pipeline, the placeholder script and the client asset test.
 */

/** Alpha above which a pixel counts as art (6%, same as the 11A-2 asset test). */
export const ART_ALPHA = 16;
/** Border (px) of a sprite canvas that must stay fully transparent: shadows are never clipped. */
export const CLEAR_BORDER = 2;

export interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** Bounding box (inclusive) of pixels with alpha > `threshold`, or null when there are none. */
export function alphaBox(img: Rgba, threshold = ART_ALPHA): Box | null {
  let box: Box | null = null;
  for (let y = 0; y < img.height; y++)
    for (let x = 0; x < img.width; x++) {
      if (alphaAt(img, x, y) <= threshold) continue;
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

/** Highest alpha within `border` px of the canvas edge (0 = nothing touches the edge). */
export function borderAlpha(img: Rgba, border = CLEAR_BORDER): number {
  let max = 0;
  for (let y = 0; y < img.height; y++)
    for (let x = 0; x < img.width; x++) {
      if (x >= border && y >= border && x < img.width - border && y < img.height - border) continue;
      max = Math.max(max, alphaAt(img, x, y));
    }
  return max;
}

/** Alpha-weighted centroid of all visible pixels (null for an empty image). */
export function alphaCentroid(img: Rgba): { x: number; y: number } | null {
  let sum = 0;
  let sx = 0;
  let sy = 0;
  for (let y = 0; y < img.height; y++)
    for (let x = 0; x < img.width; x++) {
      const a = alphaAt(img, x, y);
      sum += a;
      sx += a * x;
      sy += a * y;
    }
  return sum > 0 ? { x: sx / sum, y: sy / sum } : null;
}

const luma = (img: Rgba, i: number) => 0.2126 * (img.data[i] as number) + 0.7152 * (img.data[i + 1] as number) + 0.0722 * (img.data[i + 2] as number);

/**
 * Halo check: share of edge pixels (0 < alpha < 255 next to an opaque pixel) that are much
 * brighter than their opaque neighbours (a light fringe from wrong alpha handling, the usual
 * defect of renders on a transparent film). Shadows are black and never count.
 */
export function haloShare(img: Rgba, brighterBy = 60): { edge: number; halo: number; share: number } {
  let edge = 0;
  let halo = 0;
  for (let y = 1; y < img.height - 1; y++)
    for (let x = 1; x < img.width - 1; x++) {
      const i = (y * img.width + x) * 4;
      const a = img.data[i + 3] as number;
      if (a === 0 || a === 255) continue;
      let n = 0;
      let l = 0;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const j = ((y + dy) * img.width + x + dx) * 4;
          if (img.data[j + 3] === 255) {
            n++;
            l += luma(img, j);
          }
        }
      if (n === 0) continue;
      edge++;
      if (luma(img, i) > l / n + brighterBy) halo++;
    }
  return { edge, halo, share: edge ? halo / edge : 0 };
}

export interface SpriteMeta {
  /** File px from the anchor up to the top of the art (`SpriteAsset.height`). */
  height: number;
  /** Bounding box of the art (alpha > ART_ALPHA), file px. */
  box: Box;
  /** Highest alpha in the clear border (must be 0). */
  borderAlpha: number;
  /** Share of light-fringe edge pixels (see haloShare). */
  halo: number;
  /**
   * Shadow pass, when the renderer made one: its box, and the centroid of the shadow left visible
   * beside the art (dx from the art's horizontal centre, dy from the anchor). Shadows fall to the
   * lower right: dx > 0 and dy > −dx.
   */
  shadow?: { box: Box; dx: number; dy: number };
}

export function measureSprite(img: Rgba, anchor: { x: number; y: number }, shadowPass?: Rgba): SpriteMeta {
  const box = alphaBox(img);
  if (!box) throw new Error('empty sprite');
  const meta: SpriteMeta = { height: anchor.y - box.y0, box, borderAlpha: borderAlpha(img), halo: round(haloShare(img).share, 5) };
  if (shadowPass) {
    const sbox = alphaBox(shadowPass, 8);
    const c = alphaCentroid(visibleShadow(img, shadowPass));
    if (sbox && c) meta.shadow = { box: sbox, dx: round(c.x - (box.x0 + box.x1) / 2, 1), dy: round(c.y - anchor.y, 1) };
  }
  return meta;
}

const round = (v: number, digits: number) => Math.round(v * 10 ** digits) / 10 ** digits;

/**
 * The part of a shadow pass that is still visible in the final sprite (not covered by art): where
 * the final pixel is as transparent as the shadow alone. Contact shadows under the art drop out.
 */
export function visibleShadow(art: Rgba, shadowPass: Rgba, tolerance = 12): Rgba {
  const out = { width: shadowPass.width, height: shadowPass.height, data: new Uint8Array(shadowPass.data.length) };
  for (let i = 3; i < shadowPass.data.length; i += 4) {
    const s = shadowPass.data[i] as number;
    if (s > 8 && Math.abs((art.data[i] as number) - s) <= tolerance) out.data[i] = s;
  }
  return out;
}
