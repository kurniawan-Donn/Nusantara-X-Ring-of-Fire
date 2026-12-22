import { describe, expect, it } from 'vitest';
import { campReward, RESOURCE_KEYS } from '@nusantarax/shared';
import { ACTIVITIES, FINAL_HQS, finalRun, ratioRows, reachedAt, REWARD_CANDIDATES, rewardOfCandidate } from './final11f';

describe('Phase 11F: every v1.1 system together', () => {
  it.each(ACTIVITIES)('%s: followers reach Markas 10 no later than the diligent player (+1%)', (activity) => {
    const diligent = finalRun(activity, 'diligent');
    for (const picker of ['suggestions', 'quests'] as const) {
      const run = finalRun(activity, picker);
      for (const hq of FINAL_HQS) expect(reachedAt(run, hq), `${picker} HQ ${hq}`).toBeGreaterThan(0);
      expect(reachedAt(run, 10) / reachedAt(diligent, 10)).toBeLessThanOrEqual(1.01);
    }
  });

  it('camp reward candidates: "now" is the config; a new mix keeps the number of units', () => {
    const [now, mix] = REWARD_CANDIDATES;
    expect(ratioRows(rewardOfCandidate(now!))).toEqual(ratioRows());
    const units = (r: ReturnType<typeof campReward>) => RESOURCE_KEYS.reduce((s, k) => s + r[k], 0);
    for (const level of [5, 6, 7, 8]) {
      expect(Math.abs(units(rewardOfCandidate(mix!)(level, 'tambora')) / units(campReward(level, 'tambora')) - 1)).toBeLessThan(0.002);
    }
  });
});
