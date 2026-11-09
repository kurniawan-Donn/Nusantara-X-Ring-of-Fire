import { describe, expect, it } from 'vitest';
import {
  accrueResources,
  addResources,
  canAfford,
  cancelRefund,
  missingResources,
  subtractResources,
  wholeAmounts,
} from './resources';

const HOUR = 3_600_000;
const rates = { food: 600, obsidian: 500, sulfur: 0, geothermal: 0 };
const start = { food: 2000, obsidian: 2000, sulfur: 500, geothermal: 0 };

describe('accrueResources', () => {
  it('adds rate × game time', () => {
    expect(accrueResources(start, rates, 10_000, HOUR, 1)).toEqual({ food: 2600, obsidian: 2500, sulfur: 500, geothermal: 0 });
  });

  it('runs TIME_SCALE times faster', () => {
    expect(accrueResources(start, rates, 10_000, HOUR / 10, 10)).toEqual(accrueResources(start, rates, 10_000, HOUR, 1));
  });

  it('keeps fractions instead of losing them', () => {
    const oneSecond = accrueResources(start, rates, 10_000, 1000, 1);
    expect(oneSecond.food).toBeCloseTo(2000 + 600 / 3600, 10);
    // 18 steps of 1 s add up exactly like one 18 s step (no rounding loss).
    let stepwise = start;
    for (let i = 0; i < 18; i++) stepwise = accrueResources(stepwise, rates, 10_000, 1000, 1);
    expect(stepwise.food).toBeCloseTo(accrueResources(start, rates, 10_000, 18_000, 1).food, 9);
    expect(Math.floor(stepwise.food)).toBe(2003);
  });

  it('stops production at capacity', () => {
    const nearlyFull = { ...start, food: 9_900 };
    expect(accrueResources(nearlyFull, rates, 10_000, HOUR, 1).food).toBe(10_000);
  });

  it('does not cut amounts already above capacity', () => {
    const overfull = { ...start, food: 12_000 };
    expect(accrueResources(overfull, rates, 10_000, HOUR, 1).food).toBe(12_000);
  });

  it('ignores negative elapsed time (clock skew)', () => {
    expect(accrueResources(start, rates, 10_000, -5_000, 1)).toEqual(start);
  });
});

describe('spending helpers', () => {
  const cost = { food: 480, obsidian: 480, sulfur: 0, geothermal: 0 };

  it('spends whole units only', () => {
    expect(wholeAmounts({ food: 479.99, obsidian: 0.5, sulfur: 3, geothermal: 0 })).toEqual({ food: 479, obsidian: 0, sulfur: 3, geothermal: 0 });
    expect(canAfford({ food: 479.99, obsidian: 500, sulfur: 0, geothermal: 0 }, cost)).toBe(false);
    expect(canAfford({ food: 480, obsidian: 480, sulfur: 0, geothermal: 0 }, cost)).toBe(true);
    expect(missingResources({ food: 479.99, obsidian: 500, sulfur: 0, geothermal: 0 }, cost)).toEqual({ food: 1, obsidian: 0, sulfur: 0, geothermal: 0 });
  });

  it('adds and subtracts per resource', () => {
    expect(subtractResources(start, cost)).toEqual({ food: 1520, obsidian: 1520, sulfur: 500, geothermal: 0 });
    expect(addResources(start, cost)).toEqual({ food: 2480, obsidian: 2480, sulfur: 500, geothermal: 0 });
  });

  it('refunds 50% rounded down on cancel', () => {
    expect(cancelRefund({ food: 480, obsidian: 155, sulfur: 1, geothermal: 0 })).toEqual({ food: 240, obsidian: 77, sulfur: 0, geothermal: 0 });
  });
});
