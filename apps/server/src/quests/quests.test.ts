import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CHAPTERS, lodgeCapacity, questsResponseSchema, type QuestsResponse } from '@nusantarax/shared';
import { setBuilding } from '../test/buildings';
import { createTestContext, registerPlayer, type TestContext } from '../test/context';
import { evaluateQuests, migrateOldPlayer, syncOpenChapters, syncQuests } from './engine';

/** Phase 11E-1: chapter quests from stored data, claims, chapters, migration of old cities. */

const T0 = new Date('2026-12-03T10:00:00.000Z');
let ctx: TestContext;
let cookie: string;
let clock: Date;
let cityId: string;
let playerId: string;
let keyN = 0;
const key = () => `quest-key-${++keyN}`;
const advance = (ms: number) => {
  clock = new Date(clock.getTime() + ms);
};
const post = (url: string, payload?: object) => ctx.app.inject({ method: 'POST', url, headers: { cookie }, ...(payload ? { payload } : {}) });
async function quests(): Promise<QuestsResponse> {
  const res = await ctx.app.inject({ method: 'GET', url: '/api/quests', headers: { cookie } });
  expect(res.statusCode).toBe(200);
  return questsResponseSchema.parse(res.json().quests);
}
const status = (q: QuestsResponse, id: string) => q.quests.find((x) => x.id === id)?.status;
const chapter = (q: QuestsResponse, id: string) => q.chapters.find((x) => x.id === id)?.status;
const claim = (kind: 'quest' | 'chapter', id: string) => post('/api/quests/claim', { kind, id, idempotencyKey: key() });
const campReport = (at: Date, level = 2) =>
  ctx.prisma.report.create({
    data: { playerId, kind: 'battle', data: JSON.stringify({ kind: 'battle', role: 'attacker', targetKind: 'camp', campLevel: level, winner: 'attacker' }), createdAt: at },
  });

beforeEach(async () => {
  clock = T0;
  ctx = await createTestContext({ timeScale: 10, now: () => clock, devTools: true });
  ({ cookie } = await registerPlayer(ctx.app));
  expect((await post('/api/me/faction', { faction: 'krakatau_league' })).statusCode).toBe(201);
  const city = await ctx.prisma.city.findFirstOrThrow();
  cityId = city.id;
  playerId = city.playerId;
});
afterEach(async () => {
  ctx.app.questRefresh.stop();
  await ctx.close();
});

