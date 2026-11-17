import { describe, expect, it } from 'vitest';
import { ITEM_LIST, type ItemId } from '../config/items';
import { QUEUES } from '../config/queues';
import { createRng } from '../map/random';
import {
  applySpeedup,
  canFreeFinish,
  freeBuildSlot,
  freeFinishRealMs,
  isWastefulSpeedup,
  planSpeedup,
  remainingGameMs,
  speedupFits,
  speedupStock,
  unlocksSecondQueue,
  type SpeedupStockEntry,
} from './speedup';

const MIN = 60_000;
const entry = (itemId: string, minutes: number, count: number, general = itemId.startsWith('speed_any')): SpeedupStockEntry => ({
  itemId: itemId as ItemId,
  seconds: minutes * 60,
  general,
  count,
});

describe('speedup item config', () => {
  it('every speedup lasts whole minutes (planSpeedup works in minutes)', () => {
    for (const def of ITEM_LIST) if (def.effect.kind === 'speedup') expect(def.effect.seconds % 60).toBe(0);
  });
});

describe('speedupFits / speedupStock', () => {
  it('matches any + the queue kind only', () => {
    expect(speedupFits('any', 'heal')).toBe(true);
    expect(speedupFits('build', 'build')).toBe(true);
    expect(speedupFits('train', 'build')).toBe(false);
    const stock = speedupStock(
      [
        { itemId: 'speed_any_5m', quantity: 2 },
        { itemId: 'speed_train_1h', quantity: 1 },
        { itemId: 'speed_build_15m', quantity: 3 },
        { itemId: 'res_food_s', quantity: 9 },
        { itemId: 'speed_any_1h', quantity: 0 },
      ],
      'build',
    );
    expect(stock.map((s) => [s.itemId, s.count, s.general])).toEqual([
      ['speed_build_15m', 3, false],
      ['speed_any_5m', 2, true],
    ]);
  });
});

describe('planSpeedup', () => {
  const stock = [entry('speed_any_1h', 60, 2), entry('speed_any_15m', 15, 3), entry('speed_build_15m', 15, 3), entry('speed_any_5m', 5, 5)];

  it('finish: exact fit, specific items before general ones', () => {
    const plan = planSpeedup(30 * MIN, stock, 'finish');
    expect(plan).toMatchObject({ items: [{ itemId: 'speed_build_15m', count: 2 }], totalSeconds: 1800, wasteSeconds: 0, finishes: true });
  });

  it('finish: least waste first, then fewest items', () => {
    // 62 min: 60+5 (3 waste, 2 items) beats 15×4+5 (3 waste, 5 items).
    const plan = planSpeedup(62 * MIN, stock, 'finish');
    expect(plan.wasteSeconds).toBe(180);
    expect(plan.items).toEqual([
      { itemId: 'speed_any_1h', count: 1 },
      { itemId: 'speed_any_5m', count: 1 },
    ]);
  });

  it('finish: rounds the remaining time UP to a minute; no_waste rounds DOWN', () => {
    const one = [entry('speed_any_1m', 1, 10)];
    expect(planSpeedup(2.5 * MIN, one, 'finish').items).toEqual([{ itemId: 'speed_any_1m', count: 3 }]);
    expect(planSpeedup(2.5 * MIN, one, 'no_waste').items).toEqual([{ itemId: 'speed_any_1m', count: 2 }]);
  });

  it('finish without enough items uses everything that fits and says so', () => {
    const plan = planSpeedup(10 * 60 * MIN, stock, 'finish');
    expect(plan.finishes).toBe(false);
    expect(plan.totalSeconds).toBe((120 + 45 + 45 + 25) * 60);
  });

  it('no_waste never exceeds the remaining time, and can be empty', () => {
    const plan = planSpeedup(29 * MIN, stock, 'no_waste');
    expect(plan.totalSeconds).toBe(25 * 60);
    expect(plan.wasteSeconds).toBe(0);
    expect(planSpeedup(4 * MIN, stock, 'no_waste').items).toEqual([]);
    expect(planSpeedup(0, stock, 'finish').items).toEqual([]);
  });

  it('matches a brute force search on small random stocks (both modes)', () => {
    const rng = createRng(42);
    const kinds = [entry('speed_any_1m', 1, 0), entry('speed_any_5m', 5, 0), entry('speed_build_5m', 5, 0), entry('speed_any_15m', 15, 0), entry('speed_build_15m', 15, 0), entry('speed_any_1h', 60, 0)];
    for (let round = 0; round < 150; round++) {
      const s = kinds.map((k) => ({ ...k, count: Math.floor(rng() * 4) }));
      const remaining = Math.floor(rng() * 150 * 60_000);
      for (const mode of ['finish', 'no_waste'] as const) {
        const R = mode === 'finish' ? Math.ceil(remaining / MIN) : Math.floor(remaining / MIN);
        let best: { key: number[]; total: number } | null = null;
        const counts = s.map(() => 0);
        const total = s.reduce((x, k) => x + k.count * (k.seconds / 60), 0);
        const walk = (i: number) => {
          if (i === s.length) {
            const sum = counts.reduce((x, c, j) => x + c * (s[j]!.seconds / 60), 0);
            const general = counts.reduce((x, c, j) => x + (s[j]!.general ? c : 0), 0);
            const items = counts.reduce((x, c) => x + c, 0);
            let key: number[] | null;
            if (mode === 'finish') key = sum >= R ? [sum - R, general, items] : total < R && sum === total ? [0, 0, 0] : null;
            else key = sum <= R ? [R - sum, general, items] : null;
            if (key && (!best || compare(key, best.key) < 0)) best = { key, total: sum };
            return;
          }
          for (let c = 0; c <= s[i]!.count; c++) {
            counts[i] = c;
            walk(i + 1);
          }
          counts[i] = 0;
        };
        walk(0);
        const plan = planSpeedup(remaining, s, mode);
        const general = plan.items.reduce((x, it) => x + (it.itemId.startsWith('speed_any') ? it.count : 0), 0);
        const items = plan.items.reduce((x, it) => x + it.count, 0);
        const sum = plan.totalSeconds / 60;
        const found = best as { key: number[]; total: number } | null;
        if (mode === 'finish' && total < R) {
          expect(sum).toBe(total);
          continue;
        }
        const key = mode === 'finish' ? [sum - R, general, items] : [R - sum, general, items];
        expect(key).toEqual(found!.key);
      }
    }
  });
});

