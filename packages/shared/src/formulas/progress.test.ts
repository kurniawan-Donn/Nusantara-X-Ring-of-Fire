import { describe, expect, it } from 'vitest';
import { BUILDINGS } from '../config/buildings';
import { plotById } from '../config/cityLayout';
import { isItemId } from '../config/items';
import { CHAPTERS, QUESTS, STYLE_NEUTRAL_GOAL_KINDS, isStateGoal, type QuestDef } from '../config/quests';
import { chapterComplete, countGoalValue, goalProgress, migrationSkips, trackedOptional, trackedQuest, zoneTierOf, type ProgressRow, type ProgressState } from './progress';

const state = (over: Partial<ProgressState> = {}): ProgressState => ({
  buildings: [
    { key: 'hq', plotId: 'hq', level: 3, workers: 0 },
    { key: 'ash_farm', plotId: 'ash_farm_1', level: 4, workers: 1 },
    { key: 'ash_farm', plotId: 'ash_farm_2', level: 1, workers: 1 },
    { key: 'survivor_lodge', plotId: 'survivor_lodge', level: 2, workers: 0 },
  ],
  zone: 'lombok_west',
  inAlliance: false,
  ...over,
});

describe('quest config (11E-1)', () => {
  it('has unique ids, valid plots, buildings, items and 4–6 quests per chapter', () => {
    expect(new Set(QUESTS.map((x) => x.id)).size).toBe(QUESTS.length);
    expect(new Set(CHAPTERS.map((c) => c.id)).size).toBe(CHAPTERS.length);
    for (const c of CHAPTERS) {
      expect(c.quests.length).toBeGreaterThanOrEqual(4);
      expect(c.quests.length).toBeLessThanOrEqual(6);
      expect(c.quests.some((x) => x.required)).toBe(true);
      for (const stack of c.reward.items) expect(isItemId(stack.itemId)).toBe(true);
    }
    for (const quest of QUESTS) {
      for (const stack of quest.reward.items) expect(isItemId(stack.itemId), quest.id).toBe(true);
      const g = quest.goal;
      if (g.kind === 'building' || g.kind === 'building_count') expect(BUILDINGS[g.key], quest.id).toBeDefined();
      if (g.kind === 'building' && g.plotId) expect(plotById(g.plotId)?.buildingType, quest.id).toBe(g.key);
    }
  });

  it('every REQUIRED quest is reachable by every play style (only style-neutral goal kinds, rule 2026-12-12)', () => {
    for (const quest of QUESTS.filter((x) => x.required)) {
      expect(STYLE_NEUTRAL_GOAL_KINDS as readonly string[], quest.id).toContain(quest.goal.kind);
    }
    // And every style-bound goal kind that appears is optional.
    for (const quest of QUESTS.filter((x) => !(STYLE_NEUTRAL_GOAL_KINDS as readonly string[]).includes(x.goal.kind))) expect(quest.required, quest.id).toBe(false);
  });

  it('a player who never migrates and never joins an alliance can still finish every chapter (change 1)', () => {
    for (const quest of QUESTS.filter((x) => x.required)) {
      expect(['alliance', 'zone_tier'], quest.id).not.toContain(quest.goal.kind);
    }
    expect(QUESTS.find((x) => x.goal.kind === 'zone_tier')?.required).toBe(false);
    expect(QUESTS.find((x) => x.goal.kind === 'alliance')?.required).toBe(false);
  });
});

describe('goalProgress (11E-1)', () => {
  it('state goals read the city now: a given plot, the highest instance, counts, workers, alliance, zone tier', () => {
    expect(goalProgress({ kind: 'building', key: 'ash_farm', level: 1, plotId: 'ash_farm_2' }, state(), [], 0).done).toBe(true);
    expect(goalProgress({ kind: 'building', key: 'obsidian_mine', level: 1, plotId: 'obsidian_mine_2' }, state(), [], 0)).toEqual({ value: 0, target: 1, done: false });
    expect(goalProgress({ kind: 'building', key: 'ash_farm', level: 4 }, state(), [], 0).done).toBe(true);
    expect(goalProgress({ kind: 'building_count', key: 'ash_farm', count: 2, minLevel: 4 }, state(), [], 0)).toEqual({ value: 1, target: 2, done: false });
    expect(goalProgress({ kind: 'workers', count: 2 }, state(), [], 0).done).toBe(true);
    expect(goalProgress({ kind: 'alliance' }, state(), [], 0).done).toBe(false);
    expect(goalProgress({ kind: 'alliance' }, state({ inAlliance: true }), [], 0).done).toBe(true);
    expect(goalProgress({ kind: 'zone_tier', tier: 'war' }, state(), [], 0).done).toBe(false);
    expect(goalProgress({ kind: 'zone_tier', tier: 'war' }, state({ zone: 'sumbawa_west' }), [], 0).done).toBe(true);
    expect(zoneTierOf('tambora')).toBe('war');
    expect(zoneTierOf('lombok_east')).toBe('start');
  });

  it('count goals add up rows since activation and are never retroactive', () => {
    const rows: ProgressRow[] = [
      { kind: 'camp_win', at: 50, level: 3 },
      { kind: 'camp_win', at: 100, level: 2 },
      { kind: 'camp_win', at: 200, level: 6 },
      { kind: 'gathered', at: 150, resource: 'food', amount: 5000, material: false },
      { kind: 'gathered', at: 250, resource: 'sulfur', amount: 3000, material: true },
      { kind: 'survivors', at: 260, count: 2 },
      { kind: 'trained', at: 270, count: 60 },
      { kind: 'speedup', at: 280, minutes: 45 },
    ];
    expect(goalProgress({ kind: 'camps_defeated', count: 2 }, state(), rows, 100)).toEqual({ value: 2, target: 2, done: true });
    expect(goalProgress({ kind: 'camps_defeated', count: 2 }, state(), rows, 101).value).toBe(1);
    expect(goalProgress({ kind: 'camps_defeated', count: 1, minLevel: 5 }, state(), rows, 0).done).toBe(true);
    expect(goalProgress({ kind: 'gathered', amount: 8000 }, state(), rows, 0).done).toBe(true);
    expect(goalProgress({ kind: 'gathered', amount: 8000, resource: 'food' }, state(), rows, 0).value).toBe(5000);
    expect(goalProgress({ kind: 'material_gathered', count: 1 }, state(), rows, 0).done).toBe(true);
    expect(goalProgress({ kind: 'survivors_gained', count: 2 }, state(), rows, 0).done).toBe(true);
    expect(goalProgress({ kind: 'units_trained', count: 100 }, state(), rows, 0).value).toBe(60);
    expect(goalProgress({ kind: 'speedup_minutes', minutes: 60 }, state(), rows, 0).value).toBe(45);
    // A window (daily missions): [since, until).
    expect(countGoalValue({ kind: 'camps_defeated', count: 9 }, rows, 50, 200)).toBe(2);
  });

  it('evaluating from scratch equals adding rows one by one, in any order', () => {
    const goal = { kind: 'gathered', amount: 1e9 } as const;
    const rows: ProgressRow[] = Array.from({ length: 50 }, (_, i) => ({ kind: 'gathered', at: (i * 37) % 101, resource: 'food', amount: i * 10, material: false }));
    let step = 0;
    for (let i = 0; i < rows.length; i++) step = countGoalValue(goal, rows.slice(0, i + 1), 20);
    const shuffled = [...rows].reverse();
    expect(countGoalValue(goal, shuffled, 20)).toBe(step);
  });
});