describe('chapter quests (11E-1)', () => {
  it('a new city opens Chapter 1; state quests follow the city; a reward is claimed once', async () => {
    let q = await quests();
    expect(chapter(q, 'c1')).toBe('open');
    expect(chapter(q, 'c2')).toBe('locked');
    expect(status(q, 'c1_ash_farm_2')).toBe('active');
    await setBuilding(ctx.prisma, cityId, 'ash_farm', 1, 2);
    q = await quests();
    expect(status(q, 'c1_ash_farm_2')).toBe('done');
    expect(q.claimable).toBeGreaterThanOrEqual(1);

    const first = await claim('quest', 'c1_ash_farm_2');
    expect(first.statusCode).toBe(200);
    expect(first.json().items.length).toBeGreaterThan(0);
    const again = await claim('quest', 'c1_ash_farm_2');
    expect(again.statusCode).toBe(409);
    expect(again.json()).toMatchObject({ error: 'quest_blocked', reason: 'already_claimed' });
    expect(await ctx.prisma.itemOperation.count({ where: { playerId, idempotencyKey: 'quest:c1_ash_farm_2' } })).toBe(1);
    expect((await claim('quest', 'c1_obsidian_mine_2')).json()).toMatchObject({ reason: 'not_done' });
    expect((await claim('chapter', 'c2')).json()).toMatchObject({ reason: 'locked' });
  });

  it('a chapter completes when its required quests are done and opens the next; optional quests do not gate (change 1)', async () => {
    await setBuilding(ctx.prisma, cityId, 'ash_farm', 1, 2);
    await setBuilding(ctx.prisma, cityId, 'obsidian_mine', 1, 2);
    await setBuilding(ctx.prisma, cityId, 'survivor_lodge', 2);
    await setBuilding(ctx.prisma, cityId, 'hq', 3);
    await ctx.prisma.building.updateMany({ where: { cityId, plotId: 'ash_farm_1' }, data: { workers: 2 } });
    let q = await quests();
    expect(chapter(q, 'c1')).toBe('complete');
    expect(chapter(q, 'c2')).toBe('open');
    // Chapter 4: war zone, camp lv5 and gathering are optional.
    expect((await post('/api/dev/quests/open-chapter', { chapterId: 'c4' })).statusCode).toBe(200);
    await setBuilding(ctx.prisma, cityId, 'field_hospital', 6);
    await setBuilding(ctx.prisma, cityId, 'hq', 7);
    q = await quests();
    expect(chapter(q, 'c4')).toBe('complete');
    expect(status(q, 'c4_war_zone')).toBe('active');
    expect(chapter(q, 'c5')).toBe('open');
    // Optional quests stay claimable later: the war zone quest still counts once done.
    await ctx.prisma.city.update({ where: { id: cityId }, data: { zone: 'sumbawa_west' } });
    q = await quests();
    expect(status(q, 'c4_war_zone')).toBe('done');
    expect((await claim('quest', 'c4_war_zone')).statusCode).toBe(200);
  });

  // Change 1 + rule 2026-12-12: each pure play style, never migrating and never in an alliance, finishes
  // every REQUIRED quest of Chapters 1–6 from a new city. Each style only produces its own stored rows.
  for (const style of ['builder', 'gatherer', 'raider'] as const) {
    it(`a pure ${style} (no migration, no alliance${style === 'builder' ? ', no camps, no gathering' : style === 'gatherer' ? ', no camps' : ', no gathering'}) finishes every required quest of Chapters 1–6`, async () => {
      const activity = async () => {
        advance(1000);
        if (style === 'gatherer') {
          await ctx.prisma.report.create({ data: { playerId, kind: 'gather', data: JSON.stringify({ kind: 'gather', resource: 'food', amount: 5000 }), createdAt: clock } });
        }
        if (style === 'raider') await campReport(clock, 2);
      };
      const train = async (count: number) => {
        advance(1000);
        await ctx.prisma.activityLog.create({ data: { playerId, cityId, kind: 'training_completed', key: 'infantry', level: 1, count, at: clock } });
      };
      const step = async (fn: () => Promise<void>) => {
        await activity();
        await fn();
        return quests();
      };
      // Chapter 1.
      let q = await step(async () => {
        await setBuilding(ctx.prisma, cityId, 'ash_farm', 1, 2);
        await setBuilding(ctx.prisma, cityId, 'obsidian_mine', 1, 2);
        await setBuilding(ctx.prisma, cityId, 'survivor_lodge', 2);
        await setBuilding(ctx.prisma, cityId, 'hq', 3);
        await ctx.prisma.building.updateMany({ where: { cityId, plotId: 'ash_farm_1' }, data: { workers: 2 } });
      });
      expect(chapter(q, 'c1')).toBe('complete');
      // Chapter 2: train 50 (after the chapter opened), Hospital, HQ 4, Warehouse 3.
      q = await step(async () => {
        await train(50);
        await setBuilding(ctx.prisma, cityId, 'field_hospital', 1);
        await setBuilding(ctx.prisma, cityId, 'hq', 4);
        await setBuilding(ctx.prisma, cityId, 'warehouse', 3);
      });
      expect(chapter(q, 'c2')).toBe('complete');
      // Chapter 3: Market, 3 workers, Lodge 4, HQ 6.
      q = await step(async () => {
        await setBuilding(ctx.prisma, cityId, 'ember_market', 1);
        await ctx.prisma.building.updateMany({ where: { cityId, plotId: 'ash_farm_2' }, data: { workers: 1 } });
        await setBuilding(ctx.prisma, cityId, 'survivor_lodge', 4);
        await setBuilding(ctx.prisma, cityId, 'hq', 6);
      });
      expect(chapter(q, 'c3')).toBe('complete');
      // Chapter 4: Hospital 6, HQ 7 (city stays in the safe zone).
      q = await step(async () => {
        await setBuilding(ctx.prisma, cityId, 'field_hospital', 6);
        await setBuilding(ctx.prisma, cityId, 'hq', 7);
      });
      expect(chapter(q, 'c4')).toBe('complete');
      // Chapter 5: 60 minutes of speedups, Market 5, HQ 8 (no alliance, no healing).
      q = await step(async () => {
        await ctx.prisma.itemOperation.create({
          data: { playerId, kind: 'use', source: 'speedup', result: JSON.stringify({ preview: { totalGameMs: 60 * 60_000 } }), createdAt: clock },
        });
        await setBuilding(ctx.prisma, cityId, 'ember_market', 5);
        await setBuilding(ctx.prisma, cityId, 'hq', 8);
      });
      expect(chapter(q, 'c5')).toBe('complete');
      // Chapter 6: 3 Ash Farms lv8, Lodge 7, HQ 10.
      q = await step(async () => {
        for (let i = 1; i <= 3; i++) await setBuilding(ctx.prisma, cityId, 'ash_farm', 8, i);
        await setBuilding(ctx.prisma, cityId, 'survivor_lodge', 7);
        await setBuilding(ctx.prisma, cityId, 'hq', 10);
      });
      expect(chapter(q, 'c6')).toBe('complete');
      expect(await ctx.prisma.city.findUniqueOrThrow({ where: { id: cityId }, select: { zone: true } })).toEqual({ zone: expect.stringMatching(/^lombok_/) });
      expect(await ctx.prisma.allianceMember.count({ where: { playerId } })).toBe(0);
      // The style's own activity shows up only where it is optional.
      expect(status(q, 'c4_war_zone')).toBe('active');
      expect(status(q, 'c5_alliance')).toBe('active');
      if (style === 'builder') expect(status(q, 'c2_camps_2')).toBe('active');
      if (style === 'raider') expect(status(q, 'c2_gather_8k')).toBe('active');
    });
  }

  it('count goals count stored rows since the chapter opened, never earlier, with no events at all', async () => {
    await campReport(new Date(T0.getTime() - 60_000)); // before Chapter 2 opens: never counts
    advance(1000);
    expect((await post('/api/dev/quests/open-chapter', { chapterId: 'c2' })).statusCode).toBe(200);
    const opened = clock;
    await campReport(new Date(opened.getTime() - 1)); // just before: never counts
    advance(1000);
    await campReport(clock); // rows written straight to the database: no event was emitted
    let q = await quests();
    expect(q.quests.find((x) => x.id === 'c2_camps_2')).toMatchObject({ status: 'active', value: 1, target: 2 });
    await campReport(clock);
    q = await quests();
    expect(status(q, 'c2_camps_2')).toBe('done');
    // Re-evaluation from scratch (cache dropped) gives the same result.
    await ctx.prisma.questState.updateMany({ where: { playerId, questId: 'c2_camps_2' }, data: { completedAt: null, progress: 0 } });
    expect(status(await quests(), 'c2_camps_2')).toBe('done');
  });

  it('completed upgrades are logged once (ActivityLog) and count for upgrade goals', async () => {
    const res = await post('/api/city/plots/ash_farm_2/build');
    expect(res.statusCode).toBe(200);
    advance(60 * 60_000);
    await ctx.app.scheduler.runOnce();
    await ctx.app.inject({ method: 'GET', url: '/api/city', headers: { cookie } });
    const logs = await ctx.prisma.activityLog.findMany({ where: { playerId, kind: 'building_completed' } });
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({ key: 'ash_farm', level: 1 });
    expect(status(await quests(), 'c1_ash_farm_2')).toBe('done');
  });

  it('survivors in a reward that do not fit the Lodge refuse the whole claim, which works later (change 2)', async () => {
    expect((await post('/api/dev/quests/open-chapter', { chapterId: 'c3' })).statusCode).toBe(200);
    expect(CHAPTERS[2]!.reward.survivors).toBeGreaterThan(0);
    await ctx.prisma.chapterState.updateMany({ where: { playerId, chapterId: 'c3' }, data: { completedAt: clock } });
    await setBuilding(ctx.prisma, cityId, 'survivor_lodge', 1);
    await ctx.prisma.city.update({ where: { id: cityId }, data: { survivors: lodgeCapacity(1) } });
    const before = await ctx.prisma.itemOperation.count({ where: { playerId } });
    const full = await claim('chapter', 'c3');
    expect(full.statusCode).toBe(409);
    expect(full.json()).toMatchObject({ error: 'quest_blocked', reason: 'lodge_full', survivors: 1, room: 0 });
    expect(await ctx.prisma.itemOperation.count({ where: { playerId } })).toBe(before);
    await setBuilding(ctx.prisma, cityId, 'survivor_lodge', 3);
    const ok = await claim('chapter', 'c3');
    expect(ok.statusCode).toBe(200);
    expect(ok.json().survivors).toBe(1);
    expect((await ctx.prisma.city.findUniqueOrThrow({ where: { id: cityId } })).survivors).toBe(lodgeCapacity(1) + 1);
  });
});

