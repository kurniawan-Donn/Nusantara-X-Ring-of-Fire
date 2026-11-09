import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  circleTiles,
  createRng,
  generateWorld,
  isValidCitySpot,
  isValidNodeSpot,
  planResourceNodes,
  terrainAt,
  WORLD,
  zoneAt,
  type World,
  type ZoneKey,
} from '@nusantarax/shared';
import { createTestContext, registerPlayer, type TestContext } from '../test/context';
import { loadFog } from './fog';
import { syncWorld } from './sync';

const world = generateWorld();
const plannedTotal = WORLD.resourceNodes.zones.reduce((sum, z) => sum + z.count, 0);
let ctx: TestContext;

beforeEach(async () => {
  ctx = await createTestContext({ world, rng: createRng(3) });
});
afterEach(async () => {
  await ctx.close();
});

const sync = (w: World = world) => syncWorld({ prisma: ctx.prisma, world: w, rng: createRng(11) });

/** A player whose city exists but has no map position yet (as before Phase 4). */
async function legacyCity(username: string, zone: ZoneKey = 'lombok_west', at?: { x: number; y: number }) {
  await registerPlayer(ctx.app, username);
  const player = await ctx.prisma.player.update({ where: { usernameKey: username }, data: { faction: 'obsidian_order' } });
  return ctx.prisma.city.create({ data: { playerId: player.id, zone, x: at?.x ?? null, y: at?.y ?? null } });
}

describe('syncWorld on a fresh database', () => {
  it('creates the fortresses and seeds the planned resource points, records the version, and is idempotent', async () => {
    const first = await sync();
    expect(first).toMatchObject({ previous: null, revalidated: true, fortressesUpdated: 3, nodesAdded: plannedTotal, nodesRemoved: 0 });

    const forts = await ctx.prisma.fortress.findMany({ orderBy: { zone: 'asc' } });
    expect(forts.map((f) => [f.zone, f.x, f.y])).toEqual(
      [...WORLD.fortresses].sort((a, b) => a.zone.localeCompare(b.zone)).map((f) => [f.zone, f.x, f.y]),
    );
    const nodes = await ctx.prisma.resourceNode.findMany();
    expect(nodes).toHaveLength(plannedTotal);
    for (const zone of WORLD.resourceNodes.zones) expect(nodes.filter((n) => n.zone === zone.zone)).toHaveLength(zone.count);
    expect(await ctx.prisma.worldMeta.findUnique({ where: { key: 'generatorVersion' } })).toMatchObject({ value: String(world.generatorVersion) });

    const second = await sync();
    expect(second).toMatchObject({
      previous: { version: world.generatorVersion, seed: world.seed },
      revalidated: false,
      fortressesUpdated: 0,
      nodesAdded: 0,
      nodesRemoved: 0,
      citiesPlaced: 0,
    });
    expect(await ctx.prisma.resourceNode.count()).toBe(plannedTotal);
  });

  it('places cities created before Phase 4 and reveals their surroundings', async () => {
    const city = await legacyCity('lama');
    const summary = await sync();
    expect(summary.citiesPlaced).toBe(1);
    // Cities are placed before seeding; zones are still filled to their configured counts.
    for (const zone of WORLD.resourceNodes.zones) expect(await ctx.prisma.resourceNode.count({ where: { zone: zone.zone } })).toBe(zone.count);
    const placed = await ctx.prisma.city.findUniqueOrThrow({ where: { id: city.id } });
    expect(isValidCitySpot(world, { x: placed.x!, y: placed.y! }, { cities: [], nodes: [] })).toBe(true);
    const fog = await loadFog(ctx.prisma, city.playerId, world);
    const expected = circleTiles({ x: placed.x!, y: placed.y! }, WORLD.fog.cityRevealRadius, world);
    expect(expected.every((t) => (fog[(t.y * world.width + t.x) >> 3]! & (1 << ((t.y * world.width + t.x) & 7))) !== 0)).toBe(true);
  });
});

