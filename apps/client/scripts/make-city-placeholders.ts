/**
 * Phase 11A-2 — writes the placeholder PNGs of the city art (`npm run assets:placeholders -w
 * @nusantarax/client`). Every file follows docs/ASSET_SPEC.md exactly (2×, power-of-two canvas,
 * anchor at the centre of the footprint diamond), so final art later replaces the files without
 * code changes. Output: apps/client/public/assets/city/**. Deterministic; no dependencies (own
 * PNG encoder on node:zlib, own polygon rasterizer).
 *
 * Also writes the measured metadata of every sprite (`src/assets/city-art.meta.json`, Phase 11A-3)
 * that the manifest reads. Files made by the Blender pipeline (metadata source other than
 * "placeholder") are kept unless `--force` is given.
 *
 * Light comes from the upper left of the screen: left faces medium, right faces dark, shadows fall
 * to the lower right (tile +x / east), as in the spec.
 */
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cityGroundAt, type District } from '@nusantarax/shared';
import { encodePng } from '@nusantarax/render/png';
import { measureSprite } from '@nusantarax/render/measure';
import { PX_PER_BU_UP } from '@nusantarax/render/shadowFit';
import { RENDER } from '@nusantarax/render/spec';
import { assetManifest, cityAssets, citySprites, hudAssets, itemAssets, type CityArtMetaEntry, type HudIconKey, type IconKind, type ItemIconKey, type MarkerKind, type SpriteAsset } from '../src/assets/manifest';

const PUBLIC = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');
const META_FILE = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'assets', 'city-art.meta.json');
const FORCE = process.argv.includes('--force');

// ------------------------------------------------------------------ raster

type P = { x: number; y: number };
const SUB = 4; // sub-scanlines per pixel (vertical anti-aliasing)

class Canvas {
  readonly data: Uint8ClampedArray;
  constructor(
    readonly w: number,
    readonly h: number,
  ) {
    this.data = new Uint8ClampedArray(w * h * 4);
  }

  /** Source-over blend of one pixel (straight alpha). */
  blend(x: number, y: number, color: number, alpha: number): void {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h || alpha <= 0) return;
    const i = (y * this.w + x) * 4;
    const d = this.data;
    const sa = Math.min(1, alpha);
    const da = (d[i + 3] as number) / 255;
    const oa = sa + da * (1 - sa);
    if (oa <= 0) return;
    const mix = (s: number, dc: number) => (s * sa + dc * da * (1 - sa)) / oa;
    d[i] = mix((color >> 16) & 0xff, d[i] as number);
    d[i + 1] = mix((color >> 8) & 0xff, d[i + 1] as number);
    d[i + 2] = mix(color & 0xff, d[i + 2] as number);
    d[i + 3] = oa * 255;
  }

  /** Anti-aliased polygon fill (non-zero, convex or simple concave). */
  fill(points: readonly P[], color: number, alpha = 1): void {
    const minY = Math.max(0, Math.floor(Math.min(...points.map((p) => p.y))));
    const maxY = Math.min(this.h - 1, Math.ceil(Math.max(...points.map((p) => p.y))));
    const cover = new Float32Array(this.w);
    for (let y = minY; y <= maxY; y++) {
      cover.fill(0);
      let touched = false;
      for (let s = 0; s < SUB; s++) {
        const sy = y + (s + 0.5) / SUB;
        const xs: number[] = [];
        for (let i = 0; i < points.length; i++) {
          const a = points[i] as P;
          const b = points[(i + 1) % points.length] as P;
          if ((a.y <= sy && b.y > sy) || (b.y <= sy && a.y > sy)) xs.push(a.x + ((sy - a.y) / (b.y - a.y)) * (b.x - a.x));
        }
        xs.sort((p, q) => p - q);
        for (let k = 0; k + 1 < xs.length; k += 2) {
          const x0 = Math.max(0, xs[k] as number);
          const x1 = Math.min(this.w, xs[k + 1] as number);
          for (let x = Math.floor(x0); x < Math.ceil(x1); x++) {
            const c = Math.min(x + 1, x1) - Math.max(x, x0);
            if (c > 0) {
              cover[x] = (cover[x] as number) + c / SUB;
              touched = true;
            }
          }
        }
      }
      if (!touched) continue;
      for (let x = 0; x < this.w; x++) if ((cover[x] as number) > 0) this.blend(x, y, color, alpha * Math.min(1, cover[x] as number));
    }
  }

  /** Line as a filled quad. */
  line(a: P, b: P, width: number, color: number, alpha = 1): void {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = (-dy / len) * (width / 2);
    const ny = (dx / len) * (width / 2);
    this.fill(
      [
        { x: a.x + nx, y: a.y + ny },
        { x: b.x + nx, y: b.y + ny },
        { x: b.x - nx, y: b.y - ny },
        { x: a.x - nx, y: a.y - ny },
      ],
      color,
      alpha,
    );
  }

  outline(points: readonly P[], width: number, color: number, alpha = 1): void {
    for (let i = 0; i < points.length; i++) this.line(points[i] as P, points[(i + 1) % points.length] as P, width, color, alpha);
  }

  png(): Buffer {
    return encodePng(this.image());
  }

  image() {
    return { width: this.w, height: this.h, data: new Uint8Array(this.data.buffer, this.data.byteOffset, this.data.length) };
  }
}

