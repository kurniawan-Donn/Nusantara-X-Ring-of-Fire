import { describe, expect, it } from 'vitest';
import { staminaNow, staminaWaitMs } from '../src/city/stamina';

const HOUR = 3_600_000;
const view = (value: number, at = 0) => ({ value, at: new Date(at).toISOString(), max: 120, regenPerHour: 12 });

describe('stamina in the HUD (Phase 11B-1c)', () => {
  it('predicts the value and when it is full, in real time at the TIME_SCALE', () => {
    const s = staminaNow(view(60), HOUR / 10, 10);
    expect(s.value).toBeCloseTo(72, 9);
    expect(s.shown).toBe(72);
    // 48 more at 12 per game hour = 4 game hours = 24 real minutes at TIME_SCALE 10.
    expect(s.fullInMs).toBe((4 * HOUR) / 10);
    expect(s.fullAt).toBe(HOUR / 10 + (4 * HOUR) / 10);
  });

  it('is full (no countdown) at or above the maximum', () => {
    expect(staminaNow(view(130), HOUR, 1)).toMatchObject({ value: 130, shown: 130, fullInMs: 0, fullAt: null });
    expect(staminaNow(view(119), HOUR, 1)).toMatchObject({ value: 120, fullAt: null });
  });

  it('wait until a camp attack is affordable', () => {
    expect(staminaWaitMs(10, 6, 1)).toBe(0);
    expect(staminaWaitMs(0, 6, 1)).toBe(HOUR / 2);
  });
});
