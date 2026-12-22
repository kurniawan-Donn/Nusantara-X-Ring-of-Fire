import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  createRng,
  ERUPTION,
  eruptionAreaTiles,
  eruptionTimeline,
  generateWorld,
  isValidMaterialSpot,
  scaleDuration,
  WORLD,
  type TilePoint,
  type UnitStack,
} from '@nusantarax/shared';
import { catchUpCity } from '../city/engine';
import { createPrisma } from '../db';
import type { PrismaClient } from '../generated/prisma/client';
import { MarchOutbox, type MarchContext } from '../march/common';
import { catchUpMarches, hasDueMarches } from '../march/engine';
import { createTestContext, registerPlayer, skipDiskSync, type TestContext } from '../test/context';
import { createEruption } from './eruption';
import { GARRISON_ENDS_AT } from './fortress';

/**
 * Phase 11F: skipping quiet eruption cycles must leave the same world as processing every event.
 * Each case builds one world, copies the database file, and lets the old way (event by event) and
 * the new way catch up the same downtime; then every table is compared.
 */
const world = generateWorld();
const T0 = new Date('2026-11-10T10:00:00.000Z');
const C = ERUPTION.center;
const spot = eruptionAreaTiles(world).find((p) => Math.hypot(p.x - C.x, p.y - C.y) > 6 && isValidMaterialSpot(world, p))!;
const fort = WORLD.fortresses.find((f) => f.zone === 'tambora')!;
const infantry = (count: number): UnitStack[] => [{ unitType: 'infantry', tier: 1, count }];

let ctx: TestContext;
let dir: string;
let owner: { playerId: string; cityId: string };

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), 'nx-skip-'));
  ctx = await createTestContext({ now: () => T0 }, { seededWorld: true });
  const { cookie } = await registerPlayer(ctx.app, 'tidur');
  await ctx.app.inject({ method: 'POST', url: '/api/me/faction', headers: { cookie }, payload: { faction: 'obsidian_order' } });
  const player = await ctx.prisma.player.findFirstOrThrow({ where: { username: 'tidur' }, include: { city: true } });
  owner = { playerId: player.id, cityId: player.city!.id };
});

afterEach(async () => {
  await ctx.close();
  try {
    rmSync(dir, { recursive: true, force: true });
  } catch {
    // Windows may still hold the file briefly; the OS temp dir is cleaned eventually.
  }
});

interface MarchSpec {
  kind: string;
  status: string;
  troops: UnitStack[];
  path: TilePoint[];
  times: number[];
  startsAt: number;
  endsAt: number;
  extra?: object;
}

const addMarch = (m: MarchSpec) => {
  const target = m.path.at(-1)!;
  return ctx.prisma.march.create({
    data: {
      playerId: owner.playerId,
      cityId: owner.cityId,
      kind: m.kind,
      status: m.status,
      troops: JSON.stringify(m.troops),
      path: JSON.stringify(m.path),
      times: JSON.stringify(m.times),
      startsAt: new Date(m.startsAt),
      endsAt: new Date(m.endsAt),
      targetX: target.x,
      targetY: target.y,
      ...m.extra,
    },
  });
};

/** Everything stored, without what differs between any two runs: new ids, row creation times, and where random Material appears. */
async function dump(prisma: PrismaClient): Promise<Record<string, unknown[]>> {
  const tables = await prisma.$queryRawUnsafe<{ name: string }[]>("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite%' AND name NOT LIKE '_prisma%' ORDER BY name");
  const cycles = new Map((await prisma.eruption.findMany()).map((e) => [e.id, e.startsAt.toISOString()]));
  const result: Record<string, unknown[]> = {};
  for (const { name } of tables) {
    const rows = await prisma.$queryRawUnsafe<Record<string, unknown>[]>(`SELECT * FROM "${name}"`);
    result[name] = rows
      .map((row) => {
        const copy: Record<string, unknown> = { ...row };
        delete copy.updatedAt; // wall clock of the write (Prisma @updatedAt)
        if (name === 'Eruption' || name === 'Report' || name === 'ResourceNode' || name === 'ActivityLog' || name === 'SurvivorLedger' || name === 'Troops') delete copy.id;
        if (name === 'Eruption' || name === 'Report' || (name === 'ResourceNode' && row.eruptionId !== null)) delete copy.createdAt;
        if (name === 'ResourceNode' && row.eruptionId !== null) {
          copy.eruptionId = cycles.get(String(row.eruptionId));
          for (const random of ['x', 'y', 'resource', 'zone']) delete copy[random];
        }
        return JSON.stringify(copy, (_key, value: unknown) => (typeof value === 'bigint' ? Number(value) : value));
      })
      .sort();
  }
  return result;
}

