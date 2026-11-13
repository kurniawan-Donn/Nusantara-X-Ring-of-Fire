import { describe, expect, it } from 'vitest';
import { STAMINA } from '../config/stamina';
import { checkMarch, type MarchCheckInput } from './march';
import { campAttackStaminaCost, staminaAt, staminaFullInMs, staminaReadyInMs } from './stamina';

const HOUR = 3_600_000;

describe('stamina (Phase 11B-1c)', () => {
  it('refills regenPerHour per game hour, stops at max, follows TIME_SCALE', () => {
    expect(staminaAt(10, 0, HOUR, 1)).toBeCloseTo(10 + STAMINA.regenPerHour, 9);
    expect(staminaAt(10, 0, HOUR / 10, 10)).toBeCloseTo(10 + STAMINA.regenPerHour, 9);
    expect(staminaAt(STAMINA.max - 1, 0, 10 * HOUR, 1)).toBe(STAMINA.max);
    expect(staminaAt(10, 1000, 0, 1)).toBe(10); // clock skew never takes stamina
  });

  it('keeps a value above max as it is (potions, refunds)', () => {
    expect(staminaAt(STAMINA.max + 30, 0, 5 * HOUR, 1)).toBe(STAMINA.max + 30);
  });

  it('time until full / until a cost is affordable, in real ms', () => {
    expect(staminaFullInMs(STAMINA.max, 1)).toBe(0);
    expect(staminaFullInMs(STAMINA.max - STAMINA.regenPerHour, 1)).toBe(HOUR);
    expect(staminaFullInMs(STAMINA.max - STAMINA.regenPerHour, 60)).toBe(HOUR / 60);
    expect(staminaReadyInMs(5, 5, 1)).toBe(0);
    expect(staminaReadyInMs(0, STAMINA.regenPerHour / 2, 1)).toBe(HOUR / 2);
  });

  it('cost per camp level from config, clamped, never decreasing', () => {
    expect(campAttackStaminaCost(1)).toBe(STAMINA.campAttackCost[0]);
    expect(campAttackStaminaCost(99)).toBe(STAMINA.campAttackCost[STAMINA.campAttackCost.length - 1]);
    STAMINA.campAttackCost.forEach((c, i) => i > 0 && expect(c).toBeGreaterThanOrEqual(STAMINA.campAttackCost[i - 1] as number));
  });

  it('checkMarch: only camp attacks cost stamina', () => {
    const base: MarchCheckInput = {
      kind: 'attack',
      available: [{ unitType: 'infantry', tier: 1, count: 100 }],
      troops: [{ unitType: 'infantry', tier: 1, count: 10 }],
      activeMarches: 0,
      targetValid: true,
      targetVisible: true,
      node: null,
      hasPath: true,
      bonuses: null,
      attackTarget: { kind: 'camp', level: 3 },
      attackerZone: 'sumbawa_west',
      hasAlliance: true,
    };
    const cost = campAttackStaminaCost(3);
    expect(checkMarch({ ...base, stamina: cost - 0.5 })).toEqual({ ok: false, reason: 'insufficient_stamina', staminaCost: cost });
    expect(checkMarch({ ...base, stamina: cost })).toMatchObject({ ok: true, staminaCost: cost });
    const city = { kind: 'city', mine: false, shielded: false, zone: 'sumbawa_west', ally: false } as const;
    expect(checkMarch({ ...base, attackTarget: city, stamina: 0 })).toMatchObject({ ok: true, staminaCost: 0 });
    const fortress = { kind: 'fortress', ownedByMyAlliance: false, ownedByAlliance: false, garrisonUnits: 0 } as const;
    expect(checkMarch({ ...base, attackTarget: fortress, stamina: 0 })).toMatchObject({ ok: true, staminaCost: 0 });
  });
});
