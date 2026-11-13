import { describe, expect, it } from 'vitest';
import { CANVAS_1024, CANVAS_512, extent, margins, maxHeight, minElevation, PX_PER_BU_UP } from '../src/shadowFit';

describe('shadow fit (Phase 11A-3)', () => {
  it('projects like ASSET_SPEC.md: 1 BU of height ≈ 78.4 px, a flat 2×2 diamond spans ±128 × ±64 px', () => {
    expect(PX_PER_BU_UP).toBeCloseTo(78.38, 1);
    expect(extent([{ half: 1, height: 0 }], 45)).toEqual({ left: -128, right: 128, top: -64, bottom: 64 });
  });

  it('casts the shadow to the lower right, shorter for a higher sun', () => {
    const at45 = extent([{ half: 0.1, height: 2 }], 45);
    const at55 = extent([{ half: 0.1, height: 2 }], 55);
    expect(at45.right).toBeCloseTo(64 * (0.1 + 0.1 + 2), 5);
    expect(at55.right).toBeLessThan(at45.right);
    expect(at55.bottom).toBeLessThan(at45.bottom);
  });

  it('a flat plot always fits; the 512 canvas bottom is the tight side', () => {
    expect(margins([{ half: 1.5, height: 0 }], 45, CANVAS_512).fits).toBe(true);
    const m = margins([{ half: 1, height: 1.5 }], 45, CANVAS_512);
    expect(m.bottom).toBeLessThan(m.right);
  });

  it('finds the height limit and the minimum elevation consistently', () => {
    const h = maxHeight(1.32, 55, CANVAS_512);
    expect(margins([{ half: 1.32, height: h }], 55, CANVAS_512).fits).toBe(true);
    expect(margins([{ half: 1.32, height: h + 0.05 }], 55, CANVAS_512).fits).toBe(false);
    const e = minElevation([{ half: 1.32, height: 2.87 }], CANVAS_512) as number;
    expect(margins([{ half: 1.32, height: 2.87 }], e, CANVAS_512).fits).toBe(true);
    expect(margins([{ half: 1.32, height: 2.87 }], e - 1, CANVAS_512).fits).toBe(false);
    expect(minElevation([{ half: 1.32, height: 2.87 }], CANVAS_1024)).toBeLessThan(e);
  });
});