const shade = (color: number, f: number) => {
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v * f)));
  return (c((color >> 16) & 0xff) << 16) | (c((color >> 8) & 0xff) << 8) | c(color & 0xff);
};
const up = (p: P, h: number): P => ({ x: p.x, y: p.y - h });
const add = (p: P, d: P): P => ({ x: p.x + d.x, y: p.y + d.y });

/** Footprint diamond [top, right, bottom, left] of an n×n plot around the anchor, shrunk by `inset` (0–0.5). */
function diamond(asset: SpriteAsset, inset = 0, n: number = asset.footprint, center: P = asset.anchor): [P, P, P, P] {
  const hw = n * 64 * (1 - 2 * inset);
  const hh = n * 32 * (1 - 2 * inset);
  return [
    { x: center.x, y: center.y - hh },
    { x: center.x + hw, y: center.y },
    { x: center.x, y: center.y + hh },
    { x: center.x - hw, y: center.y },
  ];
}

function hull(points: P[]): P[] {
  const ps = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
  const cross = (o: P, a: P, b: P) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const lower: P[] = [];
  for (const p of ps) {
    while (lower.length >= 2 && cross(lower[lower.length - 2] as P, lower[lower.length - 1] as P, p) <= 0) lower.pop();
    lower.push(p);
  }
  const upper: P[] = [];
  for (const p of [...ps].reverse()) {
    while (upper.length >= 2 && cross(upper[upper.length - 2] as P, upper[upper.length - 1] as P, p) <= 0) upper.pop();
    upper.push(p);
  }
  return [...lower.slice(0, -1), ...upper.slice(0, -1)];
}

/**
 * Ground offset (file px) of the shadow of a point `heightPx` above the ground: the sun of the
 * render spec (tools/render, ASSET_SPEC.md §5) shines from tile −x, so the shadow moves along tile
 * +x by height / tan(elevation) tiles = (64, 32) px per tile.
 */
function shadowOffset(heightPx: number): P {
  const tiles = heightPx / PX_PER_BU_UP / Math.tan((RENDER.sun.elevation * Math.PI) / 180);
  return { x: 64 * tiles, y: 32 * tiles };
}

/** Shadow on the ground of a box standing on `base` (ground-level diamond) up to `topPx`. */
function boxShadow(c: Canvas, base: [P, P, P, P], topPx: number): void {
  const off = shadowOffset(topPx);
  c.fill(hull([...base, ...base.map((p) => add(p, off))]), 0x000000, 0.32);
}

