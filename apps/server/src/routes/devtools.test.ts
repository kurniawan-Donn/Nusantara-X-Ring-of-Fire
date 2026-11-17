import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cityStateSchema, createRng, devMetricsSchema, generateWorld, type IncomingAttack, type UnitStack } from '@nusantarax/shared';
import { buildApp } from '../app';
import { serverMetrics } from '../metrics';
import { revealCircle } from '../world/fog';
import { syncWorld } from '../world/sync';
import { createTestContext, registerPlayer, sessionCookieFrom, TEST_JWT_SECRET, type TestContext } from '../test/context';
import { levelIn } from '../test/buildings';

const world = generateWorld();
const T0 = new Date('2026-11-10T10:00:00.000Z');

let ctx: TestContext;
let clock: Date;
let cookie: string;
let playerId: string;
let cityId: string;
const incoming: { playerId: string; attacks: IncomingAttack[] }[] = [];

const req = (method: 'GET' | 'POST' | 'PATCH', url: string, c = cookie, payload?: object) => ctx.app.inject({ method, url, headers: { cookie: c }, ...(payload ? { payload } : {}) });
const inf = (count: number, tier: 1 | 2 | 3 = 1): UnitStack => ({ unitType: 'infantry', tier, count });

beforeEach(async () => {
  clock = T0;
  incoming.length = 0;
  serverMetrics.reset();
  ctx = await createTestContext({ world, rng: createRng(3), timeScale: 10, now: () => clock, devTools: true }, { seededWorld: true });
  ctx.app.notifyIncoming = (id, attacks) => incoming.push({ playerId: id, attacks });
  await syncWorld({ prisma: ctx.prisma, world, rng: createRng(1) });
  ({ cookie } = await registerPlayer(ctx.app, 'pengembang'));
  await ctx.app.inject({ method: 'POST', url: '/api/me/faction', headers: { cookie }, payload: { faction: 'ember_clan' } });
  const p = await ctx.prisma.player.findFirstOrThrow({ where: { username: 'pengembang' }, include: { city: true } });
  playerId = p.id;
  cityId = p.city!.id;
});
afterEach(async () => {
  await ctx.close();
});

describe('dev tools (Phase 8)', () => {
  it('mark-bot marks only my own account', async () => {
    expect((await req('POST', '/api/dev/mark-bot')).json()).toEqual({ ok: true, isBot: true });
    expect((await ctx.prisma.player.findUniqueOrThrow({ where: { id: playerId } })).isBot).toBe(true);
    expect(await ctx.prisma.player.count({ where: { isBot: true } })).toBe(1);
  });

  it('finishes every timer of my city (upgrade, training, healing) but not marches', async () => {
    await req('POST', '/api/dev/resources', cookie, { food: 100_000, obsidian: 100_000, sulfur: 100_000, geothermal: 10_000 });
    await req('POST', '/api/city/plots/spear_barracks/build');
    let city = cityStateSchema.parse((await req('POST', '/api/dev/city/finish')).json().city);
    expect(levelIn(city.buildings, 'barracks')).toBe(1);
    expect(city.queues).toEqual([]);
    await req('POST', '/api/city/training', cookie, inf(40));
    await req('POST', `/api/city/buildings/${city.buildings.find((b) => b.key === 'hq')?.id}/upgrade`);
    const r = await req('POST', '/api/dev/city/finish');
    expect((r.json() as { finished: number }).finished).toBe(2);
    city = cityStateSchema.parse((r.json() as { city: unknown }).city);
    expect(city.troops.find((t) => t.unitType === 'infantry')?.count).toBe(40);
    expect(city.trainingQueue).toBeNull();
    expect(levelIn(city.buildings, 'hq')).toBe(2);
  });

  it('spawns a camp on a valid tile, refusing invalid or crowded tiles', async () => {
    const home = (await ctx.prisma.city.findUniqueOrThrow({ where: { id: cityId } }));
    let spawned: { x: number; y: number; level: number } | null = null;
    for (let d = 5; d < 12 && !spawned; d++) {
      for (const [dx, dy] of [[d, 0], [0, d], [-d, 0], [0, -d], [d, d], [-d, -d]] as const) {
        const r = await req('POST', '/api/dev/camps', cookie, { x: home.x! + dx, y: home.y! + dy, level: 4 });
        if (r.statusCode === 201) {
          spawned = r.json();
          break;
        }
      }
    }
    expect(spawned).toMatchObject({ level: 4 });
    expect(await ctx.prisma.ashCamp.findUnique({ where: { x_y: { x: spawned!.x, y: spawned!.y } } })).not.toBeNull();
    // The same tile again (now taken), and the sea, are refused.
    expect((await req('POST', '/api/dev/camps', cookie, { x: spawned!.x, y: spawned!.y, level: 1 })).json()).toMatchObject({ error: 'placement_failed' });
    expect((await req('POST', '/api/dev/camps', cookie, { x: 62, y: 30, level: 1 })).json()).toMatchObject({ error: 'placement_failed' });
    expect((await req('POST', '/api/dev/camps', cookie, { x: 10, y: 10, level: 9 })).statusCode).toBe(400);
  });

  it('metrics: requests per minute, catch-up and tick durations, marches', async () => {
    await req('GET', '/api/city');
    await ctx.app.scheduler.runOnce();
    const m = devMetricsSchema.parse((await req('GET', '/api/dev/metrics')).json());
    expect(m.requestsPerMinute).toBeGreaterThanOrEqual(2);
    expect(m.tick.total.count).toBeGreaterThanOrEqual(1);
    expect(m.tick.lastMinute.maxMs).toBeGreaterThanOrEqual(0);
    expect(m.players).toBe(1);
    expect(m.activeMarches).toBe(0);
  });

  it('sets the game time left on a queue and toggles the second build slot (Phase 11B-2)', async () => {
    await req('POST', '/api/dev/resources', cookie, { food: 100_000, obsidian: 100_000, sulfur: 100_000, geothermal: 10_000 });
    const opened = cityStateSchema.parse((await req('POST', '/api/dev/city/second-queue', cookie, { unlocked: true })).json());
    expect(opened.secondQueueUnlocked).toBe(true);
    await req('POST', '/api/city/plots/spear_barracks/build');
    await req('POST', `/api/city/buildings/${opened.buildings.find((b) => b.key === 'hq')?.id}/upgrade`);
    const set = cityStateSchema.parse((await req('POST', '/api/dev/city/queue-remaining', cookie, { queue: { kind: 'build', slot: 2 }, remainingGameSeconds: 600 })).json());
    // TIME_SCALE 10: 600 game s = 60 real s.
    expect(Date.parse(set.queues.find((q) => q.slot === 2)!.endsAt) - clock.getTime()).toBe(60_000);
    expect((await req('POST', '/api/dev/city/queue-remaining', cookie, { queue: { kind: 'train' }, remainingGameSeconds: 1 })).json()).toEqual({ error: 'queue_empty' });
    // Closing keeps the busy slot 2 running.
    const closed = cityStateSchema.parse((await req('POST', '/api/dev/city/second-queue', cookie, { unlocked: false })).json());
    expect(closed.secondQueueUnlocked).toBe(false);
    expect(closed.queues).toHaveLength(2);
  });

  it('none of them exist outside development (404)', async () => {
    const production = await buildApp({ prisma: ctx.prisma, timeScale: 1, jwtSecret: TEST_JWT_SECRET });
    try {
      for (const [method, url] of [
        ['POST', '/api/dev/mark-bot'],
        ['POST', '/api/dev/city/finish'],
        ['POST', '/api/dev/camps'],
        ['GET', '/api/dev/metrics'],
        ['POST', '/api/dev/stamina'],
        ['POST', '/api/dev/city/queue-remaining'],
        ['POST', '/api/dev/city/second-queue'],
        ['POST', '/api/dev/survivors'],
        ['POST', '/api/dev/survivors/next'],
        ['POST', '/api/dev/survivors/workers'],
        ['GET', '/api/dev/survivors/ledger'],
      ] as const) {
        expect((await production.inject({ method, url, headers: { cookie }, ...(method === 'POST' ? { payload: {} } : {}) })).statusCode, url).toBe(404);
      }
    } finally {
      await production.close();
    }
  });
});

