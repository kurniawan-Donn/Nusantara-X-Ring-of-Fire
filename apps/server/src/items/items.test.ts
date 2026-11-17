import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  cityStateSchema,
  createRng,
  devItemLedgerResponseSchema,
  GRANT_KEYS,
  inventoryResponseSchema,
  ITEMS,
  LOOT_TABLES,
  reportsResponseSchema,
  rollLootTimes,
  STARTER_PACK,
  UPDATE_V1_1_PACK,
  useItemResponseSchema,
  type InventoryChangedEvent,
  type ItemStack,
} from '@nusantarax/shared';
import { createTestContext, registerPlayer, type TestContext } from '../test/context';
import { ITEM_EFFECTS } from './effects';
import { grantItems, itemCount } from './store';
import { syncUpdateGifts } from './sync';
import { useItem } from './use';

const T0 = new Date('2026-11-13T10:00:00.000Z');
const TIME_SCALE = 10;
const SEED = 42;

let ctx: TestContext;
let clock: Date;
let me: { cookie: string; playerId: string; cityId: string };
const pushed: { playerId: string; event: InventoryChangedEvent }[] = [];

async function newPlayer(username: string) {
  const { cookie } = await registerPlayer(ctx.app, username);
  await ctx.app.inject({ method: 'POST', url: '/api/me/faction', headers: { cookie }, payload: { faction: 'krakatau_league' } });
  const player = await ctx.prisma.player.findFirstOrThrow({ where: { username }, include: { city: true } });
  return { cookie, playerId: player.id, cityId: player.city!.id };
}
const post = (url: string, payload: object = {}, cookie = me.cookie) => ctx.app.inject({ method: 'POST', url, headers: { cookie }, payload });
const inventory = async (cookie = me.cookie) => inventoryResponseSchema.parse((await ctx.app.inject({ method: 'GET', url: '/api/inventory', headers: { cookie } })).json());
const countOf = async (itemId: string, playerId = me.playerId) => itemCount(ctx.prisma, playerId, itemId);
const total = (stacks: readonly ItemStack[]) => stacks.reduce((s, x) => s + x.count, 0);

beforeEach(async () => {
  clock = T0;
  pushed.length = 0;
  ctx = await createTestContext({ timeScale: TIME_SCALE, now: () => clock, devTools: true, rng: createRng(SEED) });
  ctx.app.notifyInventory = (playerId, event) => pushed.push({ playerId, event });
  me = await newPlayer('pengumpul');
});
afterEach(async () => {
  await ctx.close();
});

describe('starter pack and inventory (Phase 11B-1)', () => {
  it('a new city comes with the starter pack once; the badge counts it until the inventory is opened', async () => {
    const inv = await inventory();
    for (const s of STARTER_PACK) expect(inv.items).toContainEqual({ itemId: s.itemId, quantity: s.count });
    expect(inv.unseen).toBe(total(STARTER_PACK));
    const ops = await ctx.prisma.itemOperation.findMany({ where: { playerId: me.playerId, idempotencyKey: GRANT_KEYS.starterPack } });
    expect(ops).toHaveLength(1);
    expect(await ctx.prisma.itemLedger.count({ where: { playerId: me.playerId } })).toBe(STARTER_PACK.length);

    const seen = inventoryResponseSchema.parse((await post('/api/inventory/seen')).json());
    expect(seen.unseen).toBe(0);
    clock = new Date(T0.getTime() + 1000);
    await ctx.prisma.$transaction((tx) => grantItems(tx, me.playerId, [{ itemId: 'chest_ash', count: 2 }], 'camp_drop', clock));
    expect((await inventory()).unseen).toBe(2);
  });

  it('grantItems with the same idempotency key grants once and returns the first result', async () => {
    const a = await ctx.prisma.$transaction((tx) => grantItems(tx, me.playerId, [{ itemId: 'res_food_s', count: 3 }], 'dev', clock, { idempotencyKey: 'quest_1' }));
    const b = await ctx.prisma.$transaction((tx) => grantItems(tx, me.playerId, [{ itemId: 'res_food_s', count: 99 }], 'dev', clock, { idempotencyKey: 'quest_1' }));
    expect(a.replayed).toBe(false);
    expect(b).toEqual({ ...a, replayed: true });
    expect(await countOf('res_food_s')).toBe(2 + 3);
  });
});

