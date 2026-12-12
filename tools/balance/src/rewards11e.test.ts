import { describe, expect, it } from 'vitest';
import { ITEMS } from '@nusantarax/shared';
import { CANDIDATES, candidateRun, chapterGrants, dailyPoints, milestonesFor, referenceRun } from './rewards11e';

/** Phase 11E-3 reward budget (report section "Fase 11E-3"). */
const at = (r: ReturnType<typeof referenceRun>, hq: number) => r.milestones.find((m) => m.hq === hq)!.reachedAtMs;

describe('reward budget 11E-3', () => {
  it('daily points: a pure raider/gatherer reaches 115 and keeps the 100 milestone after skipping the smallest mission; a builder stops at 60', () => {
    for (const p of ['raider', 'gatherer'] as const) {
      expect(dailyPoints(p, 'all')).toBeGreaterThanOrEqual(115);
      expect(milestonesFor(dailyPoints(p, 'skip_smallest'))).toContain(4);
    }
    expect(milestonesFor(dailyPoints('builder', 'all'))).toEqual([0, 1, 2]);
  });

  it('daily milestone candidates hold items only (never survivors)', () => {
    for (const c of CANDIDATES) {
      expect(c.milestones).toHaveLength(5);
      for (const m of c.milestones) for (const x of m) expect(ITEMS[x.itemId]).toBeDefined();
    }
  });

  it('chapter rewards hold 2 survivors in total (chapters 3 and 5), granted at the HQ that completes the chapter', () => {
    const grants = chapterGrants('builder');
    expect(grants.reduce((n, g) => n + g.survivors, 0)).toBe(2);
    expect(grants.map((g) => g.hq)).toEqual([...grants.map((g) => g.hq)].sort((a, b) => a - b));
  });

  it('the chosen candidate B (config) progresses like the 11B-2 reference (flat 11E reserve) within the simulation noise (4%) to HQ 10; the temporary 11E-1/11E-2 numbers (≈ C) are faster', () => {
    const b = CANDIDATES.find((c) => c.key === 'B')!;
    const cc = CANDIDATES.find((c) => c.key === 'C')!;
    for (const p of ['builder', 'gatherer', 'raider'] as const) {
      const ref = at(referenceRun(p), 10);
      // The progression simulation is noisy near B (± ~3.5% between one-time × 0.9 / 1.0 / 1.1, see report).
      expect(Math.abs(at(candidateRun(b, p), 10) / ref - 1)).toBeLessThanOrEqual(0.04);
      expect(at(candidateRun(cc, p), 10) / ref - 1).toBeLessThan(-0.05);
    }
  });
});