describe('incoming attacks on an alliance fortress', () => {
  it('every member of the owning alliance sees the attack (with the fortress zone) and gets a push', async () => {
    // A bot alliance holds Sumbawa Barat with a garrison.
    const held = await req('POST', '/api/dev/alliances', cookie, { members: 2, zone: 'sumbawa_west', tag: 'HLD', fortressZone: 'sumbawa_west', garrison: [inf(30)] });
    expect(held.statusCode, held.body).toBe(201);
    const members = (held.json() as { members: { username: string }[] }).members.map((m) => m.username);
    // An attacker alliance (another bot alliance) in Sumbawa.
    const atk = await req('POST', '/api/dev/alliances', cookie, { members: 1, zone: 'sumbawa_west', tag: 'ATK', troops: [inf(500, 2)] });
    const attackerName = (atk.json() as { members: { username: string }[] }).members[0]!.username;
    const login = await req('POST', '/api/dev/impersonate', cookie, { username: attackerName });
    const attacker = sessionCookieFrom(login);
    const fort = await ctx.prisma.fortress.findUniqueOrThrow({ where: { zone: 'sumbawa_west' } });
    const attackerId = (await ctx.prisma.player.findFirstOrThrow({ where: { username: attackerName } })).id;
    await revealCircle(ctx.prisma, attackerId, fort, 1, world);

    const sent = await req('POST', '/api/marches', attacker, { kind: 'attack', target: { x: fort.x, y: fort.y }, troops: [inf(100, 2)] });
    expect(sent.statusCode, sent.body).toBe(200);
    for (const name of members) {
      const login2 = await req('POST', '/api/dev/impersonate', cookie, { username: name });
      const city = cityStateSchema.parse((await req('GET', '/api/city', sessionCookieFrom(login2))).json());
      expect(city.incomingAttacks).toEqual([expect.objectContaining({ attacker: expect.objectContaining({ username: attackerName }), target: { kind: 'fortress', zone: 'sumbawa_west' } })]);
    }
    const pushed = new Set(incoming.map((e) => e.playerId));
    const memberIds = (await ctx.prisma.player.findMany({ where: { username: { in: members } } })).map((p) => p.id);
    for (const id of memberIds) expect(pushed.has(id)).toBe(true);

    // After the battle the attack is gone from their lists.
    const m = cityStateSchema.parse(sent.json()).marches[0]!;
    clock = new Date(m.endsAt);
    await ctx.app.scheduler.runOnce();
    const login3 = await req('POST', '/api/dev/impersonate', cookie, { username: members[0]! });
    expect(cityStateSchema.parse((await req('GET', '/api/city', sessionCookieFrom(login3))).json()).incomingAttacks).toEqual([]);
  });
});