/** Isometric box with flat lighting (left medium, right dark), optional shadow and outline. */
function box(c: Canvas, base: [P, P, P, P], height: number, color: number, shadow = true): void {
  const [top, right, bottom, left] = base;
  if (shadow) boxShadow(c, base, height);
  c.fill([left, bottom, up(bottom, height), up(left, height)], shade(color, 0.78));
  c.fill([bottom, right, up(right, height), up(bottom, height)], shade(color, 0.56));
  c.fill([up(top, height), up(right, height), up(bottom, height), up(left, height)], color);
  c.outline([up(top, height), up(right, height), right, bottom, left, up(left, height)], 2, shade(color, 0.32), 0.9);
  c.line(up(bottom, height), bottom, 1.5, shade(color, 0.4), 0.7);
}

// ------------------------------------------------------------------ assets

const BUILDING_COLORS = assetManifest.placeholders.buildings;
const DISTRICT_COLORS: Record<District, number> = { center: 0x6e6553, north: 0x5d5363, east: 0x6e4c3c, south: 0x5e6b3e, west: 0x57564d };
const RUIN = 0x5e5446;

/** Art height (file px above the anchor) the placeholders are drawn to; the manifest measures it back. */
const BUILDING_HEIGHT: Record<2 | 3, readonly number[]> = { 2: [110, 170, 250], 3: [170, 240, 330] };
const CONSTRUCTION_HEIGHT: Record<2 | 3, number> = { 2: 161, 3: 227 };

/** Half height (file px) of a footprint diamond shrunk by `inset`: how far its top corner rises above the centre. */
const topOffset = (n: number, inset: number) => n * 32 * (1 - 2 * inset);

/** Placeholder building whose art reaches exactly BUILDING_HEIGHT above the anchor. */
function building(asset: SpriteAsset, color: number, tier: number): Canvas {
  const target = BUILDING_HEIGHT[asset.footprint][tier] ?? 110;
  const c = new Canvas(asset.canvas.w, asset.canvas.h);
  const n = asset.footprint;
  if (n === 3 && tier === 2) return steppedHq(c, asset, color, target);
  const roof = 26 + tier * 6;
  const tower = 46;
  // Rise above the main box top for each tier (the tallest part decides the art's top).
  const extra = tier === 0 ? topOffset(n, 0.12) : tier === 1 ? topOffset(n, 0.3) + roof : roof + 6 + topOffset(n, 0.42) + tower;
  const h = target - extra;
  box(c, diamond(asset, 0.12), h, color);
  if (tier >= 1) box(c, diamond(asset, 0.3, n, up(asset.anchor, h)), roof, shade(color, 1.15), false);
  if (tier >= 2) {
    const top = up(asset.anchor, h + roof + 6);
    box(c, diamond(asset, 0.42, n, { x: top.x - n * 10, y: top.y }), tower, shade(color, 1.3), false);
  }
  return c;
}

/**
 * HQ level 7–10 (Phase 11A-3): stepped like the caldera rim (low outer wall, raised ring, central
 * tower), so its shadow stays inside the 512 canvas at sun 55° (ASSET_SPEC.md §5 height limits).
 */
function steppedHq(c: Canvas, asset: SpriteAsset, color: number, target: number): Canvas {
  const a = asset.anchor;
  const n = asset.footprint;
  // [inset, height of the box top above the ground (px)]; the tower top reaches `target`.
  const towerInset = 0.4;
  const steps: [number, number][] = [
    [0.08, 44],
    [0.24, 112],
    [towerInset, target - topOffset(n, towerInset)],
  ];
  for (const [inset, top] of steps) boxShadow(c, diamond(asset, inset), top);
  let floor = 0;
  steps.forEach(([inset, top], i) => {
    box(c, diamond(asset, inset, n, up(a, floor)), top - floor, shade(color, 1 + i * 0.12), false);
    floor = top;
  });
  return c;
}

function ruin(asset: SpriteAsset): Canvas {
  const c = new Canvas(asset.canvas.w, asset.canvas.h);
  const a = asset.anchor;
  c.fill(diamond(asset, 0.1), 0x2e2924, 0.55);
  const pieces: [number, number, number, number][] = [
    [-40, -6, 0.36, 34],
    [34, 4, 0.38, 22],
    [-6, 22, 0.4, 14],
  ];
  for (const [dx, dy, inset, h] of pieces) box(c, diamond(asset, inset, asset.footprint, { x: a.x + dx, y: a.y + dy }), h, RUIN);
  for (let i = 0; i < 14; i++) {
    const x = a.x + (((i * 73) % 150) - 75);
    const y = a.y + (((i * 41) % 60) - 30) * 0.9;
    c.fill(diamond(asset, 0.47, 1, { x, y }), shade(RUIN, 0.8 + (i % 3) * 0.12));
  }
  return c;
}

