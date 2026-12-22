/** Straight-alpha RGBA image, 8 bits per channel, rows top to bottom. */
export interface Rgba {
  width: number;
  height: number;
  data: Uint8Array;
}

export function createImage(width: number, height: number): Rgba {
  return { width, height, data: new Uint8Array(width * height * 4) };
}

/** Copy of a rectangle (must lie inside the image). */
export function crop(img: Rgba, x: number, y: number, width: number, height: number): Rgba {
  if (x < 0 || y < 0 || x + width > img.width || y + height > img.height) throw new Error('crop outside the image');
  const out = createImage(width, height);
  for (let row = 0; row < height; row++) {
    const from = ((y + row) * img.width + x) * 4;
    out.data.set(img.data.subarray(from, from + width * 4), row * width * 4);
  }
  return out;
}

export const alphaAt = (img: Rgba, x: number, y: number): number => img.data[(y * img.width + x) * 4 + 3] as number;

/**
 * Removes the noise floor of Cycles' shadow catcher: pixels with alpha ≤ `threshold` become fully
 * transparent (3% by default; invisible on screen, keeps the canvas border clean). Returns how many
 * pixels were cleared.
 */
export function cutAlpha(img: Rgba, threshold: number): number {
  let n = 0;
  for (let i = 3; i < img.data.length; i += 4) {
    const a = img.data[i] as number;
    if (a > 0 && a <= threshold) {
      img.data[i] = 0;
      img.data[i - 1] = img.data[i - 2] = img.data[i - 3] = 0;
      n++;
    }
  }
  return n;
}

/** Draws `src` over `dst` (same size, both straight alpha, `dst` may be transparent). */
export function drawLayer(dst: Rgba, src: Rgba): void {
  if (dst.width !== src.width || dst.height !== src.height) throw new Error('layers differ in size');
  for (let i = 0; i < src.data.length; i += 4) {
    const sa = (src.data[i + 3] as number) / 255;
    if (sa === 0) continue;
    const da = ((dst.data[i + 3] as number) / 255) * (1 - sa);
    const a = sa + da;
    for (let c = i; c < i + 3; c++) dst.data[c] = Math.round(((src.data[c] as number) * sa + (dst.data[c] as number) * da) / a);
    dst.data[i + 3] = Math.round(a * 255);
  }
}
