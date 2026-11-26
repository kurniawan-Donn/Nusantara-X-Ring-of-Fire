import { describe, expect, it } from 'vitest';
import { MARKET } from '../config/market';
import { RESOURCE_KEYS, type ResourceKey } from '../config/resources';
import { createRng } from '../map/random';
import { amountForReceive, checkTrade, marketDailyQuota, marketFee, marketReceive, maxAmountFor, MARKET_PARAMS, type MarketParams } from './market';

/** The config plus the three value methods of the 11D plan (§0.3), so the property holds for every candidate. */
const PARAM_SETS: [string, MarketParams][] = [
  ['config', MARKET_PARAMS],
  ['A', { ...MARKET_PARAMS, values: { food: 1, obsidian: 0.7, sulfur: 3.18, geothermal: 22.55 } }],
  ['B', { ...MARKET_PARAMS, values: { food: 1, obsidian: 0.88, sulfur: 0.16, geothermal: 0.42 } }],
  ['C', { ...MARKET_PARAMS, values: { food: 1, obsidian: 0.78, sulfur: 0.71, geothermal: 3.07 } }],
  ['low fee', { ...MARKET_PARAMS, feeByLevel: Array.from({ length: 10 }, () => 0.01) }],
];
const LEVELS = Array.from({ length: 10 }, (_, i) => i + 1);

/** Every ordered loop of distinct resources of the given length (A→B→…→A). */
function loops(length: number): ResourceKey[][] {
  const out: ResourceKey[][] = [];
  const walk = (path: ResourceKey[]) => {
    if (path.length === length) {
      out.push(path);
      return;
    }
    for (const r of RESOURCE_KEYS) if (!path.includes(r)) walk([...path, r]);
  };
  walk([]);
  return out;
}

/** Amounts to try: small edge cases plus a deterministic random spread up to a million. */
function amounts(seed: number): number[] {
  const rng = createRng(seed);
  return [1, 2, 3, 7, 10, 99, 100, 101, 1_000, 9_999, ...Array.from({ length: 40 }, () => 1 + Math.floor(rng() * 1_000_000))];
}

const runLoop = (path: ResourceKey[], start: number, level: number, p: MarketParams) => {
  let amount = start;
  for (let i = 0; i < path.length; i++) amount = marketReceive(path[i]!, path[(i + 1) % path.length]!, amount, level, p);
  return amount;
};

describe('Ember Market: no arbitrage (property tests)', () => {
  for (const [name, p] of PARAM_SETS) {
    it(`${name}: A→B→A, loops of three and four resources, every level, always return less`, () => {
      const all = [...loops(2), ...loops(3), ...loops(4)];
      expect(all.length).toBe(12 + 24 + 24);
      for (const level of LEVELS) {
        for (const amount of amounts(level * 31 + name.length)) {
          for (const path of all) expect(runLoop(path, amount, level, p), `${path.join('→')} L${level} ${amount}`).toBeLessThan(amount);
        }
      }
    });
  }

  it('every configured fee is positive (what the property relies on)', () => {
    for (const level of LEVELS) expect(marketFee(level)).toBeGreaterThan(0);
  });
});

describe('Ember Market: rates, inverse, checks', () => {
  it('rate = value ratio × (1 − fee), floored', () => {
    const fee = marketFee(1);
    expect(marketReceive('obsidian', 'food', 1000, 1)).toBe(Math.floor(1000 * MARKET.values.obsidian * (1 - fee)));
    expect(marketReceive('food', 'food', 1000, 1)).toBe(0);
    expect(marketReceive('food', 'obsidian', 1000, 0)).toBe(0);
  });

  it('amountForReceive is the smallest amount that is enough; maxAmountFor the largest that stays below', () => {
    for (const level of [1, 5, 10]) {
      for (const want of [1, 50, 999, 12_345]) {
        const n = amountForReceive('obsidian', 'food', want, level);
        expect(marketReceive('obsidian', 'food', n, level)).toBeGreaterThanOrEqual(want);
        expect(marketReceive('obsidian', 'food', n - 1, level)).toBeLessThan(want);
        const m = maxAmountFor('sulfur', 'geothermal', want, level);
        expect(marketReceive('sulfur', 'geothermal', m, level)).toBeLessThanOrEqual(want);
        expect(marketReceive('sulfur', 'geothermal', m + 1, level)).toBeGreaterThan(want);
      }
      // No room at all (e.g. the stock already above the Warehouse): nothing to sell, not "1 unit for 0".
      expect(maxAmountFor('obsidian', 'food', 0, level)).toBe(0);
      expect(maxAmountFor('obsidian', 'food', -500, level)).toBe(0);
    }
  });

  const base = { level: 3, amounts: { food: 1_000, obsidian: 50_000, sulfur: 0, geothermal: 0 }, capacity: 22_500, usedValue: 0, from: 'obsidian' as const, to: 'food' as const, amount: 5_000 };

  it('ok: received, output value and fee value', () => {
    const r = checkTrade(base);
    expect(r).toMatchObject({ ok: true, received: marketReceive('obsidian', 'food', 5_000, 3) });
    if (r.ok) expect(r.value + r.feeValue).toBeCloseTo(5_000 * MARKET.values.obsidian, 6);
  });

  it('refusals: no Market, same resource, not enough, too small', () => {
    expect(checkTrade({ ...base, level: 0 })).toMatchObject({ ok: false, reason: 'no_market' });
    expect(checkTrade({ ...base, to: 'obsidian' })).toMatchObject({ ok: false, reason: 'same_resource' });
    expect(checkTrade({ ...base, amount: 50_001 })).toMatchObject({ ok: false, reason: 'not_enough' });
    expect(checkTrade({ ...base, from: 'food', to: 'geothermal', amount: 1 })).toMatchObject({ ok: false, reason: 'too_small' });
  });

  it('the daily quota (output value) refuses with what is left and the largest amount that fits', () => {
    const quota = marketDailyQuota(3);
    const r = checkTrade({ ...base, usedValue: quota - 100 });
    expect(r).toMatchObject({ ok: false, reason: 'quota_exceeded', quotaLeft: 100 });
    if (!r.ok) expect(checkTrade({ ...base, usedValue: quota - 100, amount: r.maxAmount! }).ok).toBe(true);
  });

  it('the result must fit the Warehouse (refused before, never thrown away); stock above capacity may be sold', () => {
    const full = checkTrade({ ...base, amounts: { ...base.amounts, food: 22_000 } });
    expect(full).toMatchObject({ ok: false, reason: 'warehouse_full' });
    if (!full.ok) expect(checkTrade({ ...base, amounts: { ...base.amounts, food: 22_000 }, amount: full.maxAmount! }).ok).toBe(true);
    // 50,000 Obsidian with a 22,500 capacity (a pack): selling part of it is allowed.
    expect(checkTrade({ ...base, amount: 30_000, usedValue: -1e9 }).ok).toBe(true);
  });
});