function marker(asset: SpriteAsset, kind: MarkerKind): Canvas {
  const c = new Canvas(asset.canvas.w, asset.canvas.h);
  const d = diamond(asset, 0.06);
  if (kind === 'empty') {
    // Dashed outline and four stakes: an open lot.
    for (let i = 0; i < 4; i++) {
      const a = d[i] as P;
      const b = d[(i + 1) % 4] as P;
      for (let t = 0; t < 1; t += 0.125) {
        const p = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
        const q = { x: a.x + (b.x - a.x) * (t + 0.07), y: a.y + (b.y - a.y) * (t + 0.07) };
        c.line(p, q, 3, 0xe8dcc2, 0.85);
      }
    }
    for (const p of diamond(asset, 0.14)) {
      c.line(p, up(p, 22), 4, 0xc9a96e);
      c.fill(diamond(asset, 0.48, 1, up(p, 23)), 0xe8dcc2);
    }
  } else if (kind === 'locked') {
    c.fill(d, 0x141210, 0.6);
    c.outline(d, 2, 0x5a5040, 0.9);
  } else if (kind === 'buildable') {
    c.fill(d, 0x7fd36b, 0.2);
    c.outline(d, 5, 0x7fd36b, 0.95);
  } else if (kind === 'hover') {
    c.fill(d, 0xffffff, 0.14);
    c.outline(d, 3, 0xffffff, 0.55);
  } else if (kind === 'selected') {
    c.outline(d, 6, 0xffffff, 0.95);
    c.outline(diamond(asset, 0.11), 2, 0xffffff, 0.45);
  } else {
    // Scaffolding: poles, beams and braces over the plot (drawn in front of the building).
    const wood = 0xc8a060;
    const corners = diamond(asset, 0.1);
    const h = CONSTRUCTION_HEIGHT[asset.footprint] - topOffset(asset.footprint, 0.1);
    for (const p of corners) c.line(p, up(p, h), 5, shade(wood, 0.85));
    for (const lift of [h * 0.45, h * 0.9]) c.outline(corners.map((p) => up(p, lift)), 4, wood);
    const [, right, bottom, left] = corners;
    c.line(left, up(bottom, h * 0.45), 3, shade(wood, 0.75));
    c.line(bottom, up(right, h * 0.45), 3, shade(wood, 0.75));
  }
  return c;
}

function circle(center: P, r: number, steps = 48): P[] {
  return Array.from({ length: steps }, (_, i) => ({ x: center.x + Math.cos((i / steps) * Math.PI * 2) * r, y: center.y + Math.sin((i / steps) * Math.PI * 2) * r }));
}

