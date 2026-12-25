import { describe, expect, it } from 'vitest';
import { QUEST_CASES, QUEST_HQS, QUEST_TOLERANCE, questFollowerRow, questSlowdown } from './quests11e';

describe('Phase 11E-1 quest follower', () => {
  it.each(QUEST_CASES)('is at most 2% slower than the suggestion follower to HQ 6, 8 and 10: $label', (c) => {
    const row = questFollowerRow(c);
    for (const hq of QUEST_HQS) expect(questSlowdown(row, hq), `${c.label} HQ ${hq}`).toBeLessThanOrEqual(QUEST_TOLERANCE);
  });
});
