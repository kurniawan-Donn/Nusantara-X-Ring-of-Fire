import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { addOutline, artHalfSide, artRadius, distanceToArt, resizeArea, stackLayers } from '../src/icon';
import { BLOCK, enlarge, framedItem, iconSheet, mipmapped } from '../src/iconContact';
import { resolveIcon, type IconRecipe, type SharedLayer } from '../src/iconRecipe';
import { buildIconSpec, ICON, iconGroup } from '../src/iconSpec';
import { alphaAt, createImage, drawLayer, type Rgba } from '../src/image';
import { rasterizeSvg } from '../src/svgIcon';

const RED = [200, 40, 30, 255] as const;
function square(size: number, x0: number, x1: number, rgba: readonly number[] = RED): Rgba {
  const img = createImage(size, size);
  for (let y = x0; y < x1; y++) for (let x = x0; x < x1; x++) img.data.set(rgba, (y * size + x) * 4);
  return img;
}
const pixel = (img: Rgba, x: number, y: number) => [...img.data.subarray((y * img.width + x) * 4, (y * img.width + x) * 4 + 4)];

describe('outline', () => {
  it('measures the exact distance to the art', () => {
    const d = distanceToArt(square(32, 12, 20));
    expect(d[15 * 32 + 15]).toBe(0);
    expect(d[15 * 32 + 8]).toBe(4);
    expect(d[9 * 32 + 8]).toBeCloseTo(5, 9); // 3-4-5 from the corner pixel (12, 12)
  });

  it('is as wide as asked, in the outline colour, and leaves the art alone', () => {
    const out = addOutline(square(32, 12, 20), 3, ICON.outlineColor);
    expect(pixel(out, 15, 15)).toEqual([...RED]);
    expect(pixel(out, 12, 12)).toEqual([...RED]);
    expect(pixel(out, 9, 15)).toEqual([0x15, 0x13, 0x0f, 255]);
    expect(alphaAt(out, 8, 15)).toBe(0);
  });
});

describe('layers and size', () => {
  it('blends straight alpha onto transparent and opaque pixels', () => {
    const dst = square(4, 0, 2, [0, 0, 0, 255]);
    drawLayer(dst, square(4, 0, 4, [200, 100, 0, 128]));
    expect(pixel(dst, 3, 3)).toEqual([200, 100, 0, 128]);
    expect(pixel(dst, 0, 0)).toEqual([100, 50, 0, 255]);
    expect(() => drawLayer(dst, createImage(5, 5))).toThrow();
  });

  it('a front layer changes only the pixels it covers', () => {
    const back = square(32, 4, 28);
    const front = square(32, 20, 26, [10, 200, 10, 255]);
    const both = stackLayers([back, front]);
    for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) expect(pixel(both, x, y)).toEqual(pixel(alphaAt(front, x, y) ? front : back, x, y));
  });

  it('measures the circle around the art', () => {
    expect(artRadius(square(32, 12, 20))).toBeCloseTo(Math.hypot(3.5, 3.5), 9);
    expect(artRadius(createImage(8, 8))).toBe(0);
    expect(artHalfSide(square(32, 12, 20))).toBe(4);
    expect(artHalfSide(square(32, 4, 20))).toBe(12);
  });

  it('resizes by area without dark fringes', () => {
    const small = resizeArea(square(64, 0, 24), 8, 8);
    expect(pixel(small, 1, 1)).toEqual([...RED]);
    expect(pixel(small, 5, 5)).toEqual([0, 0, 0, 0]);
    const uneven = resizeArea(square(64, 0, 32), 20, 20);
    expect(pixel(uneven, 9, 9)).toEqual([...RED]);
    const edge = resizeArea(square(64, 0, 30), 8, 8);
    expect(pixel(edge, 3, 0)).toEqual([200, 40, 30, Math.round(255 * 0.75)]);
  });
});

describe('contact sheet', () => {
  it('frames an item like .item-icon: 2 px border inside the size, image clipped to a circle', () => {
    const f = framedItem(square(64, 0, 64), 24, [1, 2, 3]);
    expect([f.width, f.height]).toEqual([24, 24]);
    expect(pixel(f, 0, 12).slice(0, 3)).toEqual([1, 2, 3]);
    expect(pixel(f, 12, 12)).toEqual([...RED]);
    expect(alphaAt(f, 0, 0)).toBe(0);
    expect(pixel(enlarge(f, 6), 75, 75)).toEqual([...RED]);
  });

  it('is opaque, with one block per icon', () => {
    const colors = { border: [1, 2, 3], grounds: [[9, 9, 9], [20, 20, 20]] } as const;
    const icon = square(64, 8, 56);
    const one = iconSheet([{ group: 'item', icon }], colors, 2);
    const four = iconSheet([{ group: 'item', icon }, { group: 'hud', icon }, { group: 'city', icon }], colors, 2);
    expect(four.height - one.height).toBeGreaterThanOrEqual(BLOCK.height);
    for (let i = 3; i < four.data.length; i += 4) if (four.data[i] !== 255) throw new Error('transparent pixel');
  });

  it('shows a city icon as trilinear mipmaps do: a flat area keeps its colour, an edge gets softer', () => {
    const small = mipmapped(square(64, 16, 48), 14);
    expect([small.width, small.height]).toEqual([14, 14]);
    expect(pixel(small, 7, 7)).toEqual([...RED]);
    expect(alphaAt(small, 0, 0)).toBe(0);
    const partly = [...Array(14).keys()].filter((x) => alphaAt(small, x, 7) > 0 && alphaAt(small, x, 7) < 255);
    expect(partly.length).toBeGreaterThan(1);
  });
});

