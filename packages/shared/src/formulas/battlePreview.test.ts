import { describe, expect, it } from 'vitest';
import { previewBattle, previewLabel, previewScenarios, scoutRange } from './battlePreview';
import type { UnitStack } from './units';

const inf = (count: number): UnitStack => ({ unitType: 'infantry', tier: 1, count });
const art = (count: number): UnitStack => ({ unitType: 'artillery', tier: 1, count });
const NO = { vehicleAttackMultiplier: 1 };

describe('battle preview (11C-UI)', () => {
  it('scout range: estimate ÷ 1.1 … estimate ÷ 0.9', () => {
    expect(scoutRange(110)).toEqual([100, 122]);
    expect(scoutRange(0)).toEqual([0, 0]);
  });

  it('five scenarios (low, mid, high, two mixes); exact data gives one', () => {
    const s = previewScenarios([inf(110), art(99)], false);
    expect(s.map((x) => x.map((y) => y.count))).toEqual([
      [100, 90],
      [110, 99],
      [122, 110],
      [100, 110],
      [122, 90],
    ]);
    expect(previewScenarios([inf(50)], true)).toEqual([[inf(50)]]);
  });

  it('labels: impossible, hard (some wins or heavy losses), medium, easy', () => {
    expect(previewLabel(0, 0)).toBe('impossible');
    expect(previewLabel(0.6, 0.1)).toBe('hard');
    expect(previewLabel(1, 0.6)).toBe('hard');
    expect(previewLabel(1, 0.3)).toBe('medium');
    expect(previewLabel(1, 0.1)).toBe('easy');
  });

  it('a crushing win is easy, a hopeless attack impossible; loss ranges follow the scenarios', () => {
    const big = previewBattle([inf(1000)], previewScenarios([inf(20)], false), NO, NO, 0.4);
    expect(big).toMatchObject({ winShare: 1, label: 'easy' });
    expect(big.dead[0]).toBeLessThanOrEqual(big.dead[1]);
    const hopeless = previewBattle([inf(10)], previewScenarios([inf(1000)], false), NO, NO, 0.4);
    expect(hopeless).toMatchObject({ winShare: 0, label: 'impossible' });
    // Losses split into dead and wounded with the given wounded share.
    expect(hopeless.wounded[1]).toBe(4);
    expect(hopeless.dead[1]).toBe(6);
    expect(hopeless.lossShare).toEqual([1, 1]);
    expect(big.lossShare[0]).toBeLessThanOrEqual(big.lossShare[1]);
    expect(big.lossShare[1]).toBeLessThan(0.2);
  });

  it('a close fight wins some scenarios only: hard', () => {
    // Find an attacker size between "always loses" and "always wins" against 100 ± 10%.
    const scenarios = previewScenarios([inf(100)], false);
    let mixed = null;
    for (let n = 60; n <= 160 && !mixed; n++) {
      const r = previewBattle([inf(n)], scenarios, NO, NO, 0.4);
      if (r.winShare > 0 && r.winShare < 1) mixed = r;
    }
    expect(mixed?.label).toBe('hard');
  });
});