function icon(kind: IconKind): Canvas {
  const c = new Canvas(64, 64);
  const m = { x: 32, y: 32 };
  c.fill(circle(m, 30), 0x15130f, 0.88);
  c.outline(circle(m, 29), 3, 0xf3ead8, 0.9);
  if (kind === 'locked') {
    const shackle = [...circle({ x: 32, y: 26 }, 11, 24).filter((p) => p.y <= 27)];
    for (let i = 0; i + 1 < shackle.length; i++) c.line(shackle[i] as P, shackle[i + 1] as P, 4, 0xe8c66a);
    c.fill([{ x: 18, y: 28 }, { x: 46, y: 28 }, { x: 46, y: 47 }, { x: 18, y: 47 }], 0xe8c66a);
    c.fill(circle({ x: 32, y: 36 }, 3, 16), 0x15130f);
  } else if (kind === 'construction') {
    c.line({ x: 22, y: 46 }, { x: 40, y: 24 }, 6, 0xc8a060);
    c.fill([{ x: 32, y: 16 }, { x: 48, y: 30 }, { x: 43, y: 35 }, { x: 27, y: 21 }], 0xe0702a);
  } else if (kind === 'buildable') {
    c.fill([{ x: 28, y: 15 }, { x: 36, y: 15 }, { x: 36, y: 49 }, { x: 28, y: 49 }], 0x7fd36b);
    c.fill([{ x: 15, y: 28 }, { x: 49, y: 28 }, { x: 49, y: 36 }, { x: 15, y: 36 }], 0x7fd36b);
  } else {
    // Broken column.
    c.fill([{ x: 24, y: 48 }, { x: 40, y: 48 }, { x: 40, y: 24 }, { x: 35, y: 19 }, { x: 31, y: 25 }, { x: 27, y: 18 }, { x: 24, y: 22 }], 0xb3a68f);
    c.line({ x: 32, y: 30 }, { x: 29, y: 42 }, 2, 0x15130f);
    c.fill([{ x: 20, y: 48 }, { x: 44, y: 48 }, { x: 44, y: 51 }, { x: 20, y: 51 }], 0xb3a68f);
  }
  return c;
}

// ------------------------------------------------------------------ HUD icons (Phase 11C-2)

/** Placeholder HUD icons: a survivor (head and shoulders), the Ember Market (scales), quests (a scroll with a tick). */
function hudIcon(kind: HudIconKey): Canvas {
  const c = new Canvas(64, 64);
  const m = { x: 32, y: 32 };
  c.fill(circle(m, 30), 0x15130f, 0.9);
  c.outline(circle(m, 29), 3, 0xc8a060, 0.95);
  if (kind === 'market') {
    c.line({ x: 32, y: 14 }, { x: 32, y: 48 }, 3, 0xe8c66a);
    c.line({ x: 16, y: 22 }, { x: 48, y: 22 }, 3, 0xe8c66a);
    c.fill([{ x: 12, y: 34 }, { x: 24, y: 34 }, { x: 18, y: 24 }], 0xd9822b);
    c.fill([{ x: 40, y: 34 }, { x: 52, y: 34 }, { x: 46, y: 24 }], 0xd9822b);
    c.line({ x: 22, y: 50 }, { x: 42, y: 50 }, 3, 0xc8a060);
    return c;
  }
  if (kind === 'quest') {
    c.fill([{ x: 18, y: 14 }, { x: 44, y: 14 }, { x: 46, y: 50 }, { x: 20, y: 50 }], 0xe8dcc0);
    c.line({ x: 16, y: 14 }, { x: 46, y: 14 }, 3, 0xc8a060);
    c.line({ x: 18, y: 50 }, { x: 48, y: 50 }, 3, 0xc8a060);
    c.line({ x: 24, y: 32 }, { x: 30, y: 40 }, 4, 0x3f8f3a);
    c.line({ x: 30, y: 40 }, { x: 41, y: 24 }, 4, 0x3f8f3a);
    return c;
  }
  c.fill(circle({ x: 32, y: 24 }, 9), 0xe8c66a);
  c.fill([{ x: 16, y: 50 }, { x: 20, y: 38 }, { x: 32, y: 34 }, { x: 44, y: 38 }, { x: 48, y: 50 }], 0x9c7a4f);
  return c;
}

// ------------------------------------------------------------------ item icons (Phase 11B-1)

const RESOURCE_ICON_COLORS: Record<string, number> = { food: 0x9bc25c, obsidian: 0x8c7fb8, sulfur: 0xe0c33a, geothermal: 0xe0602a };
const SPEEDUP_ICON_COLORS: Record<string, number> = { any: 0xf3ead8, build: 0xe0702a, train: 0x8fb0d8, heal: 0x7fd36b };

