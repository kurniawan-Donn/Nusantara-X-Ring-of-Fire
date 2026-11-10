import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  cityStateSchema,
  createRng,
  decodeFog,
  gatherDurationMs,
  gatheredAfter,
  generateWorld,
  isCrossing,
  isRevealed,
  MARCH,
  reportsResponseSchema,
  scaleDuration,
  WORLD,
  worldResponseSchema,
  type CityState,
  type TilePoint,
  type UnitStack,
} from '@nusantarax/shared';
import { buildApp } from '../app';
import { syncWorld } from '../world/sync';
import { createTestContext, registerPlayer, TEST_JWT_SECRET, type TestContext } from '../test/context';

const world = generateWorld();
const T0 = new Date('2026-11-09T10:00:00.000Z');
const TIME_SCALE = 10;

let ctx: TestContext;
let clock: Date;
let cookie: string;
let playerId: string;
let cityId: string;
const fogEvents: { playerId: string; tiles: TilePoint[] }[] = [];

const advanceTo = (t: Date | string) => {
  clock = new Date(typeof t === 'string' ? Date.parse(t) : t.getTime());
};

async function newPlayer(username: string, faction = 'obsidian_order') {
  const { cookie: c } = await registerPlayer(ctx.app, username);
  await ctx.app.inject({ method: 'POST', url: '/api/me/faction', headers: { cookie: c }, payload: { faction } });
  const player = await ctx.prisma.player.findFirstOrThrow({ where: { username }, include: { city: true } });
  return { cookie: c, playerId: player.id, city: player.city! };
}

async function giveTroops(forCity: string, stacks: UnitStack[]) {
  for (const s of stacks) {
    await ctx.prisma.troops.upsert({
      where: { cityId_unitType_tier: { cityId: forCity, unitType: s.unitType, tier: s.tier } },
      create: { cityId: forCity, unitType: s.unitType, tier: s.tier, count: s.count },
      update: { count: s.count },
    });
  }
}

async function getCity(c = cookie): Promise<CityState> {
  return cityStateSchema.parse((await ctx.app.inject({ method: 'GET', url: '/api/city', headers: { cookie: c } })).json());
}

async function getWorld(c = cookie) {
  return worldResponseSchema.parse((await ctx.app.inject({ method: 'GET', url: '/api/world', headers: { cookie: c } })).json());
}

const send = (payload: object, c = cookie) => ctx.app.inject({ method: 'POST', url: '/api/marches', headers: { cookie: c }, payload });
const recall = (id: string, c = cookie) => ctx.app.inject({ method: 'POST', url: `/api/marches/${id}/recall`, headers: { cookie: c } });

/** Nearest resource point the player can see (inside the city's fog radius). */
async function nearestVisibleNode() {
  const w = await getWorld();
  const home = w.myCity!;
  return [...w.resourceNodes].sort((a, b) => Math.hypot(a.x - home.x, a.y - home.y) - Math.hypot(b.x - home.x, b.y - home.y))[0]!;
}

const run = () => ctx.app.scheduler.runOnce();

beforeEach(async () => {
  clock = T0;
  fogEvents.length = 0;
  ctx = await createTestContext({ world, rng: createRng(9), timeScale: TIME_SCALE, now: () => clock, devTools: true }, { seededWorld: true });
  ctx.app.notifyFog = (id, tiles) => fogEvents.push({ playerId: id, tiles });
  await syncWorld({ prisma: ctx.prisma, world, rng: createRng(1) });
  const p = await newPlayer('pengumpul');
  ({ cookie, playerId } = p);
  cityId = p.city.id;
  await giveTroops(cityId, [
    { unitType: 'infantry', tier: 1, count: 50 },
    { unitType: 'scout', tier: 1, count: 10 },
  ]);
});
afterEach(async () => {
  await ctx.close();
});