describe('icon recipes', () => {
  const dir = join(__dirname, '..', 'recipes', 'icons');
  const read = <T>(name: string) => JSON.parse(readFileSync(join(dir, `${name}.json`), 'utf8')) as T;
  const shared = (name: string) => (existsSync(join(dir, `${name}.json`)) ? read<SharedLayer>(name) : null);
  const { palette } = buildIconSpec();

  it('knows the groups of the manifest keys', () => {
    expect([iconGroup('itemart.stamina'), iconGroup('hudart.quest'), iconGroup('cityart.icon.locked'), iconGroup('cityart.b.hq.1')]).toEqual(['item', 'hud', 'city', null]);
  });

  it('every recipe resolves', () => {
    const names = readdirSync(dir).filter((f) => !f.startsWith('_')).map((f) => f.replace(/\.json$/, ''));
    expect(names.length).toBeGreaterThan(0);
    for (const n of names) expect(resolveIcon(read<IconRecipe>(n), shared, palette).name).toBe(n);
  });

  it('refuses unknown keys, missing layers and a second frame for a shared layer', () => {
    const base: IconRecipe = { name: 'x', key: 'itemart.speedup_any', layers: [{ use: '_hourglass' }] };
    expect(() => resolveIcon({ ...base, key: 'cityart.b.hq.1' }, shared, palette)).toThrow(/not an icon key/);
    expect(() => resolveIcon({ ...base, layers: [{ use: '_none' }] }, shared, palette)).toThrow(/no shared layer/);
    expect(() => resolveIcon({ ...base, frame: { width: 3, z: 0, elevation: 15 } }, shared, palette)).toThrow();
    expect(() => resolveIcon({ ...base, layers: [{ use: '_hourglass', scale: 0.5 }] }, shared, palette)).toThrow();
  });

  it('keeps every camera between 15° and 30°, with one angle for both chests and one hourglass for all four', () => {
    const icon = (n: string) => resolveIcon(read<IconRecipe>(n), shared, palette);
    const base = icon('speedup_any');
    expect(() => resolveIcon({ name: 'x', key: 'itemart.stamina', frame: { width: 2, z: 0, elevation: 31 }, layers: [{ name: 'a', items: [] }] }, shared, palette)).toThrow();
    expect(icon('chest_ash').frame.elevation).toBe(icon('chest_ember').frame.elevation);
    for (const n of ['speedup_build', 'speedup_train', 'speedup_heal']) {
      expect(icon(n).frame, n).toEqual(base.frame);
      expect(icon(n).layers[0], n).toEqual(base.layers[0]);
    }
  });
});

describe('flat SVG icons', () => {
  const dir = join(__dirname, '..', 'icons');
  const svg = (body: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${body}</svg>`;

  it('draws one image per group', () => {
    const layers = rasterizeSvg(svg('<g><rect x="16" y="16" width="32" height="32" fill="#c8281e"/></g><g><circle cx="32" cy="32" r="8" fill="#0a0b0c"/></g>'), 64);
    expect(layers).toHaveLength(2);
    expect(pixel(layers[0] as Rgba, 20, 20)).toEqual([200, 40, 30, 255]);
    expect(alphaAt(layers[0] as Rgba, 10, 20)).toBe(0);
    expect(pixel(layers[1] as Rgba, 32, 32)).toEqual([10, 11, 12, 255]);
    expect(alphaAt(layers[1] as Rgba, 20, 20)).toBe(0);
  });

  it('refuses what it can not draw', () => {
    for (const body of ['<g><path d="M0 0" fill="#000000"/></g>', '<g><rect x="1" y="1" width="2" height="2" fill="red"/></g>', '<g transform="scale(2)"><circle cx="1" cy="1" r="1" fill="#000000"/></g>'])
      expect(() => rasterizeSvg(svg(body), 16), body).toThrow();
  });

  it('every source file can be read', () => {
    const files = readdirSync(dir).filter((f) => f.endsWith('.svg'));
    expect(files.length).toBeGreaterThan(0);
    for (const f of files) expect(rasterizeSvg(readFileSync(join(dir, f), 'utf8'), 64).length, f).toBeGreaterThan(0);
  });
});
