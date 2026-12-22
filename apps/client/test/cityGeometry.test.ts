import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { CITY_PLOTS, plotById, tileToScreen } from '@nusantarax/shared';
import { decodePng } from '@nusantarax/render/png';
import { alphaAt as pixelAlpha } from '@nusantarax/render/image';
import { buildingSprite, cityAssets, citySprites, type SpriteAsset } from '../src/assets/manifest';
import { viewRect } from '../src/game/cityCamera';
import {
  artHeight,
  backgroundRect,
  isVisible,
  labelMode,
  plotCenter,
  plotDepth,
  plotDiamond,
  plotUnderPoint,
  SOLID_ALPHA,
  spritePixel,
  spriteRect,
  type Point,
} from '../src/game/cityGeometry';

/** Alpha of the real files, like `textures.getPixelAlpha` in the game (decoded once per file). */
const decoded = new Map<string, ReturnType<typeof decodePng>>();
function alphaAt(key: string, x: number, y: number): number {
  let img = decoded.get(key);
  if (!img) {
    const url = citySprites().find((s) => s.key === key)!.url;
    img = decodePng(readFileSync(fileURLToPath(new URL(`../public${url}`, import.meta.url))));
    decoded.set(key, img);
  }
  return pixelAlpha(img, x, y);
}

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

  it('clicks: the visible pixel wins, a building behind another stays clickable, footprint otherwise (Phase 11F)', () => {
    const plot = (id: string, art: SpriteAsset[]) => ({ id, footprint: plotDiamond(plotById(id)!), center: plotCenter(plotById(id)!), art });
    const at = (p: Point, plots: ReturnType<typeof plot>[]) => plotUnderPoint(p, plots, alphaAt)?.id ?? null;
    for (const hqLevel of [1, 4, 7]) {
      const front = plot('hq', [buildingSprite('hq', hqLevel)]);
      for (const level of [1, 4, 7]) {
        const art = buildingSprite('warehouse', level);
        const back = plot('warehouse', [art]);
        const name = `warehouse lv${level} behind HQ lv${hqLevel}`;
        let visible = 0;
        let solid = 0;
        // Every 4th file pixel of the Warehouse, back in world coordinates (pixel centre).
        for (let y = 2; y < art.canvas.h; y += 4) {
          for (let x = 2; x < art.canvas.w; x += 4) {
            if (alphaAt(art.key, x, y) < SOLID_ALPHA) continue;
            solid++;
            const p = { x: back.center.x + (x + 0.5 - art.anchor.x) / 2, y: back.center.y + (y + 0.5 - art.anchor.y) / 2 };
            const over = spritePixel(front.art[0]!, front.center, p);
            const covered = over !== null && alphaAt(front.art[0]!.key, over.x, over.y) >= SOLID_ALPHA;
            if (!covered) visible++;
            expect(at(p, [back, front]), name).toBe(covered ? 'hq' : 'warehouse');
          }
        }
        // There is something left to click on, also behind the tallest HQ.
        expect(visible / solid, name).toBeGreaterThan(0.15);
      }
      // The HQ itself, and the empty air beside its top.
      expect(at({ x: front.center.x, y: front.center.y - 20 }, [front])).toBe('hq');
      expect(at({ x: front.center.x + 90, y: front.center.y - artHeight(front.art[0]!) }, [front])).toBeNull();
    }
    // An empty plot is clicked by its footprint.
    const empty = plot('ash_farm_2', []);
    expect(at(empty.center, [empty])).toBe('ash_farm_2');
    expect(at({ x: empty.center.x, y: empty.center.y - 60 }, [empty])).toBeNull();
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