describe('gathering', () => {
  it('goes out, gathers min(carry, amount left), comes back and unloads into the warehouse', async () => {
    const node = await nearestVisibleNode();
    const sent = await send({ kind: 'gather', target: node, troops: [{ unitType: 'infantry', tier: 1, count: 20 }] });
    expect(sent.statusCode).toBe(200);
    let city = cityStateSchema.parse(sent.json());
    expect(city.troops.find((t) => t.unitType === 'infantry')?.count).toBe(30); // 20 left the city
    const march = city.marches[0]!;
    expect(march).toMatchObject({ kind: 'gather', status: 'outbound', target: { x: node.x, y: node.y } });
    expect(march.gather).toMatchObject({ resource: node.resource, level: node.level, amount: null });
    expect(Date.parse(march.endsAt)).toBe(T0.getTime() + march.times.at(-1)!);

    advanceTo(march.endsAt);
    await run();
    city = await getCity();
    const gathering = city.marches[0]!;
    expect(gathering.status).toBe('gathering');
    expect(gathering.gather?.amount).toBe(200); // carry 20 × 10 < amount left
    expect(Date.parse(gathering.endsAt) - Date.parse(march.endsAt)).toBe(gatherDurationMs(200, node.level, TIME_SCALE));

    advanceTo(gathering.endsAt);
    await run();
    city = await getCity();
    const returning = city.marches[0]!;
    expect(returning.status).toBe('returning');
    expect(returning.cargo[node.resource]).toBe(200);
    expect((await ctx.prisma.resourceNode.findUniqueOrThrow({ where: { id: node.id } })).amount).toBe(node.amount - 200);

    advanceTo(new Date(Date.parse(returning.endsAt) - 1));
    const before = (await getCity()).resources[node.resource];
    advanceTo(returning.endsAt);
    await run();
    city = await getCity();
    expect(city.marches).toEqual([]);
    expect(city.troops.find((t) => t.unitType === 'infantry')?.count).toBe(50);
    expect(city.resources[node.resource] - before).toBeGreaterThanOrEqual(200);
    expect(city.resources[node.resource] - before).toBeLessThan(201);

    const reports = reportsResponseSchema.parse((await ctx.app.inject({ method: 'GET', url: '/api/reports', headers: { cookie } })).json());
    expect(reports.unread).toBe(1);
    expect(reports.reports[0]!.data).toMatchObject({ kind: 'gather', amount: 200, resource: node.resource, recalled: false, pointGone: false });
    expect(city.unreadReports).toBe(1);
    expect((await ctx.app.inject({ method: 'POST', url: `/api/reports/${reports.reports[0]!.id}/read`, headers: { cookie } })).statusCode).toBe(204);
    expect((await getCity()).unreadReports).toBe(0);
  });

  it('fixes the amount from what is left at ARRIVAL (not at departure)', async () => {
    const node = await nearestVisibleNode();
    const city = cityStateSchema.parse((await send({ kind: 'gather', target: node, troops: [{ unitType: 'infantry', tier: 1, count: 20 }] })).json());
    // Someone (or something) changed the point while the march was on its way.
    await ctx.prisma.resourceNode.update({ where: { id: node.id }, data: { amount: 50 } });
    advanceTo(city.marches[0]!.endsAt);
    await run();
    const gathering = (await getCity()).marches[0]!;
    expect(gathering.gather?.amount).toBe(50);
    expect(Date.parse(gathering.endsAt) - Date.parse(city.marches[0]!.endsAt)).toBe(gatherDurationMs(50, node.level, TIME_SCALE));
  });

  it('a depleted point disappears and a new one appears in the same zone after 10 minutes', async () => {
    const node = await nearestVisibleNode();
    const { zone: nodeZone } = await ctx.prisma.resourceNode.findUniqueOrThrow({ where: { id: node.id } });
    const zoneCount = await ctx.prisma.resourceNode.count({ where: { zone: nodeZone } });
    await ctx.prisma.resourceNode.update({ where: { id: node.id }, data: { amount: 30 } });
    const city = cityStateSchema.parse((await send({ kind: 'gather', target: node, troops: [{ unitType: 'infantry', tier: 1, count: 20 }] })).json());
    advanceTo(city.marches[0]!.endsAt);
    await run();
    const gathering = (await getCity()).marches[0]!;
    advanceTo(gathering.endsAt);
    await run();
    expect(await ctx.prisma.resourceNode.findUnique({ where: { id: node.id } })).toBeNull();
    const respawn = await ctx.prisma.nodeRespawn.findFirstOrThrow();
    expect(respawn.dueAt.getTime() - Date.parse(gathering.endsAt)).toBe(scaleDuration(MARCH.nodeRespawnMs, TIME_SCALE));

    advanceTo(new Date(respawn.dueAt.getTime() - 1));
    await run();
    expect(await ctx.prisma.nodeRespawn.count()).toBe(1);
    advanceTo(respawn.dueAt);
    await run();
    expect(await ctx.prisma.nodeRespawn.count()).toBe(0);
    expect(respawn.zone).toBe(nodeZone);
    expect(await ctx.prisma.resourceNode.count({ where: { zone: nodeZone } })).toBe(zoneCount);
  });

  it('refuses occupied points, missing troops, and more than 2 marches (scouts count)', async () => {
    const node = await nearestVisibleNode();
    expect((await send({ kind: 'gather', target: node, troops: [{ unitType: 'infantry', tier: 1, count: 5 }] })).statusCode).toBe(200);
    const other = await newPlayer('saingan');
    await giveTroops(other.city.id, [{ unitType: 'infantry', tier: 1, count: 10 }]);
    // Another player cannot see that far — reveal it for the test, then try the same point.
    const { revealArea } = await import('../world/fog');
    await revealArea(ctx.prisma, other.playerId, [{ x: node.x, y: node.y }], world);
    const occupied = await send({ kind: 'gather', target: node, troops: [{ unitType: 'infantry', tier: 1, count: 5 }] }, other.cookie);
    expect(occupied.json()).toEqual({ error: 'march_blocked', reason: 'occupied' });

    expect((await send({ kind: 'gather', target: node, troops: [{ unitType: 'infantry', tier: 1, count: 999 }] })).json()).toMatchObject({ reason: 'exceeds_available' });
    expect((await send({ kind: 'scout', target: node, troops: [{ unitType: 'infantry', tier: 1, count: 1 }] })).json()).toMatchObject({ reason: 'scouts_only' });
    expect((await send({ kind: 'scout', target: { x: 60, y: 30 }, troops: [{ unitType: 'scout', tier: 1, count: 1 }] })).json()).toMatchObject({ reason: 'invalid_target' });

    expect((await send({ kind: 'scout', target: { x: node.x + 1, y: node.y }, troops: [{ unitType: 'scout', tier: 1, count: 1 }] })).statusCode).toBe(200);
    const third = await send({ kind: 'scout', target: { x: node.x, y: node.y + 1 }, troops: [{ unitType: 'scout', tier: 1, count: 1 }] });
    expect(third.json()).toEqual({ error: 'march_blocked', reason: 'max_marches' });
  });
});

