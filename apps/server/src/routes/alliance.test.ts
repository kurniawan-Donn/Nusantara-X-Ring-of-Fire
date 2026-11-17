import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  ALLIANCE,
  campGarrison,
  cityStateSchema,
  createRng,
  decodeFog,
  devOpponentSchema,
  generateWorld,
  isRevealed,
  myAllianceResponseSchema,
  reportsResponseSchema,
  scaleDuration,
  SHIELD,
  worldResponseSchema,
  zoneAt,
  type CityState,
  type TilePoint,
  type UnitStack,
} from '@nusantarax/shared';
import { buildApp } from '../app';
import { revealCircle } from '../world/fog';
import { syncWorld } from '../world/sync';
import { createTestContext, registerPlayer, sessionCookieFrom, TEST_JWT_SECRET, type TestContext } from '../test/context';
import { levelIn } from '../test/buildings';

const world = generateWorld();
const T0 = new Date('2026-11-09T10:00:00.000Z');
const TIME_SCALE = 10;

let ctx: TestContext;
let clock: Date;
const fogEvents: { playerId: string; tiles: TilePoint[] }[] = [];

interface P {
  cookie: string;
  playerId: string;
  cityId: string;
}
let me: P;

const at = (t: number | string | Date) => {
  clock = new Date(typeof t === 'string' ? Date.parse(t) : typeof t === 'number' ? t : t.getTime());
};
const inf = (count: number): UnitStack => ({ unitType: 'infantry', tier: 1, count });

const req = (method: 'GET' | 'POST' | 'PATCH' | 'DELETE', url: string, cookie: string, payload?: object) =>
  ctx.app.inject({ method, url, headers: { cookie }, ...(payload ? { payload } : {}) });

