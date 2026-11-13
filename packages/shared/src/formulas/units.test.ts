import { describe, expect, it } from 'vitest';
import { UNIT_TYPES, UNITS } from '../config/units';
import {
  advantageMultiplier,
  allocateWounded,
  armyPower,
  healingCost,
  healingDurationMs,
  hospitalCapacity,
  mergeStacks,
  trainingBatchLimit,
  trainingCost,
  trainingCostPerUnit,
  trainingDurationMs,
  trainingSecondsPerUnit,
  unitPower,
  unitStats,
} from './units';

describe('units config', () => {
  it('matches GDD §6 T1 stats', () => {
    expect(UNITS.infantry).toMatchObject({ attack: 10, defense: 10, hp: 30, speed: 1.0, carry: 10, trainSecondsPerUnit: 6 });
    expect(UNITS.vehicle).toMatchObject({ attack: 14, defense: 8, hp: 35, speed: 1.2, carry: 6, trainSecondsPerUnit: 8 });
    expect(UNITS.artillery).toMatchObject({ attack: 18, defense: 5, hp: 22, speed: 0.9, carry: 4, trainSecondsPerUnit: 8 });
    expect(UNITS.scout).toMatchObject({ attack: 0, defense: 1, hp: 5, speed: 2.0, carry: 0, trainSecondsPerUnit: 3, combat: false, maxTier: 1 });
  });
});

describe('unitStats', () => {
  it('scales attack/defense/hp/carry by tier but never speed', () => {
    expect(unitStats('infantry', 1)).toEqual({ attack: 10, defense: 10, hp: 30, speed: 1, carry: 10 });
    expect(unitStats('infantry', 2)).toEqual({ attack: 16, defense: 16, hp: 48, speed: 1, carry: 16 });
    expect(unitStats('infantry', 3)).toEqual({ attack: 25, defense: 25, hp: 75, speed: 1, carry: 25 });
    const vehicle = unitStats('vehicle', 2);
    expect(vehicle.attack).toBeCloseTo(22.4);
    expect(vehicle.speed).toBe(1.2);
  });

  it('rejects tiers a unit does not have', () => {
    expect(() => unitStats('scout', 2)).toThrow(RangeError);
  });
});

describe('training cost', () => {
  // Phase 10B-2: T2 ×1.55 (was 1.8), T3 ×2.6 (was 3), Rover T1 25/35/10 (was 20/30/10); rounded per resource.
  it('T1 = GDD cost; T2 ×1.55 + 5 Geothermal; T3 ×2.6 + 15 Geothermal (per unit)', () => {
    expect(trainingCostPerUnit('infantry', 1)).toEqual({ food: 30, obsidian: 20, sulfur: 0, geothermal: 0 });
    expect(trainingCostPerUnit('vehicle', 1)).toEqual({ food: 25, obsidian: 35, sulfur: 10, geothermal: 0 });
    expect(trainingCostPerUnit('infantry', 2)).toEqual({ food: 47, obsidian: 31, sulfur: 0, geothermal: 5 });
    expect(trainingCostPerUnit('infantry', 3)).toEqual({ food: 78, obsidian: 52, sulfur: 0, geothermal: 15 });
    expect(trainingCostPerUnit('artillery', 2)).toEqual({ food: 31, obsidian: 23, sulfur: 39, geothermal: 5 });
    expect(trainingCostPerUnit('vehicle', 2)).toEqual({ food: 39, obsidian: 54, sulfur: 16, geothermal: 5 });
  });

  it('multiplies by the batch size', () => {
    expect(trainingCost('infantry', 1, 50)).toEqual({ food: 1500, obsidian: 1000, sulfur: 0, geothermal: 0 });
    expect(trainingCost('scout', 1, 3)).toEqual({ food: 30, obsidian: 30, sulfur: 0, geothermal: 0 });
  });
});

describe('training time', () => {
  it('per unit: T1 ×1.0, T2 ×1.5, T3 ×2.2, all ×4 since 11B-1b', () => {
    expect(trainingSecondsPerUnit('infantry', 1)).toBe(24);
    expect(trainingSecondsPerUnit('infantry', 2)).toBe(36);
    expect(trainingSecondsPerUnit('infantry', 3)).toBeCloseTo(52.8);
    expect(trainingSecondsPerUnit('scout', 1)).toBe(12);
  });

  it('batch = per unit × count in whole seconds, then TIME_SCALE', () => {
    expect(trainingDurationMs('infantry', 1, 50, 1)).toBe(1_200_000);
    expect(trainingDurationMs('infantry', 1, 50, 10)).toBe(120_000);
    expect(trainingDurationMs('infantry', 3, 3, 1)).toBe(158_000); // 158.4 s
  });
});

