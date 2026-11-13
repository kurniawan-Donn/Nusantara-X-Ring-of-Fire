import { describe, expect, it } from 'vitest';
import { diffImages } from '../src/compare';
import { createImage, cutAlpha } from '../src/image';
import { alphaBox, borderAlpha, measureSprite } from '../src/measure';
import { decodePng, encodePng, pngInfo } from '../src/png';
import { webpSize } from '../src/webp';

const sample = () => {
  const img = createImage(16, 12);
  for (let y = 0; y < 12; y++)
    for (let x = 0; x < 16; x++) {
      const i = (y * 16 + x) * 4;
      img.data.set([x * 13, y * 17, (x * y) % 256, x > 3 && x < 12 && y > 2 && y < 10 ? 255 : 0], i);
    }
  return img;
};

describe('PNG codec and sprite measures (Phase 11A-3)', () => {
  it('round-trips pixels and writes only IHDR / IDAT / IEND (no time or text metadata)', () => {
    const img = sample();
    const buf = encodePng(img);
    const info = pngInfo(buf);
    expect(info.chunks.filter((c) => c !== 'IDAT')).toEqual(['IHDR', 'IEND']);
    expect([info.bitDepth, info.colorType, info.interlace]).toEqual([8, 6, 0]);
    const back = decodePng(buf);
    // Fully transparent pixels are normalized to RGB 0; everything else is unchanged.
    for (let i = 0; i < img.data.length; i += 4) {
      if (img.data[i + 3] === 0) expect([...back.data.subarray(i, i + 4)]).toEqual([0, 0, 0, 0]);
      else expect([...back.data.subarray(i, i + 4)]).toEqual([...img.data.subarray(i, i + 4)]);
    }
  });

  it('is deterministic: the same pixels give the same bytes', () => {
    expect(encodePng(sample()).equals(encodePng(sample()))).toBe(true);
  });

  it('measures the art box, the height above the anchor and the clear border', () => {
    const img = sample();
    expect(alphaBox(img)).toEqual({ x0: 4, y0: 3, x1: 11, y1: 9 });
    expect(borderAlpha(img)).toBe(0);
    expect(measureSprite(img, { x: 8, y: 9 }).height).toBe(6);
  });

  it('cuts the shadow catcher noise floor', () => {
    const img = createImage(2, 1);
    img.data.set([10, 10, 10, 6, 10, 10, 10, 9]);
    expect(cutAlpha(img, 8)).toBe(1);
    expect([...img.data]).toEqual([0, 0, 0, 0, 10, 10, 10, 9]);
  });

  it('visual match: tiny render noise passes, a real change fails', () => {
    const a = sample();
    const b = sample();
    b.data[0] = (b.data[0] as number) + 2;
    expect(diffImages(a, b).match).toBe(true);
    for (let i = 0; i < b.data.length; i += 4) b.data[i] = 255 - (b.data[i] as number);
    expect(diffImages(a, b).match).toBe(false);
  });

  it('reads the size of lossy, lossless and extended WebP headers', () => {
    const riff = (chunk: string, body: Buffer) => Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBP'), Buffer.from(chunk), Buffer.alloc(4), body]);
    const lossy = Buffer.alloc(10);
    lossy.writeUInt16LE(2048, 6);
    lossy.writeUInt16LE(1024, 8);
    expect(webpSize(riff('VP8 ', lossy))).toEqual({ w: 2048, h: 1024 });
    const lossless = Buffer.alloc(5);
    lossless[0] = 0x2f;
    lossless.writeUInt32LE((2048 - 1) | ((1024 - 1) << 14), 1);
    expect(webpSize(riff('VP8L', lossless))).toEqual({ w: 2048, h: 1024 });
    const ext = Buffer.alloc(10);
    ext.writeUIntLE(2047, 4, 3);
    ext.writeUIntLE(1023, 7, 3);
    expect(webpSize(riff('VP8X', ext))).toEqual({ w: 2048, h: 1024 });
  });
});