describe('old cities (11E-1, decision K6)', () => {
  it('chapters whose required quests are state goals met now are skipped without rewards; safe to run twice', async () => {
    await ctx.prisma.questState.deleteMany({});
    await ctx.prisma.chapterState.deleteMany({});
    await setBuilding(ctx.prisma, cityId, 'ash_farm', 3, 2);
    await setBuilding(ctx.prisma, cityId, 'obsidian_mine', 3, 2);
    await setBuilding(ctx.prisma, cityId, 'survivor_lodge', 3);
    await setBuilding(ctx.prisma, cityId, 'hq', 9);
    await ctx.prisma.building.updateMany({ where: { cityId, plotId: 'ash_farm_1' }, data: { workers: 2 } });
    const itemsBefore = await ctx.prisma.itemOperation.count({ where: { playerId } });
    const [summary] = await ctx.prisma.$transaction((tx) => syncQuests(tx, clock));
    expect(summary).toMatchObject({ playerId, chapter: 'c2', skippedChapters: ['c1'] });
    expect(summary!.autoDone).toEqual(expect.arrayContaining(['c1_ash_farm_2', 'c2_hq_4']));
    expect(summary!.unrewarded.items.length).toBeGreaterThan(0);
    const q = await quests();
    expect(chapter(q, 'c1')).toBe('migrated');
    expect(status(q, 'c1_hq_3')).toBe('migrated');
    expect(status(q, 'c2_hq_4')).toBe('migrated');
    expect(status(q, 'c2_camps_2')).toBe('active');
    expect((await claim('quest', 'c1_hq_3')).json()).toMatchObject({ reason: 'migrated_no_reward' });
    expect(await ctx.prisma.itemOperation.count({ where: { playerId } })).toBe(itemsBefore);
    // Twice: nothing changes.
    expect(await ctx.prisma.$transaction((tx) => syncQuests(tx, clock))).toEqual([]);
    expect(await ctx.prisma.$transaction((tx) => migrateOldPlayer(tx, playerId, clock))).toBeNull();
    // State quests of later chapters already met (HQ 9 ≥ 6, 7, 8) are stored done without reward,
    // hidden until their chapter opens; when it does, they stay unrewarded.
    expect(summary!.autoDone).toEqual(expect.arrayContaining(['c3_hq_6', 'c4_hq_7', 'c5_hq_8']));
    expect(q.quests.some((x) => x.chapterId === 'c3')).toBe(false);
    await ctx.prisma.questState.updateMany({ where: { playerId, chapterId: 'c2' }, data: { completedAt: clock } });
    const opened = await quests();
    expect(chapter(opened, 'c3')).toBe('open');
    expect(status(opened, 'c3_hq_6')).toBe('migrated');
    expect(status(opened, 'c3_market')).toBe('active');
  });

  it('evaluation is the same with or without the event bus (a lost event changes nothing)', async () => {
    await setBuilding(ctx.prisma, cityId, 'ash_farm', 1, 2);
    const done = await ctx.prisma.$transaction((tx) => evaluateQuests(tx, playerId, clock));
    expect(done.map((d) => d.id)).toContain('c1_ash_farm_2');
    expect(await ctx.prisma.$transaction((tx) => evaluateQuests(tx, playerId, clock))).toEqual([]);
  });
});