/** Placeholder item icon: hourglass (speedups), crystal (resource packs), chest. */
function itemIcon(kind: ItemIconKey): Canvas {
  const c = new Canvas(64, 64);
  const m = { x: 32, y: 32 };
  c.fill(circle(m, 30), 0x15130f, 0.9);
  const [group, variant] = kind.split('_') as [string, string];
  if (group === 'speedup') {
    const color = SPEEDUP_ICON_COLORS[variant] ?? 0xf3ead8;
    c.outline(circle(m, 29), 3, color, 0.95);
    c.fill([{ x: 20, y: 14 }, { x: 44, y: 14 }, { x: 32, y: 32 }], color);
    c.fill([{ x: 32, y: 32 }, { x: 44, y: 50 }, { x: 20, y: 50 }], shade(color, 0.7));
    c.line({ x: 18, y: 13 }, { x: 46, y: 13 }, 3, 0xc8a060);
    c.line({ x: 18, y: 51 }, { x: 46, y: 51 }, 3, 0xc8a060);
  } else if (group === 'resource') {
    const color = RESOURCE_ICON_COLORS[variant] ?? 0xf3ead8;
    c.outline(circle(m, 29), 3, 0xc8a060, 0.9);
    c.fill([{ x: 32, y: 12 }, { x: 48, y: 30 }, { x: 32, y: 52 }, { x: 16, y: 30 }], color);
    c.fill([{ x: 32, y: 12 }, { x: 48, y: 30 }, { x: 32, y: 30 }], shade(color, 1.2));
    c.outline([{ x: 32, y: 12 }, { x: 48, y: 30 }, { x: 32, y: 52 }, { x: 16, y: 30 }], 2, shade(color, 0.5));
  } else if (group === 'stamina') {
    // Flask (Phase 11B-1c).
    c.outline(circle(m, 29), 3, 0x7fd3ff, 0.95);
    c.fill([{ x: 28, y: 12 }, { x: 36, y: 12 }, { x: 36, y: 26 }, { x: 48, y: 48 }, { x: 16, y: 48 }, { x: 28, y: 26 }], 0x2f6f8f);
    c.fill([{ x: 22, y: 38 }, { x: 42, y: 38 }, { x: 48, y: 48 }, { x: 16, y: 48 }], 0x7fd3ff);
    c.line({ x: 26, y: 12 }, { x: 38, y: 12 }, 3, 0xc8a060);
  } else {
    const lid = kind === 'chest_ember' ? 0xe0702a : 0x8a7a5c;
    c.outline(circle(m, 29), 3, kind === 'chest_ember' ? 0xe0702a : 0xc8a060, 0.95);
    c.fill([{ x: 14, y: 30 }, { x: 50, y: 30 }, { x: 50, y: 50 }, { x: 14, y: 50 }], 0x6b5038);
    c.fill([{ x: 14, y: 30 }, { x: 18, y: 18 }, { x: 46, y: 18 }, { x: 50, y: 30 }], lid);
    c.fill([{ x: 29, y: 30 }, { x: 35, y: 30 }, { x: 35, y: 38 }, { x: 29, y: 38 }], 0xe8c66a);
    c.outline([{ x: 14, y: 30 }, { x: 50, y: 30 }, { x: 50, y: 50 }, { x: 14, y: 50 }], 2, 0x2a2018);
  }
  return c;
}

// ------------------------------------------------------------------ background

const hash = (x: number, y: number) => {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
};

/** Ground colour of a tile (also outside the city grid). */
function tileColor(col: number, row: number): number {
  const v = 0.94 + hash(col, row) * 0.1;
  const ground = cityGroundAt(col, row);
  if (ground === 'outside') {
    const blotch = hash(Math.floor(col / 4), Math.floor(row / 4));
    return shade(blotch > 0.6 ? 0x332c25 : 0x2a2520, v);
  }
  if (ground === 'wall') return shade(0x3e3a33, v); // wall ring (v1.3)
  if (ground === 'ring_road') return shade(0x6a6150, v);
  if (ground === 'avenue') return shade(0x716755, v);
  return shade(DISTRICT_COLORS[ground], v * 0.82);
}

