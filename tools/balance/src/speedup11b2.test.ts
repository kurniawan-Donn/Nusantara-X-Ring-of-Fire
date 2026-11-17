import { describe, expect, it } from 'vitest';
import { CAMP_ITEM_DROPS, ITEMS, type ItemId } from '@nusantarax/shared';
import { P5_STUDY, scenarios11b2 } from './speedup11b2';
import { budgetRows, PROPOSED_SOURCES, SOURCES_11B_SHARE, BUILD_BUDGET_SHARE } from './sim/speedupBudget';

const hq = (r: { milestones: { hq: number; reachedAtMs: number }[] }, level: number) => r.milestones.find((m) => m.hq === level)?.reachedAtMs ?? NaN;

describe('Phase 11B-2 balance (real queue rules)', () => {
  it('scenarios a, b and c stay within ±10% of the P5 study at Markas 10', () => {
    for (const s of scenarios11b2().scenarios) {
      const ref = P5_STUDY[s.name === 'c_now' ? 'c' : s.name][s.withGather ? 'gather' : 'city'].hq10;
      expect(Math.abs(hq(s.result, 10) / ref - 1), `${s.name} ${s.withGather}`).toBeLessThanOrEqual(0.1);
    }
  });

  it('the city never spends training or healing speedups on buildings', () => {
    for (const s of scenarios11b2().scenarios) {
      for (const id of Object.keys(s.result.itemsUsed)) {
        const e = ITEMS[id as ItemId].effect;
        expect(e.kind === 'speedup' && (e.target === 'any' || e.target === 'build')).toBe(true);
      }
    }
  });

  it('the proposal keeps the 11B sources near their part of the build budget, chances unchanged', () => {
    const day = scenarios11b2().buildPerDayS;
    const part = SOURCES_11B_SHARE * BUILD_BUDGET_SHARE * day;
    for (const r of budgetRows(PROPOSED_SOURCES, day)) {
      expect(r.build.total / part).toBeGreaterThan(0.7);
      expect(r.build.total / part).toBeLessThan(1.15);
    }
    expect(PROPOSED_SOURCES.campDrops).toBe(CAMP_ITEM_DROPS);
    const chances = PROPOSED_SOURCES.campDrops.map((d) => d.chance + d.secondChance);
    for (let i = 1; i < chances.length; i++) expect(chances[i]!).toBeGreaterThan(chances[i - 1]!);
  });
});
