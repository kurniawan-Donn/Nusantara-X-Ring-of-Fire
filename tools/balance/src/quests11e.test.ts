import { describe, expect, it } from 'vitest';
import { QUEST_HQS, QUEST_TOLERANCE, questFollowerRows, questSlowdown } from './quests11e';

describe('Phase 11E-1 quest follower', () => {
  it('is at most 2% slower than the suggestion follower to HQ 6, 8 and 10 (with and without gathering and survivors)', () => {
    for (const row of questFollowerRows()) {
      for (const hq of QUEST_HQS) expect(questSlowdown(row, hq), `${row.label} HQ ${hq}`).toBeLessThanOrEqual(QUEST_TOLERANCE);
    }
  });
});