describe('players in a running chapter when the quests change (v1.1.1)', () => {
  /** The database as v1.1.0 left it: the Hospital quest does not exist yet. */
  const asV110 = async (chapterId: string) => {
    expect((await post('/api/dev/quests/open-chapter', { chapterId })).statusCode).toBe(200);
    await ctx.prisma.questState.deleteMany({ where: { playerId, questId: 'c2_hospital' } });
  };
  const sync = () => ctx.prisma.$transaction((tx) => syncOpenChapters(tx, clock));

  it('Chapter 2 open without a Hospital: the quest appears, running; twice changes nothing', async () => {
    await asV110('c2');
    expect(await sync()).toEqual({ added: 1, done: [] });
    expect(status(await quests(), 'c2_hospital')).toBe('active');
    expect(await sync()).toEqual({ added: 0, done: [] });
  });

  it('Chapter 2 open with a Hospital: the quest is done at once and its reward can be claimed', async () => {
    await asV110('c2');
    await setBuilding(ctx.prisma, cityId, 'field_hospital', 2);
    expect(await sync()).toEqual({ added: 1, done: [{ kind: 'quest', id: 'c2_hospital' }] });
    expect(status(await quests(), 'c2_hospital')).toBe('done');
    const res = await claim('quest', 'c2_hospital');
    expect(res.statusCode).toBe(200);
    expect(res.json().items).toEqual([{ itemId: 'speed_heal_15m', count: 1 }]);
  });

  it('Chapter 2 completed (reward claimed or not): stays complete, no new quest, rewards kept, later chapters stay open', async () => {
    await asV110('c2');
    await ctx.prisma.questState.updateMany({ where: { playerId, chapterId: 'c2' }, data: { completedAt: clock } });
    await ctx.prisma.chapterState.updateMany({ where: { playerId, chapterId: 'c2' }, data: { completedAt: clock } });
    await ctx.prisma.chapterState.create({ data: { playerId, chapterId: 'c3', openedAt: clock } });
    for (const quest of CHAPTERS[2]!.quests) await ctx.prisma.questState.create({ data: { playerId, questId: quest.id, chapterId: 'c3', activatedAt: clock } });
    await quests();
    const before = await ctx.prisma.questState.findMany({ where: { playerId }, orderBy: { id: 'asc' } });
    expect((await sync()).added).toBe(0);
    expect(await ctx.prisma.questState.findMany({ where: { playerId }, orderBy: { id: 'asc' } })).toEqual(before);
    const q = await quests();
    expect(chapter(q, 'c2')).toBe('complete');
    expect(chapter(q, 'c3')).toBe('open');
    expect(status(q, 'c2_hospital')).toBeUndefined();
    expect((await claim('chapter', 'c2')).statusCode).toBe(200);
    expect((await claim('quest', 'c2_warehouse_3')).statusCode).toBe(200);
    await sync();
    expect(chapter(await quests(), 'c2')).toBe('claimed');
  });
});

