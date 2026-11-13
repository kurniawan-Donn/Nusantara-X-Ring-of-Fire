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

/**
 * Click area of a plot: its footprint plus, for art taller than the footprint, a column above it
 * up to `height` world px over the plot centre, as a hexagon.
 */
export function plotHitPolygon(plot: Pick<PlotConfig, 'tileX' | 'tileY' | 'size'>, height: number): Point[] {
  const [top, right, bottom, left] = plotDiamond(plot);
  const rise = height - (plot.size * CITY_TILE.h) / 2;
  if (rise <= 0) return [top, right, bottom, left];
  const h = rise;
  return [
    { x: left.x, y: left.y - h },
    { x: top.x, y: top.y - h },
    { x: right.x, y: right.y - h },
    right,
    bottom,
    left,
  ];
}

export function pointInPolygon(p: Point, polygon: readonly Point[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i] as Point;
    const b = polygon[j] as Point;
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

/** Front-most plot under a world point: plots in front (larger centre y) win. */
export function plotAtPoint<T extends { polygon: readonly Point[]; center: Point }>(p: Point, plots: readonly T[]): T | null {
  let best: T | null = null;
  for (const plot of plots) {
    if (!pointInPolygon(p, plot.polygon)) continue;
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
