import { createImage, type Rgba } from './image';

/**
 * Contact sheet (Fase Aset-0, docs/ART_GUIDE.md §8): sprites side by side in colour and as black
 * silhouettes at the farthest city zoom, to compare style and check that no two buildings can be
 * mistaken for each other. Pure functions; the CLI is contactMain.ts.
 */

/** Alpha from which a pixel counts as art (shadow-catcher pixels stay below it). */
export const SILHOUETTE_ALPHA = 250;

/** Box-filter downscale by an integer-free factor (premultiplied, so edges do not darken). */
export function downscale(img: Rgba, width: number, height: number): Rgba {
  const out = createImage(width, height);
  const sx = img.width / width;
  const sy = img.height / height;
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const x0 = Math.floor(x * sx);
      const x1 = Math.max(x0 + 1, Math.floor((x + 1) * sx));
      const y0 = Math.floor(y * sy);
      const y1 = Math.max(y0 + 1, Math.floor((y + 1) * sy));
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      let n = 0;
      for (let yy = y0; yy < y1; yy++)
        for (let xx = x0; xx < x1; xx++) {
          const i = (yy * img.width + xx) * 4;
          const al = img.data[i + 3] as number;
          r += (img.data[i] as number) * al;
          g += (img.data[i + 1] as number) * al;
          b += (img.data[i + 2] as number) * al;
          a += al;
          n++;
        }
      const o = (y * width + x) * 4;
      if (a > 0) {
        out.data[o] = Math.round(r / a);
        out.data[o + 1] = Math.round(g / a);
        out.data[o + 2] = Math.round(b / a);
      }
      out.data[o + 3] = Math.round(a / n);
    }
  return out;
}

/** Black art on transparent: only pixels at or above SILHOUETTE_ALPHA (art, not shadow). */
export function silhouette(img: Rgba): Rgba {
  const out = createImage(img.width, img.height);
  for (let i = 0; i < img.data.length; i += 4) if ((img.data[i + 3] as number) >= SILHOUETTE_ALPHA) out.data[i + 3] = 255;
  return out;
}

/** Opaque canvas filled with one colour. */
export function solid(width: number, height: number, rgb: readonly [number, number, number]): Rgba {
  const out = createImage(width, height);
  for (let i = 0; i < out.data.length; i += 4) {
    out.data[i] = rgb[0];
    out.data[i + 1] = rgb[1];
    out.data[i + 2] = rgb[2];
    out.data[i + 3] = 255;
  }
  return out;
}

/** Draws `src` over the opaque `dst` at (x, y) with straight-alpha "over" blending. */
export function drawOver(dst: Rgba, src: Rgba, x: number, y: number): void {
  for (let row = 0; row < src.height; row++)
    for (let col = 0; col < src.width; col++) {
      const dx = x + col;
      const dy = y + row;
      if (dx < 0 || dy < 0 || dx >= dst.width || dy >= dst.height) continue;
      const s = (row * src.width + col) * 4;
      const a = (src.data[s + 3] as number) / 255;
      if (a === 0) continue;
      const d = (dy * dst.width + dx) * 4;
      for (let c = 0; c < 3; c++) dst.data[d + c] = Math.round((src.data[s + c] as number) * a + (dst.data[d + c] as number) * (1 - a));
    }
}

export interface ContactOptions {
  /** Colour cell size in px (sprites are drawn at this width; 256 = zoom 1.0 for 2× files). */
  cell: number;
  /** Silhouette scale relative to the colour cell (farthest zoom at 1280 px ≈ 0.78). */
  silhouetteScale: number;
}

/**
 * One column per sprite: colour on the city ground colour (top), silhouette on light grey (bottom).
 * Returns the sheet; the caller writes the column order next to it (no text in the image).
 */
export function contactSheet(sprites: readonly Rgba[], options: ContactOptions = { cell: 256, silhouetteScale: 0.78 }): Rgba {
  const { cell } = options;
  const small = Math.round(cell * options.silhouetteScale);
  const gap = 8;
  const width = sprites.length * (cell + gap) + gap;
  const height = cell * 2 + gap * 3;
  const sheet = solid(width, height, [32, 29, 25]);
  sprites.forEach((img, i) => {
    const x = gap + i * (cell + gap);
    const ground = solid(cell, cell, [74, 66, 56]);
    drawOver(ground, downscale(img, cell, Math.round((img.height * cell) / img.width)), 0, 0);
    drawOver(sheet, ground, x, gap);
    const light = solid(cell, cell, [214, 208, 198]);
    const sil = downscale(silhouette(img), small, Math.round((img.height * small) / img.width));
    drawOver(light, sil, Math.round((cell - small) / 2), Math.round((cell - sil.height) / 2));
    drawOver(sheet, light, x, gap * 2 + cell);
  });
  return sheet;
}
