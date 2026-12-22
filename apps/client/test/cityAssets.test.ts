import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { BUILDING_KEYS, DISTRICTS, FUTURE_BUILDING_KEYS } from '@nusantarax/shared';
import { decodePng, pngInfo } from '@nusantarax/render/png';
import { alphaBox, borderAlpha, haloShare, type Box } from '@nusantarax/render/measure';
import { layoutHash } from '@nusantarax/render/spec';
import { webpSize } from '@nusantarax/render/webp';
import cityArtMeta from '../src/assets/city-art.meta.json';
import { assetManifest, buildingSprite, cityArtSprites, cityAssets, cityImageAssets, citySprites, ICON_KINDS, MARKER_KINDS } from '../src/assets/manifest';

const PUBLIC = fileURLToPath(new URL('../public', import.meta.url));
const SRC = fileURLToPath(new URL('../src', import.meta.url));

/** Width and height from the IHDR chunk of a PNG file. */
function pngSize(url: string): { w: number; h: number } {
  const buf = readFileSync(join(PUBLIC, url));
  expect(buf.subarray(1, 4).toString('ascii'), url).toBe('PNG');
  return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
}
/** Size budget per file and in total (bytes; Phase 11A-3, docs/ASSET_PIPELINE.md). */
const BUDGET = { sprite: 400 * 1024, backgroundPiece: 4 * 1024 * 1024, total: 32 * 1024 * 1024 };
const pow2 = (n: number) => n > 0 && (n & (n - 1)) === 0;

