import { describe, expect, it } from 'vitest';
import type { QuestsResponse, Recommendation } from '@nusantarax/shared';
import { currentChapter, findOnMap, goTarget, trackerEntry } from '../src/quests/questView';

const view = (over: Partial<QuestsResponse> = {}): QuestsResponse => ({
  chapters: [
    { id: 'c1', status: 'open', openedAt: '2026-12-03T00:00:00.000Z' },
    { id: 'c2', status: 'locked', openedAt: null },
  ],
  quests: [
    { id: 'c1_ash_farm_2', chapterId: 'c1', status: 'active', value: 0, target: 1, activatedAt: '2026-12-03T00:00:00.000Z' },
    { id: 'c1_obsidian_mine_2', chapterId: 'c1', status: 'active', value: 0, target: 1, activatedAt: '2026-12-03T00:00:00.000Z' },
    { id: 'c1_hq_3', chapterId: 'c1', status: 'active', value: 2, target: 3, activatedAt: '2026-12-03T00:00:00.000Z' },
  ],
  claimable: 0,
  ...over,
});
const card = (plotId: string, key: Recommendation['key'], toLevel: number): Recommendation =>
  ({ plotId, key, toLevel, level: toLevel - 1, action: toLevel === 1 ? 'build' : 'upgrade', reason: 'new_plot', score: 95, affordable: true, cost: { food: 0, obsidian: 0, sulfur: 0, geothermal: 0 }, params: {} }) as unknown as Recommendation;
const perHour = { food: 100, obsidian: 100, sulfur: 100, geothermal: 100 };

describe('quest tracker (11E-1)', () => {
  it('shows a reward to claim first, then the quest the top suggestion advances', () => {
    const claimable = view({ quests: [...view().quests.slice(0, 2), { ...view().quests[2]!, status: 'done', value: 3 }], claimable: 1 });
    expect(trackerEntry(claimable, [], false, perHour)).toMatchObject({ kind: 'claim_quest', quest: { id: 'c1_hq_3' } });
    expect(trackerEntry(view(), [card('obsidian_mine_2', 'obsidian_mine', 1)], false, perHour)).toMatchObject({ kind: 'quest', def: { id: 'c1_obsidian_mine_2' } });
    const chapterDone = view({ chapters: [{ id: 'c1', status: 'complete', openedAt: null }], quests: [] });
    expect(trackerEntry(chapterDone, [], false, perHour)).toEqual({ kind: 'claim_chapter', chapterId: 'c1' });
    expect(currentChapter(view())).toBe('c1');
  });

  it('"Pergi" goes to the named plot, the lowest instance, the panel tab, the alliance, or a map find', () => {
    const buildings = [
      { key: 'ash_farm', plotId: 'ash_farm_1', level: 5 },
      { key: 'ash_farm', plotId: 'ash_farm_2', level: 2 },
      { key: 'barracks', plotId: 'spear_barracks', level: 3 },
    ];
    expect(goTarget({ kind: 'building', key: 'ash_farm', level: 1, plotId: 'ash_farm_2' }, buildings)).toEqual({ kind: 'plot', plotId: 'ash_farm_2', tab: 'building' });
    expect(goTarget({ kind: 'building_count', key: 'ash_farm', count: 3, minLevel: 8 }, buildings)).toEqual({ kind: 'plot', plotId: 'ash_farm_2', tab: 'building' });
    expect(goTarget({ kind: 'units_trained', count: 100 }, buildings)).toEqual({ kind: 'plot', plotId: 'spear_barracks', tab: 'train' });
    expect(goTarget({ kind: 'alliance' }, buildings)).toEqual({ kind: 'alliance' });
    expect(goTarget({ kind: 'zone_tier', tier: 'war' }, buildings)).toEqual({ kind: 'migrate' });
    expect(goTarget({ kind: 'camps_defeated', count: 1, minLevel: 5 }, buildings)).toEqual({ kind: 'map', find: { kind: 'camp', minLevel: 5 } });
    expect(goTarget({ kind: 'speedup_minutes', minutes: 60 }, buildings)).toBeNull();
  });

  it('finds the nearest visible camp of the level, or a free resource point', () => {
    const data = {
      myCity: { x: 10, y: 10 },
      camps: [
        { id: 'a', x: 12, y: 10, zone: 'lombok_west', level: 2 },
        { id: 'b', x: 30, y: 30, zone: 'lombok_west', level: 5 },
        { id: 'c', x: 15, y: 15, zone: 'lombok_west', level: 6 },
      ],
      resourceNodes: [
        { id: 'n1', x: 11, y: 11, resource: 'food', level: 1, amount: 1, maxAmount: 1, occupiedBy: { username: 'x', isBot: false, isMine: false, isAlly: false, gathering: true }, material: null },
        { id: 'n2', x: 20, y: 20, resource: 'food', level: 1, amount: 1, maxAmount: 1, occupiedBy: null, material: null },
      ],
    } as Parameters<typeof findOnMap>[0];
    expect(findOnMap(data, { kind: 'camp', minLevel: 1 })).toEqual({ x: 12, y: 10 });
    expect(findOnMap(data, { kind: 'camp', minLevel: 5 })).toEqual({ x: 15, y: 15 });
    expect(findOnMap(data, { kind: 'resource', material: false })).toEqual({ x: 20, y: 20 });
    expect(findOnMap(data, { kind: 'resource', material: true })).toBeNull();
  });
});
