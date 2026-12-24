import { describe, expect, it } from 'vitest';
import { maxMarches, STAMINA } from '@nusantarax/shared';
import { finalRun, raidStageOf, reachedAt } from './final11f';
import { mixedPlan, mixedRun } from './mixed111';

describe('v1.1.1: mixed player', () => {
  it('shares marches and stamina between gathering and camps', () => {
    for (const hq of [3, 5, 7, 9]) {
      const plan = mixedPlan(hq);
      expect(plan.raidMarches + plan.gatherMarches).toBeCloseTo(maxMarches(hq));
      expect(plan.gatherMarches).toBeGreaterThan(0);
      expect(plan.attacksPerHour * raidStageOf(hq).best.stamina).toBeLessThanOrEqual(STAMINA.regenPerHour + 1e-9);
    }
    expect(mixedPlan(5, 3).attacksPerHour).toBeGreaterThan(mixedPlan(5).attacksPerHour);
    expect(mixedPlan(7, 3)).toEqual(mixedPlan(7));
  });

  it('is at least as fast as either pure profile, and faster with the starting stamina', () => {
    const mixed = reachedAt(mixedRun('regen'), 6);
    for (const a of ['gatherer', 'raider'] as const) expect(mixed).toBeLessThanOrEqual(reachedAt(finalRun(a, 'quests'), 6) * 1.01);
    expect(reachedAt(mixedRun('bar'), 6)).toBeLessThanOrEqual(mixed);
  });
});
