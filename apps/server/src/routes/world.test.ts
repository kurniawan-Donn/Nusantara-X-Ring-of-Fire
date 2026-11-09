import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  chebyshev,
  circleTiles,
  countRevealed,
  createRng,
  decodeFog,
  generateWorld,
  isRevealed,
  isValidCitySpot,
  WORLD,
  worldResponseSchema,
  zoneAt,
  type WorldResponse,
} from '@nusantarax/shared';
import { revealArea } from '../world/fog';
import { syncWorld } from '../world/sync';
import { createTestContext, registerPlayer, type TestContext } from '../test/context';

const world = generateWorld();
let ctx: TestContext;

beforeEach(async () => {
  ctx = await createTestContext({ world, rng: createRng(7) });
});
afterEach(async () => {
  await ctx.close();
});

async function newPlayerWithCity(username: string) {
  const { cookie } = await registerPlayer(ctx.app, username);
  const chosen = await ctx.app.inject({ method: 'POST', url: '/api/me/faction', headers: { cookie }, payload: { faction: 'ember_clan' } });
  expect(chosen.statusCode).toBe(201);
  const player = await ctx.prisma.player.findFirstOrThrow({ where: { username }, include: { city: true } });
  return { cookie, player, city: player.city! };
}

async function getWorld(cookie: string): Promise<WorldResponse> {
  const response = await ctx.app.inject({ method: 'GET', url: '/api/world', headers: { cookie } });
  expect(response.statusCode).toBe(200);
  return worldResponseSchema.parse(response.json());
}

describe('city placement on faction choice', () => {
  it('puts the new city on a valid Lombok tile and clears fog in radius 10', async () => {
    const { cookie, city } = await newPlayerWithCity('pemain_a');
    expect(city.x).not.toBeNull();
    const spot = { x: city.x!, y: city.y! };
    expect(['lombok_west', 'lombok_east']).toContain(zoneAt(world, spot.x, spot.y));
    expect(city.zone).toBe(zoneAt(world, spot.x, spot.y));
    expect(isValidCitySpot(world, spot, { cities: [], nodes: [] })).toBe(true);

    const body = await getWorld(cookie);
    expect(body.myCity).toEqual(spot);
    const fog = decodeFog(body.fog, world);
    expect(countRevealed(fog)).toBe(circleTiles(spot, WORLD.fog.cityRevealRadius, world).length);
    expect(isRevealed(fog, world, spot.x, spot.y)).toBe(true);
    expect(isRevealed(fog, world, spot.x + 11, spot.y)).toBe(false);
    expect(isRevealed(fog, world, 130, 40)).toBe(false); // Sumbawa stays fogged
  });

  it('keeps cities at least 3 tiles apart', async () => {
    const cities: { x: number | null; y: number | null }[] = [];
    for (let i = 0; i < 8; i++) cities.push((await newPlayerWithCity(`pemain_${i}`)).city);
    cities.forEach((a, i) => {
      for (const b of cities.slice(i + 1)) expect(chebyshev({ x: a.x!, y: a.y! }, { x: b.x!, y: b.y! })).toBeGreaterThanOrEqual(3);
    });
  });
});

describe('GET /api/world', () => {
  it('sends seed/version for client-side terrain and only objects on revealed tiles', async () => {
    const a = await newPlayerWithCity('pemain_a');
    const b = await newPlayerWithCity('pemain_b');
    const aSpot = { x: a.city.x!, y: a.city.y! };
    const bSpot = { x: b.city.x!, y: b.city.y! };
    await syncWorld({ prisma: ctx.prisma, world, rng: createRng(1) });

    const body = await getWorld(a.cookie);
    expect(body).toMatchObject({ seed: world.seed, generatorVersion: world.generatorVersion, width: 160, height: 64 });
    const fog = decodeFog(body.fog, world);

    // Everything sent is on a revealed tile...
    for (const object of [...body.cities, ...body.resourceNodes, ...body.fortresses]) {
      expect(isRevealed(fog, world, object.x, object.y)).toBe(true);
    }
    // ...and every object on a revealed tile is sent.
    const allNodes = await ctx.prisma.resourceNode.findMany();
    expect(body.resourceNodes).toHaveLength(allNodes.filter((n) => isRevealed(fog, world, n.x, n.y)).length);
    expect(allNodes.length).toBeGreaterThan(body.resourceNodes.length);
    // Fortresses are in Sumbawa, far outside a Lombok city's fog.
    expect(body.fortresses).toEqual([]);

    expect(body.cities.find((c) => c.isMine)).toMatchObject({ ...aSpot, username: 'pemain_a', faction: 'ember_clan', isBot: false });
    const seesB = isRevealed(fog, world, bSpot.x, bSpot.y);
    expect(body.cities.some((c) => c.username === 'pemain_b')).toBe(seesB);
  });

  it('shows more once revealArea opens fog (Phase 5 hook)', async () => {
    const a = await newPlayerWithCity('pemain_a');
    await syncWorld({ prisma: ctx.prisma, world, rng: createRng(1) });
    const fort = world.fortresses.find((f) => f.zone === 'tambora')!;

    expect((await getWorld(a.cookie)).fortresses).toEqual([]);
    const changed = await revealArea(ctx.prisma, a.player.id, circleTiles(fort, 3, world), world);
    expect(changed.length).toBe(circleTiles(fort, 3, world).length);
    expect(await revealArea(ctx.prisma, a.player.id, [fort], world)).toEqual([]); // already revealed

    const body = await getWorld(a.cookie);
    expect(body.fortresses).toEqual([expect.objectContaining({ zone: 'tambora', x: fort.x, y: fort.y, ownerAllianceId: null })]);
  });

  it('needs a session', async () => {
    expect((await ctx.app.inject({ method: 'GET', url: '/api/world' })).statusCode).toBe(401);
  });
});
