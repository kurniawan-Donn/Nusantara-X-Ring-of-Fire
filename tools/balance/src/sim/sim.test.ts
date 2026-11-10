import { describe, expect, it } from 'vitest';
import { campGarrison, ECONOMY, gatherRatePerHour, resolveBattle } from '@nusantarax/shared';
import { hm, table } from '../format';
import { summarizeOwnership } from '../botrunData';
import { byBudget, byPower, COMPOSITIONS, dominant, duelMatrix } from './battle';
import { campRow, minimumWin } from './camps';
import { simulateEconomy } from './economy';
import { minimumCapture, siegeNpc } from './fortress';
import { gatherCycle, GATHER_STAGES } from './gather';
import { contestThreshold } from './material';
import { hoursOfProduction, trainingRows } from './troops';

describe('format', () => {
  it('writes game time as hours and minutes', () => {
    expect(hm(5 * 3_600_000 + 20 * 60_000)).toBe('5 j 20 m');
    expect(hm(45 * 60_000)).toBe('45 m');
    expect(hm(20_000)).toBe('< 1 m');
    expect(hm(Infinity)).toBe('—');
    expect(table(['a', 'b'], [['1', '2']])).toBe('| a | b |\n| --- | --- |\n| 1 | 2 |');
  });
});

describe('economy (section a)', () => {
  const city = simulateEconomy({ bonuses: null, withGather: false });
  const gather = simulateEconomy({ bonuses: null, withGather: true });

  it('reaches HQ 10 with milestones in increasing order', () => {
    expect(city.finalLevels.hq).toBe(ECONOMY.maxBuildingLevel);
    expect(city.milestones.map((m) => m.hq)).toEqual([2, 3, 4, 5, 6, 7, 8, 9, 10]);
    for (let i = 1; i < city.milestones.length; i++) expect(city.milestones[i]!.reachedAtMs).toBeGreaterThan(city.milestones[i - 1]!.reachedAtMs);
  });

  it('a gathering march only ever makes it faster', () => {
    for (const m of gather.milestones) {
      const c = city.milestones.find((x) => x.hq === m.hq)!;
      expect(m.reachedAtMs).toBeLessThanOrEqual(c.reachedAtMs);
    }
  });

  it('never builds a production building above the HQ', () => {
    for (const s of city.steps) if (s.key !== 'hq') expect(s.toLevel).toBeLessThanOrEqual(s.hqDuring);
  });
});

describe('troops (section b)', () => {
  it('lists every allowed type and tier, power per resource is positive for combat units', () => {
    const rows = trainingRows();
    expect(rows.filter((r) => r.unitType === 'scout')).toHaveLength(1);
    for (const r of rows.filter((x) => x.combat)) expect(r.powerPer1000Resources).toBeGreaterThan(0);
    expect(hoursOfProduction({ food: 600, obsidian: 0, sulfur: 0, geothermal: 0 }, 1)).toBeCloseTo(1, 5);
  });
});

describe('battles (section c)', () => {
  it('scales compositions to a budget and to a power', () => {
    const c = COMPOSITIONS[0]!;
    expect(byBudget(c, 5000)[0]!.count).toBe(100);
    expect(byPower(c, 2000)[0]!.count).toBeGreaterThan(0);
  });

  it('finds a dominant composition only when it wins every duel', () => {
    const duels = duelMatrix('budget', 60_000);
    for (const key of dominant(duels)) {
      for (const d of duels.filter((x) => x.attacker === key)) expect(d.winner).toBe('attacker');
      for (const d of duels.filter((x) => x.defender === key)) expect(d.winner).toBe('defender');
    }
  });
});

describe('camps (section d)', () => {
  it('the minimum army wins and a much smaller one does not', () => {
    const comp = COMPOSITIONS.find((c) => c.key === 'mix1')!;
    const min = minimumWin(3, comp);
    expect(resolveBattle(min.troops, campGarrison(3)).winner).toBe('attacker');
    expect(resolveBattle(byBudget(comp, min.budget * 0.9), campGarrison(3)).winner).toBe('defender');
    const row = campRow(3, 'mix1');
    expect(row.reward).toBeGreaterThan(0);
    expect(row.lossCost).toBeGreaterThan(0);
  });
});

describe('gathering (section e)', () => {
  it('a trip is gathering plus both ways, never more than the point holds', () => {
    for (const s of GATHER_STAGES) {
      const c = gatherCycle(s.troops, s.pointLevel);
      expect(c.cycleMs).toBeCloseTo(c.gatherMs + c.travelMs, 6);
      expect(c.load).toBeLessThanOrEqual(c.carry);
      expect(c.perHour).toBeGreaterThan(0);
    }
  });
});

describe('fortresses (section f)', () => {
  it('a bigger attack never needs more attacks; capturing a bigger garrison needs a bigger army', () => {
    const small = siegeNpc('tambora', 'mix2', 30_000);
    const big = siegeNpc('tambora', 'mix2', 250_000);
    expect(big.attacks).toBeLessThanOrEqual(small.attacks);
    expect(minimumCapture('mix2', 1500, 'mix2').units).toBeGreaterThan(minimumCapture('mix2', 500, 'mix2').units);
  });
});

describe('Eruption Material (section g)', () => {
  it('the contest threshold is carry / raider travel', () => {
    const t = contestThreshold(3000, 30 * 60_000);
    expect(t.maxRatePerHour).toBeCloseTo(6000, 6);
    // The highest point level whose gathering rate (from config) is at most 6,000/h.
    const levels = [1, 2, 3, 4, 5, 6, 7, 8].filter((lv) => gatherRatePerHour(lv) <= 6000);
    expect(t.maxLevel).toBe(levels.length ? Math.max(...levels) : 0);
  });
});

describe('bot run analysis (section h)', () => {
  it('counts owner changes and holding times (game ms = real × TIME_SCALE)', () => {
    const s = summarizeOwnership(
      [
        { atMs: 0, owners: { a: null } },
        { atMs: 1000, owners: { a: 'X' } },
        { atMs: 3000, owners: { a: 'Y' } },
        { atMs: 4000, owners: { a: 'Y' } },
      ],
      5000,
      10,
    );
    expect(s.changes).toBe(2);
    expect(s.holdings).toEqual([
      { zone: 'a', tag: 'X', heldGameMs: 20_000, open: false },
      { zone: 'a', tag: 'Y', heldGameMs: 20_000, open: true },
    ]);
    expect(s.averageHeldGameMs).toBe(20_000);
  });
});
