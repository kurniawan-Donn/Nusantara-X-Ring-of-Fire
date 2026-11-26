import { describe, expect, it } from 'vitest';
import { MARKET } from '@nusantarax/shared';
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

  it('the config is candidate Sedang (balance 11D)', () => {
    const s = byId('S');
    expect(MARKET.unlockHqLevel).toBe(s.unlockHqLevel);
    expect(MARKET.values).toEqual(s.params.values);
    expect(MARKET.feeByLevel).toEqual(s.params.feeByLevel);
    expect(MARKET.dailyQuotaByLevel).toEqual(s.params.dailyQuotaByLevel);
  });

  it('Longgar with the bottleneck rule goes past the HQ 10 and Market share limits', () => {
    const m = meetsTargets(targetCheck(byId('L'), 'bottleneck'));
    expect(m.hq10 && m.share).toBe(false);
  });
});
