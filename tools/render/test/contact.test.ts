import { describe, expect, it } from 'vitest';
import { contactSheet, downscale, drawOver, silhouette, solid } from '../src/contact';
import { createImage } from '../src/image';

describe('contact sheet', () => {
  it('downscale keeps colour at soft edges (premultiplied)', () => {
    const img = createImage(2, 1);
    img.data.set([200, 100, 50, 255, 0, 0, 0, 0]);
    const out = downscale(img, 1, 1);
    expect([...out.data]).toEqual([200, 100, 50, 128]);
  });

  it('silhouette keeps art and drops shadow pixels', () => {
    const img = createImage(2, 1);
    img.data.set([10, 20, 30, 255, 0, 0, 0, 120]);
    expect([...silhouette(img).data]).toEqual([0, 0, 0, 255, 0, 0, 0, 0]);
  });

  it('drawOver blends straight alpha', () => {
    const dst = solid(1, 1, [0, 0, 0]);
    const src = createImage(1, 1);
    src.data.set([255, 255, 255, 128]);
    drawOver(dst, src, 0, 0);
    expect(dst.data[0]).toBe(128);
  });

  it('one column per sprite, opaque', () => {
    const sheet = contactSheet([createImage(512, 512), createImage(512, 512)], { cell: 64, silhouetteScale: 0.5 });
    expect(sheet.width).toBe(2 * (64 + 8) + 8);
    expect(sheet.height).toBe(64 * 2 + 8 * 3);
    expect(sheet.data.every((v, i) => i % 4 !== 3 || v === 255)).toBe(true);
  });
});
