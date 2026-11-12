import { describe, expect, it } from 'vitest';
import { FORTRESS, TERRITORY_BONUSES } from '../config/fortress';
import { UNIT_TYPES } from '../config/units';
import { marchSpeedProfile } from '../map/path';
import { cityEconomy } from './buildings';
import { resolveBattle } from './combat';
import { fortressCaptured, garrisonFits, gatherBonusIn, splitLossesByOwner, subtractStacks, unitCount, zoneBonuses } from './fortress';
import { checkMarch, gatherDurationMs, gatheredAfter, gatherRatePerHour, type MarchCheckInput } from './march';
import type { UnitStack } from './units';

const inf = (count: number, tier: 1 | 2 | 3 = 1): UnitStack => ({ unitType: 'infantry', tier, count });
const veh = (count: number): UnitStack => ({ unitType: 'vehicle', tier: 1, count });

describe('zone bonuses (GDD §11)', () => {
  it('Sumbawa Barat: gather +15% there; Sumbawa Timur: production +5%; Tambora: gather +15% there and march speed +10%', () => {
    expect(TERRITORY_BONUSES).toEqual({
      sumbawa_west: { gatherInZone: 1.15 },
      sumbawa_east: { production: 1.05 },
      tambora: { gatherInZone: 1.15, marchSpeed: 1.1 },
    });
    expect(zoneBonuses([])).toEqual({ gather: {}, production: 1, marchSpeed: 1 });
    const all = zoneBonuses(['sumbawa_west', 'sumbawa_east', 'tambora', 'lombok_west']);
    expect(all).toEqual({ gather: { sumbawa_west: 1.15, tambora: 1.15 }, production: 1.05, marchSpeed: 1.1 });
    expect(gatherBonusIn(all, 'sumbawa_west')).toBe(1.15);
    expect(gatherBonusIn(all, 'sumbawa_east')).toBe(1);
    expect(zoneBonuses(['tambora', 'tambora'])).toEqual(zoneBonuses(['tambora']));
  });

  it('gather multiplier speeds up gathering (rate, duration, progress)', () => {
    // Phase 10B-2: base rate 2,500/h (was 6,000) → ×1.15 = 2,875/h.
    expect(gatherRatePerHour(1, 1.15)).toBeCloseTo(2875);
    expect(gatherDurationMs(2875, 1, 1, 1.15)).toBe(3_600_000);
    expect(gatheredAfter(3_600_000, 1, 1, 10_000, 1.15)).toBe(Math.floor(gatherRatePerHour(1, 1.15)));
    expect(gatheredAfter(3_600_000, 1, 1, 10_000, 1.15)).toBeGreaterThan(2873);
    expect(gatheredAfter(3_600_000, 1, 1, 10_000)).toBe(2500);
  });

  it('production multiplier applies to every resource', () => {
    const levels = [
      { key: 'hq' as const, level: 2 },
      { key: 'ash_farm' as const, level: 2 },
      { key: 'obsidian_mine' as const, level: 2 },
      { key: 'sulfur_refinery' as const, level: 1 },
      { key: 'warehouse' as const, level: 1 },
    ];
    const plain = cityEconomy(levels, null);
    const boosted = cityEconomy(levels, null, 1.05);
    expect(boosted.productionPerHour.food).toBeCloseTo(plain.productionPerHour.food * 1.05);
    expect(boosted.productionPerHour.obsidian).toBeCloseTo(plain.productionPerHour.obsidian * 1.05);
    expect(boosted.capacity).toBe(plain.capacity);
  });

  it('march speed multiplier scales every terrain', () => {
    const plain = marchSpeedProfile([inf(10)], null);
    const fast = marchSpeedProfile([inf(10)], null, 1.1);
    expect(fast('ash_plain')).toBeCloseTo(plain('ash_plain') * 1.1);
    expect(fast('dead_forest')).toBeCloseTo(plain('dead_forest') * 1.1);
  });
});

