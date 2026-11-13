import { deflateSync, inflateSync } from 'node:zlib';
import type { Rgba } from './image';

/**
 * Minimal PNG codec for the city art (Phase 11A-3), no dependencies.
 * - decode: 8-bit RGB / RGBA (and 16-bit, reduced to 8), non-interlaced: what Blender writes.
 * - encode: the normalized form ASSET_SPEC.md requires: 8-bit RGBA, no interlace, only the IHDR,
 *   IDAT and IEND chunks (no tIME / tEXt / colour metadata), adaptive row filters, zlib level 9.
 *   The same pixels always give the same bytes.
 */

const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (const byte of buf) c = (CRC_TABLE[(c ^ byte) & 0xff] as number) ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

export interface PngInfo {
  width: number;
  height: number;
  bitDepth: number;
  colorType: number;
  interlace: number;
  /** Chunk types in file order. */
  chunks: string[];
}

export function pngInfo(buf: Buffer): PngInfo {
  if (!buf.subarray(0, 8).equals(SIGNATURE)) throw new Error('not a PNG file');
  const chunks: string[] = [];
  for (let at = 8; at < buf.length; ) {
    const len = buf.readUInt32BE(at);
    chunks.push(buf.toString('ascii', at + 4, at + 8));
    at += 12 + len;
  }
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20), bitDepth: buf[24] as number, colorType: buf[25] as number, interlace: buf[28] as number, chunks };
}

const paeth = (a: number, b: number, c: number) => {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
};

export function decodePng(buf: Buffer): Rgba {
  const info = pngInfo(buf);
  const { width, height, bitDepth, colorType, interlace } = info;
  if (interlace !== 0) throw new Error('interlaced PNG not supported');
  if (colorType !== 2 && colorType !== 6) throw new Error(`PNG colour type ${colorType} not supported (RGB or RGBA only)`);
  if (bitDepth !== 8 && bitDepth !== 16) throw new Error(`PNG bit depth ${bitDepth} not supported`);
  const channels = colorType === 6 ? 4 : 3;
  const bpp = (channels * bitDepth) / 8;
  const stride = width * bpp;
  const idat: Buffer[] = [];
  for (let at = 8; at < buf.length; ) {
    const len = buf.readUInt32BE(at);
    if (buf.toString('ascii', at + 4, at + 8) === 'IDAT') idat.push(buf.subarray(at + 8, at + 8 + len));
    at += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(idat));
  const out = new Uint8Array(width * height * 4);
  let prev = new Uint8Array(stride);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)] as number;
    const line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    const row = new Uint8Array(stride);
    for (let i = 0; i < stride; i++) {
      const a = i >= bpp ? (row[i - bpp] as number) : 0;
      const b = prev[i] as number;
      const c = i >= bpp ? (prev[i - bpp] as number) : 0;
      const pred = filter === 0 ? 0 : filter === 1 ? a : filter === 2 ? b : filter === 3 ? (a + b) >> 1 : paeth(a, b, c);
      row[i] = ((line[i] as number) + pred) & 0xff;
    }
    for (let x = 0; x < width; x++) {
      const o = (y * width + x) * 4;
      for (let ch = 0; ch < 4; ch++) {
        if (ch === 3 && channels === 3) {
          out[o + 3] = 255;
          continue;
        }
        // 16-bit: keep the high byte, rounded.
        out[o + ch] = bitDepth === 8 ? (row[x * channels + ch] as number) : Math.min(255, Math.round((((row[x * bpp + ch * 2] as number) << 8) | (row[x * bpp + ch * 2 + 1] as number)) / 257));
      }
    }
    prev = row;
  }
  return { width, height, data: out };
}

/**
 * Normalized 8-bit RGBA PNG. Fully transparent pixels get RGB 0, so hidden colour never changes
 * the bytes (and never bleeds through filtering).
 */
export function encodePng(img: Rgba): Buffer {
  const { width, height } = img;
  const stride = width * 4;
  const px = Uint8Array.from(img.data);
  for (let i = 0; i < px.length; i += 4) if (px[i + 3] === 0) px[i] = px[i + 1] = px[i + 2] = 0;
  const raw = Buffer.alloc((stride + 1) * height);
  const candidates = Array.from({ length: 5 }, () => new Uint8Array(stride));
  let prev = new Uint8Array(stride);
  for (let y = 0; y < height; y++) {
    const row = px.subarray(y * stride, (y + 1) * stride);
    let best = 0;
    let bestScore = Infinity;
    for (let f = 0; f < 5; f++) {
      const line = candidates[f] as Uint8Array;
      let score = 0;
      for (let i = 0; i < stride; i++) {
        const a = i >= 4 ? (row[i - 4] as number) : 0;
        const b = prev[i] as number;
        const c = i >= 4 ? (prev[i - 4] as number) : 0;
        const pred = f === 0 ? 0 : f === 1 ? a : f === 2 ? b : f === 3 ? (a + b) >> 1 : paeth(a, b, c);
        const v = ((row[i] as number) - pred) & 0xff;
        line[i] = v;
        score += v < 128 ? v : 256 - v;
      }
      if (score < bestScore) {
        bestScore = score;
        best = f;
      }
    }
    raw[y * (stride + 1)] = best;
    raw.set(candidates[best] as Uint8Array, y * (stride + 1) + 1);
    prev = row;
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([SIGNATURE, chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9, memLevel: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
