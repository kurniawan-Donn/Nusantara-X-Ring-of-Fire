import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  applyEruptionLoss,
  carryCapacity,
  cityStateSchema,
  createRng,
  ERUPTION,
  eruptionAreaTiles,
  eruptionTimeline,
  gatherDurationMs,
  gatheredAfter,
  generateWorld,
  isInEruptionArea,
  isValidMaterialSpot,
  lossTickAt,
  marchPositionAt,
  nextEruptionStart,
  reportsResponseSchema,
  scaleDuration,
  WORLD,
  type CityState,
  type EruptionChangedEvent,
  type EruptionTimes,
  type TilePoint,
  type UnitStack,
} from '@nusantarax/shared';
import { createTestContext, registerPlayer, type TestContext } from '../test/context';
import { syncWorld } from './sync';
import { createEruption, ensureEruptionSchedule } from './eruption';
import { GARRISON_ENDS_AT } from './fortress';
import { setBuilding } from '../test/buildings';

const world = generateWorld();
const TS = 10;
const T0 = new Date('2026-11-10T10:00:00.000Z');
/** Eruption start used by most tests: 60 s (real) after T0. */
const START = T0.getTime() + 60_000;
const TICK = scaleDuration(ERUPTION.lossTickMs, TS);
const C = ERUPTION.center;

let ctx: TestContext;
let clock: Date;
const events: EruptionChangedEvent[] = [];

const runAt = async (t: number) => {
  clock = new Date(t);
  return ctx.app.scheduler.runOnce();
};

async function newPlayer(username: string) {
  const { cookie } = await registerPlayer(ctx.app, username);
  await ctx.app.inject({ method: 'POST', url: '/api/me/faction', headers: { cookie }, payload: { faction: 'obsidian_order' } });
  const player = await ctx.prisma.player.findFirstOrThrow({ where: { username }, include: { city: true } });
  return { cookie, playerId: player.id, cityId: player.city!.id };
}

async function schedule(startsAt = START, skipWarning = false): Promise<EruptionTimes> {
  const times = eruptionTimeline(startsAt, TS, skipWarning);
  await ctx.prisma.$transaction((tx) => createEruption(tx, times));
  return times;
}

interface InsertMarch {
  owner: { playerId: string; cityId: string };
  kind?: string;
  status: string;
  troops: UnitStack[];
  path: TilePoint[];
  times: number[];
  startsAt: number;
  endsAt: number;
  target: TilePoint;
  extra?: Record<string, unknown>;
}

function insertMarch(m: InsertMarch) {
  return ctx.prisma.march.create({
    data: {
      playerId: m.owner.playerId,
      cityId: m.owner.cityId,
      kind: m.kind ?? 'scout',
      status: m.status,
      troops: JSON.stringify(m.troops),
      path: JSON.stringify(m.path),
      times: JSON.stringify(m.times),
      startsAt: new Date(m.startsAt),
      endsAt: new Date(m.endsAt),
      targetX: m.target.x,
      targetY: m.target.y,
      ...m.extra,
    },
  });
}

const parseTroops = (json: string) => JSON.parse(json) as UnitStack[];
const count = (stacks: UnitStack[]) => stacks.reduce((s, x) => s + x.count, 0);

async function reports(cookie: string) {
  return reportsResponseSchema.parse((await ctx.app.inject({ method: 'GET', url: '/api/reports', headers: { cookie } })).json()).reports;
}

async function getCity(cookie: string): Promise<CityState> {
  return cityStateSchema.parse((await ctx.app.inject({ method: 'GET', url: '/api/city', headers: { cookie } })).json());
}

/** A free tile inside the area where a resource point may stand. */
async function freeAreaSpot(skip = 0): Promise<TilePoint> {
  const taken = await ctx.prisma.resourceNode.findMany({ select: { x: true, y: true } });
  const spots = eruptionAreaTiles(world).filter((p) => isValidMaterialSpot(world, p) && !taken.some((t) => t.x === p.x && t.y === p.y));
  return spots[skip * 7]!;
}

