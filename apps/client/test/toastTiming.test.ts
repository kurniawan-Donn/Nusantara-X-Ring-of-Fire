import { describe, expect, it } from 'vitest';
import { toastRemainingMs } from '../src/ui/toastTiming';

describe('toastRemainingMs', () => {
  it('shows a new notice for its full time', () => {
    expect(toastRemainingMs(1_000, 4_000, 1_000)).toBe(4_000);
  });
  it('shows only the rest after a screen switch', () => {
    expect(toastRemainingMs(1_000, 4_000, 3_500)).toBe(1_500);
  });
  it('never shows an expired notice again', () => {
    expect(toastRemainingMs(1_000, 4_000, 5_000)).toBe(0);
    expect(toastRemainingMs(1_000, 4_000, 60_000)).toBe(0);
  });
  it('is not longer than the full time when the clock moved back', () => {
    expect(toastRemainingMs(10_000, 4_000, 1_000)).toBe(4_000);
  });
});