describe('recall', () => {
  it('turns an outbound march around along the travelled path, taking the time already spent', async () => {
    const node = await nearestVisibleNode();
    const city = cityStateSchema.parse((await send({ kind: 'gather', target: node, troops: [{ unitType: 'infantry', tier: 1, count: 20 }] })).json());
    const out = city.marches[0]!;
    const half = Math.floor(out.times.at(-1)! / 2);
    advanceTo(new Date(T0.getTime() + half));
    const recalled = cityStateSchema.parse((await recall(out.id)).json()).marches[0]!;
    expect(recalled.status).toBe('returning');
    expect(recalled.path.at(-1)).toEqual(out.path[0]);
    expect(Date.parse(recalled.endsAt) - clock.getTime()).toBe(half);
    expect((await recall(out.id)).json()).toEqual({ error: 'already_returning' });
    expect((await recall('nope')).statusCode).toBe(404);

    advanceTo(recalled.endsAt);
    await run();
    const home = await getCity();
    expect(home.marches).toEqual([]);
    expect(home.troops.find((t) => t.unitType === 'infantry')?.count).toBe(50);
    const reports = reportsResponseSchema.parse((await ctx.app.inject({ method: 'GET', url: '/api/reports', headers: { cookie } })).json());
    expect(reports.reports[0]!.data).toMatchObject({ kind: 'gather', amount: 0, recalled: true, pointGone: false });
  });

  it('brings home what was gathered so far, taken from the point', async () => {
    const node = await nearestVisibleNode();
    const city = cityStateSchema.parse((await send({ kind: 'gather', target: node, troops: [{ unitType: 'infantry', tier: 1, count: 50 }] })).json());
    advanceTo(city.marches[0]!.endsAt);
    await run();
    const gathering = (await getCity()).marches[0]!;
    const elapsed = Math.floor((Date.parse(gathering.endsAt) - Date.parse(gathering.gather!.startedAt!)) / 3);
    advanceTo(new Date(Date.parse(gathering.gather!.startedAt!) + elapsed));
    const expected = gatheredAfter(elapsed, node.level, TIME_SCALE, gathering.gather!.amount!);
    expect(expected).toBeGreaterThan(0);
    const back = cityStateSchema.parse((await recall(gathering.id)).json()).marches[0]!;
    expect(back.status).toBe('returning');
    expect(back.cargo[node.resource]).toBe(expected);
    expect((await ctx.prisma.resourceNode.findUniqueOrThrow({ where: { id: node.id } })).amount).toBe(node.amount - expected);
  });
});

