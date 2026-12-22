import { drawLayer, createImage, type Rgba } from './image';
import { ART_ALPHA } from './measure';

/** Icon post-processing (Fase Aset-3): pure functions over decoded images. */

/** Squared distance to the nearest zero of `f` along one line (Felzenszwalb & Huttenlocher). */
function transformLine(f: Float64Array, n: number, d: Float64Array, v: Int32Array, z: Float64Array): void {
  let k = 0;
  v[0] = 0;
  z[0] = -Infinity;
  z[1] = Infinity;
  const at = (q: number, p: number) => ((f[q] as number) + q * q - ((f[p] as number) + p * p)) / (2 * q - 2 * p);
  for (let q = 1; q < n; q++) {
    let s = at(q, v[k] as number);
    while (s <= (z[k] as number)) {
      k--;
      s = at(q, v[k] as number);
    }
    k++;
    v[k] = q;
    z[k] = s;
    z[k + 1] = Infinity;
  }
  k = 0;
  for (let q = 0; q < n; q++) {
    while ((z[k + 1] as number) < q) k++;
    const p = v[k] as number;
    d[q] = (q - p) ** 2 + (f[p] as number);
  }
}

/** Distance (px) of every pixel to the nearest pixel that is at least half covered. */
export function distanceToArt(img: Rgba): Float64Array {
  const { width: w, height: h } = img;
  const far = 1e12;
  const grid = new Float64Array(w * h);
  for (let i = 0; i < grid.length; i++) grid[i] = (img.data[i * 4 + 3] as number) >= 128 ? 0 : far;
  const n = Math.max(w, h);
  const f = new Float64Array(n);
  const d = new Float64Array(n);
  const v = new Int32Array(n);
  const z = new Float64Array(n + 1);
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) f[y] = grid[y * w + x] as number;
    transformLine(f, h, d, v, z);
    for (let y = 0; y < h; y++) grid[y * w + x] = d[y] as number;
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) f[x] = grid[y * w + x] as number;
    transformLine(f, w, d, v, z);
    for (let x = 0; x < w; x++) grid[y * w + x] = Math.sqrt(d[x] as number);
  }
  return grid;
}

/** The art on top of its own silhouette grown by `width` px in one flat colour. */
export function addOutline(img: Rgba, width: number, rgb: readonly [number, number, number]): Rgba {
  // Distances run between pixel centres: the art edge lies 0.5 px out, and so does half of this pixel.
  const distance = distanceToArt(img);
  const out = createImage(img.width, img.height);
  for (let i = 0; i < distance.length; i++) {
    const cover = Math.min(1, Math.max(0, width + 1 - (distance[i] as number)));
    if (cover > 0) out.data.set([rgb[0], rgb[1], rgb[2], Math.round(cover * 255)], i * 4);
  }
  drawLayer(out, img);
  return out;
}

/** Layers back to front, all of the same size. */
export function stackLayers(layers: readonly Rgba[]): Rgba {
  const first = layers[0];
  if (!first) throw new Error('no layers');
  const out = createImage(first.width, first.height);
  for (const layer of layers) drawLayer(out, layer);
  return out;
}

/** Radius (px) of the smallest circle around the canvas centre that holds all visible art. */
export function artRadius(img: Rgba, threshold = ART_ALPHA): number {
  let r2 = 0;
  const cx = img.width / 2;
  const cy = img.height / 2;
  for (let y = 0; y < img.height; y++)
    for (let x = 0; x < img.width; x++)
      if ((img.data[(y * img.width + x) * 4 + 3] as number) > threshold) r2 = Math.max(r2, (x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2);
  return Math.sqrt(r2);
}

/** Half the side of the smallest centred square that holds the art (HUD and city icons are not clipped to a circle). */
export function artHalfSide(img: Rgba, threshold = ART_ALPHA): number {
  let half = 0;
  for (let y = 0; y < img.height; y++)
    for (let x = 0; x < img.width; x++)
      if ((img.data[(y * img.width + x) * 4 + 3] as number) > threshold) half = Math.max(half, Math.abs(x + 0.5 - img.width / 2) + 0.5, Math.abs(y + 0.5 - img.height / 2) + 0.5);
  return half;
}

/** Area-weighted resize for any factor (premultiplied): how a browser shows a 64 px file at 24 px. */
export function resizeArea(img: Rgba, width: number, height: number): Rgba {
  const out = createImage(width, height);
  const sx = img.width / width;
  const sy = img.height / height;
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const sum = [0, 0, 0, 0];
      for (let yy = Math.floor(y * sy); yy < Math.min(img.height, (y + 1) * sy); yy++) {
        const wy = Math.min(yy + 1, (y + 1) * sy) - Math.max(yy, y * sy);
        for (let xx = Math.floor(x * sx); xx < Math.min(img.width, (x + 1) * sx); xx++) {
          const i = (yy * img.width + xx) * 4;
          const w = wy * (Math.min(xx + 1, (x + 1) * sx) - Math.max(xx, x * sx));
          const a = (img.data[i + 3] as number) * w;
          for (let c = 0; c < 3; c++) sum[c] = (sum[c] as number) + (img.data[i + c] as number) * a;
          sum[3] = (sum[3] as number) + a;
        }
      }
      const a = sum[3] as number;
      if (a <= 0) continue;
      const o = (y * width + x) * 4;
      for (let c = 0; c < 3; c++) out.data[o + c] = Math.round((sum[c] as number) / a);
      out.data[o + 3] = Math.round(a / (sx * sy));
      if (out.data[o + 3] === 0) out.data.fill(0, o, o + 3);
    }
  return out;
}