function background(): void {
  const { size, origin, pieces } = cityAssets.background;
  for (const piece of pieces) {
    const c = new Canvas(piece.w, piece.h);
    for (let y = 0; y < piece.h; y++) {
      for (let x = 0; x < piece.w; x++) {
        // File px (2×) → 1× world px → fractional tile (inverse of tileToScreen, 64×32 tiles).
        const wx = (piece.x + x + 0.5 - origin.x) / 2;
        const wy = (piece.y + y + 0.5 - origin.y) / 2;
        const a = wx / 32;
        const b = wy / 16;
        const col = Math.floor((a + b) / 2);
        const row = Math.floor((b - a) / 2);
        const color = tileColor(col, row);
        // Fade towards the outer edge of the background.
        const edge = Math.min(piece.x + x, size.w - piece.x - x, piece.y + y, size.h - piece.y - y);
        const fade = Math.min(1, edge / 160);
        const i = (y * piece.w + x) * 4;
        const f = 0.55 + 0.45 * fade;
        c.data[i] = ((color >> 16) & 0xff) * f;
        c.data[i + 1] = ((color >> 8) & 0xff) * f;
        c.data[i + 2] = (color & 0xff) * f;
        c.data[i + 3] = 255;
      }
    }
    // Placeholders are PNG; a rendered WebP piece of the same name is replaced.
    const png = piece.url.replace(/\.webp$/, '.png');
    if (png !== piece.url) rmSync(join(PUBLIC, piece.url), { force: true });
    write(png, c);
  }
}

// ------------------------------------------------------------------ main

function write(url: string, canvas: Canvas): void {
  const file = join(PUBLIC, url);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, canvas.png());
}

const meta = JSON.parse(readFileSync(META_FILE, 'utf8')) as { sprites: Record<string, CityArtMetaEntry>; icons?: Record<string, { source: string }> };
const rendered = (key: string) => !FORCE && meta.sprites[key] !== undefined && meta.sprites[key].source !== 'placeholder';
/** Final icons (`npm run render:icons`, Fase Aset-3) are recorded under `icons`. */
const finalIcon = (key: string) => !FORCE && meta.icons?.[key] !== undefined;
let count = 0;
let kept = 0;
for (const asset of citySprites()) {
  if (rendered(asset.key)) {
    kept++;
    continue;
  }
  const [, kind, a, b] = asset.key.split('.');
  let canvas: Canvas;
  if (kind === 'b') {
    const key = a as keyof typeof BUILDING_COLORS;
    const tier = cityAssets.buildings[key].findIndex((v) => v.sprite.key === asset.key);
    canvas = building(asset, BUILDING_COLORS[key], tier);
  } else if (kind === 'ruin') canvas = ruin(asset);
  else if (kind === 'marker') canvas = marker(asset, a as MarkerKind);
  else throw new Error(`unknown sprite ${asset.key} (${b ?? ''})`);
  write(asset.url, canvas);
  meta.sprites[asset.key] = { ...measureSprite(canvas.image(), asset.anchor), source: 'placeholder' };
  count++;
}
for (const [kind, asset] of Object.entries(cityAssets.icons)) {
  if (finalIcon(asset.key)) {
    kept++;
    continue;
  }
  write(asset.url, icon(kind as IconKind));
  delete meta.icons?.[asset.key];
  count++;
}
for (const [kind, asset] of Object.entries(itemAssets.icons)) {
  if (finalIcon(asset.key)) {
    kept++;
    continue;
  }
  write(asset.url, itemIcon(kind as ItemIconKey));
  delete meta.icons?.[asset.key];
  count++;
}
for (const [kind, asset] of Object.entries(hudAssets.icons)) {
  if (finalIcon(asset.key)) {
    kept++;
    continue;
  }
  write(asset.url, hudIcon(kind as HudIconKey));
  delete meta.icons?.[asset.key];
  count++;
}
if (!FORCE && (meta as { background?: { source: string } }).background?.source !== undefined) kept += cityAssets.background.pieces.length;
else {
  background();
  delete (meta as { background?: unknown }).background;
}
const sorted = Object.fromEntries(Object.entries(meta.sprites).sort(([x], [y]) => x.localeCompare(y)));
writeFileSync(META_FILE, `${JSON.stringify({ ...meta, sprites: sorted }, null, 2)}
`);
console.log(`[assets] ${count} sprites/icons written, ${kept} rendered files kept → ${join(PUBLIC, 'assets', 'city')}`);
