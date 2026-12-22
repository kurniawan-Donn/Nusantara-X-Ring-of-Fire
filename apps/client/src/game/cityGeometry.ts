import { tileToScreen, type PlotConfig } from '@nusantarax/shared';
import type { IconAsset, SpriteAsset } from '../assets/manifest';
import type { Rect } from './cityCamera';

/**
 * City projection and plot geometry (Phase 11A-2), pure and unit-tested
 * (test/cityGeometry.test.ts). World units are 1× px; the top corner of tile (0,0) is (0,0)
 * (`tileToScreen`), +col goes down-right, +row down-left, north is up-right.
 */

export const CITY_TILE = { w: 64, h: 32 } as const;

export interface Point {
  x: number;
  y: number;
}

/** World point of the centre of a plot's footprint diamond (where sprite anchors go). */
export function plotCenter(plot: Pick<PlotConfig, 'tileX' | 'tileY' | 'size'>): Point {
  return tileToScreen(plot.tileX + plot.size / 2, plot.tileY + plot.size / 2, CITY_TILE.w, CITY_TILE.h);
}

/** Footprint diamond [top, right, bottom, left] of a plot. */
export function plotDiamond(plot: Pick<PlotConfig, 'tileX' | 'tileY' | 'size'>): [Point, Point, Point, Point] {
  const c = plotCenter(plot);
  const hw = (plot.size * CITY_TILE.w) / 2;
  const hh = (plot.size * CITY_TILE.h) / 2;
  return [
    { x: c.x, y: c.y - hh },
    { x: c.x + hw, y: c.y },
    { x: c.x, y: c.y + hh },
    { x: c.x - hw, y: c.y },
  ];
}

/** World rectangle a sprite covers when its anchor sits on `at` (scale 1 / resolution). */
export function spriteRect(asset: Pick<SpriteAsset | IconAsset, 'canvas' | 'anchor' | 'resolution'>, at: Point): Rect {
  const s = 1 / asset.resolution;
  return { x: at.x - asset.anchor.x * s, y: at.y - asset.anchor.y * s, w: asset.canvas.w * s, h: asset.canvas.h * s };
}

/** World rectangle of the city background (its file origin is the top corner of tile (0,0)). */
export function backgroundRect(background: { resolution: number; size: { w: number; h: number }; origin: { x: number; y: number } }): Rect {
  const s = 1 / background.resolution;
  return { x: -background.origin.x * s, y: -background.origin.y * s, w: background.size.w * s, h: background.size.h * s };
}

/** World px of the art above the plot centre: the sprite's `height` (file px) at its resolution. */
export const artHeight = (asset: Pick<SpriteAsset, 'height' | 'resolution'>) => asset.height / asset.resolution;

export function pointInPolygon(p: Point, polygon: readonly Point[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i] as Point;
    const b = polygon[j] as Point;
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

/** Art pixels are ≥ 240; the baked shadow stays below 192 (docs/ASSET_SPEC.md): only the art itself is clicked. */
export const SOLID_ALPHA = 208;

/** File pixel of a sprite (anchored at `at`) under a world point, or null outside its canvas. */
export function spritePixel(asset: Pick<SpriteAsset, 'canvas' | 'anchor' | 'resolution'>, at: Point, p: Point): Point | null {
  const x = Math.floor((p.x - at.x) * asset.resolution + asset.anchor.x);
  const y = Math.floor((p.y - at.y) * asset.resolution + asset.anchor.y);
  return x >= 0 && y >= 0 && x < asset.canvas.w && y < asset.canvas.h ? { x, y } : null;
}

/**
 * Plot under a world point (Phase 11F): first the front-most art whose visible pixel is there, then
 * the footprint. So a building peeking out behind a taller one stays clickable, and the empty air
 * around a tower does not catch clicks. `alphaAt` reads one pixel of a texture (0–255).
 */
export function plotUnderPoint<T extends { footprint: readonly Point[]; center: Point; art: readonly SpriteAsset[] }>(
  p: Point,
  plots: readonly T[],
  alphaAt: (key: string, x: number, y: number) => number,
): T | null {
  const solid = plots.filter((plot) =>
    plot.art.some((asset) => {
      const px = spritePixel(asset, plot.center, p);
      return px !== null && alphaAt(asset.key, px.x, px.y) >= SOLID_ALPHA;
    }),
  );
  return frontMost(solid) ?? frontMost(plots.filter((plot) => pointInPolygon(p, plot.footprint)));
}

/** Plots in front (larger centre y) win. */
function frontMost<T extends { center: Point }>(plots: readonly T[]): T | null {
  let best: T | null = null;
  for (const plot of plots) {
    if (!best || plot.center.y > best.center.y || (plot.center.y === best.center.y && plot.center.x > best.center.x)) best = plot;
  }
  return best;
}

export function rectsOverlap(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

/** Whether a world rectangle is on screen (view grown by `margin` world px). */
export function isVisible(rect: Rect, view: Rect, margin: number): boolean {
  return rectsOverlap(rect, { x: view.x - margin, y: view.y - margin, w: view.w + margin * 2, h: view.h + margin * 2 });
}

/**
 * Name label or compact badge (Phase 11A-3 fix): at every zoom a plot shows only its badge (level
 * number, or a status icon), so 30 plots never cover each other with names. The full name and
 * detail show for the hovered or selected plot, or for all plots while "Show names" is on.
 */
export function labelMode(focused: boolean, showNames: boolean): 'name' | 'badge' {
  return focused || showNames ? 'name' : 'badge';
}

/** Depth of a plot's objects: back to front by the anchor's y, then x. */
export const plotDepth = (center: Point, base: number) => base + (center.y + 1000) / 10_000 + (center.x + 2000) / 100_000_000;
