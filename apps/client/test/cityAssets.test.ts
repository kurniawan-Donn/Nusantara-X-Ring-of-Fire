import { readdirSync, readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { BUILDING_KEYS, DISTRICTS, FUTURE_BUILDING_KEYS } from '@nusantarax/shared';
import { assetManifest, buildingSprite, cityAssets, cityImageAssets, citySprites, ICON_KINDS, MARKER_KINDS } from '../src/assets/manifest';

const PUBLIC = fileURLToPath(new URL('../public', import.meta.url));
const SRC = fileURLToPath(new URL('../src', import.meta.url));

/** Width and height from the IHDR chunk of a PNG file. */
function pngSize(url: string): { w: number; h: number } {
  const buf = readFileSync(join(PUBLIC, url));
  expect(buf.subarray(1, 4).toString('ascii'), url).toBe('PNG');
  return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
}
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
      const size = pngSize(p.url);
      expect(size, p.url).toEqual({ w: p.w, h: p.h });
      expect(pow2(size.w) && pow2(size.h) && size.w <= 2048 && size.h <= 2048, p.url).toBe(true);
    }
    const keys = cityImageAssets().map((a) => a.key);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('the art of every sprite reaches its `height` above the anchor (±12 px), and stays inside the canvas', () => {
    for (const s of citySprites()) {
      const top = topmostOpaqueRow(s.url);
      expect(top, `${s.url} is empty`).toBeGreaterThanOrEqual(0);
      expect(Math.abs(s.anchor.y - top - s.height), `${s.url}: art top at ${s.anchor.y - top}, height ${s.height}`).toBeLessThanOrEqual(12);
    }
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

/**
 * First row (from the top) with a pixel more than 6% opaque. Minimal PNG decoder for 8-bit RGBA,
 * non-interlaced files (the format ASSET_SPEC.md requires), with all five row filters.
 */
function topmostOpaqueRow(url: string): number {
  const buf = readFileSync(join(PUBLIC, url));
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  expect(buf[24], `${url}: bit depth`).toBe(8);
  expect(buf[25], `${url}: colour type RGBA`).toBe(6);
  expect(buf[28], `${url}: interlace`).toBe(0);
  const idat: Buffer[] = [];
  for (let at = 8; at < buf.length; ) {
    const len = buf.readUInt32BE(at);
    if (buf.toString('ascii', at + 4, at + 8) === 'IDAT') idat.push(buf.subarray(at + 8, at + 8 + len));
    at += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(idat));
  const stride = width * 4;
  let prev = new Uint8Array(stride);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)] as number;
    const line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    const row = new Uint8Array(stride);
    for (let i = 0; i < stride; i++) {
      const a = i >= 4 ? (row[i - 4] as number) : 0;
      const b = prev[i] as number;
      const c = i >= 4 ? (prev[i - 4] as number) : 0;
      const x = line[i] as number;
      const paeth = () => {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      };
      row[i] = (x + [0, a, b, (a + b) >> 1, paeth()][filter]!) & 0xff;
    }
    for (let i = 3; i < stride; i += 4) if ((row[i] as number) > 16) return y;
    prev = row;
  }
  return -1;
}
