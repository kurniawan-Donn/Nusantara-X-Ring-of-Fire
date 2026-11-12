import { describe, expect, it } from 'vitest';
import { cityAssets } from '../src/assets/manifest';
import { centerOnFree, clampView, defaultZoom, isDrag, panBy, viewRect, zoomAt } from '../src/game/cityCamera';
import { backgroundRect } from '../src/game/cityGeometry';

const bounds = backgroundRect(cityAssets.background);
const limits = cityAssets.camera;
const viewport = { w: 1280, h: 800 };

const inside = (view: { cx: number; cy: number; zoom: number }, vp = viewport) => {
  const r = viewRect(view, vp);
  return r.x >= bounds.x - 1e-6 && r.y >= bounds.y - 1e-6 && r.x + r.w <= bounds.x + bounds.w + 1e-6 && r.y + r.h <= bounds.y + bounds.h + 1e-6;
};

describe('city camera (Phase 11A-2)', () => {
  it('the background is 2048×1024 world px around the 24×24 grid', () => {
    expect(bounds).toEqual({ x: -1024, y: -128, w: 2048, h: 1024 });
  });

  it('clamps the view to every edge of the background, at every zoom', () => {
    for (const zoom of [1, 1.25, 1.5]) {
      for (const [cx, cy] of [
        [-5000, -5000],
        [5000, 5000],
        [-5000, 400],
        [0, 5000],
      ] as const) {
        expect(inside(clampView({ cx, cy, zoom }, viewport, bounds)), `${zoom} ${cx} ${cy}`).toBe(true);
      }
    }
    // A view already inside is untouched.
    expect(clampView({ cx: 0, cy: 380, zoom: 1 }, viewport, bounds)).toEqual({ cx: 0, cy: 380, zoom: 1 });
  });

  it('centres an axis when the view is larger than the background (far zoom, wide window)', () => {
    const v = clampView({ cx: 300, cy: 100, zoom: 0.6 }, { w: 1920, h: 1000 }, bounds);
    expect(v.cx).toBe(0); // 1920 / 0.6 = 3200 > 2048
    expect(v.cy).toBe(384); // 1000 / 0.6 = 1667 > 1024
  });

  it('zooms towards the cursor: the world point under it stays put', () => {
    const view = { cx: 0, cy: 380, zoom: 1 };
    const cursor = { x: 900, y: 300 };
    const before = { x: view.cx + (cursor.x - 640) / view.zoom, y: view.cy + (cursor.y - 400) / view.zoom };
    const after = zoomAt(view, viewport, cursor, 1.12, limits, bounds);
    expect(after.zoom).toBeCloseTo(1.12);
    expect(after.cx + (cursor.x - 640) / after.zoom).toBeCloseTo(before.x);
    expect(after.cy + (cursor.y - 400) / after.zoom).toBeCloseTo(before.y);
  });

  it('keeps the zoom in 0.6–1.5 and stays inside after zooming out at an edge', () => {
    expect(zoomAt({ cx: 0, cy: 380, zoom: 1.4 }, viewport, { x: 640, y: 400 }, 2, limits, bounds).zoom).toBe(1.5);
    const out = zoomAt({ cx: 600, cy: 700, zoom: 1.5 }, viewport, { x: 0, y: 0 }, 0.1, limits, bounds);
    expect(out.zoom).toBe(0.6);
    expect(inside(out, { w: 1000, h: 600 })).toBe(true);
  });

  it('pans with the pointer and never leaves the background', () => {
    expect(panBy({ cx: 0, cy: 380, zoom: 2 }, 100, -50, viewport, bounds)).toEqual({ cx: -50, cy: 405, zoom: 2 });
    expect(inside(panBy({ cx: 0, cy: 380, zoom: 1 }, 99_999, 99_999, viewport, bounds))).toBe(true);
  });

  it('default zoom: 1.0 at 1280 px (≈740 px free), 0.8 at ~1000 px (≈460 px free)', () => {
    expect(defaultZoom(740, limits)).toBe(1);
    expect(defaultZoom(460, limits)).toBe(0.8);
    expect(defaultZoom(600, limits)).toBeCloseTo(0.9375);
  });

  it('centres a target in the free area between the HUD columns', () => {
    const v = centerOnFree({ x: 0, y: 352 }, 1, viewport, { left: 220, right: 320 }, bounds);
    // Free area centre on screen: 220 + (1280 − 540) / 2 = 590 → the target sits there.
    expect(640 + (0 - v.cx) * v.zoom).toBeCloseTo(590);
    expect(v.cy).toBe(352);
  });

  it('tells a drag from a click by the pointer travel', () => {
    expect(isDrag(3, 4, 6)).toBe(false);
    expect(isDrag(5, 4, 6)).toBe(true);
  });
});
