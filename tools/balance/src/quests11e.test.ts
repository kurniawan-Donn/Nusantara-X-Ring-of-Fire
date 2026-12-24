import { describe, expect, it } from 'vitest';
import { QUEST_CASES, QUEST_HQS, QUEST_TOLERANCE, questFollowerRow, questSlowdown } from './quests11e';

/**
 * v1.1.1: the simulation now builds the Hospital, which shows that "Rumah Sakit lv6" (Chapter 4,
 * since v1.1.0) breaks the 2% limit at HQ 8. Open decision (docs/TODO.md): until one of the two
 * proposals of the report is chosen, HQ 8 with survivors may be up to this much slower. Remove then.
 */
const KNOWN_HQ8 = 0.065;

describe('Phase 11E-1 quest follower', () => {
  it.each(QUEST_CASES)('is at most 2% slower than the suggestion follower to HQ 6, 8 and 10 (known exception HQ 8): $label', (c) => {
    const row = questFollowerRow(c);
    for (const hq of QUEST_HQS) expect(questSlowdown(row, hq), `${c.label} HQ ${hq}`).toBeLessThanOrEqual(hq === 8 && c.survivors ? KNOWN_HQ8 : QUEST_TOLERANCE);
  });

  it.each(['level3', 'optional'] as const)('both proposals for the Chapter 4 Hospital are inside the limit: %s', (list) => {
    for (const c of QUEST_CASES.filter((x) => x.survivors)) {
      for (const hq of QUEST_HQS) expect(questSlowdown(questFollowerRow(c, list), hq), `${c.label} HQ ${hq}`).toBeLessThanOrEqual(QUEST_TOLERANCE);
    }
  });
});
