import { describe, expect, it } from 'vitest';
import { applyEdgeFog, EDGE_FOG, fogAmount, seamStep, valueNoise } from '../src/fog';
import { createImage, crop } from '../src/image';

const fill = (w: number, h: number, v: number) => {
  const img = createImage(w, h);
  img.data.fill(v);
  for (let i = 3; i < img.data.length; i += 4) img.data[i] = 255;
  return img;
};

describe('edge fog (Phase 11A-3)', () => {
  it('is strongest at the edge, gone in the middle, and deterministic', () => {
    expect(fogAmount(0, 1000, 4096, 2048)).toBeGreaterThan(0.8);
    expect(fogAmount(2048, 1024, 4096, 2048)).toBe(0);
    expect(fogAmount(4095, 5, 4096, 2048)).toBeGreaterThan(0.8);
    expect(fogAmount(300, 900, 4096, 2048)).toBe(fogAmount(300, 900, 4096, 2048));
    for (let x = 0; x < 50; x++) expect(valueNoise(x * 0.37, x * 0.21, 1)).toBeGreaterThanOrEqual(0);
  });

  it('never reaches past the band and keeps the city area untouched', () => {
    const band = EDGE_FOG.band;
    for (let y = band; y < 2048 - band; y += 97) for (let x = band; x < 4096 - band; x += 113) expect(fogAmount(x, y, 4096, 2048)).toBe(0);
  });

  it('darkens towards the fog colour', () => {
    const img = fill(64, 64, 200);
    applyEdgeFog(img, { ...EDGE_FOG, band: 16, cell: 8 });
    expect(img.data[0]).toBeLessThan(60);
    expect(img.data[(32 * 64 + 32) * 4]).toBe(200);
  });

  it('finds a seam line: a step at the cut much larger than next to it', () => {
    const whole = fill(8, 4, 100);
    for (let y = 0; y < 4; y++) for (let x = 0; x < 8; x++) whole.data[(y * 8 + x) * 4] = 100 + x; // smooth gradient
    const clean = seamStep(crop(whole, 0, 0, 4, 4), crop(whole, 4, 0, 4, 4), 'x', 2);
    expect(clean.seam).toBeCloseTo(clean.around, 5);
    const broken = crop(whole, 4, 0, 4, 4);
    for (let y = 0; y < 4; y++) broken.data[(y * 4) * 4] = 40; // dark first column = a line
    expect(seamStep(crop(whole, 0, 0, 4, 4), broken, 'x', 2).seam).toBeGreaterThan(10);
  });
});