describe('lowered quest targets (v1.1.1: 50 units trained, 3 workers)', () => {
  it('a player already past the new target is done at start-up and can claim; one below it keeps going', async () => {
    expect((await post('/api/dev/quests/open-chapter', { chapterId: 'c2' })).statusCode).toBe(200);
    const train = (count: number) => {
      advance(1000);
      return ctx.prisma.activityLog.create({ data: { playerId, cityId, kind: 'training_completed', key: 'infantry', level: 1, count, at: clock } });
    };
    const sync = () => ctx.prisma.$transaction((tx) => syncOpenChapters(tx, clock));
    await train(40);
    expect((await sync()).done).toEqual([]);
    expect((await quests()).quests.find((x) => x.id === 'c2_train_100')).toMatchObject({ status: 'active', value: 40, target: 50 });
    // 60 of the old 100, as v1.1.0 stored it (running, progress 60).
    await train(20);
    await ctx.prisma.questState.updateMany({ where: { playerId, questId: 'c2_train_100' }, data: { progress: 60 } });
    expect((await sync()).done).toEqual([{ kind: 'quest', id: 'c2_train_100' }]);
    expect((await claim('quest', 'c2_train_100')).statusCode).toBe(200);
  });

  it('3 workers finish the Chapter 3 quest at start-up, and the chapter with it when it was the last one', async () => {
    expect((await post('/api/dev/quests/open-chapter', { chapterId: 'c3' })).statusCode).toBe(200);
    await ctx.prisma.questState.updateMany({ where: { playerId, chapterId: 'c3', questId: { not: 'c3_workers_4' } }, data: { completedAt: clock } });
    await ctx.prisma.building.updateMany({ where: { cityId, plotId: 'ash_farm_1' }, data: { workers: 3 } });
    const { done } = await ctx.prisma.$transaction((tx) => syncOpenChapters(tx, clock));
    expect(done).toEqual([
      { kind: 'quest', id: 'c3_workers_4' },
      { kind: 'chapter', id: 'c3' },
    ]);
    const q = await quests();
    expect(chapter(q, 'c3')).toBe('complete');
    expect(chapter(q, 'c4')).toBe('open');
    expect((await claim('quest', 'c3_workers_4')).statusCode).toBe(200);
  });
});

describe('quest dev tools (11E-1)', () => {
  it('show the stored rows behind a quest, and are not registered without devTools (404)', async () => {
    expect((await post('/api/dev/quests/open-chapter', { chapterId: 'c2' })).statusCode).toBe(200);
    advance(1000);
    await campReport(clock, 3);
    const res = await ctx.app.inject({ method: 'GET', url: '/api/dev/quests/c2_camps_2/sources', headers: { cookie } });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ questId: 'c2_camps_2', value: 1, target: 2 });
    expect(res.json().rows).toHaveLength(1);
    const prod = await createTestContext({ timeScale: 10, now: () => clock });
    for (const [method, url] of [
      ['POST', '/api/dev/quests/complete'],
      ['POST', '/api/dev/quests/reset'],
      ['POST', '/api/dev/quests/open-chapter'],
      ['GET', '/api/dev/quests/c1_hq_3/sources'],
    ] as const) {
      expect((await prod.app.inject({ method, url })).statusCode).toBe(404);
    }
    prod.app.questRefresh.stop();
    await prod.close();
  });
});
