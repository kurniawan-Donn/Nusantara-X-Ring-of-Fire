import { describe, expect, it } from 'vitest';
import { FACTIONS } from '../config/factions';
import { carryCapacity, checkMarch, gatherDurationMs, gatheredAfter, gatherRatePerHour, scoutEstimate, type MarchCheckInput } from './march';

describe('carryCapacity', () => {
  it('sums count × tier carry, with the Krakatau bonus', () => {
    expect(carryCapacity([{ unitType: 'infantry', tier: 1, count: 10 }], null)).toBe(100);
    expect(carryCapacity([{ unitType: 'infantry', tier: 2, count: 10 }], null)).toBe(160);
    expect(carryCapacity([{ unitType: 'vehicle', tier: 1, count: 3 }, { unitType: 'artillery', tier: 1, count: 5 }], null)).toBe(38);
    expect(carryCapacity([{ unitType: 'infantry', tier: 1, count: 7 }], FACTIONS.krakatau_league.bonuses)).toBe(77);
    expect(carryCapacity([{ unitType: 'scout', tier: 1, count: 50 }], null)).toBe(0);
  });
});

describe('gathering', () => {
  // Phase 10B-2: base rate 2,500/h (was 6,000).
  it('rate = 2,500/h × 1.15^(level − 1)', () => {
    expect(gatherRatePerHour(1)).toBe(2500);
    expect(gatherRatePerHour(2)).toBeCloseTo(2875);
    expect(gatherRatePerHour(5)).toBeCloseTo(2500 * 1.15 ** 4);
  });

  it('duration for an amount, through TIME_SCALE', () => {
    expect(gatherDurationMs(2500, 1, 1)).toBe(3_600_000);
    expect(gatherDurationMs(2500, 1, 10)).toBe(360_000);
    expect(gatherDurationMs(0, 1, 1)).toBe(0);
  });

  it('gathered so far grows with game time and stops at the cap', () => {
    expect(gatheredAfter(1_800_000, 1, 1, 10_000)).toBe(1250);
    expect(gatheredAfter(180_000, 1, 10, 10_000)).toBe(1250);
    expect(gatheredAfter(10 * 3_600_000, 1, 1, 1234)).toBe(1234);
    expect(gatheredAfter(-5, 1, 1, 100)).toBe(0);
  });
});

describe('scoutEstimate', () => {
  it('stays within ±10%', () => {
    expect(scoutEstimate(1000, () => 0)).toBe(900);
    expect(scoutEstimate(1000, () => 0.999999)).toBe(1100);
    expect(scoutEstimate(1000, () => 0.5)).toBe(1000);
  });
});

describe('checkMarch', () => {
  const base = (overrides: Partial<MarchCheckInput> = {}): MarchCheckInput => ({
    kind: 'gather',
    available: [
      { unitType: 'infantry', tier: 1, count: 20 },
      { unitType: 'scout', tier: 1, count: 5 },
    ],
    troops: [{ unitType: 'infantry', tier: 1, count: 10 }],
    activeMarches: 0,
    targetValid: true,
    targetVisible: true,
    node: { occupied: false },
    hasPath: true,
    bonuses: null,
    ...overrides,
  });

  it('accepts a valid gather march and reports its carry', () => {
    expect(checkMarch(base())).toEqual({ ok: true, troops: [{ unitType: 'infantry', tier: 1, count: 10 }], carry: 100, staminaCost: 0 });
  });

  it('explains every refusal', () => {
    expect(checkMarch(base({ targetValid: false }))).toEqual({ ok: false, reason: 'invalid_target' });
    expect(checkMarch(base({ troops: [] }))).toEqual({ ok: false, reason: 'no_troops' });
    expect(checkMarch(base({ troops: [{ unitType: 'infantry', tier: 1, count: 0 }] }))).toEqual({ ok: false, reason: 'no_troops' });
    expect(checkMarch(base({ troops: [{ unitType: 'infantry', tier: 1, count: 21 }] }))).toEqual({ ok: false, reason: 'exceeds_available' });
    expect(
      checkMarch(base({ troops: [{ unitType: 'infantry', tier: 1, count: 15 }, { unitType: 'infantry', tier: 1, count: 15 }] })),
    ).toEqual({ ok: false, reason: 'exceeds_available' });
    expect(checkMarch(base({ kind: 'scout' }))).toEqual({ ok: false, reason: 'scouts_only' });
    expect(checkMarch(base({ troops: [{ unitType: 'scout', tier: 1, count: 2 }] }))).toEqual({ ok: false, reason: 'no_capacity' });
    expect(checkMarch(base({ activeMarches: 2 }))).toEqual({ ok: false, reason: 'max_marches' });
    expect(checkMarch(base({ targetVisible: false }))).toEqual({ ok: false, reason: 'not_visible' });
    expect(checkMarch(base({ node: null }))).toEqual({ ok: false, reason: 'invalid_target' });
    expect(checkMarch(base({ node: { occupied: true } }))).toEqual({ ok: false, reason: 'occupied' });
    expect(checkMarch(base({ hasPath: false }))).toEqual({ ok: false, reason: 'no_path' });
  });

  it('lets scouts go anywhere valid, even into fog, and counts them towards the march limit', () => {
    const scout = base({ kind: 'scout', troops: [{ unitType: 'scout', tier: 1, count: 1 }], node: null, targetVisible: false });
    expect(checkMarch(scout)).toMatchObject({ ok: true, carry: 0 });
    expect(checkMarch({ ...scout, activeMarches: 2 })).toEqual({ ok: false, reason: 'max_marches' });
  });
});
