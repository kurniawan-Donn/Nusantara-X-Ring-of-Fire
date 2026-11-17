import { describe, expect, it } from 'vitest';
import type { CityState } from '@nusantarax/shared';
import { manualPreview, queueRemainingGameMs, queueRow, showFreeFinish } from '../src/city/speedupView';

const NOW = Date.parse('2026-11-17T10:00:00.000Z');
const iso = (ms: number) => new Date(NOW + ms).toISOString();

/** Just the fields the helpers read. */
function city(timeScale: number, buildEndsInMs: number | null, extra: Partial<CityState> = {}): CityState {
  return {
    timeScale,
    queues: buildEndsInMs === null ? [] : [{ slot: 1, buildingId: 'b', plotId: 'hq', buildingKey: 'hq', toLevel: 5, startsAt: iso(-1000), endsAt: iso(buildEndsInMs), speedupMs: 0 }],
    trainingQueue: null,
    healingQueue: null,
    ...extra,
  } as unknown as CityState;
}

describe('speedup view helpers (Phase 11B-2)', () => {
  it('remaining time is real time × TIME_SCALE (game time, decision K3)', () => {
    expect(queueRemainingGameMs(city(10, 60_000), { kind: 'build', slot: 1 }, NOW)).toBe(600_000);
    expect(queueRemainingGameMs(city(10, 60_000), { kind: 'build', slot: 2 }, NOW)).toBe(0);
    expect(queueRow(city(1, null), { kind: 'train' })).toBeNull();
  });

  it('shows free finish at ≤ 5 game minutes (30 real s at TIME_SCALE 10), builds only', () => {
    expect(showFreeFinish(city(10, 30_000), { kind: 'build', slot: 1 }, NOW)).toBe(true);
    expect(showFreeFinish(city(10, 31_000), { kind: 'build', slot: 1 }, NOW)).toBe(false);
    expect(showFreeFinish(city(1, 300_000), { kind: 'build', slot: 1 }, NOW)).toBe(true);
    expect(showFreeFinish(city(1, 0), { kind: 'build', slot: 1 }, NOW)).toBe(false);
    const training = city(10, null, { trainingQueue: { unitType: 'infantry', tier: 1, count: 1, startsAt: iso(-1), endsAt: iso(1000), speedupMs: 0 } });
    expect(showFreeFinish(training, { kind: 'train' }, NOW)).toBe(false);
  });

  it('previews a manual choice with waste in game time and the warning rule', () => {
    // 10 game minutes left at TIME_SCALE 1; 1 h item wastes 50 min (> 25% and > 5 min).
    const p = manualPreview(city(1, 600_000), { kind: 'build', slot: 1 }, [{ itemId: 'speed_any_1h', count: 1 }], NOW)!;
    expect(p).toMatchObject({ finishes: true, remainingGameMsAfter: 0, wasteGameMs: 3_000_000, wasteful: true });
    const exact = manualPreview(city(1, 600_000), { kind: 'build', slot: 1 }, [{ itemId: 'speed_any_5m', count: 1 }], NOW)!;
    expect(exact).toMatchObject({ finishes: false, remainingGameMsAfter: 300_000, wasteGameMs: 0, wasteful: false });
  });
});