/** Straight route west → east through the peak, 1 tile per 1.5 s; started 9 s before the eruption. */
function passingRoute(startsAt = START - 9_000) {
  const path = Array.from({ length: 61 }, (_, i) => ({ x: C.x - 30 + i, y: C.y }));
  const times = path.map((_, i) => i * 1_500);
  return { path, times, startsAt, endsAt: startsAt + times.at(-1)!, target: path.at(-1)! };
}

/** What the pure rules say a march loses over an eruption (positions per tick). */
function expectedLoss(route: { path: TilePoint[]; times: number[]; startsAt: number; target: TilePoint }, status: string, troops: UnitStack[], start = START) {
  let current = troops;
  let pending = 0;
  let lost = 0;
  const inside: number[] = [];
  for (let k = 1; k <= 10; k++) {
    const pos = marchPositionAt({ status, ...route }, lossTickAt(start, k, TS));
    if (!isInEruptionArea(world, pos.x, pos.y)) continue;
    inside.push(k);
    const r = applyEruptionLoss(current, pending);
    current = r.troops;
    pending = r.pending;
    lost += count(r.lost);
  }
  return { lost, inside };
}

beforeEach(async () => {
  clock = T0;
  events.length = 0;
  ctx = await createTestContext({ world, rng: createRng(5), timeScale: TS, now: () => clock, devTools: true }, { seededWorld: true });
  ctx.app.notifyEruption = (e) => events.push(e);
  await syncWorld({ prisma: ctx.prisma, world, rng: createRng(1) });
});
afterEach(async () => {
  await ctx.close();
});

describe('schedule and stages', () => {
  it('schedules the first eruption once, then walks warning → eruption → Material → idle and chains the next cycle', async () => {
    await ctx.prisma.$transaction((tx) => ensureEruptionSchedule(tx, T0, TS));
    await ctx.prisma.$transaction((tx) => ensureEruptionSchedule(tx, T0, TS));
    const rows = await ctx.prisma.eruption.findMany();
    expect(rows).toHaveLength(1);
    const t = eruptionTimeline(T0.getTime() + scaleDuration(ERUPTION.firstDelayMs, TS), TS);
    expect(rows[0]).toMatchObject({ stage: 'scheduled', startsAt: new Date(t.startsAt), warningAt: new Date(t.warningAt) });

    const p = await newPlayer('pengamat');
    expect((await getCity(p.cookie)).eruption).toMatchObject({ stage: 'idle', nextWarningAt: new Date(t.warningAt).toISOString(), cityInArea: false });

    await runAt(t.warningAt - 1);
    expect(events).toEqual([]);
    await runAt(t.warningAt);
    expect(events.at(-1)?.stage).toBe('warning');
    expect((await getCity(p.cookie)).eruption).toMatchObject({ stage: 'warning', stageEndsAt: new Date(t.startsAt).toISOString() });
    await runAt(t.startsAt);
    expect(events.at(-1)?.stage).toBe('eruption');
    await runAt(t.endsAt);
    expect(events.at(-1)?.stage).toBe('aftermath');
    expect(events.at(-1)?.eruption.stage).toBe('aftermath');
    // The next cycle exists from the end of the eruption on.
    const next = eruptionTimeline(nextEruptionStart(t.startsAt, TS), TS);
    expect(await ctx.prisma.eruption.count({ where: { startsAt: new Date(next.startsAt), stage: 'scheduled' } })).toBe(1);
    await runAt(t.materialEndsAt);
    expect(events.at(-1)?.stage).toBe('idle');
    expect(events.map((e) => e.stage)).toEqual(['warning', 'eruption', 'aftermath', 'idle']);
    // Finished, and no city or gatherer in the area still needs it: removed by the clean-up.
    expect(await ctx.prisma.eruption.findFirst({ where: { startsAt: new Date(t.startsAt) } })).toBeNull();
  });
});

