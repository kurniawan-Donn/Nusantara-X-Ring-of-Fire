import { describe, expect, it } from 'vitest';
import { campReward, RESOURCE_KEYS } from '@nusantarax/shared';
import { ACTIVITIES, FINAL_HQS, finalRun, ratioRows, reachedAt, REWARD_CANDIDATES, rewardOfCandidate, VALUE_RATIO_TARGET } from './final11f';

describe('Phase 11F: every v1.1 system together', () => {
  // v1.1.1: a quest follower builder is +1.2% while the Chapter 4 Hospital decision is open (quests11e.test.ts).
  it.each(ACTIVITIES)('%s: followers reach Markas 10 no later than the diligent player (+1%, builder on quests +1.5%)', (activity) => {
    const diligent = finalRun(activity, 'diligent');
    for (const picker of ['suggestions', 'quests'] as const) {
      const run = finalRun(activity, picker);
      for (const hq of FINAL_HQS) expect(reachedAt(run, hq), `${picker} HQ ${hq}`).toBeGreaterThan(0);
      expect(reachedAt(run, 10) / reachedAt(diligent, 10)).toBeLessThanOrEqual(activity === 'builder' && picker === 'quests' ? 1.015 : 1.01);
    }
  });

  it('camp reward: A is the config and only changed the mix; the war zone is inside the value target', () => {
    const [before, chosen] = REWARD_CANDIDATES;
    expect(ratioRows(rewardOfCandidate(chosen!))).toEqual(ratioRows());
    const units = (r: ReturnType<typeof campReward>) => RESOURCE_KEYS.reduce((s, k) => s + r[k], 0);
    for (const level of [1, 2, 3, 4, 5, 6, 7, 8]) expect(units(rewardOfCandidate(before!)(level, 'tambora'))).toBe(units(campReward(level, 'tambora')));
    const [, sumbawa, tambora] = ratioRows();
    for (const row of [sumbawa!, tambora!]) {
      expect(row.value, row.label).toBeGreaterThanOrEqual(VALUE_RATIO_TARGET[0]);
      expect(row.value, row.label).toBeLessThanOrEqual(VALUE_RATIO_TARGET[1]);
    }
  });
});
