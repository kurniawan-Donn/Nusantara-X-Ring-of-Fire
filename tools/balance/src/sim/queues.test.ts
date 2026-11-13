import { describe, expect, it } from 'vitest';
import { upgradeDurationMs } from '@nusantarax/shared';
import { simulateEconomy } from './economy';
import { curveDurations, curveMultiplier, simulateQueues, type QueueSimStep } from './queues';

const HOUR = 3_600_000;

/** Every pair of overlapping steps (both running at the same game time). */
function overlaps(steps: readonly QueueSimStep[]): [QueueSimStep, QueueSimStep][] {
  const out: [QueueSimStep, QueueSimStep][] = [];
  for (let i = 0; i < steps.length; i++)
    for (let j = i + 1; j < steps.length; j++) {
      const a = steps[i] as QueueSimStep;
      const b = steps[j] as QueueSimStep;
      if (a.startMs < b.doneMs - 1e-6 && b.startMs < a.doneMs - 1e-6) out.push([a, b]);
    }
  return out;
}

describe('queue simulation (Phase 11B-1b)', () => {
  it('one queue, no items, config durations = the section a simulation (both variants)', () => {
    for (const withGather of [false, true]) {
      const old = simulateEconomy({ bonuses: null, withGather });
      const a = simulateQueues({ queues: 1, withGather });
      for (const m of old.milestones) expect(a.milestones.find((x) => x.hq === m.hq)?.reachedAtMs, `HQ ${m.hq}`).toBeCloseTo(m.reachedAtMs, -3);
    }
  });

  it('two queues: never more than two builds at once, never the same instance, slot 2 only from HQ 4', () => {
    const dur = curveDurations({ keepUpTo: 3, atTen: 60 });
    const r = simulateQueues({ queues: 2, durationMs: dur, freeFinishMs: 0 });
    const pairs = overlaps(r.steps);
    expect(pairs.length).toBeGreaterThan(0);
    for (const [a, b] of pairs) expect(a.plotId).not.toBe(b.plotId);
    for (const s of r.steps) {
      const running = r.steps.filter((x) => x.startMs <= s.startMs + 1e-6 && x.doneMs > s.startMs + 1e-6);
      expect(running.length).toBeLessThanOrEqual(2);
    }
    const hq4 = r.milestones.find((m) => m.hq === 4)!.reachedAtMs;
    expect(r.steps.filter((s) => s.slot === 2).every((s) => s.startMs >= hq4 - 1e-6)).toBe(true);
  });

  it('the level cap is the current HQ: no instance passes the HQ level that is finished', () => {
    const dur = curveDurations({ keepUpTo: 3, atTen: 60 });
    const r = simulateQueues({ queues: 2, durationMs: dur });
    for (const s of r.steps) {
      if (s.key === 'hq') continue;
      const hqDone = Math.max(1, ...r.steps.filter((x) => x.key === 'hq' && x.doneMs <= s.startMs + 1e-6).map((x) => x.toLevel));
      expect(s.toLevel, `${s.plotId} → ${s.toLevel}`).toBeLessThanOrEqual(hqDone);
    }
  });

  it('free finish takes the threshold off every build; speedups never exceed the budget', () => {
    const dur = curveDurations({ keepUpTo: 3, atTen: 60 });
    const plain = simulateQueues({ queues: 1, durationMs: dur });
    const free = simulateQueues({ queues: 1, durationMs: dur, freeFinishMs: 5 * 60_000 });
    expect(free.totalMs).toBeLessThan(plain.totalMs);
    for (const s of free.steps) expect(s.doneMs - s.startMs).toBeCloseTo(Math.max(0, s.durationMs - 5 * 60_000), -1);
    const fast = simulateQueues({ queues: 2, durationMs: dur, freeFinishMs: 5 * 60_000, speedupPerDayMs: 4 * HOUR });
    const slow = simulateQueues({ queues: 2, durationMs: dur, freeFinishMs: 5 * 60_000 });
    expect(fast.totalMs).toBeLessThan(slow.totalMs);
    expect(fast.speedupUsedMs).toBeLessThanOrEqual((4 * HOUR * fast.totalMs) / (24 * HOUR) + 1);
    expect(fast.queueMs + fast.resourceMs).toBeCloseTo(fast.totalMs, -3);
  });

  it('duration curves keep the early levels and reach the given factor at level 10', () => {
    const c = { keepUpTo: 3, atTen: 60 };
    for (const l of [1, 2, 3]) expect(curveMultiplier(c, l)).toBe(1);
    expect(curveMultiplier(c, 10)).toBeCloseTo(60, 6);
    for (let l = 4; l <= 10; l++) expect(curveMultiplier(c, l)).toBeGreaterThan(curveMultiplier(c, l - 1));
    const dur = curveDurations({ ...c, extra: { ash_farm: 3 } });
    expect(dur('hq', 2)).toBe(upgradeDurationMs('hq', 2, null, 1));
    expect(dur('ash_farm', 10)).toBe(Math.round(upgradeDurationMs('ash_farm', 10, null, 1) * 60 * 3));
  });
});
