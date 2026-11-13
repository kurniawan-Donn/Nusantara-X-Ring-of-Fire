import { describe, expect, it } from 'vitest';
import { CAMPS } from '../config/camps';
import { COMBAT } from '../config/combat';
import { protectedAmount } from './buildings';
import {
  campGarrison,
  campLevelZones,
  campReward,
  combatStacks,
  computeLoot,
  isPvpSafeZone,
  isShielded,
  lootableResources,
  resolveBattle,
  splitCasualties,
} from './combat';
import { checkMarch, type MarchCheckInput } from './march';
import type { UnitStack } from './units';

const inf = (count: number, tier: 1 | 2 | 3 = 1): UnitStack => ({ unitType: 'infantry', tier, count });
const veh = (count: number, tier: 1 | 2 | 3 = 1): UnitStack => ({ unitType: 'vehicle', tier, count });
const art = (count: number, tier: 1 | 2 | 3 = 1): UnitStack => ({ unitType: 'artillery', tier, count });
const sct = (count: number): UnitStack => ({ unitType: 'scout', tier: 1, count });

describe('resolveBattle — one round by hand (GDD §7)', () => {
  it('applies ATK × advantage × share × 100/(100+DEF), floor by HP, simultaneously', () => {
    // 100 vehicles (ATK 14) vs 100 infantry (DEF 10, HP 30): vehicles beat infantry (+25%).
    // To infantry: 100 × 14 × 1.25 × 1 × 100/110 = 1590.9 → floor(1590.9 / 30) = 53.
    // To vehicles: 100 × 10 × 1 × 1 × 100/108 = 925.9 → floor(925.9 / 35) = 26.
    const r = resolveBattle([veh(100)], [inf(100)]);
    expect(r.rounds[0]).toEqual({ attackerLosses: [veh(26)], defenderLosses: [inf(53)] });
  });

  it('spreads damage over defender groups by their share of units', () => {
    // 100 infantry (ATK 10) vs 50 infantry + 50 artillery. Infantry beats artillery.
    // To def infantry: 100 × 10 × 1 × 0.5 × 100/110 = 454.5 → /30 = 15.
    // To def artillery: 100 × 10 × 1.25 × 0.5 × 100/105 = 595.2 → /22 = 27.
    const r = resolveBattle([inf(100)], [inf(50), art(50)]);
    expect(r.rounds[0]?.defenderLosses).toEqual([inf(15), art(27)]);
  });

  it('advantage triangle: vehicle > infantry > artillery > vehicle', () => {
    const lossesTo = (attacker: UnitStack, defender: UnitStack) => resolveBattle([attacker], [defender]).rounds[0]?.defenderLosses[0]?.count ?? 0;
    // Same attacker vs. two defenders whose only difference is the advantage → more casualties where it applies.
    expect(lossesTo(art(100), veh(100))).toBe(Math.floor((100 * 18 * 1.25 * (100 / 108)) / 35));
    expect(lossesTo(inf(100), art(100))).toBe(Math.floor((100 * 10 * 1.25 * (100 / 105)) / 22));
    expect(lossesTo(veh(100), art(100))).toBe(Math.floor((100 * 14 * (100 / 105)) / 22));
  });

  it('DEF reduces damage (tier scales DEF and HP)', () => {
    const t1 = resolveBattle([inf(100)], [inf(100, 1)]).rounds[0]?.defenderLosses[0]?.count ?? 0;
    const t2 = resolveBattle([inf(100)], [inf(100, 2)]).rounds[0]?.defenderLosses[0]?.count ?? 0;
    expect(t1).toBe(Math.floor((1000 * (100 / 110)) / 30));
    expect(t2).toBe(Math.floor((1000 * (100 / 116)) / 48));
    expect(t2).toBeLessThan(t1);
  });

  it('Obsidian Order vehicle attack bonus', () => {
    const plain = resolveBattle([veh(100)], [inf(100)]).rounds[0]?.defenderLosses[0]?.count;
    const boosted = resolveBattle([veh(100)], [inf(100)], { vehicleAttackMultiplier: 1.05 }).rounds[0]?.defenderLosses[0]?.count;
    expect(plain).toBe(53);
    expect(boosted).toBe(Math.floor((100 * 14 * 1.05 * 1.25 * (100 / 110)) / 30));
  });
});