describe('v1.1 update pack (Phase 11B-1)', () => {
  it('goes once to accounts without items (old accounts), never to new ones; running it twice changes nothing', async () => {
    const old = await newPlayer('lama');
    // An account from before items: no starter pack in its ledger.
    await ctx.prisma.itemOperation.deleteMany({ where: { playerId: old.playerId } });
    await ctx.prisma.inventoryItem.deleteMany({ where: { playerId: old.playerId } });

    expect(await syncUpdateGifts({ prisma: ctx.prisma, now: () => clock })).toEqual({ granted: 1, skipped: 1 });
    expect(await syncUpdateGifts({ prisma: ctx.prisma, now: () => clock })).toEqual({ granted: 0, skipped: 2 });

    for (const s of UPDATE_V1_1_PACK) expect(await countOf(s.itemId, old.playerId)).toBe(s.count);
    // The new account kept exactly its starter pack.
    for (const s of STARTER_PACK) expect(await countOf(s.itemId)).toBe(s.count);
    const reports = reportsResponseSchema.parse((await ctx.app.inject({ method: 'GET', url: '/api/reports', headers: { cookie: old.cookie } })).json()).reports;
    const grants = reports.filter((r) => r.data.kind === 'item_grant');
    expect(grants).toHaveLength(1);
    expect(grants[0]!.data).toEqual({ kind: 'item_grant', source: 'update_v1_1', items: UPDATE_V1_1_PACK.map((s) => ({ ...s })) });
  });
});

describe('using items (Phase 11B-1)', () => {
  it('a resource pack adds on top of the city, may exceed the warehouse, and a repeated key uses nothing again', async () => {
    const before = cityStateSchema.parse((await ctx.app.inject({ method: 'GET', url: '/api/city', headers: { cookie: me.cookie } })).json());
    const first = await post('/api/inventory/use', { itemId: 'res_food_s', count: 2, idempotencyKey: 'klik-0001' });
    expect(first.statusCode).toBe(200);
    const body = useItemResponseSchema.extend({ city: cityStateSchema }).parse(first.json());
    expect(body.result).toEqual({ kind: 'resource', resource: 'food', amount: 4000, overCapacity: false });
    expect(body.city.resources.food).toBeCloseTo(before.resources.food + 4000, 0);
    expect(await countOf('res_food_s')).toBe(0);
    expect(pushed.at(-1)).toMatchObject({ playerId: me.playerId, event: { removed: [{ itemId: 'res_food_s', count: 2 }], source: 'resource_pack' } });

    const again = useItemResponseSchema.extend({ city: cityStateSchema }).parse((await post('/api/inventory/use', { itemId: 'res_food_s', count: 2, idempotencyKey: 'klik-0001' })).json());
    expect(again.replayed).toBe(true);
    expect(again.result).toEqual(body.result);
    expect(again.city.resources.food).toBeCloseTo(body.city.resources.food, 0);
    expect(await ctx.prisma.itemLedger.count({ where: { playerId: me.playerId, itemId: 'res_food_s', delta: { lt: 0 } } })).toBe(1);
  });

  it('above warehouse capacity: the pack still lands in full, flagged overCapacity', async () => {
    await ctx.prisma.$transaction((tx) => grantItems(tx, me.playerId, [{ itemId: 'res_food_m', count: 2 }], 'dev', clock));
    const res = useItemResponseSchema.extend({ city: cityStateSchema }).parse((await post('/api/inventory/use', { itemId: 'res_food_m', count: 2, idempotencyKey: 'banyak-001' })).json());
    expect(res.result).toMatchObject({ amount: 20_000, overCapacity: true });
    expect(res.city.resources.food).toBeGreaterThan(res.city.capacity);
  });

  it('refuses items not owned, too many, and speedups (those go on a queue)', async () => {
    expect((await post('/api/inventory/use', { itemId: 'res_geo_m', count: 1, idempotencyKey: 'tidakada1' })).json()).toEqual({ error: 'item_blocked', reason: 'not_owned' });
    expect((await post('/api/inventory/use', { itemId: 'res_food_s', count: 3, idempotencyKey: 'kelebihan1' })).json()).toEqual({ error: 'item_blocked', reason: 'not_owned' });
    expect((await post('/api/inventory/use', { itemId: 'speed_any_5m', count: 1, idempotencyKey: 'percepat01' })).json()).toEqual({ error: 'item_blocked', reason: 'use_on_queue' });
    expect((await post('/api/inventory/use', { itemId: 'res_food_s', count: 0, idempotencyKey: 'nol-00001' })).statusCode).toBe(400);
    expect((await post('/api/inventory/use', { itemId: 'res_food_s', count: 1, idempotencyKey: 'x' })).statusCode).toBe(400);
    expect(await countOf('res_food_s')).toBe(2);
  });

  it('opening a chest grants its rolled loot (deterministic rng) and records it in the ledger', async () => {
    const res = useItemResponseSchema.parse((await post('/api/inventory/use', { itemId: 'chest_ash', count: 1, idempotencyKey: 'peti-0001' })).json());
    expect(res.result.kind).toBe('chest');
    const loot = res.result.kind === 'chest' ? res.result.items : [];
    expect(total(loot)).toBe(LOOT_TABLES.chest_ash.rolls);
    expect(await countOf('chest_ash')).toBe(0);
    for (const s of loot) {
      const starter = STARTER_PACK.find((x) => x.itemId === s.itemId)?.count ?? 0;
      expect(await countOf(s.itemId)).toBe(starter + s.count);
    }
    const open = await ctx.prisma.itemOperation.findFirstOrThrow({ where: { playerId: me.playerId, source: 'chest_open', kind: 'grant' } });
    expect(JSON.parse(open.result)).toEqual({ items: loot });
    // Chest contents do not light the badge (the player saw them).
    await post('/api/inventory/seen');
    expect((await inventory()).unseen).toBe(0);
  });

  it('a failing effect rolls the whole use back: items, ledger and operations unchanged', async () => {
    const ledgerBefore = await ctx.prisma.itemLedger.count();
    const opsBefore = await ctx.prisma.itemOperation.count();
    const broken = {
      ...ITEM_EFFECTS,
      resource: async () => {
        throw new Error('effect failed half-way');
      },
    };
    await expect(
      ctx.prisma.$transaction((tx) =>
        useItem(tx, { playerId: me.playerId, cityId: me.cityId, at: clock, timeScale: TIME_SCALE, rng: createRng(1) }, { itemId: 'res_food_s', count: 1, idempotencyKey: 'gagal-0001' }, broken),
      ),
    ).rejects.toThrow('effect failed half-way');
    expect(await countOf('res_food_s')).toBe(2);
    expect(await ctx.prisma.itemLedger.count()).toBe(ledgerBefore);
    expect(await ctx.prisma.itemOperation.count()).toBe(opsBefore);
  });

  it('two identical requests at the same time use the item once', async () => {
    const [a, b] = await Promise.all([
      post('/api/inventory/use', { itemId: 'res_obsidian_s', count: 1, idempotencyKey: 'ganda-0001' }),
      post('/api/inventory/use', { itemId: 'res_obsidian_s', count: 1, idempotencyKey: 'ganda-0001' }),
    ]);
    expect([a.statusCode, b.statusCode]).toEqual([200, 200]);
    expect(await countOf('res_obsidian_s')).toBe(1);
  });
});