describe('healing', () => {
  it('costs 50% of the training cost, rounded up per stack', () => {
    expect(healingCost([{ unitType: 'infantry', tier: 1, count: 3 }])).toEqual({ food: 45, obsidian: 30, sulfur: 0, geothermal: 0 });
    expect(healingCost([{ unitType: 'artillery', tier: 1, count: 1 }])).toEqual({ food: 10, obsidian: 8, sulfur: 13, geothermal: 0 });
    // T2 infantry now costs 47/31/0/5 (Phase 10B-2) → half, rounded up.
    expect(healingCost([{ unitType: 'infantry', tier: 2, count: 1 }])).toEqual({ food: 24, obsidian: 16, sulfur: 0, geothermal: 3 });
    expect(
      healingCost([
        { unitType: 'infantry', tier: 1, count: 3 },
        { unitType: 'artillery', tier: 1, count: 1 },
      ]),
    ).toEqual({ food: 55, obsidian: 38, sulfur: 13, geothermal: 0 });
  });

  it('takes 30% of the base tier training time ×3 (11B-1b), whole seconds, at least 1 s', () => {
    expect(healingDurationMs([{ unitType: 'infantry', tier: 1, count: 10 }], 1)).toBe(54_000);
    expect(healingDurationMs([{ unitType: 'infantry', tier: 2, count: 10 }], 1)).toBe(81_000);
    expect(healingDurationMs([{ unitType: 'scout', tier: 1, count: 1 }], 1)).toBe(3_000); // 2.7 s
    expect(healingDurationMs([{ unitType: 'infantry', tier: 1, count: 10 }], 10)).toBe(5_400);
  });
});

describe('advantageMultiplier', () => {
  it('Vehicle > Infantry > Artillery > Vehicle gives +25%', () => {
    expect(advantageMultiplier('vehicle', 'infantry')).toBe(1.25);
    expect(advantageMultiplier('infantry', 'artillery')).toBe(1.25);
    expect(advantageMultiplier('artillery', 'vehicle')).toBe(1.25);
  });

  it('is neutral otherwise', () => {
    for (const attacker of UNIT_TYPES) {
      for (const defender of UNIT_TYPES) {
        const advantaged =
          (attacker === 'vehicle' && defender === 'infantry') ||
          (attacker === 'infantry' && defender === 'artillery') ||
          (attacker === 'artillery' && defender === 'vehicle');
        expect(advantageMultiplier(attacker, defender)).toBe(advantaged ? 1.25 : 1);
      }
    }
  });
});

describe('power', () => {
  it('unit power = ATK + DEF + HP/3; scouts count 0', () => {
    expect(unitPower('infantry', 1)).toBe(30);
    expect(unitPower('vehicle', 1)).toBeCloseTo(33.667, 3);
    expect(unitPower('artillery', 1)).toBeCloseTo(30.333, 3);
    expect(unitPower('infantry', 2)).toBe(48);
    expect(unitPower('scout', 1)).toBe(0);
  });

  it('army power sums count × unit power', () => {
    expect(
      armyPower([
        { unitType: 'infantry', tier: 1, count: 10 },
        { unitType: 'vehicle', tier: 1, count: 3 },
        { unitType: 'scout', tier: 1, count: 50 },
      ]),
    ).toBeCloseTo(300 + 101, 6);
  });
});

describe('capacities', () => {
  it('batch = 50 × Barracks level, hospital = 200 × level (0 when not built)', () => {
    expect(trainingBatchLimit(0)).toBe(0);
    expect(trainingBatchLimit(4)).toBe(200);
    expect(hospitalCapacity(0)).toBe(0);
    expect(hospitalCapacity(2)).toBe(400);
  });
});

describe('allocateWounded', () => {
  const infantry = (count: number) => ({ unitType: 'infantry' as const, tier: 1 as const, count });
  const vehicle = (count: number) => ({ unitType: 'vehicle' as const, tier: 1 as const, count });
  const artillery = (count: number) => ({ unitType: 'artillery' as const, tier: 1 as const, count });

  it('admits everyone while beds last', () => {
    expect(allocateWounded([infantry(30), vehicle(10)], 100)).toEqual({ admitted: [infantry(30), vehicle(10)], died: [] });
  });

  it('shares scarce beds proportionally; the rest die', () => {
    expect(allocateWounded([infantry(30), vehicle(10)], 20)).toEqual({
      admitted: [infantry(15), vehicle(5)],
      died: [infantry(15), vehicle(5)],
    });
  });

  it('gives leftover beds by largest remainder, ties in input order', () => {
    const result = allocateWounded([infantry(5), vehicle(5), artillery(5)], 7);
    expect(result.admitted).toEqual([infantry(3), vehicle(2), artillery(2)]);
    expect(result.died).toEqual([infantry(2), vehicle(3), artillery(3)]);
  });

  it('kills everyone without beds', () => {
    expect(allocateWounded([infantry(4)], 0)).toEqual({ admitted: [], died: [infantry(4)] });
    expect(allocateWounded([infantry(4)], -3)).toEqual({ admitted: [], died: [infantry(4)] });
  });

  it('never loses or invents units', () => {
    const incoming = [infantry(17), vehicle(23), artillery(9)];
    for (const beds of [0, 1, 13, 48, 49, 60]) {
      const { admitted, died } = allocateWounded(incoming, beds);
      const total = (list: { count: number }[]) => list.reduce((s, x) => s + x.count, 0);
      expect(total(admitted) + total(died)).toBe(49);
      expect(total(admitted)).toBe(Math.min(beds, 49));
    }
  });
});

describe('mergeStacks', () => {
  it('sums same unit and tier', () => {
    expect(
      mergeStacks([
        { unitType: 'infantry', tier: 1, count: 2 },
        { unitType: 'infantry', tier: 2, count: 1 },
        { unitType: 'infantry', tier: 1, count: 3 },
      ]),
    ).toEqual([
      { unitType: 'infantry', tier: 1, count: 5 },
      { unitType: 'infantry', tier: 2, count: 1 },
    ]);
  });
});