describe('troop losses per game minute', () => {
  it('a march only passing through loses troops only on the minutes it is in the area, then gets one report', async () => {
    await schedule();
    const p = await newPlayer('pelintas');
    const troops: UnitStack[] = [
      { unitType: 'infantry', tier: 1, count: 100 },
      { unitType: 'scout', tier: 1, count: 5 },
    ];
    const route = passingRoute();
    const m = await insertMarch({ owner: p, status: 'outbound', troops, ...route });
    const far = await insertMarch({
      owner: p,
      status: 'outbound',
      troops,
      path: [
        { x: 10, y: 40 },
        { x: 20, y: 40 },
      ],
      times: [0, 600_000],
      startsAt: START - 9_000,
      endsAt: START + 591_000,
      target: { x: 20, y: 40 },
    });
    const expected = expectedLoss(route, 'outbound', troops);
    expect(expected.inside.length).toBeGreaterThan(2);
    expect(expected.inside.length).toBeLessThan(10);

    // Minute by minute: nothing before the march enters the area.
    await runAt(lossTickAt(START, 1, TS));
    expect(count(parseTroops((await ctx.prisma.march.findUniqueOrThrow({ where: { id: m.id } })).troops))).toBe(105);

    await runAt(START + scaleDuration(ERUPTION.eruptionMs, TS));
    const after = await ctx.prisma.march.findUniqueOrThrow({ where: { id: m.id } });
    const left = parseTroops(after.troops);
    expect(100 - (left.find((s) => s.unitType === 'infantry')?.count ?? 0)).toBe(expected.lost);
    expect(left.find((s) => s.unitType === 'scout')?.count).toBe(5); // scouts are spared
    expect(count(parseTroops(after.wounded))).toBe(expected.lost); // losses ride home as wounded
    expect(after.eruptionLosses).toBe('[]'); // flushed into the report
    expect(after.eruptionPending).toBe(0);
    expect(count(parseTroops((await ctx.prisma.march.findUniqueOrThrow({ where: { id: far.id } })).troops))).toBe(105);

    const list = await reports(p.cookie);
    const loss = list.filter((r) => r.data.kind === 'eruption_loss');
    expect(loss).toHaveLength(1);
    expect(loss[0]!.data).toMatchObject({ kind: 'eruption_loss', garrison: false, lost: [{ unitType: 'infantry', tier: 1, count: expected.lost }] });
  });

  it('a garrison at the Tambora fortress sends its losses straight to the hospital', async () => {
    await schedule();
    const p = await newPlayer('penjaga');
    await setBuilding(ctx.prisma, p.cityId, 'field_hospital', 5);
    const fort = WORLD.fortresses.find((f) => f.zone === 'tambora')!;
    expect(isInEruptionArea(world, fort.x, fort.y)).toBe(true);
    const troops: UnitStack[] = [{ unitType: 'infantry', tier: 2, count: 300 }];
    const m = await insertMarch({
      owner: p,
      kind: 'garrison',
      status: 'garrison',
      troops,
      path: [{ x: fort.x - 3, y: fort.y }, fort],
      times: [0, 1000],
      startsAt: T0.getTime(),
      endsAt: GARRISON_ENDS_AT.getTime(),
      target: fort,
      extra: { targetKind: 'fortress' },
    });
    const expected = expectedLoss({ path: [fort], times: [0], startsAt: 0, target: fort }, 'garrison', troops);
    expect(expected.inside).toHaveLength(10);

    await runAt(START + scaleDuration(ERUPTION.eruptionMs, TS));
    const row = await ctx.prisma.march.findUniqueOrThrow({ where: { id: m.id } });
    expect(count(parseTroops(row.troops))).toBe(300 - expected.lost);
    expect(row.wounded).toBe('[]');
    const city = await getCity(p.cookie);
    expect(city.troops.find((t) => t.unitType === 'infantry' && t.tier === 2)?.wounded).toBe(expected.lost);
    const loss = (await reports(p.cookie)).find((r) => r.data.kind === 'eruption_loss');
    expect(loss?.data).toMatchObject({ garrison: true, lost: [{ unitType: 'infantry', tier: 2, count: expected.lost }], noBed: [] });
  });

  it('a march arriving home mid-eruption gets its report on arrival', async () => {
    await schedule();
    const p = await newPlayer('pulang');
    const inside = eruptionAreaTiles(world).find((t) => Math.hypot(t.x - C.x, t.y - C.y) < 3)!;
    // Returning and standing inside the area until it arrives home 4 ticks into the eruption.
    await insertMarch({
      owner: p,
      status: 'returning',
      troops: [{ unitType: 'infantry', tier: 1, count: 100 }],
      path: [inside, inside],
      times: [0, START + 4 * TICK + 1 - (START - 1000)],
      startsAt: START - 1000,
      endsAt: START + 4 * TICK + 1,
      target: inside,
    });
    await runAt(START + scaleDuration(ERUPTION.eruptionMs, TS));
    expect(await ctx.prisma.march.count()).toBe(0);
    const loss = (await reports(p.cookie)).filter((r) => r.data.kind === 'eruption_loss');
    expect(loss).toHaveLength(1);
    // Four ticks before it got home: 2 (98), 1.96→1 (97, .96), 2.90→2 (95, .90), 2.80→2 (93).
    expect(loss[0]!.data).toMatchObject({ lost: [{ unitType: 'infantry', tier: 1, count: 7 }] });
  });
});

