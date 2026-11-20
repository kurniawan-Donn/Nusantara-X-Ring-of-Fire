import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  BATTLE_PREVIEW,
  battlePreviewResponseSchema,
  campGarrison,
  COMBAT,
  createRng,
  generateWorld,
  previewBattle,
  previewScenarios,
  terrainAt,
  zoneAt,
  type UnitStack,
} from '@nusantarax/shared';
import { createReport } from '../march/common';
import { PreviewLimiter } from '../march/preview';
import { revealCircle } from '../world/fog';
import { syncWorld } from '../world/sync';
import { createTestContext, registerPlayer, type TestContext } from '../test/context';

/**
 * Phase 11C-UI: battle preview. The defenders of a city or fortress are known only from the
 * player's own latest scout report of the same target; the live garrison is never read.
 */

const world = generateWorld();
const T0 = new Date('2026-11-20T10:00:00.000Z');
const TIME_SCALE = 10;
const NO = { vehicleAttackMultiplier: 1 };

let ctx: TestContext;
let clock: Date;
let me: { cookie: string; playerId: string; cityId: string };
const inf = (count: number): UnitStack => ({ unitType: 'infantry', tier: 1, count });

async function newPlayer(username: string, faction = 'krakatau_league') {
  const { cookie } = await registerPlayer(ctx.app, username);
  await ctx.app.inject({ method: 'POST', url: '/api/me/faction', headers: { cookie }, payload: { faction } });
  const player = await ctx.prisma.player.findFirstOrThrow({ where: { username }, include: { city: true } });
  return { cookie, playerId: player.id, cityId: player.city!.id };
}
async function setTroops(cityId: string, stacks: UnitStack[]) {
  for (const s of stacks) {
    await ctx.prisma.troops.upsert({
      where: { cityId_unitType_tier: { cityId, unitType: s.unitType, tier: s.tier } },
      create: { cityId, unitType: s.unitType, tier: s.tier, count: s.count },
      update: { count: s.count },
    });
  }
}
const preview = (target: { x: number; y: number }, troops: UnitStack[], cookie = me.cookie) =>
  ctx.app.inject({ method: 'POST', url: '/api/marches/battle-preview', headers: { cookie }, payload: { target, troops } });
const parsed = async (target: { x: number; y: number }, troops: UnitStack[]) => {
  const res = await preview(target, troops);
  expect(res.statusCode).toBe(200);
  return battlePreviewResponseSchema.parse(res.json());
};

/** A scout report of `cityId` written for me at time `at` (troop estimates as given). */
async function scoutCity(target: { x: number; y: number }, cityId: string, troops: UnitStack[], at: Date) {
  await createReport(
    ctx.prisma,
    me.playerId,
    {
      kind: 'scout',
      target,
      zone: zoneAt(world, target.x, target.y),
      terrain: terrainAt(world, target.x, target.y),
      city: { cityId, username: 'sasaran', faction: 'ember_clan', isBot: false, troops, resources: { food: 0, obsidian: 0, sulfur: 0, geothermal: 0 } },
      resourceNode: null,
      camp: null,
      fortress: null,
    },
    at,
  );
}

beforeEach(async () => {
  clock = T0;
  ctx = await createTestContext({ world, rng: createRng(5), timeScale: TIME_SCALE, now: () => clock, devTools: true }, { seededWorld: true });
  await syncWorld({ prisma: ctx.prisma, world, rng: createRng(1) });
  me = await newPlayer('penyerang');
  await setTroops(me.cityId, [inf(500)]);
});
afterEach(async () => {
  await ctx.close();
});

async function enemyCity() {
  const enemy = await newPlayer('sasaran', 'ember_clan');
  const city = await ctx.prisma.city.findUniqueOrThrow({ where: { id: enemy.cityId } });
  const tile = { x: city.x!, y: city.y! };
  await revealCircle(ctx.prisma, me.playerId, tile, 2, world);
  return { ...enemy, tile };
}