describe('resolveBattle — outcome', () => {
  it('ends early when a side is wiped out', () => {
    const r = resolveBattle([inf(500)], [inf(10)]);
    expect(r.winner).toBe('attacker');
    expect(r.rounds.length).toBe(1);
    expect(r.defender.remaining).toEqual([]);
    expect(r.defender.losses).toEqual([inf(10)]);
  });

  it('stops after 6 rounds and picks the side with more remaining power', () => {
    // Equal tiny armies deal 0 casualties each round (floor) → 6 rounds, equal power → defender.
    const stalemate = resolveBattle([inf(2)], [inf(2)]);
    expect(stalemate.rounds.length).toBe(COMBAT.maxRounds);
    expect(stalemate.winner).toBe('defender');
    // Neither side can kill a unit per round, but the T2 attacker has more power (96 vs 60).
    const r = resolveBattle([inf(2, 2)], [inf(2, 1)]);
    expect(r.rounds.length).toBe(6);
    expect(r.attacker.remaining.length).toBeGreaterThan(0);
    expect(r.defender.remaining.length).toBeGreaterThan(0);
    expect(r.winner).toBe('attacker');
  });

  it('losses + remaining = start, and per-round losses sum to total losses', () => {
    const r = resolveBattle([inf(120), veh(40), art(60)], [inf(90), veh(70), art(30, 2)]);
    for (const army of [r.attacker, r.defender]) {
      for (const s of army.start) {
        const lost = army.losses.find((l) => l.unitType === s.unitType && l.tier === s.tier)?.count ?? 0;
        const left = army.remaining.find((l) => l.unitType === s.unitType && l.tier === s.tier)?.count ?? 0;
        expect(lost + left).toBe(s.count);
      }
    }
    const sumRounds = (side: 'attackerLosses' | 'defenderLosses') => r.rounds.flatMap((x) => x[side]).reduce((a, s) => a + s.count, 0);
    expect(sumRounds('attackerLosses')).toBe(r.attacker.losses.reduce((a, s) => a + s.count, 0));
    expect(sumRounds('defenderLosses')).toBe(r.defender.losses.reduce((a, s) => a + s.count, 0));
  });

  it('is deterministic', () => {
    const a = [inf(77), veh(33)];
    const d = [art(55), inf(21, 2)];
    expect(resolveBattle(a, d)).toEqual(resolveBattle(a, d));
  });
});

describe('resolveBattle — edge cases', () => {
  it('empty defender: attacker wins with no rounds', () => {
    const r = resolveBattle([inf(10)], []);
    expect(r).toMatchObject({ winner: 'attacker', rounds: [] });
    expect(r.attacker.losses).toEqual([]);
  });

  it('empty attacker: defender wins', () => {
    expect(resolveBattle([], [inf(10)])).toMatchObject({ winner: 'defender', rounds: [] });
    expect(resolveBattle([], [])).toMatchObject({ winner: 'defender', rounds: [] });
  });

  it('scouts never fight: a defender with only scouts counts as empty', () => {
    const r = resolveBattle([inf(10)], [sct(50)]);
    expect(r).toMatchObject({ winner: 'attacker', rounds: [] });
    expect(r.defender.start).toEqual([]);
  });

  it('scouts on either side are ignored in damage sharing', () => {
    const withScouts = resolveBattle([inf(100), sct(30)], [inf(100), sct(400)]);
    const without = resolveBattle([inf(100)], [inf(100)]);
    expect(withScouts.rounds).toEqual(without.rounds);
    expect(combatStacks([sct(3), inf(0), inf(2), inf(3)])).toEqual([inf(5)]);
  });
});

describe('splitCasualties', () => {
  it('uses the wounded share per situation, rounding per group', () => {
    const losses = [inf(10), veh(3), art(1)];
    expect(splitCasualties(losses, COMBAT.woundedShare.defender)).toEqual({
      wounded: [inf(6), veh(2), art(1)],
      dead: [inf(4), veh(1)],
    });
    expect(splitCasualties(losses, COMBAT.woundedShare.attackerPvp)).toEqual({
      wounded: [inf(4), veh(1)],
      dead: [inf(6), veh(2), art(1)],
    });
    expect(splitCasualties(losses, COMBAT.woundedShare.attackerPve)).toEqual({
      wounded: [inf(7), veh(2), art(1)],
      dead: [inf(3), veh(1)],
    });
    expect(splitCasualties([], 0.6)).toEqual({ wounded: [], dead: [] });
  });

  it('config holds 60% / 40% / 70%', () => {
    expect(COMBAT.woundedShare).toEqual({ defender: 0.6, attackerPvp: 0.4, attackerPve: 0.7 });
  });
});

describe('loot', () => {
  const res = (food: number, obsidian: number, sulfur: number, geothermal: number) => ({ food, obsidian, sulfur, geothermal });

  it('only resources above the protected amount can be taken', () => {
    const safe = protectedAmount(1);
    expect(lootableResources(res(safe + 100.9, safe - 5, safe, safe + 1), 1)).toEqual(res(100, 0, 0, 1));
  });

  it('takes everything when it fits', () => {
    expect(computeLoot(res(100, 50, 0, 0), 1000)).toEqual(res(100, 50, 0, 0));
  });

  it('proportional per resource up to the capacity (largest remainder)', () => {
    expect(computeLoot(res(3000, 1000, 0, 0), 400)).toEqual(res(300, 100, 0, 0));
    const loot = computeLoot(res(1000, 1000, 1000, 0), 100);
    expect(loot).toEqual(res(34, 33, 33, 0));
    expect(computeLoot(res(5, 5, 5, 5), 0)).toEqual(res(0, 0, 0, 0));
  });
});

