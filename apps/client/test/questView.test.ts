import { describe, expect, it } from 'vitest';
import type { CityState, QuestsResponse, Recommendation } from '@nusantarax/shared';
import { currentChapter, findOnMap, goTarget, optionalEntry, speedupQueue, trackerEntry } from '../src/quests/questView';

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
    expect(goTarget({ kind: 'speedup_minutes', minutes: 60 }, buildings)).toEqual({ kind: 'speedup' });
  });

  it('v1.1.1: a required quest on the main line, an optional one below it; camps only after the Hospital', () => {
    const at = '2026-12-24T00:00:00.000Z';
    const row = (id: string, target: number) => ({ id, chapterId: 'c2', status: 'active' as const, value: 0, target, activatedAt: at });
    const c2 = view({ chapters: [{ id: 'c2', status: 'open', openedAt: at }], quests: [row('c2_hospital', 1), row('c2_camps_2', 2), row('c2_hq_4', 4), row('c2_warehouse_3', 3)] });
    const first = trackerEntry(c2, [card('hq', 'hq', 4)], false, perHour);
    expect(first).toMatchObject({ kind: 'quest', def: { id: 'c2_hospital' } });
    expect(optionalEntry(c2, first, [])).toBeNull();
    const built = { ...c2, quests: c2.quests.slice(1) };
    const next = trackerEntry(built, [card('hq', 'hq', 4)], false, perHour);
    expect(next).toMatchObject({ def: { id: 'c2_hq_4' } });
    expect(optionalEntry(built, next, [])?.def.id).toBe('c2_camps_2');
    expect(optionalEntry(built, { kind: 'claim_chapter', chapterId: 'c1' }, [])).toBeNull();
  });

  it('v1.1.1: "Pergi" of a speedup quest opens the first running queue an item fits, else the inventory', () => {
    const city = (over: object) => ({ queues: [], trainingQueue: null, healingQueue: null, ...over }) as unknown as CityState;
    const train = [{ itemId: 'speed_train_15m', quantity: 1 }];
    const any = [{ itemId: 'speed_any_5m', quantity: 1 }];
    expect(speedupQueue(city({}), any)).toBeNull();
    expect(speedupQueue(city({ queues: [{ slot: 2 }] }), any)).toEqual({ kind: 'build', slot: 2 });
    expect(speedupQueue(city({ queues: [{ slot: 1 }], trainingQueue: {} }), train)).toEqual({ kind: 'train' });
    expect(speedupQueue(city({ queues: [{ slot: 1 }] }), [])).toBeNull();
  });

  it('finds the weakest visible camp that counts (then the nearest), or a free resource point', () => {
    const data = {
      myCity: { x: 10, y: 10 },
      camps: [
        { id: 'a', x: 12, y: 10, zone: 'lombok_west', level: 2 },
        { id: 'b', x: 30, y: 30, zone: 'lombok_west', level: 5 },
        { id: 'c', x: 15, y: 15, zone: 'lombok_west', level: 6 },
        { id: 'd', x: 40, y: 10, zone: 'lombok_west', level: 1 },
        { id: 'e', x: 25, y: 10, zone: 'lombok_west', level: 1 },
      ],
      resourceNodes: [
        { id: 'n1', x: 11, y: 11, resource: 'food', level: 1, amount: 1, maxAmount: 1, occupiedBy: { username: 'x', isBot: false, isMine: false, isAlly: false, gathering: true }, material: null },
        { id: 'n2', x: 20, y: 20, resource: 'food', level: 1, amount: 1, maxAmount: 1, occupiedBy: null, material: null },
      ],
    } as Parameters<typeof findOnMap>[0];
    expect(findOnMap(data, { kind: 'camp', minLevel: 1 })).toEqual({ x: 25, y: 10 });
    expect(findOnMap(data, { kind: 'camp', minLevel: 5 })).toEqual({ x: 30, y: 30 });
    expect(findOnMap(data, { kind: 'resource', material: false })).toEqual({ x: 20, y: 20 });
    expect(findOnMap(data, { kind: 'resource', material: true })).toBeNull();
  });
});
