import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { io as connectClient, type Socket } from 'socket.io-client';
import { cityStateSchema, createRng, generateWorld, isRevealed, MAP_MARKERS, worldResponseSchema, type UnitStack } from '@nusantarax/shared';
import { attachSocket, type GameSocketServer } from '../socket';
import { revealCircle } from '../world/fog';
import { syncWorld } from '../world/sync';
import { createTestContext, registerPlayer, sessionCookieFrom, type TestContext } from '../test/context';

/**
 * Fortress markers show through the Ash Fog (static, from config). What the SERVER sends about a
 * fortress inside a player's fog must stay limited to public data: zone ownership (`territories`,
 * rule of Phase 7B). Garrison, NPC presence, shield and capture state need a revealed tile.
 */
const world = generateWorld();
const T0 = new Date('2026-11-16T10:00:00.000Z');
const ZONE = 'sumbawa_west';

let ctx: TestContext;
let io: GameSocketServer;
let clock: Date;
let cookie: string;
let playerId: string;
/** A second account that runs the dev endpoints (they reveal the fortress to their caller). */
let dev: string;
let socket: Socket | null = null;

const req = (method: 'GET' | 'POST', url: string, c = cookie, payload?: object) => ctx.app.inject({ method, url, headers: { cookie: c }, ...(payload ? { payload } : {}) });
const inf = (count: number, tier: 1 | 2 | 3 = 1): UnitStack => ({ unitType: 'infantry', tier, count });
const getWorld = async () => worldResponseSchema.parse((await req('GET', '/api/world')).json());

beforeEach(async () => {
  clock = T0;
  ctx = await createTestContext({ world, rng: createRng(3), timeScale: 10, now: () => clock, devTools: true }, { seededWorld: true });
  io = attachSocket(ctx.app, ctx.prisma);
  await ctx.app.listen({ port: 0, host: '127.0.0.1' });
  await syncWorld({ prisma: ctx.prisma, world, rng: createRng(1) });
  ({ cookie } = await registerPlayer(ctx.app, 'orang_lombok'));
  await req('POST', '/api/me/faction', cookie, { faction: 'ember_clan' });
  playerId = (await ctx.prisma.player.findFirstOrThrow({ where: { username: 'orang_lombok' } })).id;
  ({ cookie: dev } = await registerPlayer(ctx.app, 'pengatur'));
  await req('POST', '/api/me/faction', dev, { faction: 'ember_clan' });
});
afterEach(async () => {
  socket?.close();
  socket = null;
  await io.close();
  await ctx.close();
});

/** A bot alliance holding Sumbawa Barat with a garrison. */
async function heldFortress(tag = 'HLD') {
  const held = await req('POST', '/api/dev/alliances', dev, { members: 2, zone: ZONE, tag, fortressZone: ZONE, garrison: [inf(30)] });
  expect(held.statusCode, held.body).toBe(201);
  return ctx.prisma.fortress.findUniqueOrThrow({ where: { zone: ZONE } });
}

/** Keys that describe a fortress's defence or capture state. */
const DEFENCE_KEYS = ['garrison', 'garrisonUnits', 'npcPresent', 'npcGarrison', 'npcReturnsAt', 'lastBattleAt', 'capturedAt', 'shield', 'shieldUntil'];