function compare(a: number[], b: number[]): number {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i]! - b[i]!;
  return 0;
}

describe('applySpeedup and TIME_SCALE', () => {
  const now = 1_000_000;

  it('converts game seconds to real ms with scaleDuration', () => {
    // TIME_SCALE 10: 1 h of speedup moves endsAt by 6 real minutes.
    const out = applySpeedup(now + 30 * MIN, now, 3600, 10);
    expect(out).toMatchObject({ endsAtMs: now + 24 * MIN, reductionRealMs: 6 * MIN, remainingGameMs: 240 * MIN, wasteGameMs: 0, finished: false });
  });

  it('never ends before now; the excess is waste in game time', () => {
    const out = applySpeedup(now + 1 * MIN, now, 3600, 10);
    expect(out).toMatchObject({ endsAtMs: now, finished: true, remainingGameMs: 0, wasteGameMs: 50 * MIN });
  });

  it('remainingGameMs = real remaining × timeScale', () => {
    expect(remainingGameMs(now + 30_000, now, 10)).toBe(5 * MIN);
    expect(remainingGameMs(now - 5, now, 10)).toBe(0);
  });
});

describe('canFreeFinish', () => {
  const now = 5_000_000;
  it('5 game minutes = 5 real min at TIME_SCALE 1, 30 s at 10, 5 s at 60; exact at the threshold', () => {
    expect(QUEUES.freeFinishSeconds).toBe(300);
    expect(freeFinishRealMs(1)).toBe(300_000);
    expect(freeFinishRealMs(10)).toBe(30_000);
    expect(freeFinishRealMs(60)).toBe(5_000);
    expect(canFreeFinish(now + 300_000, now, 1)).toBe(true);
    expect(canFreeFinish(now + 301_000, now, 1)).toBe(false);
    expect(canFreeFinish(now + 30_000, now, 10)).toBe(true);
    expect(canFreeFinish(now + 31_000, now, 10)).toBe(false);
  });
});

describe('waste warning and build slots', () => {
  it('warns only when the waste is both a big share and more than 5 minutes', () => {
    expect(isWastefulSpeedup(3600, 1200)).toBe(true);
    expect(isWastefulSpeedup(28_800, 1200)).toBe(false);
    expect(isWastefulSpeedup(600, 240)).toBe(false);
  });

  it('opens the second slot at HQ 4 and picks the lowest free slot', () => {
    expect(unlocksSecondQueue(3)).toBe(false);
    expect(unlocksSecondQueue(4)).toBe(true);
    expect(freeBuildSlot([], false)).toBe(1);
    expect(freeBuildSlot([1], false)).toBeNull();
    expect(freeBuildSlot([1], true)).toBe(2);
    expect(freeBuildSlot([2], true)).toBe(1);
    expect(freeBuildSlot([1, 2], true)).toBeNull();
  });
});