describe('fortress battles', () => {
  it('captured only when every defender is gone and the attacker has troops left', () => {
    const wipe = resolveBattle([inf(500)], [inf(10)]);
    expect(fortressCaptured(wipe)).toBe(true);
    // Win on power after 6 rounds with defenders left: no capture.
    const onPower = resolveBattle([inf(2, 2)], [inf(2, 1)]);
    expect(onPower.winner).toBe('attacker');
    expect(fortressCaptured(onPower)).toBe(false);
    // Empty fortress: captured by anyone arriving with combat troops.
    expect(fortressCaptured(resolveBattle([inf(1)], []))).toBe(true);
    // Both sides wiped: not captured.
    expect(fortressCaptured({ attacker: { start: [], losses: [], remaining: [] }, defender: { start: [], losses: [], remaining: [] } })).toBe(false);
  });

  it('NPC garrisons: Sumbawa Barat weakest, Tambora strongest; capacity from config', () => {
    const power = (zone: keyof typeof FORTRESS.npcGarrison) => FORTRESS.npcGarrison[zone].reduce((s, g) => s + g.count * g.tier, 0);
    expect(power('sumbawa_west')).toBeLessThan(power('sumbawa_east'));
    expect(power('sumbawa_east')).toBeLessThan(power('tambora'));
    expect(FORTRESS.npcRecoverMs).toBe(30 * 60_000);
    expect(FORTRESS.npcReturnMs).toBe(30 * 60_000);
    expect(garrisonFits(FORTRESS.garrisonCapacity - 10, 10)).toBe(true);
    expect(garrisonFits(FORTRESS.garrisonCapacity - 10, 11)).toBe(false);
  });

  it('splits merged losses per owner, proportionally per type + tier, never more than each had', () => {
    const split = splitLossesByOwner(
      [
        { key: 'a', troops: [inf(100), veh(10)] },
        { key: 'b', troops: [inf(50)] },
        { key: 'c', troops: [inf(50), veh(30)] },
      ],
      [inf(101), veh(40)],
    );
    // Infantry 101 of 200: a 50.5 → 50, b 25.25 → 25, c 25.25 → 25, leftover 1 → largest remainder (a 0.5).
    expect(split).toEqual([
      { key: 'a', losses: [inf(51), veh(10)] },
      { key: 'b', losses: [inf(25)] },
      { key: 'c', losses: [inf(25), veh(30)] },
    ]);
    for (const type of UNIT_TYPES) {
      const total = split.flatMap((s) => s.losses).filter((l) => l.unitType === type).reduce((n, l) => n + l.count, 0);
      expect(total).toBe(type === 'infantry' ? 101 : type === 'vehicle' ? 40 : 0);
    }
    expect(splitLossesByOwner([{ key: 1, troops: [inf(5)] }], [inf(9)])).toEqual([{ key: 1, losses: [inf(5)] }]);
    expect(subtractStacks([inf(100), veh(10)], [inf(51), veh(10)])).toEqual([inf(49)]);
    expect(unitCount([inf(3), veh(4)])).toBe(7);
  });
});

describe('checkMarch — fortress attack and garrison', () => {
  const base = (o: Partial<MarchCheckInput> = {}): MarchCheckInput => ({
    kind: 'attack',
    available: [inf(500), { unitType: 'scout', tier: 1, count: 2 }],
    troops: [inf(100)],
    activeMarches: 0,
    targetValid: true,
    targetVisible: true,
    node: null,
    hasPath: true,
    bonuses: null,
    attackerZone: 'sumbawa_west',
    hasAlliance: true,
    attackTarget: { kind: 'fortress', ownedByMyAlliance: false, ownedByAlliance: false, garrisonUnits: 0 },
    ...o,
  });

  it('attack: only from a war zone, only with an alliance, never my own alliance fortress', () => {
    expect(checkMarch(base())).toMatchObject({ ok: true });
    expect(checkMarch(base({ attackerZone: 'lombok_east' }))).toEqual({ ok: false, reason: 'not_in_war_zone' });
    expect(checkMarch(base({ hasAlliance: false }))).toEqual({ ok: false, reason: 'no_alliance' });
    expect(checkMarch(base({ attackTarget: { kind: 'fortress', ownedByMyAlliance: true, ownedByAlliance: true, garrisonUnits: 5 } }))).toEqual({
      ok: false,
      reason: 'same_alliance',
    });
  });

  it('garrison: only my alliance fortress, within capacity, no scouts', () => {
    const mine = { kind: 'fortress' as const, ownedByMyAlliance: true, ownedByAlliance: true, garrisonUnits: 0 };
    expect(checkMarch(base({ kind: 'garrison', attackTarget: mine }))).toMatchObject({ ok: true });
    expect(checkMarch(base({ kind: 'garrison' }))).toEqual({ ok: false, reason: 'not_own_fortress' });
    expect(checkMarch(base({ kind: 'garrison', attackTarget: { ...mine, garrisonUnits: FORTRESS.garrisonCapacity - 99 } }))).toEqual({
      ok: false,
      reason: 'garrison_full',
    });
    expect(checkMarch(base({ kind: 'garrison', attackTarget: mine, troops: [inf(5), { unitType: 'scout', tier: 1, count: 1 }] }))).toEqual({
      ok: false,
      reason: 'scouts_not_allowed',
    });
  });
});