describe('fortress inside the fog (landmark markers)', () => {
  it('the static landmark of every fortress matches the database (position and zone are config)', async () => {
    for (const fort of await ctx.prisma.fortress.findMany()) {
      expect(MAP_MARKERS).toContainEqual({ kind: 'fortress', key: fort.zone, x: fort.x, y: fort.y, zone: fort.zone });
    }
  });

  it('REST: a fogged fortress sends ownership only (territories); no garrison, NPC presence, shield or capture state', async () => {
    const fort = await heldFortress();
    const data = await getWorld();
    const raw = (await req('GET', '/api/world')).json() as { fortresses: Record<string, unknown>[]; territories: Record<string, unknown>[] };

    // The player's city is in Lombok: the fortress tile is fogged.
    const fogBits = Uint8Array.from(Buffer.from(data.fog, 'base64'));
    expect(isRevealed(fogBits, world, fort.x, fort.y)).toBe(false);
    // No fortress entry at all for it (that entry is what carries the defence data).
    expect(data.fortresses.find((f) => f.id === fort.id || f.zone === ZONE)).toBeUndefined();
    // Ownership is public (Phase 7B): tag and zone, nothing about the defence.
    // Ownership and, since 11C-UI, the time it began (`since`) are public; nothing else.
    expect(data.territories).toEqual([{ zone: ZONE, allianceTag: 'HLD', isMine: false, since: (await ctx.prisma.fortress.findUniqueOrThrow({ where: { zone: ZONE } })).capturedAt!.toISOString() }]);
    for (const territory of raw.territories) for (const key of DEFENCE_KEYS) expect(territory, key).not.toHaveProperty(key);
    // A neutral fortress in the fog: nothing at all (not even whether the NPC garrison is home).
    expect(raw.fortresses.filter((f) => f.zone !== ZONE)).toEqual([]);
  });

  it('REST: once the tile is revealed the live data appears (garrison still only for the owning alliance)', async () => {
    const fort = await heldFortress();
    await revealCircle(ctx.prisma, playerId, fort, 1, world);
    const live = (await getWorld()).fortresses.find((f) => f.id === fort.id);
    expect(live).toMatchObject({ zone: ZONE, owner: { tag: 'HLD', isMine: false }, npcPresent: false, garrison: null, garrisonUnits: null });
  });

  it('Socket.IO: while a fogged fortress is attacked and captured, the fogged player receives nothing about it', async () => {
    const fort = await heldFortress();
    const url = `http://127.0.0.1:${(ctx.app.server.address() as AddressInfo).port}`;
    const events: { name: string; payload: unknown }[] = [];
    socket = connectClient(url, { transports: ['websocket'], reconnection: false, extraHeaders: { cookie } });
    socket.onAny((name: string, ...args: unknown[]) => events.push({ name, payload: args }));
    await new Promise<void>((resolve, reject) => {
      socket!.on('connect', () => resolve());
      socket!.on('connect_error', reject);
    });

    // Another bot alliance takes the fortress.
    const atk = await req('POST', '/api/dev/alliances', dev, { members: 1, zone: ZONE, tag: 'ATK', troops: [inf(600, 2)] });
    const attackerName = (atk.json() as { members: { username: string }[] }).members[0]!.username;
    const attacker = sessionCookieFrom(await req('POST', '/api/dev/impersonate', dev, { username: attackerName }));
    const attackerId = (await ctx.prisma.player.findFirstOrThrow({ where: { username: attackerName } })).id;
    await revealCircle(ctx.prisma, attackerId, fort, 1, world);
    const sent = await req('POST', '/api/marches', attacker, { kind: 'attack', target: { x: fort.x, y: fort.y }, troops: [inf(600, 2)] });
    expect(sent.statusCode, sent.body).toBe(200);
    clock = new Date(cityStateSchema.parse(sent.json()).marches[0]!.endsAt);
    await ctx.app.scheduler.runOnce();
    expect((await ctx.prisma.fortress.findUniqueOrThrow({ where: { id: fort.id } })).ownerAllianceId).not.toBe(fort.ownerAllianceId);

    // Round trip so every event emitted so far has arrived.
    await new Promise<void>((resolve) => {
      socket!.once('pong', () => resolve());
      socket!.emit('ping');
    });
    const text = JSON.stringify(events.filter((e) => e.name !== 'pong'));
    expect(text).not.toContain(fort.id);
    for (const key of DEFENCE_KEYS) expect(text, key).not.toContain(`"${key}"`);
    expect(text).not.toContain('"fortress"');
    // The capture is public through REST ownership only.
    expect((await getWorld()).territories).toEqual([{ zone: ZONE, allianceTag: 'ATK', isMine: false, since: expect.any(String) }]);
    expect((await getWorld()).fortresses).toEqual([]);
  });
});