describe('gathering during an eruption', () => {
  async function gatherer(spot: TilePoint, opts: { amount: number; startedAt: number; count?: number; resource?: string; nodeAmount?: number; eruptionId?: string | null }) {
    const p = await newPlayer(`kumpul_${spot.x}_${spot.y}`);
    const node = await ctx.prisma.resourceNode.create({
      data: { x: spot.x, y: spot.y, zone: 'tambora', resource: opts.resource ?? 'obsidian', level: 6, amount: opts.nodeAmount ?? 50_000, maxAmount: 50_000, eruptionId: opts.eruptionId ?? null },
    });
    const duration = gatherDurationMs(opts.amount, 6, TS);
    const m = await insertMarch({
      owner: p,
      kind: 'gather',
      status: 'gathering',
      troops: [{ unitType: 'infantry', tier: 1, count: opts.count ?? 100 }],
      path: [{ x: spot.x - 5, y: spot.y }, spot],
      times: [0, 5_000],
      startsAt: opts.startedAt - 5_000,
      endsAt: opts.startedAt + duration,
      target: spot,
      extra: { nodeId: node.id, gatherResource: opts.resource ?? 'obsidian', gatherLevel: 6, gatherAmount: opts.amount, gatherStartedAt: new Date(opts.startedAt) },
    });
    return { p, node, m, duration };
  }

  it('progress stops during the eruption and the end time moves back by the overlap; recall brings only what was gathered', async () => {
    const t = await schedule();
    const spot = await freeAreaSpot();
    const startedAt = START - 20_000;
    const { p, m, duration } = await gatherer(spot, { amount: 1000, startedAt });
    expect(startedAt + duration).toBeGreaterThan(START); // overlaps the eruption
    const p2 = await gatherer(await freeAreaSpot(1), { amount: 1000, startedAt });

    await runAt(START);
    const moved = await ctx.prisma.march.findUniqueOrThrow({ where: { id: m.id } });
    expect(moved.endsAt.getTime()).toBe(startedAt + duration + (t.endsAt - t.startsAt));

    // Recall in the middle of the eruption: only the 20 s before it count.
    await runAt(START + 30_000);
    const r = await ctx.app.inject({ method: 'POST', url: `/api/marches/${m.id}/recall`, headers: { cookie: p.cookie } });
    expect(r.statusCode).toBe(200);
    const row = await ctx.prisma.march.findUniqueOrThrow({ where: { id: m.id } });
    expect(row.cargoObsidian).toBe(gatheredAfter(20_000, 6, TS, 1000));
    expect(row.cargoObsidian).toBeGreaterThan(0);

    // The client sees the pause too.
    const view = (await getCity(p2.p.cookie)).marches[0]!;
    expect(view.gather?.pauses).toEqual([{ from: new Date(t.startsAt).toISOString(), to: new Date(t.endsAt).toISOString() }]);
  });

  it('a gatherer arriving during the eruption waits until it ends', async () => {
    const t = await schedule();
    const spot = await freeAreaSpot();
    const p = await newPlayer('telat');
    const node = await ctx.prisma.resourceNode.create({ data: { x: spot.x, y: spot.y, zone: 'tambora', resource: 'geothermal', level: 6, amount: 50_000, maxAmount: 50_000 } });
    const arrive = START + 15_000;
    const m = await insertMarch({
      owner: p,
      kind: 'gather',
      status: 'outbound',
      troops: [{ unitType: 'infantry', tier: 1, count: 50 }],
      path: [spot, spot],
      times: [0, 1_000],
      startsAt: arrive - 1_000,
      endsAt: arrive,
      target: spot,
      extra: { nodeId: node.id, gatherResource: 'geothermal', gatherLevel: 6 },
    });
    await runAt(arrive);
    const row = await ctx.prisma.march.findUniqueOrThrow({ where: { id: m.id } });
    expect(row.status).toBe('gathering');
    expect(row.endsAt.getTime()).toBe(t.endsAt + gatherDurationMs(row.gatherAmount!, 6, TS));
  });

  it('a gatherer that lost troops brings home at most its remaining carry capacity; the rest stays in the point', async () => {
    const spot = { x: 30, y: 40 }; // outside the area; capacity alone matters here
    const p = await newPlayer('angkut');
    const node = await ctx.prisma.resourceNode.create({ data: { x: spot.x, y: spot.y, zone: 'lombok_west', resource: 'food', level: 1, amount: 50_000, maxAmount: 50_000 } });
    const troops: UnitStack[] = [{ unitType: 'infantry', tier: 1, count: 10 }];
    const capacity = carryCapacity(troops, { carryCapacityMultiplier: 1 });
    const amount = capacity + 300; // fixed on arrival with a bigger march
    const startedAt = T0.getTime();
    const m = await insertMarch({
      owner: p,
      kind: 'gather',
      status: 'gathering',
      troops,
      path: [{ x: 25, y: 40 }, spot],
      times: [0, 1_000],
      startsAt: startedAt - 1_000,
      endsAt: startedAt + gatherDurationMs(amount, 1, TS),
      target: spot,
      extra: { nodeId: node.id, gatherResource: 'food', gatherLevel: 1, gatherAmount: amount, gatherStartedAt: new Date(startedAt) },
    });
    await runAt(startedAt + gatherDurationMs(amount, 1, TS));
    const row = await ctx.prisma.march.findUniqueOrThrow({ where: { id: m.id } });
    expect(row.status).toBe('returning');
    expect(row.cargoFood).toBe(capacity);
    expect((await ctx.prisma.resourceNode.findUniqueOrThrow({ where: { id: node.id } })).amount).toBe(50_000 - capacity);
  });
});

