import { drawOver, solid } from './contact';
import { resizeArea } from './icon';
import type { IconGroup } from './iconSpec';
import { createImage, type Rgba } from './image';

/** Icon contact sheet (Fase Aset-3): icons at their real size on screen, and the same pixels enlarged. */

export type Rgb = readonly [number, number, number];
export const PANEL: Rgb = [0x1d, 0x19, 0x15];
/** Display sizes in the client: `<ItemIcon>`, `.hud-icon`, and the city labels (`label.iconSize`). */
export const SIZES: Readonly<Record<IconGroup, readonly number[]>> = { item: [24, 28, 32, 40], hud: [16, 18, 20], city: [14] };
const BORDER = 2;

/**
 * An item icon as `.item-icon` draws it: a round frame of 2 px inside `size` (border-box), and the
 * image shrunk into the rest and clipped to a circle.
 */
export function framedItem(icon: Rgba, size: number, border: Rgb): Rgba {
  const out = createImage(size, size);
  const inner = size - 2 * BORDER;
  const art = resizeArea(icon, inner, inner);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const d = Math.hypot(x + 0.5 - size / 2, y + 0.5 - size / 2);
      const outerCover = Math.min(1, Math.max(0, size / 2 + 0.5 - d));
      const innerCover = Math.min(1, Math.max(0, inner / 2 + 0.5 - d));
      const o = (y * size + x) * 4;
      const ax = x - BORDER;
      const ay = y - BORDER;
      const i = (ay * inner + ax) * 4;
      const inside = ax >= 0 && ay >= 0 && ax < inner && ay < inner;
      const artAlpha = inside ? ((art.data[i + 3] as number) / 255) * innerCover : 0;
      const ring = outerCover * (1 - innerCover);
      const a = ring + artAlpha * (1 - ring);
      if (a <= 0) continue;
      for (let c = 0; c < 3; c++) out.data[o + c] = Math.round(((border[c] as number) * ring + (inside ? (art.data[i + c] as number) : 0) * artAlpha * (1 - ring)) / a);
      out.data[o + 3] = Math.round(a * 255);
    }
  return out;
}

/** The 64 px file at `size` px as Phaser's trilinear mipmaps show it (softer than an exact resize). */
export function mipmapped(icon: Rgba, size: number): Rgba {
  const level = Math.max(0, Math.log2(icon.width / size));
  const low = Math.floor(level);
  const t = level - low;
  const at = (l: number) => sampleLinear(resizeArea(icon, icon.width >> l, icon.height >> l), size);
  const a = at(low);
  const b = at(low + 1);
  const out = createImage(size, size);
  for (let i = 0; i < out.data.length; i += 4) {
    const wa = (a.data[i + 3] as number) * (1 - t);
    const wb = (b.data[i + 3] as number) * t;
    if (wa + wb <= 0) continue;
    for (let c = i; c < i + 3; c++) out.data[c] = Math.round(((a.data[c] as number) * wa + (b.data[c] as number) * wb) / (wa + wb));
    out.data[i + 3] = Math.round(wa + wb);
  }
  return out;
}

function sampleLinear(img: Rgba, size: number): Rgba {
  const out = createImage(size, size);
  const at = (v: number, max: number) => Math.min(max - 1, Math.max(0, v));
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const u = ((x + 0.5) * img.width) / size - 0.5;
      const v = ((y + 0.5) * img.height) / size - 0.5;
      const sum = [0, 0, 0, 0];
      for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) {
        const w = (dx ? u - Math.floor(u) : 1 - (u - Math.floor(u))) * (dy ? v - Math.floor(v) : 1 - (v - Math.floor(v)));
        const i = (at(Math.floor(v) + dy, img.height) * img.width + at(Math.floor(u) + dx, img.width)) * 4;
        const a = (img.data[i + 3] as number) * w;
        for (let c = 0; c < 3; c++) sum[c] = (sum[c] as number) + (img.data[i + c] as number) * a;
        sum[3] = (sum[3] as number) + a;
      }
      const a = sum[3] as number;
      if (a > 0) out.data.set([...sum.slice(0, 3).map((s) => Math.round(s / a)), Math.round(a)], (y * size + x) * 4);
    }
  return out;
}

/** Enlarges without smoothing. */
export function enlarge(img: Rgba, factor: number): Rgba {
  const out = createImage(img.width * factor, img.height * factor);
  for (let y = 0; y < out.height; y++)
    for (let x = 0; x < out.width; x++) {
      const i = (Math.floor(y / factor) * img.width + Math.floor(x / factor)) * 4;
      out.data.set(img.data.subarray(i, i + 4), (y * out.width + x) * 4);
    }
  return out;
}

export interface SheetIcon {
  group: IconGroup;
  icon: Rgba;
}
export interface SheetColors {
  /** Item frame (rarity colour). */
  border: Rgb;
  /** City grounds and roofs behind the status icons. */
  grounds: readonly Rgb[];
}
/** Block size of one icon on the sheet. */
export const BLOCK = { width: 288, height: 232 } as const;

/**
 * One icon: every display size at 1:1 (city icons on each ground), and below it the smallest and a
 * middle size enlarged without smoothing.
 */
export function iconBlock({ group, icon }: SheetIcon, colors: SheetColors): Rgba {
  const block = solid(BLOCK.width, BLOCK.height, PANEL);
  const show = (size: number) => (group === 'item' ? framedItem(icon, size, colors.border) : group === 'hud' ? resizeArea(icon, size, size) : mipmapped(icon, size));
  let x = 8;
  if (group === 'city') {
    const small = show(SIZES.city[0] as number);
    colors.grounds.forEach((rgb, n) => {
      const patch = solid(28, 28, rgb);
      drawOver(patch, small, 7, 7);
      drawOver(block, patch, 8 + n * 36, 8);
      if (n < 2) drawOver(block, enlarge(patch, 5), 4 + n * 142, 60);
    });
    return block;
  }
  for (const s of SIZES[group]) {
    drawOver(block, show(s), x, Math.round(28 - s / 2));
    x += s + 14;
  }
  const [a, b] = group === 'item' ? ([[24, 6], [40, 3]] as const) : ([[16, 8], [20, 7]] as const);
  drawOver(block, enlarge(show(a[0]), a[1]), 4, 60);
  drawOver(block, enlarge(show(b[0]), b[1]), 4 + a[0] * a[1] + 12, 60);
  return block;
}

/** Blocks in reading order, `columns` per row. */
export function iconSheet(icons: readonly SheetIcon[], colors: SheetColors, columns = 4): Rgba {
  const gap = 6;
  const rows = Math.ceil(icons.length / columns);
  const sheet = solid(columns * (BLOCK.width + gap) + gap, rows * (BLOCK.height + gap) + gap, [0x4a, 0x3f, 0x30]);
  icons.forEach((icon, n) => drawOver(sheet, iconBlock(icon, colors), gap + (n % columns) * (BLOCK.width + gap), gap + Math.floor(n / columns) * (BLOCK.height + gap)));
  return sheet;
}