describe('syncWorld after a generator version change', () => {
  /** Same terrain, but the stored version is older → everything is re-validated. */
  async function markOldVersion() {
    await sync();
    await ctx.prisma.worldMeta.update({ where: { key: 'generatorVersion' }, data: { value: String(world.generatorVersion - 1) } });
  }

  it('moves a city off an invalid tile to the nearest valid tile of its zone', async () => {
    await markOldVersion();
    // Rinjani's summit area is not a valid city tile any more.
    const city = await legacyCity('di_gunung', 'lombok_east', { x: WORLD.volcanoes.rinjani.x, y: WORLD.volcanoes.rinjani.y });
    const summary = await sync();
    expect(summary).toMatchObject({ revalidated: true, citiesMovedNearest: 1, citiesMovedFallback: 0 });
    const moved = await ctx.prisma.city.findUniqueOrThrow({ where: { id: city.id } });
    expect(zoneAt(world, moved.x!, moved.y!)).toBe('lombok_east');
    expect(moved.zone).toBe('lombok_east');
    const others = (await ctx.prisma.city.findMany({ where: { id: { not: city.id } } })).map((c) => ({ x: c.x!, y: c.y! }));
    expect(isValidCitySpot(world, { x: moved.x!, y: moved.y! }, { cities: others, nodes: [] }, ['lombok_east'])).toBe(true);
    // Its owner now sees around the new spot.
    const fog = await loadFog(ctx.prisma, city.playerId, world);
    const bit = moved.y! * world.width + moved.x!;
    expect(fog[bit >> 3]! & (1 << (bit & 7))).not.toBe(0);
  });

  it('falls back to a random starting tile when the zone has no valid tile', async () => {
    await markOldVersion();
    // The strait is all sea: no valid tile in that zone at all.
    const city = await legacyCity('di_laut', 'alas_strait', { x: 62, y: 30 });
    const summary = await sync();
    expect(summary).toMatchObject({ citiesMovedNearest: 0, citiesMovedFallback: 1 });
    const moved = await ctx.prisma.city.findUniqueOrThrow({ where: { id: city.id } });
    expect(['lombok_west', 'lombok_east']).toContain(moved.zone);
    expect(terrainAt(world, moved.x!, moved.y!)).not.toBe('sea');
  });

  it('removes invalid resource points and re-seeds to the configured count; fortresses follow the config', async () => {
    await markOldVersion();
    const node = await ctx.prisma.resourceNode.findFirstOrThrow({ where: { zone: 'sumbawa_east' } });
    await ctx.prisma.resourceNode.update({ where: { id: node.id }, data: { x: 60, y: 30 } }); // into the sea
    await ctx.prisma.fortress.update({ where: { zone: 'tambora' }, data: { x: 1, y: 1 } });

    const summary = await sync();
    expect(summary).toMatchObject({ revalidated: true, nodesRemoved: 1, nodesAdded: 1, fortressesUpdated: 1 });
    expect(await ctx.prisma.resourceNode.count({ where: { zone: 'sumbawa_east' } })).toBe(45);
    for (const n of await ctx.prisma.resourceNode.findMany()) expect(isValidNodeSpot(world, n, n.zone as ZoneKey)).toBe(true);
    const fort = WORLD.fortresses.find((f) => f.zone === 'tambora')!;
    expect(await ctx.prisma.fortress.findUniqueOrThrow({ where: { zone: 'tambora' } })).toMatchObject({ x: fort.x, y: fort.y });
  });

  it('re-validates against a different map (new seed) and keeps everything valid', async () => {
    await legacyCity('kota_a');
    await legacyCity('kota_b');
    await sync();
    const other = generateWorld('peta-lain');
    const summary = await sync(other);
    expect(summary.revalidated).toBe(true);
    expect(summary.citiesUnresolved).toBe(0);

    const cities = await ctx.prisma.city.findMany();
    for (const c of cities) {
      const others = cities.filter((o) => o.id !== c.id).map((o) => ({ x: o.x!, y: o.y! }));
      expect(isValidCitySpot(other, { x: c.x!, y: c.y! }, { cities: others, nodes: [] }, [c.zone as ZoneKey])).toBe(true);
    }
    for (const n of await ctx.prisma.resourceNode.findMany()) expect(isValidNodeSpot(other, n, n.zone as ZoneKey)).toBe(true);
    expect(await ctx.prisma.resourceNode.count()).toBe(plannedTotal);
    // The new plan was used for refills.
    const plan = planResourceNodes(other);
    expect(plan.length).toBe(plannedTotal);
  });

  it('logs a summary', async () => {
    const lines: { obj: unknown; msg: string }[] = [];
    const log = { info: (obj: unknown, msg: string) => lines.push({ obj, msg }) } as never;
    await syncWorld({ prisma: ctx.prisma, world, rng: createRng(1), log });
    expect(lines).toHaveLength(1);
    expect(lines[0]!.obj).toMatchObject({ worldSync: { from: 'none', to: `v${world.generatorVersion} (${world.seed})`, nodesAdded: plannedTotal } });
  });
});