describe('city production', () => {
  it('a city inside the area produces −50% only during the eruption (per time segment)', async () => {
    const t = await schedule();
    const inside = await newPlayer('kaldera');
    const outside = await newPlayer('lombok');
    const spot = eruptionAreaTiles(world).find((p) => Math.hypot(p.x - C.x, p.y - C.y) > 6 && isValidMaterialSpot(world, p))!;
    await ctx.prisma.city.update({ where: { id: inside.cityId }, data: { x: spot.x, y: spot.y, zone: 'tambora' } });
    const from = t.warningAt;
    for (const id of [inside.cityId, outside.cityId]) {
      await ctx.prisma.resources.update({ where: { cityId: id }, data: { food: 0, obsidian: 0, sulfur: 0, geothermal: 0, lastUpdatedAt: new Date(from) } });
    }
    expect((await getCity(inside.cookie)).eruption.cityInArea).toBe(true);
    clock = new Date(t.materialEndsAt);
    const a = await getCity(inside.cookie);
    const b = await getCity(outside.cookie);
    expect(a.productionPerHour.food).toBe(b.productionPerHour.food);
    const hours = (ms: number) => (ms * TS) / 3_600_000;
    const perHour = b.productionPerHour.food;
    expect(b.resources.food).toBeCloseTo(perHour * hours(t.materialEndsAt - from), 6);
    expect(a.resources.food).toBeCloseTo(perHour * hours(t.materialEndsAt - from) - 0.5 * perHour * hours(t.endsAt - t.startsAt), 6);
  });
});