describe('scouting', () => {
  it('crosses to Sumbawa by port, reveals radius 6 at the target, files a report and comes back', async () => {
    const fort = WORLD.fortresses.find((f) => f.zone === 'sumbawa_west')!;
    const sent = await send({ kind: 'scout', target: { x: fort.x, y: fort.y }, troops: [{ unitType: 'scout', tier: 1, count: 2 }] });
    expect(sent.statusCode).toBe(200);
    const march = cityStateSchema.parse(sent.json()).marches[0]!;
    expect(march.path.some((p, i) => i > 0 && isCrossing(march.path[i - 1]!, p))).toBe(true);

    // Halfway: fog opened along the travelled path (radius 3), pushed as world:fog.
    advanceTo(new Date(T0.getTime() + Math.floor(march.times.at(-1)! / 2)));
    await run();
    expect(fogEvents.some((e) => e.playerId === playerId && e.tiles.length > 0)).toBe(true);

    advanceTo(march.endsAt);
    await run();
    const fog = decodeFog((await getWorld()).fog, world);
    expect(isRevealed(fog, world, fort.x + 6, fort.y)).toBe(true);
    expect(isRevealed(fog, world, fort.x + 8, fort.y)).toBe(false);
    for (const p of march.path) expect(isRevealed(fog, world, Math.round(p.x), Math.round(p.y))).toBe(true);
    expect((await getWorld()).fortresses.map((f) => f.zone)).toContain('sumbawa_west');

    const reports = reportsResponseSchema.parse((await ctx.app.inject({ method: 'GET', url: '/api/reports', headers: { cookie } })).json());
    expect(reports.reports[0]!.data).toMatchObject({ kind: 'scout', zone: 'sumbawa_west', fortress: { zone: 'sumbawa_west' }, city: null });

    const returning = (await getCity()).marches[0]!;
    expect(returning.status).toBe('returning');
    advanceTo(returning.endsAt);
    await run();
    expect((await getCity()).troops.find((t) => t.unitType === 'scout')?.count).toBe(10);
  });

  it('estimates a scouted city within ±10%', async () => {
    const target = await newPlayer('target');
    await giveTroops(target.city.id, [{ unitType: 'vehicle', tier: 1, count: 100 }]);
    const sent = await send({ kind: 'scout', target: { x: target.city.x!, y: target.city.y! }, troops: [{ unitType: 'scout', tier: 1, count: 1 }] });
    expect(sent.statusCode).toBe(200);
    advanceTo(cityStateSchema.parse(sent.json()).marches[0]!.endsAt);
    await run();
    const reports = reportsResponseSchema.parse((await ctx.app.inject({ method: 'GET', url: '/api/reports', headers: { cookie } })).json());
    const data = reports.reports[0]!.data;
    expect(data.kind).toBe('scout');
    if (data.kind !== 'scout' || !data.city) throw new Error('expected a city in the report');
    expect(data.city.username).toBe('target');
    const vehicles = data.city.troops.find((t) => t.unitType === 'vehicle')!.count;
    expect(vehicles).toBeGreaterThanOrEqual(90);
    expect(vehicles).toBeLessThanOrEqual(110);
  });
});

