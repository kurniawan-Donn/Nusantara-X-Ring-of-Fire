import { describe, expect, it } from 'vitest';
import { scaleDuration } from './time';

describe('scaleDuration', () => {
  it('returns the raw duration at time scale 1', () => {
    expect(scaleDuration(60_000, 1)).toBe(60_000);
  });

  it('divides the duration by the time scale', () => {
    expect(scaleDuration(60_000, 10)).toBe(6_000);
    expect(scaleDuration(60_000, 60)).toBe(1_000);
  });

  it('rounds to whole milliseconds', () => {
    expect(scaleDuration(1_000, 3)).toBe(333);
  });

  it('keeps zero duration as zero', () => {
    expect(scaleDuration(0, 60)).toBe(0);
  });

  it('rejects invalid time scales', () => {
    expect(() => scaleDuration(1_000, 0)).toThrow(RangeError);
    expect(() => scaleDuration(1_000, -5)).toThrow(RangeError);
    expect(() => scaleDuration(1_000, Number.NaN)).toThrow(RangeError);
    expect(() => scaleDuration(1_000, Number.POSITIVE_INFINITY)).toThrow(RangeError);
  });

  it('rejects invalid durations', () => {
    expect(() => scaleDuration(-1, 1)).toThrow(RangeError);
    expect(() => scaleDuration(Number.NaN, 1)).toThrow(RangeError);
  });
});