describe('camps, shields, safe zones', () => {
  it('garrison and reward per level from config, clamped to 1–8', () => {
    expect(campGarrison(1)).toEqual(CAMPS.garrison[0]);
    expect(campGarrison(99)).toEqual(CAMPS.garrison[7]);
    expect(campReward(3, 'lombok_west')).toEqual(CAMPS.reward[2]);
    expect(CAMPS.garrison).toHaveLength(8);
    expect(CAMPS.reward).toHaveLength(8);
  });

  it('camp reward = level base × zone multiplier, rounded to 10 (Phase 11B-1c)', () => {
    const base = CAMPS.reward[4]!;
    const m = CAMPS.zoneRewardMultiplier.sumbawa_east;
    expect(campReward(5, 'sumbawa_east').food).toBe(Math.round((base.food * m) / 10) * 10);
    expect(campReward(5, 'tambora').food).toBe(Math.round((base.food * CAMPS.zoneRewardMultiplier.tambora) / 10) * 10);
    // 11B-1c variant B: every zone multiplier is 1.0 (the raider target binds before the zone caps).
    for (const m of Object.values(CAMPS.zoneRewardMultiplier)) expect(m).toBe(1);
    expect(campReward(1, 'lombok_east')).toEqual(CAMPS.reward[0]);
    // Every spawnable (level, zone) once, in config order.
    const combos = campLevelZones();
    expect(combos).toContainEqual({ level: 3, zone: 'sumbawa_west' });
    expect(combos).toContainEqual({ level: 8, zone: 'tambora' });
    expect(combos.some((c) => c.level === 4 && c.zone.startsWith('lombok'))).toBe(false);
  });

  it('shield active only before shieldUntil', () => {
    const now = new Date('2026-01-01T00:00:00Z');
    expect(isShielded(null, now)).toBe(false);
    expect(isShielded(new Date('2026-01-01T00:00:01Z'), now)).toBe(true);
    expect(isShielded('2026-01-01T00:00:00Z', now)).toBe(false);
  });

  it('Lombok is a PvP safe zone', () => {
    expect(isPvpSafeZone('lombok_west')).toBe(true);
    expect(isPvpSafeZone('lombok_east')).toBe(true);
    expect(isPvpSafeZone('sumbawa_west')).toBe(false);
    expect(isPvpSafeZone('tambora')).toBe(false);
  });
});

describe('checkMarch — attack', () => {
  const base = (overrides: Partial<MarchCheckInput> = {}): MarchCheckInput => ({
    kind: 'attack',
    available: [inf(20), sct(5)],
    troops: [inf(10)],
    activeMarches: 0,
    targetValid: true,
    targetVisible: true,
    node: null,
    hasPath: true,
    bonuses: null,
    attackTarget: { kind: 'camp', level: 1 },
    attackerZone: 'lombok_west',
    stamina: 100,
    ...overrides,
  });
  const enemyCity = { kind: 'city' as const, mine: false, shielded: false, zone: 'sumbawa_west' as const };

  it('allows camps anywhere, and players when both sides are outside Lombok', () => {
    expect(checkMarch(base())).toMatchObject({ ok: true });
    expect(checkMarch(base({ attackTarget: enemyCity, attackerZone: 'sumbawa_east' }))).toMatchObject({ ok: true });
    expect(checkMarch(base({ attackTarget: { kind: 'gather', mine: false, zone: 'tambora' }, attackerZone: 'sumbawa_west' }))).toMatchObject({ ok: true });
  });

  it('explains every attack refusal', () => {
    expect(checkMarch(base({ troops: [inf(5), sct(1)] }))).toEqual({ ok: false, reason: 'scouts_not_allowed' });
    expect(checkMarch(base({ troops: [sct(1)] }))).toEqual({ ok: false, reason: 'scouts_not_allowed' });
    expect(checkMarch(base({ targetVisible: false }))).toEqual({ ok: false, reason: 'not_visible' });
    expect(checkMarch(base({ attackTarget: null }))).toEqual({ ok: false, reason: 'nothing_to_attack' });
    expect(checkMarch(base({ attackTarget: { ...enemyCity, mine: true }, attackerZone: 'sumbawa_west' }))).toEqual({ ok: false, reason: 'own_target' });
    // Attacker in Lombok, target in Sumbawa.
    expect(checkMarch(base({ attackTarget: enemyCity }))).toEqual({ ok: false, reason: 'pvp_safe_zone' });
    // Target in Lombok (city or occupied point).
    expect(checkMarch(base({ attackTarget: { ...enemyCity, zone: 'lombok_east' }, attackerZone: 'sumbawa_west' }))).toEqual({ ok: false, reason: 'pvp_safe_zone' });
    expect(checkMarch(base({ attackTarget: { kind: 'gather', mine: false, zone: 'lombok_west' } }))).toEqual({ ok: false, reason: 'pvp_safe_zone' });
    expect(checkMarch(base({ attackTarget: { ...enemyCity, shielded: true }, attackerZone: 'sumbawa_west' }))).toEqual({ ok: false, reason: 'target_shielded' });
    expect(checkMarch(base({ activeMarches: 2 }))).toEqual({ ok: false, reason: 'max_marches' });
    expect(checkMarch(base({ hasPath: false }))).toEqual({ ok: false, reason: 'no_path' });
  });
});