describe('city assets (Phase 11A-2, docs/ASSET_SPEC.md)', () => {
  it('every building has art for levels 1–10 without gaps', () => {
    for (const key of BUILDING_KEYS) {
      const variants = cityAssets.buildings[key];
      expect(variants[0]?.minLevel, key).toBe(1);
      expect(variants.at(-1)?.maxLevel, key).toBe(10);
      for (let i = 1; i < variants.length; i++) expect(variants[i]?.minLevel, key).toBe((variants[i - 1]?.maxLevel ?? 0) + 1);
      for (let level = 1; level <= 10; level++) expect(buildingSprite(key, level).footprint).toBe(key === 'hq' ? 3 : 2);
    }
  });

  it('ruins for every future building, ground for every district, markers and icons for every kind', () => {
    for (const key of FUTURE_BUILDING_KEYS) expect(cityAssets.ruins[key]).toBeDefined();
    for (const d of DISTRICTS) expect(cityAssets.ground[d][2].footprint + cityAssets.ground[d][3].footprint).toBe(5);
    for (const m of MARKER_KINDS) expect(cityAssets.markers[m][3].footprint).toBe(3);
    for (const i of ICON_KINDS) expect(cityAssets.icons[i]).toBeDefined();
  });

  it('every file exists under public/assets/city with the specified, power-of-two size', () => {
    for (const s of citySprites()) {
      expect(s.url.startsWith('/assets/city/'), s.url).toBe(true);
      expect(pngSize(s.url), s.url).toEqual(s.canvas);
      expect(s.canvas).toEqual({ w: 512, h: 512 });
      expect(s.anchor).toEqual({ x: 256, y: 384 });
    }
    for (const i of Object.values(cityAssets.icons)) expect(pngSize(i.url), i.url).toEqual({ w: 64, h: 64 });
    for (const p of cityAssets.background.pieces) {
      const size = p.url.endsWith('.webp') ? webpSize(readFileSync(join(PUBLIC, p.url))) : pngSize(p.url);
      expect(size, p.url).toEqual({ w: p.w, h: p.h });
      expect(pow2(size.w) && pow2(size.h) && size.w <= 2048 && size.h <= 2048, p.url).toBe(true);
    }
    const keys = cityImageAssets().map((a) => a.key);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('every sprite file is normalized: 8-bit RGBA, no interlace, no metadata chunks (Phase 11A-3)', () => {
    for (const s of citySprites()) {
      const info = pngInfo(readFileSync(join(PUBLIC, s.url)));
      expect([info.bitDepth, info.colorType, info.interlace], s.url).toEqual([8, 6, 0]);
      expect(info.chunks.filter((c) => c !== 'IDAT'), s.url).toEqual(['IHDR', 'IEND']);
    }
  });

  it('every sprite has measured metadata that matches its file (height, box, border, halo)', () => {
    for (const s of citySprites()) {
      const meta = cityArtSprites[s.key];
      expect(meta, `${s.key}: no entry in city-art.meta.json`).toBeDefined();
      if (!meta) continue;
      const img = decodePng(readFileSync(join(PUBLIC, s.url)));
      const box = alphaBox(img) as Box;
      expect(box, `${s.url} is empty`).not.toBeNull();
      expect(s.height, s.url).toBe(meta.height);
      expect(s.anchor.y - box.y0, `${s.url}: art top differs from the metadata (re-run the renderer or placeholder script)`).toBe(meta.height);
      expect(box, s.url).toEqual(meta.box);
      // Shadows and art never touch the canvas edge (nothing clipped).
      expect(borderAlpha(img), `${s.url}: art or shadow touches the canvas edge`).toBe(0);
      expect(haloShare(img).share, `${s.url}: light fringe (halo) around the art`).toBeLessThanOrEqual(0.005);
      // Rendered shadows fall to the lower right of the anchor (tile +x, ASSET_SPEC.md §5).
      if (meta.shadow) expect(meta.shadow.dx > 0 && meta.shadow.dy > -meta.shadow.dx, `${s.url}: shadow direction ${meta.shadow.dx},${meta.shadow.dy}`).toBe(true);
    }
  });

  it('a higher level variant is never shorter than the one before it (ART_GUIDE.md §8), and nothing tops the final HQ', () => {
    const top = Math.max(...cityAssets.buildings.hq.map((v) => v.sprite.height));
    for (const key of BUILDING_KEYS) {
      const heights = cityAssets.buildings[key].map((v) => v.sprite.height);
      expect(heights, `${key}: heights per level band`).toEqual([...heights].sort((a, b) => a - b));
      if (key !== 'hq') expect(Math.max(...heights), key).toBeLessThan(top);
    }
  });

  it('a rendered background matches the current city layout (re-render after moving plots or roads)', () => {
    const bg = (cityArtMeta as { background?: { layoutHash?: string; source?: string } }).background;
    if (bg?.layoutHash) expect(bg.layoutHash, `background ${bg.source}: plots or ground changed, run npm run render:assets -- background --install`).toBe(layoutHash());
  });

  it('stays inside the size budget (Phase 11A-3, docs/ASSET_PIPELINE.md)', () => {
    const size = (url: string) => statSync(join(PUBLIC, url)).size;
    let total = 0;
    for (const s of citySprites()) {
      expect(size(s.url), s.url).toBeLessThanOrEqual(BUDGET.sprite);
      total += size(s.url);
    }
    for (const p of cityAssets.background.pieces) {
      expect(size(p.url), p.url).toBeLessThanOrEqual(BUDGET.backgroundPiece);
      total += size(p.url);
    }
    for (const i of Object.values(cityAssets.icons)) total += size(i.url);
    expect(total).toBeLessThanOrEqual(BUDGET.total);
  });

  it('no asset path outside the manifest', () => {
    const offenders: string[] = [];
    const walk = (dir: string): string[] =>
      readdirSync(dir, { withFileTypes: true }).flatMap((d) =>
        d.isDirectory() ? walk(join(dir, d.name)) : /\.(ts|tsx)$/.test(d.name) ? [join(dir, d.name)] : [],
      );
    for (const file of walk(SRC)) {
      if (file.endsWith(join('assets', 'manifest.ts'))) continue;
      if (/['"`]\/?assets\/|\.png['"`]/.test(readFileSync(file, 'utf8'))) offenders.push(file);
    }
    expect(offenders).toEqual([]);
    expect(assetManifest.images).toEqual([]);
  });
});