describe('Eruption Material', () => {
  it('6 points appear in the area after the eruption, vanish after 20 minutes, and their gatherers come home with what they gathered', async () => {
    const t = await schedule();
    const p = await newPlayer('material');
    await runAt(t.endsAt);
    const row = await ctx.prisma.eruption.findFirstOrThrow({ where: { startsAt: new Date(t.startsAt) } });
    const nodes = await ctx.prisma.resourceNode.findMany({ where: { eruptionId: row.id } });
    expect(nodes).toHaveLength(ERUPTION.material.count);
    for (const n of nodes) {
      expect(isValidMaterialSpot(world, n)).toBe(true);
      expect(n).toMatchObject({ level: ERUPTION.material.level, amount: ERUPTION.material.amount, expiresAt: new Date(t.materialEndsAt) });
      expect(['obsidian', 'geothermal']).toContain(n.resource);
    }

    // Someone gathers at one of them until it vanishes.
    const node = nodes[0]!;
    const startedAt = t.endsAt + 10_000;
    const m = await insertMarch({
      owner: p,
      kind: 'gather',
      status: 'gathering',
      troops: [{ unitType: 'infantry', tier: 1, count: 2000 }],
      path: [{ x: node.x - 2, y: node.y }, node],
      times: [0, 2_000],
      startsAt: startedAt - 2_000,
      endsAt: startedAt + 10_000_000,
      target: node,
      extra: { nodeId: node.id, gatherResource: node.resource, gatherLevel: node.level, gatherAmount: 20_000, gatherStartedAt: new Date(startedAt) },
    });
    await runAt(t.materialEndsAt);
    expect(await ctx.prisma.resourceNode.count({ where: { eruptionId: row.id } })).toBe(0);
    const back = await ctx.prisma.march.findUniqueOrThrow({ where: { id: m.id } });
    expect(back).toMatchObject({ status: 'returning', pointExpired: true, nodeId: null });
    const expected = gatheredAfter(t.materialEndsAt - startedAt, node.level, TS, 20_000);
    expect(back.cargoObsidian + back.cargoGeothermal).toBe(expected);
    expect(expected).toBeGreaterThan(0);

    await runAt(back.endsAt.getTime());
    const gather = (await reports(p.cookie)).find((r) => r.data.kind === 'gather');
    expect(gather?.data).toMatchObject({ pointExpired: true, amount: expected, recalled: false, pointGone: false });
    // No respawn is queued for Material.
    expect(await ctx.prisma.nodeRespawn.count()).toBe(0);
  });

  it('depleted Material is not replaced, and the world view marks Material points', async () => {
    const t = await schedule();
    await runAt(t.endsAt);
    const node = (await ctx.prisma.resourceNode.findFirstOrThrow({ where: { eruptionId: { not: null } } }));
    const p = await newPlayer('habis');
    await ctx.prisma.resourceNode.update({ where: { id: node.id }, data: { amount: 100 } });
    const startedAt = t.endsAt + 1_000;
    await insertMarch({
      owner: p,
      kind: 'gather',
      status: 'gathering',
      troops: [{ unitType: 'infantry', tier: 1, count: 100 }],
      path: [node, node],
      times: [0, 1],
      startsAt: startedAt,
      endsAt: startedAt + gatherDurationMs(100, node.level, TS),
      target: node,
      extra: { nodeId: node.id, gatherResource: node.resource, gatherLevel: node.level, gatherAmount: 100, gatherStartedAt: new Date(startedAt), gatherMaterial: true },
    });
    // Reveal the area for the viewer.
    await ctx.app.inject({ method: 'POST', url: '/api/dev/city/move', headers: { cookie: p.cookie }, payload: { x: node.x + 4, y: node.y + 4 } });
    const w = (await ctx.app.inject({ method: 'GET', url: '/api/world', headers: { cookie: p.cookie } })).json() as { resourceNodes: { id: string; material: { expiresAt: string } | null }[] };
    const seen = w.resourceNodes.find((n) => n.id === node.id);
    if (seen) expect(seen.material).toEqual({ expiresAt: new Date(t.materialEndsAt).toISOString() });
    expect(w.resourceNodes.filter((n) => n.material === null).length).toBeGreaterThan(0);

    await runAt(startedAt + gatherDurationMs(100, node.level, TS));
    expect(await ctx.prisma.resourceNode.findUnique({ where: { id: node.id } })).toBeNull();
    expect(await ctx.prisma.nodeRespawn.count()).toBe(0);

    // Material brought home in full: two Ember chests (Phase 11B-1), listed in the gather report.
    const home = await ctx.prisma.march.findFirstOrThrow({ where: { playerId: p.playerId } });
    await runAt(home.endsAt.getTime());
    const ember = await ctx.prisma.inventoryItem.findFirst({ where: { playerId: p.playerId, itemId: 'chest_ember' } });
    expect(ember?.quantity).toBe(2);
    const gather = (await ctx.prisma.report.findMany({ where: { playerId: p.playerId, kind: 'gather' } })).map((r) => JSON.parse(r.data) as { items: unknown });
    expect(gather.at(-1)?.items).toEqual([{ itemId: 'chest_ember', count: 2 }]);
  });
});