describe('chapters (11E-1)', () => {
  const chapter = CHAPTERS[3]!; // Seberang Selat: optional war zone, camp, gathering.
  it('a chapter completes when every REQUIRED quest is done (optional quests do not gate, change 1)', () => {
    const required = chapter.quests.filter((x) => x.required).map((x) => x.id);
    expect(chapterComplete(chapter, (id) => required.includes(id))).toBe(true);
    expect(chapterComplete(chapter, (id) => required.slice(1).includes(id))).toBe(false);
  });

  it('migration skips a chapter when every required quest is a state goal met now', () => {
    const c1 = CHAPTERS[0]!;
    const full = state({
      buildings: [
        { key: 'hq', plotId: 'hq', level: 10, workers: 0 },
        { key: 'ash_farm', plotId: 'ash_farm_2', level: 5, workers: 1 },
        { key: 'obsidian_mine', plotId: 'obsidian_mine_2', level: 5, workers: 1 },
        { key: 'survivor_lodge', plotId: 'survivor_lodge', level: 3, workers: 0 },
      ],
    });
    expect(migrationSkips(c1, full).skipped).toBe(true);
    expect(migrationSkips(c1, state()).skipped).toBe(false);
    // A chapter with a required count goal is never skipped.
    expect(CHAPTERS[1]!.quests.some((x) => x.required && !isStateGoal(x.goal))).toBe(true);
    expect(migrationSkips(CHAPTERS[1]!, full).skipped).toBe(false);
  });
});

describe('trackedQuest (11E-1, decision K7)', () => {
  const open = CHAPTERS[0]!.quests as readonly QuestDef[];
  it('highlights the quest the top suggestion advances, then an activity, then a suggested building, then the first', () => {
    expect(trackedQuest(open, { plotId: 'obsidian_mine_2', key: 'obsidian_mine', toLevel: 1 }, [])?.id).toBe('c1_obsidian_mine_2');
    expect(trackedQuest(open, { plotId: 'warehouse', key: 'warehouse', toLevel: 2 }, [{ plotId: 'hq', key: 'hq', toLevel: 3 }])?.id).toBe('c1_hq_3');
    const c2 = CHAPTERS[1]!.quests.filter((x) => !x.priority) as readonly QuestDef[];
    expect(trackedQuest(c2, null, [{ plotId: 'hq', key: 'hq', toLevel: 4 }])?.id).toBe('c2_train_100');
    expect(trackedQuest(c2, { plotId: 'hq', key: 'hq', toLevel: 4 }, [])?.id).toBe('c2_hq_4');
    expect(trackedQuest([], null, [])).toBeNull();
  });

  it('v1.1.1: the Hospital comes before everything, camps only after it; optional quests never hide a required one', () => {
    const c2 = CHAPTERS[1]!.quests as readonly QuestDef[];
    const none: ProgressState['buildings'] = [];
    expect(trackedQuest(c2, { plotId: 'hq', key: 'hq', toLevel: 4 }, [])?.id).toBe('c2_hospital');
    expect(trackedOptional(c2, none)).toBeNull();
    const after = c2.filter((x) => x.id !== 'c2_hospital');
    expect(trackedOptional(after, none)?.id).toBe('c2_camps_2');
    // Only a building quest left that nobody suggests: still before the camp and gathering quests.
    expect(trackedQuest(after.filter((x) => !x.required || x.id === 'c2_warehouse_3'), null, [])?.id).toBe('c2_warehouse_3');
    // Trades are offered once the Market stands.
    const trade = CHAPTERS[2]!.quests.filter((x) => x.id === 'c3_trade_1') as readonly QuestDef[];
    expect(trackedOptional(trade, none)).toBeNull();
    expect(trackedOptional(trade, [{ key: 'ember_market', plotId: 'ember_market', level: 1 }])?.id).toBe('c3_trade_1');
  });
});
