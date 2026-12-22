import { describe, expect, it } from 'vitest';
import { CASES, followerRow, HQS, reachedAt, toleranceFor } from './recommend11cui';

describe('Saran upgrade (11C-UI): a player who follows the cards is at least as fast as the diligent player', () => {
  it.each(CASES)('HQ 6 / 8 / 10 with the Ember Market (11D limits): $label', (c) => {
    const r = followerRow(c);
    for (const hq of HQS) {
      const share = reachedAt(r.follower, hq) / reachedAt(r.diligent, hq);
      expect(share, `${c.label} HQ ${hq}`).toBeLessThanOrEqual(1 + toleranceFor(hq));
    }
  });
});