describe('eruptions while the server was down', () => {
  it('processes every missed stage in order when the server comes back', async () => {
    const t = await schedule();
    const p = await newPlayer('tidur');
    const garrisonFort = WORLD.fortresses.find((f) => f.zone === 'tambora')!;
    const m = await insertMarch({
      owner: p,
      kind: 'garrison',
      status: 'garrison',
      troops: [{ unitType: 'infantry', tier: 1, count: 1000 }],
      path: [garrisonFort, garrisonFort],
      times: [0, 1],
      startsAt: T0.getTime(),
      endsAt: GARRISON_ENDS_AT.getTime(),
      target: garrisonFort,
      extra: { targetKind: 'fortress' },
    });
    // Down for two and a half cycles: two full eruptions passed, the third is in its warning.
    const second = nextEruptionStart(t.startsAt, TS);
    const third = nextEruptionStart(second, TS);
    const back = third - scaleDuration(ERUPTION.warningMs, TS) + 1_000;
    await runAt(back);

    // Both past cycles ran to the end (then were cleaned up: nothing in the area needs them), the third is in its warning.
    const rows = await ctx.prisma.eruption.findMany({ orderBy: { startsAt: 'asc' } });
    expect(rows.map((r) => [r.startsAt.getTime(), r.stage])).toEqual([[third, 'warning']]);
    // Material of both past cycles came and went.
    expect(await ctx.prisma.resourceNode.count({ where: { eruptionId: { not: null } } })).toBe(0);
    // Two eruptions × 10 ticks on the garrison, each with its own report.
    let troops: UnitStack[] = [{ unitType: 'infantry', tier: 1, count: 1000 }];
    let lost = 0;
    for (let e = 0; e < 2; e++) {
      let pending = 0;
      for (let k = 0; k < 10; k++) {
        const r = applyEruptionLoss(troops, pending);
        troops = r.troops;
        pending = r.pending;
        lost += count(r.lost);
      }
    }
    expect(count(parseTroops((await ctx.prisma.march.findUniqueOrThrow({ where: { id: m.id } })).troops))).toBe(1000 - lost);
    expect((await reports(p.cookie)).filter((r) => r.data.kind === 'eruption_loss')).toHaveLength(2);
    expect(events.at(-1)?.stage).toBe('warning');
  });
});

