import { describe, expect, it } from 'vitest';
import { CITY_PLOTS, plotById, tileToScreen } from '@nusantarax/shared';
import { buildingSprite, cityAssets } from '../src/assets/manifest';
import { viewRect } from '../src/game/cityCamera';
import {
  artHeight,
  backgroundRect,
  isVisible,
  labelMode,
  plotAtPoint,
  plotCenter,
  plotDepth,
  plotDiamond,
  plotHitPolygon,
  pointInPolygon,
  spriteRect,
} from '../src/game/cityGeometry';

const hq = plotById('hq')!;
const bg = backgroundRect(cityAssets.background);
const contains = (outer: { x: number; y: number; w: number; h: number }, inner: typeof outer) =>
  inner.x >= outer.x && inner.y >= outer.y && inner.x + inner.w <= outer.x + outer.w && inner.y + inner.h <= outer.y + outer.h;

describe('city geometry (Phase 11A-2)', () => {
  it('plot centres follow the isometric projection (HQ 3×3 at tiles 10–12)', () => {
    expect(plotCenter(hq)).toEqual(tileToScreen(11.5, 11.5, 64, 32));
    expect(plotCenter(hq)).toEqual({ x: 0, y: 368 });
    expect(plotDiamond(plotById('ash_farm_1')!)).toEqual([
      { x: -288, y: 400 },
      { x: -224, y: 432 },
      { x: -288, y: 464 },
      { x: -352, y: 432 },
    ]);
  });

  it('sprites sit with their anchor on the plot centre at half size (2× files)', () => {
    const sprite = buildingSprite('hq', 1);
    expect(spriteRect(sprite, { x: 0, y: 368 })).toEqual({ x: -128, y: 176, w: 256, h: 256 });
  });

  it('every plot sprite and the whole grid fit inside the background', () => {
    const corners = [tileToScreen(0, 0, 64, 32), tileToScreen(24, 0, 64, 32), tileToScreen(24, 24, 64, 32), tileToScreen(0, 24, 64, 32)];
    for (const c of corners) expect(contains(bg, { x: c.x, y: c.y, w: 0, h: 0 })).toBe(true);
    for (const plot of CITY_PLOTS) {
      expect(contains(bg, spriteRect(cityAssets.markers.empty[plot.size], plotCenter(plot))), plot.id).toBe(true);
    }
  });

  it('click areas: footprint for empty plots, footprint + column for buildings, front-most wins', () => {
    const farm = plotById('ash_farm_1')!;
    const c = plotCenter(farm);
    expect(pointInPolygon(c, plotHitPolygon(farm, 32))).toBe(true);
    expect(pointInPolygon({ x: c.x, y: c.y - 60 }, plotHitPolygon(farm, 32))).toBe(false);
    // Building art height in world px = measured height in file px at 2× (city-art.meta.json): clicks reach up to it.
    // The Aset-1 farm (lv4–6) is ≈ 65 px tall, above the 60 px probe that misses the bare footprint.
    const tall = artHeight(buildingSprite('ash_farm', 5));
    expect(tall).toBe(buildingSprite('ash_farm', 5).height / 2);
    expect(tall).toBeGreaterThan(62);
    expect(pointInPolygon({ x: c.x, y: c.y - 60 }, plotHitPolygon(farm, tall))).toBe(true);
    expect(pointInPolygon({ x: c.x, y: c.y - (tall + 5) }, plotHitPolygon(farm, tall))).toBe(false);
    const back = { polygon: plotHitPolygon(farm, tall), center: c, id: 'back' };
    const front = { polygon: plotHitPolygon(farm, 0).map((p) => ({ x: p.x, y: p.y + 10 })), center: { x: c.x, y: c.y + 10 }, id: 'front' };
    expect(plotAtPoint({ x: c.x, y: c.y + 5 }, [back, front])?.id).toBe('front');
    expect(plotAtPoint({ x: 5000, y: 5000 }, [back, front])).toBeNull();
  });

  it('culls plots outside the view (with margin)', () => {
    const view = viewRect({ cx: 0, cy: 368, zoom: 1.5 }, { w: 800, h: 600 });
    expect(isVisible(spriteRect(buildingSprite('hq', 1), plotCenter(hq)), view, 0)).toBe(true);
    const far = plotById('scout_tower')!;
    expect(isVisible(spriteRect(cityAssets.ruins.scout_tower, plotCenter(far)), view, 0)).toBe(false);
    expect(isVisible(spriteRect(cityAssets.ruins.scout_tower, plotCenter(far)), view, 1000)).toBe(true);
  });

  it('labels (11A-3 fix): a badge by default at every zoom, the name for a hovered/selected plot or with "Show names"', () => {
    expect(labelMode(false, false)).toBe('badge');
    expect(labelMode(true, false)).toBe('name');
    expect(labelMode(false, true)).toBe('name');
    expect(labelMode(true, true)).toBe('name');
    // No zoom threshold any more: names never come back on their own when zooming in.
    expect(labelMode.length).toBe(2);
  });

  it('depth grows towards the front (larger y), within its layer', () => {
    const a = plotDepth({ x: 0, y: 100 }, 10);
    const b = plotDepth({ x: 0, y: 500 }, 10);
    expect(b).toBeGreaterThan(a);
    expect(b).toBeLessThan(11);
  });
});
