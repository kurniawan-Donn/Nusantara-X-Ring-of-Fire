import { describe, expect, it } from 'vitest';
import { ACHIEVEMENTS } from '../config/achievements';
import { achievementsProgress, achievementValue } from './achievements';
import type { ProgressRow } from './progress';

describe('achievements (11E-3)', () => {
  const rows: ProgressRow[] = [
    { kind: 'upgrade', at: 1, key: 'hq' },
    { kind: 'camp_win', at: 2, level: 3 },
    { kind: 'camp_win', at: 3, level: 5 },
    { kind: 'survivors', at: 4, count: 2 },
    { kind: 'gathered', at: 5, resource: 'food', amount: 30_000, material: false },
    { kind: 'gathered', at: 6, resource: 'sulfur', amount: 25_000, material: true },
    { kind: 'market_trade', at: 7, value: 21_000 },
  ];
  it('counts each metric from stored rows', () => {
    expect(achievementValue('upgrades', rows)).toBe(1);
    expect(achievementValue('camps', rows)).toBe(2);
    expect(achievementValue('camp_level_max', rows)).toBe(5);
    expect(achievementValue('survivors', rows)).toBe(2);
    expect(achievementValue('gathered', rows)).toBe(55_000);
    expect(achievementValue('trade_value', rows)).toBe(21_000);
  });
  it('reaches tiers in order', () => {
    const p = achievementsProgress(rows);
    expect(p.find((x) => x.id === 'ash_hunter_high')?.reached).toEqual([0, 1]);
    expect(p.find((x) => x.id === 'gatherer')?.reached).toEqual([0]);
    expect(p.find((x) => x.id === 'builder')?.reached).toEqual([]);
  });
  it('tiers grow, rewards are items only (no survivors), ids are unique', () => {
    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(ACHIEVEMENTS.length);
    for (const a of ACHIEVEMENTS) {
      for (let i = 1; i < a.tiers.length; i++) expect(a.tiers[i]!.target).toBeGreaterThan(a.tiers[i - 1]!.target);
      for (const t of a.tiers) {
        expect(t.reward.length).toBeGreaterThan(0);
        expect(Object.keys(t)).not.toContain('survivors');
      }
    }
  });
});
