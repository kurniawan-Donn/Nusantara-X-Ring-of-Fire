import { describe, expect, it } from 'vitest';
import { followerRows, HQS, reachedAt, TIE_TOLERANCE } from './recommend11cui';

describe('Saran upgrade (11C-UI): a player who follows the cards is at least as fast as the diligent player', () => {
  it('HQ 6 / 8 / 10, city only and city + gathering, with and without survivors (tie-order tolerance)', () => {
    for (const r of followerRows()) {
      for (const hq of HQS) {
        const share = reachedAt(r.follower, hq) / reachedAt(r.diligent, hq);
        expect(share, `${r.c.label} HQ ${hq}`).toBeLessThanOrEqual(1 + TIE_TOLERANCE);
      }
    }
  });
});