describe('dev item tools (Phase 11B-1)', () => {
  it('adds and removes items (never below zero), gives the starter pack again, and lists the ledger', async () => {
    expect((await post('/api/dev/items', { itemId: 'speed_any_8h', delta: 3 })).statusCode).toBe(200);
    expect(await countOf('speed_any_8h')).toBe(3);
    await post('/api/dev/items', { itemId: 'speed_any_8h', delta: -10 });
    expect(await countOf('speed_any_8h')).toBe(0);
    await post('/api/dev/items/starter-pack');
    expect(await countOf('speed_any_5m')).toBe(10);
    const other = await newPlayer('lain');
    expect((await post('/api/dev/items', { username: 'lain', itemId: 'chest_ember', delta: 1 })).statusCode).toBe(200);
    expect(await countOf('chest_ember', other.playerId)).toBe(1);
    expect((await post('/api/dev/items', { username: 'tidak_ada', itemId: 'chest_ember', delta: 1 })).statusCode).toBe(404);
    const ledger = devItemLedgerResponseSchema.parse((await ctx.app.inject({ method: 'GET', url: '/api/dev/items/ledger', headers: { cookie: me.cookie } })).json());
    expect(ledger.entries.some((e) => e.itemId === 'speed_any_5m' && e.delta === 5 && e.balance === 10 && e.source === 'starter_pack')).toBe(true);
    expect(ledger.entries.some((e) => e.itemId === 'speed_any_8h' && e.delta === -3 && e.balance === 0 && e.source === 'dev')).toBe(true);
  });

  it('dev item endpoints do not exist without devTools', async () => {
    const plain = await createTestContext({ timeScale: TIME_SCALE });
    try {
      const { cookie } = await registerPlayer(plain.app, 'biasa');
      for (const [method, url] of [['POST', '/api/dev/items'], ['POST', '/api/dev/items/starter-pack'], ['GET', '/api/dev/items/ledger']] as const) {
        expect((await plain.app.inject({ method, url, headers: { cookie }, payload: method === 'POST' ? {} : undefined })).statusCode, url).toBe(404);
      }
    } finally {
      await plain.close();
    }
  });
});

describe('loot sanity (Phase 11B-1)', () => {
  it('rolled chests only contain items that exist', () => {
    for (const s of rollLootTimes('chest_ember', 50, createRng(9))) expect(ITEMS[s.itemId]).toBeDefined();
  });
});