describe('clean-up of finished cycles (Phase 10A)', () => {
  it('keeps a finished cycle while a city in the area still needs it for production, then removes it', async () => {
    const t = await schedule();
    const inside = await newPlayer('kota_lama');
    const spot = eruptionAreaTiles(world).find((p) => Math.hypot(p.x - C.x, p.y - C.y) > 6 && isValidMaterialSpot(world, p))!;
    await ctx.prisma.city.update({ where: { id: inside.cityId }, data: { x: spot.x, y: spot.y, zone: 'tambora' } });
    // Not caught up since before the eruption (an inactive player).
    await ctx.prisma.resources.update({ where: { cityId: inside.cityId }, data: { food: 0, lastUpdatedAt: new Date(t.warningAt) } });

    await runAt(t.materialEndsAt);
    expect(await ctx.prisma.eruption.count({ where: { startsAt: new Date(t.startsAt), stage: 'done' } })).toBe(1);

    // The city is read (caught up past the eruption) and still gets its −50% segment right.
    const outside = await newPlayer('kota_luar');
    await ctx.prisma.resources.update({ where: { cityId: outside.cityId }, data: { food: 0, lastUpdatedAt: new Date(t.warningAt) } });
    const a = await getCity(inside.cookie);
    const b = await getCity(outside.cookie);
    const hours = (ms: number) => (ms * TS) / 3_600_000;
    const perHour = b.productionPerHour.food;
    expect(a.resources.food).toBeCloseTo(b.resources.food - 0.5 * perHour * hours(t.endsAt - t.startsAt), 6);

    // The next cycle finishes: now nobody needs the old one.
    const next = eruptionTimeline(nextEruptionStart(t.startsAt, TS), TS);
    await runAt(next.materialEndsAt);
    expect(await ctx.prisma.eruption.count({ where: { startsAt: new Date(t.startsAt) } })).toBe(0);
  });

  it('keeps a finished cycle while a gatherer that started before it is still gathering in the area', async () => {
    const t = await schedule();
    const p = await newPlayer('kumpul_lama');
    const spot = await freeAreaSpot();
    const node = await ctx.prisma.resourceNode.create({ data: { x: spot.x, y: spot.y, zone: 'tambora', resource: 'obsidian', level: 1, amount: 1_000_000, maxAmount: 1_000_000 } });
    const startedAt = t.startsAt - 5_000;
    await insertMarch({
      owner: p,
      kind: 'gather',
      status: 'gathering',
      troops: [{ unitType: 'infantry', tier: 1, count: 100 }],
      path: [spot, spot],
      times: [0, 1],
      startsAt: startedAt,
      endsAt: startedAt + 10_000_000,
      target: spot,
      extra: { nodeId: node.id, gatherResource: 'obsidian', gatherLevel: 1, gatherAmount: 900_000, gatherStartedAt: new Date(startedAt) },
    });
    await runAt(t.materialEndsAt);
    expect(await ctx.prisma.eruption.count({ where: { startsAt: new Date(t.startsAt) } })).toBe(1);
  });
});

describe('dev: trigger an eruption', () => {
  const trigger = (cookie: string, payload: object = {}) => ctx.app.inject({ method: 'POST', url: '/api/dev/eruption', headers: { cookie }, payload });

  it('starts the warning now (or the eruption with skipWarning) and refuses while one is running', async () => {
    await ctx.prisma.$transaction((tx) => ensureEruptionSchedule(tx, T0, TS));
    const p = await newPlayer('dev_letusan');
    const r = await trigger(p.cookie);
    expect(r.statusCode).toBe(200);
    expect(r.json().eruption).toMatchObject({ stage: 'warning' });
    // The old schedule was replaced by the triggered cycle.
    expect((await ctx.prisma.eruption.findMany({ where: { stage: 'scheduled' } })).map((e) => e.warningAt.getTime())).toEqual([T0.getTime()]);
    await runAt(T0.getTime());
    expect(events.at(-1)?.stage).toBe('warning');
    expect((await trigger(p.cookie)).statusCode).toBe(409);

    // Past the eruption, during its Material: a new one may start, straight away.
    const row = await ctx.prisma.eruption.findFirstOrThrow({ where: { stage: { not: 'done' } }, orderBy: { startsAt: 'asc' } });
    await runAt(row.endsAt.getTime() + 1_000);
    const skip = await trigger(p.cookie, { skipWarning: true });
    expect(skip.statusCode).toBe(200);
    expect(skip.json().eruption).toMatchObject({ stage: 'eruption' });
    await runAt(clock.getTime());
    expect(events.at(-1)?.stage).toBe('eruption');
    expect((await trigger(p.cookie)).statusCode).toBe(409);
  });

  it('does not exist outside development', async () => {
    const prod = await createTestContext({ world, timeScale: TS, devTools: false });
    try {
      const { cookie } = await registerPlayer(prod.app, 'produksi');
      const r = await prod.app.inject({ method: 'POST', url: '/api/dev/eruption', headers: { cookie }, payload: {} });
      expect(r.statusCode).toBe(404);
    } finally {
      await prod.close();
    }
  });
});
