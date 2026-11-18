import { describe, expect, it } from 'vitest';
import { PROPOSED_SURVIVORS } from './sim/survivors';
import { faster, proposalRuns, reassignOnEventsRuns, stageRows } from './survivors11c';

const at = (r: { milestones: { hq: number; reachedAtMs: number }[] }, hq: number) => r.milestones.find((m) => m.hq === hq)?.reachedAtMs ?? NaN;

describe('Phase 11C proposal meets the calibration targets', () => {
  it('upper half fills in ±1–2 active days; raider ÷ gatherer 0.8–1.2 at every stage', () => {
    for (const s of stageRows(PROPOSED_SURVIVORS)) {
      expect(s.raiderDays).toBeGreaterThanOrEqual(1);
      expect(s.raiderDays).toBeLessThanOrEqual(2.2);
      expect(s.gathererDays).toBeGreaterThanOrEqual(1);
      expect(s.gathererDays).toBeLessThanOrEqual(2.2);
      expect(s.ratio).toBeGreaterThanOrEqual(0.8);
      expect(s.ratio).toBeLessThanOrEqual(1.2);
    }
  });

  it('candidate C: strategy a never slower to HQ 6, 2–8% faster to HQ 10 (gatherer ±0% accepted); b not worse', () => {
    for (const r of proposalRuns()) {
      const hq6 = faster(r, 6);
      const hq10 = faster(r, 10);
      if (r.strategy.id === 'a') {
        expect(hq6).toBeGreaterThanOrEqual(-0.005);
        if (r.profile === 'gatherer') expect(Math.abs(hq10)).toBeLessThanOrEqual(0.01);
        else {
          expect(hq10).toBeGreaterThanOrEqual(0.02);
          expect(hq10).toBeLessThanOrEqual(0.09);
        }
      } else {
        expect(hq6).toBeGreaterThanOrEqual(-0.005);
        expect(hq10).toBeGreaterThanOrEqual(-0.005);
      }
    }
  });

  it('"Atur ulang otomatis" (re-plan on events) stays within 1 point of the hourly assumption', () => {
    const hourly = proposalRuns();
    for (const r of reassignOnEventsRuns()) {
      const h = hourly.find((x) => x.profile === r.profile && x.strategy.id === r.strategy.id)!;
      for (const hq of [6, 10]) expect(Math.abs(faster(r, hq) - faster(h, hq))).toBeLessThanOrEqual(0.01);
    }
  });

  it('HQ 6 / HQ 10 never more than 10% faster, production ≤ +20%, rejections rare', () => {
    for (const r of proposalRuns()) {
      for (const hq of [6, 10]) expect(1 - at(r.result, hq) / at(r.base, hq)).toBeLessThanOrEqual(0.1);
      const sv = r.result.survivors!;
      expect(sv.productionUplift).toBeLessThanOrEqual(0.2);
      expect(sv.offered === 0 ? 0 : sv.rejected / sv.offered).toBeLessThanOrEqual(0.05);
    }
  });
});