describe('battle preview (11C-UI)', () => {
  it('camp: public garrison of its level, one exact scenario', async () => {
    const camp = await ctx.prisma.ashCamp.findFirstOrThrow({ where: { level: 2 } });
    await revealCircle(ctx.prisma, me.playerId, camp, 1, world);
    const res = await parsed(camp, [inf(200)]);
    const expected = previewBattle([inf(200)], previewScenarios(campGarrison(2), true), NO, NO, COMBAT.woundedShare.attackerPve);
    expect(res).toMatchObject({ known: true, basis: 'config', label: expected.label, winShare: expected.winShare, dead: expected.dead, wounded: expected.wounded });
  });

  it('never scouted: known false; scouted: scenarios from the report', async () => {
    const enemy = await enemyCity();
    expect(await parsed(enemy.tile, [inf(200)])).toEqual({ known: false });
    await scoutCity(enemy.tile, enemy.cityId, [inf(100)], clock);
    const res = await parsed(enemy.tile, [inf(200)]);
    expect(res).toMatchObject({ known: true, basis: 'scout', scoutedAt: T0.toISOString(), stale: false });
  });

  it('no leak: changing the live garrison after the scout does not change the preview', async () => {
    const enemy = await enemyCity();
    await setTroops(enemy.cityId, [inf(100)]);
    await scoutCity(enemy.tile, enemy.cityId, [inf(100)], clock);
    const before = await parsed(enemy.tile, [inf(150)]);
    await setTroops(enemy.cityId, [inf(5000)]);
    clock = new Date(T0.getTime() + BATTLE_PREVIEW.cacheMs + 1); // past the cache
    const after = await parsed(enemy.tile, [inf(150)]);
    expect({ ...after, stale: undefined }).toEqual({ ...before, stale: undefined });
  });

  it('old scout data: age and the "may have changed" warning (2 h game time)', async () => {
    const enemy = await enemyCity();
    const realMs = BATTLE_PREVIEW.staleAfterGameMs / TIME_SCALE;
    await scoutCity(enemy.tile, enemy.cityId, [inf(100)], new Date(T0.getTime() - realMs - 1000));
    const res = await parsed(enemy.tile, [inf(200)]);
    expect(res).toMatchObject({ known: true, stale: true });
  });

  it('same target only: a report of another city on that tile (city moved, new occupant) gives known false', async () => {
    const enemy = await enemyCity();
    // A report about a city that used to stand here (different city id).
    await scoutCity(enemy.tile, 'old-city-id', [inf(10)], clock);
    expect(await parsed(enemy.tile, [inf(200)])).toEqual({ known: false });
    // The scouted city moved away: its report does not describe the tile any more.
    await scoutCity(enemy.tile, enemy.cityId, [inf(10)], clock);
    await ctx.prisma.city.update({ where: { id: enemy.cityId }, data: { x: null, y: null } });
    const res = await preview(enemy.tile, [inf(200)]);
    expect(res.json()).toMatchObject({ error: 'march_blocked', reason: 'nothing_to_attack' });
  });

  it('fortress: the latest scout of the same fortress (zone); another fortress does not count', async () => {
    const fort = await ctx.prisma.fortress.findFirstOrThrow();
    await revealCircle(ctx.prisma, me.playerId, fort, 1, world);
    expect(await parsed(fort, [inf(200)])).toEqual({ known: false });
    const other = await ctx.prisma.fortress.findFirstOrThrow({ where: { NOT: { id: fort.id } } });
    const report = (zone: string) => ({
      kind: 'scout' as const,
      target: { x: fort.x, y: fort.y },
      zone: zoneAt(world, fort.x, fort.y),
      terrain: terrainAt(world, fort.x, fort.y),
      city: null,
      resourceNode: null,
      camp: null,
      fortress: { zone: zone as never, garrison: [inf(300)], owner: null },
    });
    await createReport(ctx.prisma, me.playerId, report(other.zone), clock);
    expect(await parsed(fort, [inf(200)])).toEqual({ known: false });
    await createReport(ctx.prisma, me.playerId, report(fort.zone), clock);
    expect(await parsed(fort, [inf(200)])).toMatchObject({ known: true, basis: 'scout' });
  });

  it('validation: own troops only, visible target, not my own city', async () => {
    const enemy = await enemyCity();
    expect((await preview(enemy.tile, [inf(501)])).json()).toMatchObject({ reason: 'exceeds_available' });
    const me2 = await ctx.prisma.city.findUniqueOrThrow({ where: { id: me.cityId } });
    expect((await preview({ x: me2.x!, y: me2.y! }, [inf(10)])).json()).toMatchObject({ reason: 'own_target' });
    expect((await preview({ x: 0, y: 0 }, [inf(10)])).json()).toMatchObject({ reason: 'not_visible' });
  });

  it('rate limit: 20 requests per 10 s, then 429', async () => {
    const enemy = await enemyCity();
    for (let i = 0; i < BATTLE_PREVIEW.rateLimit.requests; i++) expect((await preview(enemy.tile, [inf(10 + i)])).statusCode).toBe(200);
    const limited = await preview(enemy.tile, [inf(5)]);
    expect(limited.statusCode).toBe(429);
    expect(limited.json()).toEqual({ error: 'preview_rate_limited' });
    clock = new Date(T0.getTime() + BATTLE_PREVIEW.rateLimit.windowMs);
    expect((await preview(enemy.tile, [inf(5)])).statusCode).toBe(200);
  });

  it('cache: 30 s per key, then recomputed', () => {
    const limiter = new PreviewLimiter();
    limiter.set('k', 0, { known: false });
    expect(limiter.get('k', BATTLE_PREVIEW.cacheMs - 1)).toEqual({ known: false });
    expect(limiter.get('k', BATTLE_PREVIEW.cacheMs)).toBeNull();
  });
});