async function newPlayer(username: string, faction = 'obsidian_order'): Promise<P> {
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
const setHq = (p: P, level: number) => req('POST', '/api/dev/city/hq', p.cookie, { level });
const giveObsidian = (p: P) => req('POST', '/api/dev/resources', p.cookie, { obsidian: 5000 });
const getCity = async (p: P): Promise<CityState> => cityStateSchema.parse((await req('GET', '/api/city', p.cookie)).json());
const myAlliance = async (p: P) => myAllianceResponseSchema.parse((await req('GET', '/api/alliance', p.cookie)).json());

/** A player with HQ 5 and enough Obsidian founds an alliance. */
async function found(p: P, name: string, tag: string) {
  await setHq(p, 5);
  await giveObsidian(p);
  const r = await req('POST', '/api/alliances', p.cookie, { name, tag });
  expect(r.statusCode, r.body).toBe(200);
  return (r.json() as { alliance: { id: string } }).alliance.id;
}

async function opponent(zone: string, extra: object = {}) {
  const created = await req('POST', '/api/dev/opponents', me.cookie, { zone, ...extra });
  const info = devOpponentSchema.parse(created.json());
  const login = await req('POST', '/api/dev/impersonate', me.cookie, { username: info.username });
  const player = await ctx.prisma.player.findFirstOrThrow({ where: { username: info.username }, include: { city: true } });
  return { ...info, cookie: sessionCookieFrom(login), playerId: player.id, cityId: player.city!.id };
}

beforeEach(async () => {
  clock = T0;
  fogEvents.length = 0;
  ctx = await createTestContext({ world, rng: createRng(4), timeScale: TIME_SCALE, now: () => clock, devTools: true }, { seededWorld: true });
  ctx.app.notifyFog = (playerId, tiles) => fogEvents.push({ playerId, tiles });
  await syncWorld({ prisma: ctx.prisma, world, rng: createRng(1) });
  me = await newPlayer('ketua');
});
afterEach(async () => {
  await ctx.close();
});

describe('founding', () => {
  it('needs HQ 5 and 2,000 Obsidian; name and tag unique; tag stored upper-case', async () => {
    const early = await req('POST', '/api/alliances', me.cookie, { name: 'Bara Hitam', tag: 'bh' });
    expect(early.statusCode).toBe(400); // tag too short
    const lowHq = await req('POST', '/api/alliances', me.cookie, { name: 'Bara Hitam', tag: 'bht' });
    expect(lowHq.json()).toEqual({ error: 'alliance_blocked', reason: 'hq_level' });
    await setHq(me, 5);
    const before = await getCity(me);
    if (Math.floor(before.resources.obsidian) < 2000) {
      expect((await req('POST', '/api/alliances', me.cookie, { name: 'Bara Hitam', tag: 'bht' })).json()).toMatchObject({ reason: 'insufficient_resources' });
      await giveObsidian(me);
    }
    const mid = await getCity(me);
    const ok = await req('POST', '/api/alliances', me.cookie, { name: 'Bara Hitam', tag: 'bht' });
    expect(ok.statusCode).toBe(200);
    const city = cityStateSchema.parse((ok.json() as { city: unknown }).city);
    expect(Math.floor(mid.resources.obsidian) - Math.floor(city.resources.obsidian)).toBe(ALLIANCE.create.cost.obsidian);
    expect(city.alliance).toMatchObject({ name: 'Bara Hitam', tag: 'BHT', role: 'leader' });

    const other = await newPlayer('kedua');
    await setHq(other, 5);
    await giveObsidian(other);
    expect((await req('POST', '/api/alliances', other.cookie, { name: 'bara HITAM', tag: 'zzz' })).json()).toMatchObject({ reason: 'name_taken' });
    expect((await req('POST', '/api/alliances', other.cookie, { name: 'Lain', tag: 'bht' })).json()).toMatchObject({ reason: 'tag_taken' });
    expect((await req('POST', '/api/alliances', me.cookie, { name: 'Kedua', tag: 'KDA' })).json()).toMatchObject({ reason: 'already_member' });
  });
});

describe('membership', () => {
  it('approval: request → leader accepts; reject; open: join at once; requests vanish after joining', async () => {
    const id = await found(me, 'Bara Hitam', 'BHT');
    const a = await newPlayer('anggota_a');
    const r1 = await req('POST', `/api/alliances/${id}/join`, a.cookie);
    expect(r1.json()).toEqual({ result: 'requested' });
    expect((await req('POST', `/api/alliances/${id}/join`, a.cookie)).json()).toMatchObject({ reason: 'already_requested' });
    expect((await myAlliance(a)).myRequests.map((x) => x.tag)).toEqual(['BHT']);
    const leaderView = await myAlliance(me);
    expect(leaderView.alliance!.requests).toHaveLength(1);
    // A plain member cannot see or accept requests.
    const requestId = leaderView.alliance!.requests[0]!.id;
    expect((await req('POST', `/api/alliance/requests/${requestId}/accept`, a.cookie)).statusCode).toBe(404);
    expect((await req('POST', `/api/alliance/requests/${requestId}/accept`, me.cookie)).statusCode).toBe(200);
    const view = await myAlliance(a);
    expect(view.alliance).toMatchObject({ tag: 'BHT', myRole: 'member', memberCount: 2, requests: [] });
    expect(view.alliance!.members.map((m) => [m.username, m.role])).toEqual([
      ['ketua', 'leader'],
      ['anggota_a', 'member'],
    ]);

    const b = await newPlayer('anggota_b');
    await req('POST', `/api/alliances/${id}/join`, b.cookie);
    const reqB = (await myAlliance(me)).alliance!.requests[0]!.id;
    expect((await req('POST', `/api/alliance/requests/${reqB}/reject`, me.cookie)).statusCode).toBe(200);
    expect((await myAlliance(b)).myRequests).toEqual([]);

    expect((await req('PATCH', '/api/alliance', a.cookie, { joinMode: 'open' })).json()).toMatchObject({ reason: 'not_leader' });
    expect((await req('PATCH', '/api/alliance', me.cookie, { joinMode: 'open' })).statusCode).toBe(200);
    // b also asks another alliance, then joins the open one: every pending request is removed.
    const c = await newPlayer('ketua_lain');
    const other = await found(c, 'Lain', 'LAIN');
    await req('POST', `/api/alliances/${other}/join`, b.cookie);
    expect((await req('POST', `/api/alliances/${id}/join`, b.cookie)).json()).toEqual({ result: 'joined' });
    expect(await ctx.prisma.allianceJoinRequest.count({ where: { playerId: b.playerId } })).toBe(0);
    expect((await req('POST', `/api/alliances/${other}/join`, b.cookie)).json()).toMatchObject({ reason: 'already_member' });
  });

  it('max 20 members', async () => {
    const id = await found(me, 'Penuh', 'FULL');
    await req('PATCH', '/api/alliance', me.cookie, { joinMode: 'open' });
    for (let i = 0; i < ALLIANCE.maxMembers - 1; i++) {
      const p = await ctx.prisma.player.create({ data: { username: `isi_${i}`, usernameKey: `isi_${i}`, passwordHash: 'x', isBot: true } });
      await ctx.prisma.allianceMember.create({ data: { allianceId: id, playerId: p.id, role: 'member' } });
    }
    const late = await newPlayer('telat');
    expect((await req('POST', `/api/alliances/${id}/join`, late.cookie)).json()).toEqual({ error: 'alliance_blocked', reason: 'full' });
  });

  it('leader must hand over before leaving; kick; last member leaving disbands', async () => {
    const id = await found(me, 'Bara Hitam', 'BHT');
    await req('PATCH', '/api/alliance', me.cookie, { joinMode: 'open' });
    const a = await newPlayer('anggota_a');
    const b = await newPlayer('anggota_b');
    await req('POST', `/api/alliances/${id}/join`, a.cookie);
    await req('POST', `/api/alliances/${id}/join`, b.cookie);

    expect((await req('POST', '/api/alliance/leave', me.cookie)).json()).toMatchObject({ reason: 'leader_must_transfer' });
    expect((await req('POST', `/api/alliance/members/${me.playerId}/kick`, me.cookie)).json()).toMatchObject({ reason: 'self' });
    expect((await req('POST', `/api/alliance/members/${b.playerId}/kick`, a.cookie)).json()).toMatchObject({ reason: 'not_leader' });
    expect((await req('POST', `/api/alliance/members/${b.playerId}/kick`, me.cookie)).statusCode).toBe(200);
    expect((await myAlliance(b)).alliance).toBeNull();

    expect((await req('POST', '/api/alliance/transfer', me.cookie, { playerId: a.playerId })).statusCode).toBe(200);
    expect((await myAlliance(a)).alliance!.myRole).toBe('leader');
    expect((await req('POST', '/api/alliance/leave', me.cookie)).statusCode).toBe(200);
    expect((await myAlliance(me)).alliance).toBeNull();
    // a is now the last member: leaving disbands.
    expect((await req('POST', '/api/alliance/leave', a.cookie)).statusCode).toBe(200);
    expect(await ctx.prisma.alliance.count()).toBe(0);
  });

  it('the leader can disband; members are all removed', async () => {
    const id = await found(me, 'Bara Hitam', 'BHT');
    await req('PATCH', '/api/alliance', me.cookie, { joinMode: 'open' });
    const a = await newPlayer('anggota_a');
    await req('POST', `/api/alliances/${id}/join`, a.cookie);
    expect((await req('POST', '/api/alliance/disband', a.cookie)).json()).toMatchObject({ reason: 'not_leader' });
    expect((await req('POST', '/api/alliance/disband', me.cookie)).statusCode).toBe(200);
    expect(await ctx.prisma.allianceMember.count()).toBe(0);
    expect((await getCity(a)).alliance).toBeNull();
  });

  it('search by name or tag', async () => {
    await found(me, 'Bara Hitam', 'BHT');
    const r = await req('GET', '/api/alliances?q=bara', me.cookie);
    expect((r.json() as { alliances: { tag: string; memberCount: number }[] }).alliances).toEqual([expect.objectContaining({ tag: 'BHT', memberCount: 1 })]);
    expect(((await req('GET', '/api/alliances?q=bht', me.cookie)).json() as { alliances: unknown[] }).alliances).toHaveLength(1);
    expect(((await req('GET', '/api/alliances?q=zzz', me.cookie)).json() as { alliances: unknown[] }).alliances).toHaveLength(0);
  });
});

describe('chat', () => {
  it('≤ 300 characters, one message per second, last 100 loaded oldest first', async () => {
    const id = await found(me, 'Bara Hitam', 'BHT');
    await req('PATCH', '/api/alliance', me.cookie, { joinMode: 'open' });
    const a = await newPlayer('anggota_a');
    await req('POST', `/api/alliances/${id}/join`, a.cookie);

    expect((await req('POST', '/api/alliance/messages', me.cookie, { text: 'x'.repeat(301) })).statusCode).toBe(400);
    expect((await req('POST', '/api/alliance/messages', me.cookie, { text: '   ' })).statusCode).toBe(400);
    expect((await req('POST', '/api/alliance/messages', me.cookie, { text: 'Halo!' })).statusCode).toBe(201);
    expect((await req('POST', '/api/alliance/messages', me.cookie, { text: 'Lagi' })).json()).toEqual({ error: 'chat_rate_limited' });
    // Another member is not limited by my rate.
    expect((await req('POST', '/api/alliance/messages', a.cookie, { text: 'Hai' })).statusCode).toBe(201);
    at(T0.getTime() + 1000);
    expect((await req('POST', '/api/alliance/messages', me.cookie, { text: 'Lagi' })).statusCode).toBe(201);

    for (let i = 0; i < 110; i++) {
      await ctx.prisma.allianceMessage.create({ data: { allianceId: id, playerId: me.playerId, text: `m${i}`, createdAt: new Date(T0.getTime() + 10_000 + i) } });
    }
    const list = (await req('GET', '/api/alliance/messages', a.cookie)).json() as { messages: { text: string }[] };
    expect(list.messages).toHaveLength(ALLIANCE.chat.history);
    expect(list.messages.at(0)!.text).toBe('m10');
    expect(list.messages.at(-1)!.text).toBe('m109');

    const outsider = await newPlayer('luar');
    expect((await req('GET', '/api/alliance/messages', outsider.cookie)).json()).toMatchObject({ reason: 'not_member' });
    expect((await req('POST', '/api/alliance/messages', outsider.cookie, { text: 'hai' })).json()).toMatchObject({ reason: 'not_member' });
  });
});

describe('tab badge (Phase 10A)', () => {
  it('counts unread chat of others plus join requests (leader only), kept on the server until read', async () => {
    const id = await found(me, 'Lencana', 'LNC');
    await req('PATCH', '/api/alliance', me.cookie, { joinMode: 'open' });
    const a = await newPlayer('pembaca');
    await req('POST', `/api/alliances/${id}/join`, a.cookie);
    expect((await getCity(a)).alliance?.unread).toBe(0);

    // Two messages from the leader (1 s apart), one of my own: my own never counts.
    at(T0.getTime() + 2000);
    await req('POST', '/api/alliance/messages', me.cookie, { text: 'halo' });
    at(T0.getTime() + 4000);
    await req('POST', '/api/alliance/messages', me.cookie, { text: 'serang' });
    at(T0.getTime() + 6000);
    await req('POST', '/api/alliance/messages', a.cookie, { text: 'siap' });
    expect((await getCity(a)).alliance?.unread).toBe(2);
    expect((await getCity(me)).alliance?.unread).toBe(1);

    // A "reload" is just another read of the city: the count stays until the tab is opened.
    expect((await getCity(a)).alliance?.unread).toBe(2);
    at(T0.getTime() + 8000);
    expect((await req('POST', '/api/alliance/read', a.cookie)).statusCode).toBe(204);
    expect((await getCity(a)).alliance?.unread).toBe(0);

    // Join requests count for the leader only.
    await req('PATCH', '/api/alliance', me.cookie, { joinMode: 'approval' });
    await req('POST', '/api/alliance/read', me.cookie);
    const b = await newPlayer('peminta');
    await req('POST', `/api/alliances/${id}/join`, b.cookie);
    expect((await getCity(me)).alliance?.unread).toBe(1);
    expect((await getCity(a)).alliance?.unread).toBe(0);

    // Not in an alliance: refused.
    expect((await req('POST', '/api/alliance/read', b.cookie)).statusCode).toBe(409);
  });
});

describe('shared fog', () => {
  it('members see the OR of their fog; world:fog goes to every member; leaving falls back to own fog', async () => {
    const id = await found(me, 'Bara Hitam', 'BHT');
    await req('PATCH', '/api/alliance', me.cookie, { joinMode: 'open' });
    const a = await newPlayer('anggota_a');
    const far = { x: 120, y: 40 };
    await revealCircle(ctx.prisma, a.playerId, far, 2, world);
    const fogOf = async (p: P) => decodeFog(worldResponseSchema.parse((await req('GET', '/api/world', p.cookie)).json()).fog, world);
    expect(isRevealed(await fogOf(me), world, far.x, far.y)).toBe(false);

    await req('POST', `/api/alliances/${id}/join`, a.cookie);
    expect(isRevealed(await fogOf(me), world, far.x, far.y)).toBe(true);

    // A scout of mine opens fog: the push goes to me and to my ally.
    await setTroops(me.cityId, [{ unitType: 'scout', tier: 1, count: 2 }]);
    const w = worldResponseSchema.parse((await req('GET', '/api/world', me.cookie)).json());
    const home = w.myCity!;
    const node = [...w.resourceNodes].sort((p, q) => Math.hypot(q.x - home.x, q.y - home.y) - Math.hypot(p.x - home.x, p.y - home.y))[0]!;
    const target = { x: node.x, y: node.y };
    const sent = cityStateSchema.parse((await req('POST', '/api/marches', me.cookie, { kind: 'scout', target, troops: [{ unitType: 'scout', tier: 1, count: 1 }] })).json());
    fogEvents.length = 0;
    at(sent.marches[0]!.endsAt);
    await ctx.app.scheduler.runOnce();
    expect(fogEvents.some((e) => e.playerId === me.playerId)).toBe(true);
    expect(fogEvents.some((e) => e.playerId === a.playerId)).toBe(true);

    await req('POST', '/api/alliance/leave', a.cookie);
    expect(isRevealed(await fogOf(me), world, far.x, far.y)).toBe(false);
    expect(isRevealed(await fogOf(a), world, far.x, far.y)).toBe(true);
  });
});

describe('same alliance', () => {
  it('allies cannot attack each other (city, occupied point); an attack whose target became an ally on the way is called off', async () => {
    await req('POST', '/api/dev/city/move', me.cookie, { zone: 'sumbawa_west' });
    await setTroops(me.cityId, [inf(300)]);
    const id = await found(me, 'Bara Hitam', 'BHT');
    await req('PATCH', '/api/alliance', me.cookie, { joinMode: 'open' });
    const ally = await opponent('sumbawa_west', { troops: [inf(40)] });
    await req('POST', `/api/alliances/${id}/join`, ally.cookie);

    const attack = (target: { x: number | null; y: number | null }) =>
      req('POST', '/api/marches', me.cookie, { kind: 'attack', target: { x: target.x, y: target.y }, troops: [inf(50)] });
    expect((await attack(ally)).json()).toMatchObject({ reason: 'same_alliance' });

    // The ally gathers at a point near its city: that point is protected too.
    const allyCity = await ctx.prisma.city.findUniqueOrThrow({ where: { id: ally.cityId } });
    const node = (await ctx.prisma.resourceNode.findMany({ where: { zone: 'sumbawa_west' } })).sort(
      (p, q) => Math.hypot(p.x - allyCity.x!, p.y - allyCity.y!) - Math.hypot(q.x - allyCity.x!, q.y - allyCity.y!),
    )[0]!;
    await revealCircle(ctx.prisma, ally.playerId, node, 1, world);
    expect((await req('POST', '/api/marches', ally.cookie, { kind: 'gather', target: { x: node.x, y: node.y }, troops: [inf(20)] })).statusCode).toBe(200);
    expect((await attack(node)).json()).toMatchObject({ reason: 'same_alliance' });

    // Not allies yet when sent, allies on arrival → no battle.
    const enemy = await opponent('sumbawa_west', { troops: [inf(10)] });
    const sent = cityStateSchema.parse((await attack(enemy)).json());
    const m = sent.marches.find((x) => x.kind === 'attack')!;
    await req('POST', `/api/alliances/${id}/join`, enemy.cookie);
    at(m.endsAt);
    await ctx.app.scheduler.runOnce();
    const reports = reportsResponseSchema.parse((await req('GET', '/api/reports', me.cookie)).json()).reports;
    expect(reports[0]!.data).toMatchObject({ kind: 'attack_cancelled', reason: 'same_alliance' });
  });
});

describe('march limit by HQ level', () => {
  it('2 marches, 3 from HQ 6', async () => {
    await setTroops(me.cityId, [{ unitType: 'scout', tier: 1, count: 5 }]);
    const nearest = worldResponseSchema.parse((await req('GET', '/api/world', me.cookie)).json()).resourceNodes[0]!;
    const scout = () => req('POST', '/api/marches', me.cookie, { kind: 'scout', target: { x: nearest.x, y: nearest.y }, troops: [{ unitType: 'scout', tier: 1, count: 1 }] });
    expect((await scout()).statusCode).toBe(200);
    expect((await scout()).statusCode).toBe(200);
    expect((await scout()).json()).toMatchObject({ reason: 'max_marches' });
    await setHq(me, 6);
    expect((await scout()).statusCode).toBe(200);
    expect((await scout()).json()).toMatchObject({ reason: 'max_marches' });
  });
});

describe('migration', () => {
  it('HQ 6, once, no marches or incoming attacks: moves to Sumbawa Barat with the newcomer shield and new fog', async () => {
    const migrate = (p = me) => req('POST', '/api/city/migrate', p.cookie);
    expect((await migrate()).json()).toEqual({ error: 'migration_blocked', reason: 'hq_level' });
    await setHq(me, 6);

    // A march out blocks it.
    await setTroops(me.cityId, [{ unitType: 'scout', tier: 1, count: 1 }]);
    const w0 = worldResponseSchema.parse((await req('GET', '/api/world', me.cookie)).json());
    const home = w0.myCity!;
    const near = w0.resourceNodes[0]!;
    const sent = cityStateSchema.parse((await req('POST', '/api/marches', me.cookie, { kind: 'scout', target: { x: near.x, y: near.y }, troops: [{ unitType: 'scout', tier: 1, count: 1 }] })).json());
    expect((await migrate()).json()).toMatchObject({ reason: 'marches_active' });
    await req('POST', `/api/marches/${sent.marches[0]!.id}/recall`, me.cookie);
    at(Date.parse(sent.marches[0]!.endsAt) + 60_000);

    // Queues keep running across the move.
    await req('POST', '/api/dev/resources', me.cookie, { food: 50_000, obsidian: 50_000 });
    const warehouseId = (await getCity(me)).buildings.find((b) => b.key === 'warehouse')?.id;
    const upgrading = cityStateSchema.parse((await req('POST', `/api/city/buildings/${warehouseId}/upgrade`, me.cookie)).json());
    expect(upgrading.queues).toHaveLength(1);

    const r = await migrate();
    expect(r.statusCode, r.body).toBe(200);
    const body = r.json() as { city: unknown; position: TilePoint; shieldUntil: string };
    const city = cityStateSchema.parse(body.city);
    expect(city.zone).toBe('sumbawa_west');
    expect(zoneAt(world, body.position.x, body.position.y)).toBe('sumbawa_west');
    expect(city.migrationUsed).toBe(true);
    expect(Date.parse(city.shieldUntil!)).toBe(clock.getTime() + scaleDuration(SHIELD.newcomerMs, TIME_SCALE));
    expect(city.queues[0]).toMatchObject({ buildingKey: 'warehouse' });
    const fog = decodeFog(worldResponseSchema.parse((await req('GET', '/api/world', me.cookie)).json()).fog, world);
    expect(isRevealed(fog, world, body.position.x, body.position.y)).toBe(true);
    expect(isRevealed(fog, world, home.x, home.y)).toBe(true); // old fog stays

    expect((await migrate()).json()).toMatchObject({ reason: 'already_used' });
  });

  it('refused while an attack is heading for the city, and from a war zone', async () => {
    const other = await newPlayer('pendatang');
    await setHq(other, 6);
    await req('POST', '/api/dev/city/move', other.cookie, { zone: 'sumbawa_west' });
    expect((await req('POST', '/api/city/migrate', other.cookie)).json()).toMatchObject({ reason: 'already_in_war_zone' });

    // An incoming attack (inserted directly: attacks into Lombok are refused at sending).
    await setHq(me, 6);
    const otherCity = await ctx.prisma.city.findUniqueOrThrow({ where: { id: other.cityId } });
    await ctx.prisma.march.create({
      data: {
        playerId: other.playerId,
        cityId: other.cityId,
        kind: 'attack',
        status: 'outbound',
        troops: JSON.stringify([inf(5)]),
        path: JSON.stringify([{ x: otherCity.x, y: otherCity.y }]),
        times: JSON.stringify([0]),
        startsAt: T0,
        endsAt: new Date(T0.getTime() + 3_600_000),
        targetX: 0,
        targetY: 0,
        targetKind: 'city',
        targetId: me.cityId,
        targetPlayerId: me.playerId,
      },
    });
    expect((await req('POST', '/api/city/migrate', me.cookie)).json()).toMatchObject({ reason: 'incoming_attack' });
  });
});

describe('hospital_full', () => {
  it('wounded attackers that find no bed at home die and get a short report', async () => {
    await setTroops(me.cityId, [inf(10)]);
    // Ash Walker camp next to my city; my hospital has no beds (level 0).
    const w = worldResponseSchema.parse((await req('GET', '/api/world', me.cookie)).json());
    const node = [...w.resourceNodes].sort((a, b) => Math.hypot(a.x - w.myCity!.x, a.y - w.myCity!.y) - Math.hypot(b.x - w.myCity!.x, b.y - w.myCity!.y))[0]!;
    await ctx.prisma.resourceNode.delete({ where: { id: node.id } });
    await ctx.prisma.ashCamp.deleteMany({ where: { x: node.x, y: node.y } });
    await ctx.prisma.ashCamp.create({ data: { x: node.x, y: node.y, zone: zoneAt(world, node.x, node.y), level: 3, garrison: JSON.stringify(campGarrison(3)) } });
    const sent = cityStateSchema.parse((await req('POST', '/api/marches', me.cookie, { kind: 'attack', target: { x: node.x, y: node.y }, troops: [inf(10)] })).json());
    at(sent.marches[0]!.endsAt);
    await ctx.app.scheduler.runOnce();
    const back = (await getCity(me)).marches[0]!;
    const carried = back.wounded.reduce((s, x) => s + x.count, 0);
    expect(carried).toBeGreaterThan(0);
    at(back.endsAt);
    await ctx.app.scheduler.runOnce();
    const reports = reportsResponseSchema.parse((await req('GET', '/api/reports', me.cookie)).json()).reports;
    const full = reports.find((r) => r.data.kind === 'hospital_full')!;
    expect(full.data).toMatchObject({ kind: 'hospital_full', target: { x: node.x, y: node.y } });
    expect((full.data as { died: UnitStack[] }).died.reduce((s, x) => s + x.count, 0)).toBe(carried);
  });
});

describe('dev HQ level', () => {
  it('sets the HQ level, and does not exist outside development', async () => {
    expect(levelIn((await getCity(await setHq(me, 7).then(() => me))).buildings, 'hq')).toBe(7);
    expect((await req('POST', '/api/dev/city/hq', me.cookie, { level: 11 })).statusCode).toBe(400);
    const production = await buildApp({ prisma: ctx.prisma, timeScale: 1, jwtSecret: TEST_JWT_SECRET });
    try {
      expect((await production.inject({ method: 'POST', url: '/api/dev/city/hq', headers: { cookie: me.cookie }, payload: { level: 6 } })).statusCode).toBe(404);
    } finally {
      await production.close();
    }
  });
});
