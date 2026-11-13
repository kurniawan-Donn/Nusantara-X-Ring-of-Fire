import type { Rgba } from './image';

/**
 * Visual reproducibility (Phase 11A-3): two renders of the same input are "visually identical"
 * when, over all channels including alpha,
 *  - at least 99.9% of the values differ by at most 2/255, and
 *  - the mean difference is at most 0.25/255.
 * Compared on the raw Blender output, before any lossy compression (WebP background).
 */
export const VISUAL_MATCH = { tolerance: 2, minShareWithin: 0.999, maxMean: 0.25 } as const;

export interface ImageDiff {
  /** Largest difference of one channel value (0–255). */
  max: number;
  /** Mean difference over all channel values. */
  mean: number;
  /** Share of channel values within VISUAL_MATCH.tolerance. */
  shareWithin: number;
  match: boolean;
}

export function diffImages(a: Rgba, b: Rgba): ImageDiff {
  if (a.width !== b.width || a.height !== b.height) return { max: 255, mean: 255, shareWithin: 0, match: false };
  let max = 0;
  let sum = 0;
  let within = 0;
  const n = a.data.length;
  for (let i = 0; i < n; i++) {
    const d = Math.abs((a.data[i] as number) - (b.data[i] as number));
    if (d > max) max = d;
    sum += d;
    if (d <= VISUAL_MATCH.tolerance) within++;
  }
  const mean = sum / n;
  const shareWithin = within / n;
  return { max, mean, shareWithin, match: shareWithin >= VISUAL_MATCH.minShareWithin && mean <= VISUAL_MATCH.maxMean };
}