/** Catches the copy up like the scheduler (transaction by transaction), then settles every city. */
async function catchUp(file: string, now: Date, timeScale: number, skipQuiet: boolean) {
  const prisma = createPrisma(`file:${file}`);
  await skipDiskSync(prisma);
  const marchContext: MarchContext = { world, timeScale, rng: createRng(7) };
  let stage: string | undefined;
  try {
    // The new way also stops after every step (budget 0) and goes on in a new transaction, like the scheduler.
    for (let more = true; more; ) {
      more = await prisma.$transaction(
        async (tx) => {
          const out = new MarchOutbox();
          await catchUpMarches(tx, now, marchContext, out, skipQuiet ? { budgetMs: 0 } : { skipQuiet: false });
          stage = out.eruption?.stage ?? stage;
          return hasDueMarches(tx, now);
        },
        { timeout: 60_000 },
      );
    }
    await prisma.$transaction(async (tx) => {
      for (const city of await tx.city.findMany({ select: { id: true } })) await catchUpCity(tx, city.id, now, timeScale);
    });
    return { stage, tables: await dump(prisma) };
  } finally {
    await prisma.$disconnect();
  }
}

async function compare(cycles: number, timeScale: number) {
  const interval = scaleDuration(ERUPTION.intervalMs, timeScale);
  // Ends inside a Material stage, so living Material is compared too.
  const now = new Date(T0.getTime() + interval * cycles + scaleDuration(20 * 60_000, timeScale));
  const files = ['old', 'new'].map((n) => join(dir, `${n}.db`).replaceAll('\\', '/'));
  for (const file of files) await ctx.prisma.$executeRawUnsafe(`VACUUM INTO '${file}'`);
  const before = await catchUp(files[0]!, now, timeScale, false);
  const after = await catchUp(files[1]!, now, timeScale, true);
  expect(after.tables).toEqual(before.tables);
  expect(after.stage).toBe(before.stage);
  return { before };
}

const schedule = (timeScale: number) =>
  ctx.prisma.$transaction((tx) => createEruption(tx, eruptionTimeline(T0.getTime() + scaleDuration(ERUPTION.warningMs, timeScale) + 1_000, timeScale)));

describe('skipping quiet eruption cycles gives the same world as every event one by one', () => {
  it.each([1, 10, 60])('no marches (TIME_SCALE %i)', async (timeScale) => {
    await schedule(timeScale);
    const { before } = await compare(6, timeScale);
    // The cycle whose Material is on the map, and the next one.
    expect(before.tables.Eruption).toHaveLength(2);
    expect(before.tables.ResourceNode!.filter((r) => String(r).includes('"eruptionId":"'))).toHaveLength(ERUPTION.material.count);
  });

  it('a city inside the radius: every production window is kept', async () => {
    await schedule(10);
    await ctx.prisma.city.update({ where: { id: owner.cityId }, data: { x: spot.x, y: spot.y, zone: 'tambora' } });
    await ctx.prisma.resources.update({ where: { cityId: owner.cityId }, data: { food: 0, lastUpdatedAt: T0 } });
    const { before } = await compare(6, 10);
    expect(before.tables.Eruption!.length).toBeGreaterThan(4);
  });

  it('a gatherer inside the radius: paused by the eruptions, then home, then quiet cycles', async () => {
    await schedule(10);
    const hour = scaleDuration(3_600_000, 10);
    const node = await ctx.prisma.resourceNode.create({ data: { x: spot.x, y: spot.y, zone: 'tambora', resource: 'obsidian', level: 1, amount: 50_000, maxAmount: 50_000 } });
    await addMarch({
      kind: 'gather',
      status: 'gathering',
      troops: infantry(100),
      path: [{ x: spot.x - 1, y: spot.y }, spot],
      times: [0, 1_000],
      startsAt: T0.getTime() - 1_000,
      endsAt: T0.getTime() + hour * 2.5,
      extra: { nodeId: node.id, gatherResource: 'obsidian', gatherLevel: 1, gatherAmount: 2_000, gatherStartedAt: T0 },
    });
    const { before } = await compare(6, 10);
    expect(before.tables.March).toHaveLength(0);
    expect(before.tables.Report!.some((r) => String(r).includes('eruption_loss'))).toBe(true);
  });

  it('a garrison at the Tambora fortress: loses troops until too few are left to lose one', async () => {
    await schedule(10);
    await addMarch({ kind: 'garrison', status: 'garrison', troops: infantry(9), path: [fort, fort], times: [0, 1], startsAt: T0.getTime(), endsAt: GARRISON_ENDS_AT.getTime(), extra: { targetKind: 'fortress' } });
    const { before } = await compare(6, 10);
    // 9 units shrink to 4 (4 × 2% × 10 ticks < 1), then stay.
    expect(before.tables.March!.join()).toContain('\\"count\\":4');
  });

  it('a march arriving home in the middle of the downtime', async () => {
    await schedule(10);
    const home = { x: 20, y: 40 };
    await addMarch({
      kind: 'gather',
      status: 'returning',
      troops: infantry(200),
      path: [{ x: 30, y: 40 }, home],
      times: [0, scaleDuration(5.3 * 3_600_000, 10)],
      startsAt: T0.getTime(),
      endsAt: T0.getTime() + scaleDuration(5.3 * 3_600_000, 10),
      extra: { gatherResource: 'food', gatherLevel: 1, gatherAmount: 1_000, cargoFood: 1_000, gatherStartedAt: T0 },
    });
    const { before } = await compare(6, 10);
    expect(before.tables.March).toHaveLength(0);
  });
});
