import { describe, expect, it } from 'vitest';
import { MARKET } from '@nusantarax/shared';
import { CANDIDATES, meetsTargets, targetCheck, TARGETS } from './market11d';

describe('Phase 11D Market candidates', () => {
  const byId = (id: string) => CANDIDATES.find((c) => c.id === id)!;

  it.each(CANDIDATES)('with the one-resource rule the Market stays a small share of income: $label', (c) => {
    expect(targetCheck(c, 'single').shareMax).toBeLessThan(0.05);
  });

  it('the recommended candidate (Sedang, bottleneck rule) meets the numeric targets of the brief', () => {
    const t = targetCheck(byId('S'), 'bottleneck');
    expect(meetsTargets(t)).toMatchObject({ hq10: true, share: true, survivorRatio: true, benefit: true });
    // Phase 11F: the richer camp mix (decided 2026-12-23) moves the raider's wait from Food to
    // Obsidian in this older simulation, so the 50–65% band is kept for the other two profiles.
    for (const p of ['builder', 'gatherer'] as const) {
      expect(t.food[p], p).toBeGreaterThanOrEqual(TARGETS.foodMin);
      expect(t.food[p], p).toBeLessThanOrEqual(TARGETS.foodMax);
    }
    expect(t.food.raider).toBeLessThanOrEqual(TARGETS.foodMax);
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
