import { describe, expect, it } from 'vitest';
import { CANDIDATES, meetsTargets, targetCheck } from './market11d';

describe('Phase 11D Market candidates', () => {
  const byId = (id: string) => CANDIDATES.find((c) => c.id === id)!;

  it('with the one-resource rule the Market stays a small share of income for every candidate', () => {
    for (const c of CANDIDATES) expect(targetCheck(c, 'single').shareMax).toBeLessThan(0.05);
  });

  it('the recommended candidate (Sedang, bottleneck rule) meets the numeric targets of the brief', () => {
    const m = meetsTargets(targetCheck(byId('S'), 'bottleneck'));
    expect(m).toMatchObject({ hq10: true, food: true, share: true, survivorRatio: true, benefit: true });
  });

  it('Longgar with the bottleneck rule goes past the HQ 10 and Market share limits', () => {
    const m = meetsTargets(targetCheck(byId('L'), 'bottleneck'));
    expect(m.hq10 && m.share).toBe(false);
  });
});
