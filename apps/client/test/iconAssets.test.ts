import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { artRadius } from '@nusantarax/render/icon';
import { mipmapped } from '@nusantarax/render/iconContact';
import { decodePng, pngInfo } from '@nusantarax/render/png';
import cityArtMeta from '../src/assets/city-art.meta.json';
import { cityAssets, hudAssets, itemAssets } from '../src/assets/manifest';

/** 2D icons (Fase Aset-3, part 3b): rendered by `npm run render:icons`, never placeholders. */
const PUBLIC = fileURLToPath(new URL('../public', import.meta.url));
const RENDER = fileURLToPath(new URL('../../../tools/render', import.meta.url));
const GROUPS = { item: Object.values(itemAssets.icons), hud: Object.values(hudAssets.icons), city: Object.values(cityAssets.icons) };
const ICONS = Object.values(GROUPS).flat();
const file = (url: string) => readFileSync(join(PUBLIC, url));
const alpha = (url: string) => decodePng(file(url));
const nameOf = (key: string) => key.split('.').at(-1) as string;

describe('2D icons (Fase Aset-3)', () => {
  it('every icon has exactly one source, recorded in city-art.meta.json', () => {
    const recorded: Record<string, { source: string }> = cityArtMeta.icons;
    expect(Object.keys(recorded).sort()).toEqual(ICONS.map((i) => i.key).sort());
    for (const { key } of ICONS) {
      const recipe = existsSync(join(RENDER, 'recipes', 'icons', `${nameOf(key)}.json`));
      const svg = existsSync(join(RENDER, 'icons', `${nameOf(key)}.svg`));
      expect(recipe !== svg, `${key}: one recipe or one SVG`).toBe(true);
      expect(recorded[key]?.source, key).toMatch(svg ? /^tools\/render\/icons\/.+\.svg$/ : /Blender/);
    }
  });

  it('files are 64×64, 8-bit RGBA, without metadata, at most 16 KB', () => {
    for (const { url } of ICONS) {
      const buf = file(url);
      const info = pngInfo(buf);
      expect(info, url).toMatchObject({ width: 64, height: 64, bitDepth: 8, colorType: 6, interlace: 0 });
      expect(info.chunks.every((c) => ['IHDR', 'IDAT', 'IEND'].includes(c)), url).toBe(true);
      expect(buf.length, url).toBeLessThanOrEqual(16 * 1024);
    }
  });

  it('the art keeps a clear edge, and item art stays inside the round frame', () => {
    for (const { url } of ICONS) {
      const img = alpha(url);
      for (let i = 0; i < 64; i++)
        for (const [x, y] of [[i, 0], [i, 63], [0, i], [63, i]] as const) expect(img.data[(y * 64 + x) * 4 + 3], `${url} ${x},${y}`).toBe(0);
    }
    for (const { url } of GROUPS.item) expect(artRadius(alpha(url)), url).toBeLessThanOrEqual(32);
  });

  it('the four hourglasses are the same picture left of the added object', () => {
    const left = (url: string) => {
      const img = alpha(url);
      return Buffer.concat([...Array(64).keys()].map((y) => Buffer.from(img.data.subarray(y * 64 * 4, (y * 64 + 28) * 4))));
    };
    const base = left(itemAssets.icons.speedup_any.url);
    for (const k of ['speedup_build', 'speedup_train', 'speedup_heal'] as const) expect(left(itemAssets.icons[k].url).equals(base), k).toBe(true);
  });

  it('a padlock and a ruin differ in outline at the 14 px of the city labels', () => {
    const mask = (url: string) => {
      const img = mipmapped(alpha(url), cityAssets.label.iconSize);
      return [...Array(img.width * img.height).keys()].map((i) => (img.data[i * 4 + 3] as number) >= 128);
    };
    const a = mask(cityAssets.icons.locked.url);
    const b = mask(cityAssets.icons.ruin.url);
    const both = a.filter((v, i) => v && b[i]).length;
    const any = a.filter((v, i) => v || b[i]).length;
    expect(both / any).toBeLessThan(0.7);
  });
});