describe('server downtime', () => {
  it('a march that arrives, gathers and returns while the server is down is processed on startup', async () => {
    const node = await nearestVisibleNode();
    const city = cityStateSchema.parse((await send({ kind: 'gather', target: node, troops: [{ unitType: 'infantry', tier: 1, count: 20 }] })).json());
    const out = city.marches[0]!;
    await ctx.app.close();

    // Down long enough for the whole trip: there, gather, back.
    const trip = out.times.at(-1)! * 2 + gatherDurationMs(200, node.level, TIME_SCALE);
    advanceTo(new Date(T0.getTime() + trip + 5_000));

    const restarted = await buildApp({ prisma: ctx.prisma, timeScale: TIME_SCALE, jwtSecret: TEST_JWT_SECRET, now: () => clock, world, rng: createRng(2) });
    ctx.app = restarted;
    expect(await restarted.scheduler.runOnce()).toBeGreaterThanOrEqual(2);

    const after = await getCity();
    expect(after.marches).toEqual([]);
    expect(after.troops.find((t) => t.unitType === 'infantry')?.count).toBe(50);
    const reports = reportsResponseSchema.parse((await ctx.app.inject({ method: 'GET', url: '/api/reports', headers: { cookie } })).json());
    expect(reports.reports[0]!.data).toMatchObject({ kind: 'gather', amount: 200 });
    const fog = decodeFog((await getWorld()).fog, world);
    for (const p of out.path) expect(isRevealed(fog, world, p.x, p.y)).toBe(true);
  });
});

describe('marches on the world map', () => {
  it('shows own marches, and other players’ only when their path touches revealed tiles', async () => {
    const node = await nearestVisibleNode();
    await send({ kind: 'gather', target: node, troops: [{ unitType: 'infantry', tier: 1, count: 5 }] });
    expect((await getWorld()).marches).toEqual([expect.objectContaining({ isMine: true, kind: 'gather', status: 'outbound' })]);

    const other = await newPlayer('lain');
    await giveTroops(other.city.id, [{ unitType: 'scout', tier: 1, count: 1 }]);
    const fort = WORLD.fortresses.find((f) => f.zone === 'sumbawa_east')!;
    const theirs = cityStateSchema.parse((await send({ kind: 'scout', target: fort, troops: [{ unitType: 'scout', tier: 1, count: 1 }] }, other.cookie)).json()).marches[0]!;

    const fog = decodeFog((await getWorld()).fog, world);
    const touches = theirs.path.some((p) => isRevealed(fog, world, Math.round(p.x), Math.round(p.y)));
    expect((await getWorld()).marches.some((m) => m.username === 'lain')).toBe(touches);
  });
});
