import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { withoutSurvivorWorkers } from '../test/buildings';
import {
  cityStateSchema,
  createRng,
  FORTRESS,
  MARCH,
  generateWorld,
  myAllianceResponseSchema,
  reportsResponseSchema,
  scaleDuration,
  worldResponseSchema,
  type CityState,
  type ReportData,
  type UnitStack,
} from '@nusantarax/shared';
import { buildApp } from '../app';
import { npcGarrisonAt } from '../world/fortress';
import { revealCircle } from '../world/fog';
import { syncWorld } from '../world/sync';
import { createTestContext, registerPlayer, sessionCookieFrom, TEST_JWT_SECRET, type TestContext } from '../test/context';
import { setBuilding } from '../test/buildings';
import { PRODUCTION_TABLES } from '@nusantarax/shared';

const world = generateWorld();
const T0 = new Date('2026-11-09T10:00:00.000Z');
const TIME_SCALE = 10;

let ctx: TestContext;
let clock: Date;

interface P {
  cookie: string;
  playerId: string;
  cityId: string;
}
let me: P;

const at = (t: number | string | Date) => {
  clock = new Date(typeof t === 'string' ? Date.parse(t) : typeof t === 'number' ? t : t.getTime());
};
const later = (ms: number) => at(clock.getTime() + ms);
const run = () => ctx.app.scheduler.runOnce();
const inf = (count: number, tier: 1 | 2 | 3 = 1): UnitStack => ({ unitType: 'infantry', tier, count });

const req = (method: 'GET' | 'POST' | 'PATCH', url: string, cookie: string, payload?: object) =>
  ctx.app.inject({ method, url, headers: { cookie }, ...(payload ? { payload } : {}) });
const getCity = async (p: P): Promise<CityState> => cityStateSchema.parse((await req('GET', '/api/city', p.cookie)).json());
const getWorld = async (p: P) => worldResponseSchema.parse((await req('GET', '/api/world', p.cookie)).json());
const reports = async (p: P) => reportsResponseSchema.parse((await req('GET', '/api/reports', p.cookie)).json()).reports.map((r) => r.data);
const battles = async (p: P) => (await reports(p)).filter((d): d is Extract<ReportData, { kind: 'battle' }> => d.kind === 'battle');

async function setTroops(cityId: string, stacks: UnitStack[]) {
  for (const s of stacks) {
    await ctx.prisma.troops.upsert({
      where: { cityId_unitType_tier: { cityId, unitType: s.unitType, tier: s.tier } },
      create: { cityId, unitType: s.unitType, tier: s.tier, count: s.count },
      update: { count: s.count },
    });
  }
}

async function newPlayer(username: string, zone = 'sumbawa_west'): Promise<P> {
  const { cookie } = await registerPlayer(ctx.app, username);
  await ctx.app.inject({ method: 'POST', url: '/api/me/faction', headers: { cookie }, payload: { faction: 'obsidian_order' } });
  const player = await ctx.prisma.player.findFirstOrThrow({ where: { username }, include: { city: true } });
  await withoutSurvivorWorkers(ctx.prisma, player.city!.id); // production bonus checks of a bare city
  await req('POST', '/api/dev/city/move', cookie, { zone });
  return { cookie, playerId: player.id, cityId: player.city!.id };
}

async function found(p: P, name: string, tag: string) {
  await req('POST', '/api/dev/city/hq', p.cookie, { level: 5 });
  await req('POST', '/api/dev/resources', p.cookie, { obsidian: 5000 });
  const r = await req('POST', '/api/alliances', p.cookie, { name, tag });
  expect(r.statusCode, r.body).toBe(200);
  const id = (r.json() as { alliance: { id: string } }).alliance.id;
  await req('PATCH', '/api/alliance', p.cookie, { joinMode: 'open' });
  return id;
}

const fortress = (zone = 'sumbawa_west') => ctx.prisma.fortress.findUniqueOrThrow({ where: { zone } });

async function seeFortress(p: P, zone = 'sumbawa_west') {
  const f = await fortress(zone);
  await revealCircle(ctx.prisma, p.playerId, f, 2, world);
  return f;
}

const send = (p: P, kind: 'attack' | 'garrison' | 'gather' | 'scout', target: { x: number; y: number }, troops: UnitStack[]) =>
  req('POST', '/api/marches', p.cookie, { kind, target: { x: target.x, y: target.y }, troops });

/** Sends, then advances the clock to the arrival and runs the scheduler. */
async function arrive(p: P, kind: 'attack' | 'garrison', target: { x: number; y: number }, troops: UnitStack[]) {
  const r = await send(p, kind, target, troops);
  expect(r.statusCode, r.body).toBe(200);
  const m = cityStateSchema.parse(r.json()).marches.find((x) => x.kind === kind && x.status === 'outbound')!;
  at(m.endsAt);
  await run();
  return m;
}

/** Brings home every returning march of a player. */
async function comeHome(p: P) {
  for (let i = 0; i < 5; i++) {
    const back = (await getCity(p)).marches.filter((m) => m.status === 'returning');
    if (back.length === 0) return;
    at(Math.max(...back.map((m) => Date.parse(m.endsAt))));
    await run();
  }
}

async function opponentLogin(username: string): Promise<P> {
  const login = await req('POST', '/api/dev/impersonate', me.cookie, { username });
  const player = await ctx.prisma.player.findFirstOrThrow({ where: { username }, include: { city: true } });
  return { cookie: sessionCookieFrom(login), playerId: player.id, cityId: player.city!.id };
}

beforeEach(async () => {
  clock = T0;
  ctx = await createTestContext({ world, rng: createRng(8), timeScale: TIME_SCALE, now: () => clock, devTools: true }, { seededWorld: true });
  await syncWorld({ prisma: ctx.prisma, world, rng: createRng(1) });
  me = await newPlayer('ketua');
  await setTroops(me.cityId, [inf(3000, 2), { unitType: 'vehicle', tier: 2, count: 800 }, { unitType: 'scout', tier: 1, count: 3 }]);
  await setBuilding(ctx.prisma, me.cityId, 'field_hospital', 3);
});
afterEach(async () => {
  await ctx.close();
});

describe('attacking a fortress', () => {
  it('needs an alliance and a city in a war zone', async () => {
    const fort = await seeFortress(me);
    expect((await send(me, 'attack', fort, [inf(10, 2)])).json()).toMatchObject({ reason: 'no_alliance' });
    const islander = await newPlayer('pulau', 'lombok_west');
    await setTroops(islander.cityId, [inf(50)]);
    await found(islander, 'Pulau', 'PLU');
    await seeFortress(islander);
    expect((await send(islander, 'attack', fort, [inf(10)])).json()).toMatchObject({ reason: 'not_in_war_zone' });
  });

  it('a weak attack only damages the NPC garrison (it stays damaged, then recovers after 30 min); wiping it out captures the fortress', async () => {
    await found(me, 'Garda', 'GRD');
    const fort = await seeFortress(me);
    const full = FORTRESS.npcGarrison.sumbawa_west.reduce((s, g) => s + g.count, 0);

    const weak = await arrive(me, 'attack', fort, [inf(40, 2)]);
    let stored = await fortress();
    expect(stored.ownerAllianceId).toBeNull();
    const left = npcGarrisonAt(stored, clock, TIME_SCALE).reduce((s, g) => s + g.count, 0);
    expect(left).toBeLessThan(full);
    const [first] = await battles(me);
    expect(first).toMatchObject({ targetKind: 'fortress', fortress: { zone: 'sumbawa_west', captured: false, previousOwner: null }, defender: { isNpc: true } });
    expect(first!.defenderArmy.start.reduce((s, g) => s + g.count, 0)).toBe(full);

    // The damage stays for the next attack...
    await comeHome(me);
    stored = await fortress();
    expect(npcGarrisonAt(stored, clock, TIME_SCALE).reduce((s, g) => s + g.count, 0)).toBe(left);
    // ...and is gone after 30 minutes without a battle.
    expect(npcGarrisonAt(stored, new Date(Date.parse(weak.endsAt) + scaleDuration(FORTRESS.npcRecoverMs, TIME_SCALE)), TIME_SCALE).reduce((s, g) => s + g.count, 0)).toBe(full);

    // A strong attack wipes the garrison out: captured, survivors stay as garrison.
    await arrive(me, 'attack', fort, [inf(1500, 2), { unitType: 'vehicle', tier: 2, count: 400 }]);
    stored = await fortress();
    expect(stored.ownerAllianceId).not.toBeNull();
    const [capture] = await battles(me);
    expect(capture).toMatchObject({ fortress: { captured: true }, winner: 'attacker' });
    const city = await getCity(me);
    const garrison = city.marches.find((m) => m.status === 'garrison')!;
    expect(garrison).toMatchObject({ kind: 'attack', attack: { targetKind: 'fortress' } });
    expect(garrison.troops).toEqual(capture!.attackerArmy.remaining);
    // Its wounded went straight to the hospital.
    expect(city.troops.reduce((s, t) => s + t.wounded, 0)).toBeGreaterThan(0);
    // Territory: on the map and in the alliance panel with the Sumbawa Barat gathering bonus.
    // Phase 11C-UI: `since` = the capture time (public, like the ownership).
    expect((await getWorld(me)).territories).toEqual([{ zone: 'sumbawa_west', allianceTag: 'GRD', isMine: true, since: stored.capturedAt!.toISOString() }]);
    const view = myAllianceResponseSchema.parse((await req('GET', '/api/alliance', me.cookie)).json());
    expect(view.alliance!.territories).toEqual([expect.objectContaining({ zone: 'sumbawa_west' })]);
    expect(view.alliance!.bonuses.gather).toEqual({ sumbawa_west: 1.15 });
    expect(city.territoryBonuses.gather).toEqual({ sumbawa_west: 1.15 });
  });
});

describe('garrisons and bonuses', () => {
  async function captureWestFortress() {
    await found(me, 'Garda', 'GRD');
    const fort = await seeFortress(me);
    await arrive(me, 'attack', fort, [inf(1500, 2), { unitType: 'vehicle', tier: 2, count: 400 }]);
    expect((await fortress()).ownerAllianceId).not.toBeNull();
    return fort;
  }

  it('members reinforce with garrison marches (capacity), and can recall them', async () => {
    const fort = await captureWestFortress();
    const ally = await newPlayer('sekutu');
    await setTroops(ally.cityId, [inf(500)]);
    const allianceId = (await fortress()).ownerAllianceId!;
    await req('POST', `/api/alliances/${allianceId}/join`, ally.cookie);
    await seeFortress(ally);
    await arrive(ally, 'garrison', fort, [inf(200)]);
    let w = await getWorld(ally);
    const fv = w.fortresses.find((f) => f.zone === 'sumbawa_west')!;
    expect(fv.owner).toMatchObject({ tag: 'GRD', isMine: true });
    expect(fv.garrison!.map((g) => g.username).sort()).toEqual(['ketua', 'sekutu']);

    // Capacity: fill the fortress, then one more march is refused.
    const present = fv.garrisonUnits!;
    await setTroops(ally.cityId, [inf(FORTRESS.garrisonCapacity)]);
    expect((await send(ally, 'garrison', fort, [inf(FORTRESS.garrisonCapacity - present + 1)])).json()).toMatchObject({ reason: 'garrison_full' });

    // Non-members do not see the garrison.
    const stranger = await newPlayer('asing');
    await seeFortress(stranger);
    w = await getWorld(stranger);
    expect(w.fortresses.find((f) => f.zone === 'sumbawa_west')).toMatchObject({ owner: { tag: 'GRD', isMine: false }, garrison: null, garrisonUnits: null });
    expect(w.territories).toEqual([{ zone: 'sumbawa_west', allianceTag: 'GRD', isMine: false, since: (await fortress()).capturedAt!.toISOString() }]);

    // Recall: home with the troops.
    const mine = (await getCity(ally)).marches.find((m) => m.status === 'garrison')!;
    expect((await req('POST', `/api/marches/${mine.id}/recall`, ally.cookie)).statusCode).toBe(200);
    await comeHome(ally);
    expect((await getCity(ally)).troops.find((t) => t.unitType === 'infantry')!.count).toBe(FORTRESS.garrisonCapacity + 200);
  });

  it('gathering in Sumbawa Barat is 15% faster for members; Tambora speeds up marches sent afterwards', async () => {
    await captureWestFortress();
    const w = await getWorld(me);
    const home = w.myCity!;
    const node = w.resourceNodes.filter((n) => n.occupiedBy === null).sort((a, b) => Math.hypot(a.x - home.x, a.y - home.y) - Math.hypot(b.x - home.x, b.y - home.y))[0]!;
    const zone = (await ctx.prisma.resourceNode.findUniqueOrThrow({ where: { id: node.id } })).zone;
    expect(zone).toBe('sumbawa_west');
    const sent = cityStateSchema.parse((await send(me, 'gather', node, [inf(20, 2)])).json());
    const g = sent.marches.find((m) => m.kind === 'gather')!;
    at(g.endsAt);
    await run();
    const gathering = (await getCity(me)).marches.find((m) => m.kind === 'gather')!;
    expect(gathering.gather).toMatchObject({ multiplier: 1.15 });
    const amount = gathering.gather!.amount!;
    // Rate from config (base × 1.15^(level−1)), × the Sumbawa Barat bonus 1.15. Was hard-coded 6,000/h before Phase 10B-2.
    const expected = Math.round(((amount / (MARCH.gather.baseRatePerHour * MARCH.gather.rateGrowth ** (node.level - 1) * 1.15)) * 3_600_000) / TIME_SCALE);
    expect(Date.parse(gathering.endsAt) - Date.parse(g.endsAt)).toBeCloseTo(expected, -2);

    // Bring the gatherer home: the garrison already counts toward the march limit.
    at(gathering.endsAt);
    await run();
    await comeHome(me);

    // March speed: a scout sent before Tambora is owned keeps its timing; one sent after is faster.
    const target = w.resourceNodes[1]!;
    const before = cityStateSchema.parse((await send(me, 'scout', target, [{ unitType: 'scout', tier: 1, count: 1 }])).json()).marches.find((m) => m.kind === 'scout')!;
    await req('POST', '/api/dev/fortress', me.cookie, { zone: 'tambora', allianceTag: 'GRD' });
    const stillSame = (await getCity(me)).marches.find((m) => m.id === before.id)!;
    expect(stillSame.endsAt).toBe(before.endsAt);
    await req('POST', '/api/dev/city/hq', me.cookie, { level: 6 }); // room for one more march
    const after = cityStateSchema.parse((await send(me, 'scout', target, [{ unitType: 'scout', tier: 1, count: 1 }])).json()).marches.filter((m) => m.kind === 'scout').at(-1)!;
    expect(after.times.at(-1)!).toBeLessThan(before.times.at(-1)!);
    expect(after.times.at(-1)!).toBeCloseTo(before.times.at(-1)! / 1.1, -3);
  });

  it('production bonus (Sumbawa Timur +5%) starts exactly when the fortress changes hands', async () => {
    await found(me, 'Garda', 'GRD');
    // Phase 11A-1: the bonus applies on top of the per-instance tables (two farms here).
    await setBuilding(ctx.prisma, me.cityId, 'ash_farm', 3, 2);
    const c0 = await getCity(me);
    const perHour = c0.productionPerHour.food;
    expect(perHour).toBe(c0.buildings.filter((b) => b.key === 'ash_farm').reduce((s, b) => s + (PRODUCTION_TABLES.ash_farm[b.level - 1]?.perHour ?? 0), 0));
    const hour = 3_600_000 / TIME_SCALE;
    later(hour);
    await req('POST', '/api/dev/fortress', me.cookie, { zone: 'sumbawa_east', allianceTag: 'GRD' });
    later(hour);
    const c2 = await getCity(me);
    expect(c2.productionPerHour.food).toBeCloseTo(perHour * 1.05);
    // First game hour at the base rate, second at +5% (warehouse capacity aside).
    const gained = c2.resources.food - c0.resources.food;
    expect(gained).toBeCloseTo(Math.min(perHour + perHour * 1.05, c2.capacity - c0.resources.food), 0);
  });
});

describe('defending an alliance fortress', () => {
  it('garrison losses are split per owner, wounded go to each owner hospital, everyone gets a report', async () => {
    await found(me, 'Garda', 'GRD');
    const fort = await seeFortress(me);
    await arrive(me, 'attack', fort, [inf(1500, 2), { unitType: 'vehicle', tier: 2, count: 400 }]);
    const ally = await newPlayer('sekutu');
    await setTroops(ally.cityId, [inf(600, 2)]);
    await setBuilding(ctx.prisma, ally.cityId, 'field_hospital', 3);
    await req('POST', `/api/alliances/${(await fortress()).ownerAllianceId}/join`, ally.cookie);
    await seeFortress(ally);
    await arrive(ally, 'garrison', fort, [inf(600, 2)]);

    // A bot alliance attacks from Sumbawa Barat.
    const created = await req('POST', '/api/dev/alliances', me.cookie, { members: 2, zone: 'sumbawa_west', troops: [inf(3000, 3)], tag: 'ENM' });
    expect(created.statusCode, created.body).toBe(201);
    const enemy = await opponentLogin((created.json() as { members: { username: string }[] }).members[0]!.username);
    await seeFortress(enemy);
    await arrive(enemy, 'attack', fort, [inf(800, 3)]);

    const [attackerView] = await battles(enemy);
    const [myView] = await battles(me);
    const [allyView] = await battles(ally);
    expect(attackerView).toMatchObject({ role: 'attacker', targetKind: 'fortress', fortress: { previousOwner: { tag: 'GRD' } } });
    expect(myView).toMatchObject({ role: 'defender' });
    expect(allyView).toMatchObject({ role: 'defender' });
    const owners = attackerView!.owners;
    expect(owners.map((o) => o.username).sort()).toEqual(['ketua', 'sekutu']);
    // The per-owner casualties add up to the merged defender casualties.
    const sum = (list: UnitStack[]) => list.reduce((s, x) => s + x.count, 0);
    expect(sum(owners.flatMap((o) => o.army.wounded)) + sum(owners.flatMap((o) => o.army.dead))).toBe(
      sum(attackerView!.defenderArmy.wounded) + sum(attackerView!.defenderArmy.dead),
    );
    // Each owner's wounded are in that owner's hospital.
    const allyOwner = owners.find((o) => o.username === 'sekutu')!;
    expect((await getCity(ally)).troops.find((t) => t.unitType === 'infantry' && t.tier === 2)?.wounded ?? 0).toBe(sum(allyOwner.army.wounded) - sum(allyOwner.army.noBed));
  });
});

describe('leaving, kicking, disbanding', () => {
  it('garrisons go home when their owner leaves or is kicked; disbanding turns fortresses neutral and the NPC garrison returns after 30 min', async () => {
    await found(me, 'Garda', 'GRD');
    const fort = await seeFortress(me);
    await arrive(me, 'attack', fort, [inf(1500, 2), { unitType: 'vehicle', tier: 2, count: 400 }]);
    const allianceId = (await fortress()).ownerAllianceId!;
    const a = await newPlayer('anggota_a');
    await setTroops(a.cityId, [inf(100)]);
    await req('POST', `/api/alliances/${allianceId}/join`, a.cookie);
    await seeFortress(a);
    await arrive(a, 'garrison', fort, [inf(100)]);
    expect((await getCity(a)).marches[0]).toMatchObject({ status: 'garrison' });

    expect((await req('POST', `/api/alliance/members/${a.playerId}/kick`, me.cookie)).statusCode).toBe(200);
    expect((await getCity(a)).marches[0]).toMatchObject({ status: 'returning' });
    await comeHome(a);
    expect((await getCity(a)).troops.find((t) => t.unitType === 'infantry')!.count).toBe(100);

    // Leader is the last member: leaving disbands.
    expect((await req('POST', '/api/alliance/leave', me.cookie)).statusCode).toBe(200);
    const stored = await fortress();
    expect(stored.ownerAllianceId).toBeNull();
    expect(stored.npcReturnsAt!.getTime()).toBe(clock.getTime() + scaleDuration(FORTRESS.npcReturnMs, TIME_SCALE));
    expect((await getCity(me)).marches.find((m) => m.kind === 'attack')).toMatchObject({ status: 'returning' });
    expect(npcGarrisonAt(stored, clock, TIME_SCALE)).toEqual([]);
    expect(npcGarrisonAt(stored, stored.npcReturnsAt!, TIME_SCALE).length).toBeGreaterThan(0);
    expect((await getWorld(me)).territories).toEqual([]);
  });
});

describe('scouting a fortress', () => {
  it('shows the real garrison (NPC or player garrisons) within ±10% and the owner', async () => {
    const fort = await seeFortress(me);
    const sent = cityStateSchema.parse((await send(me, 'scout', fort, [{ unitType: 'scout', tier: 1, count: 1 }])).json());
    at(sent.marches[0]!.endsAt);
    await run();
    const scout = (await reports(me)).find((r) => r.kind === 'scout') as Extract<ReportData, { kind: 'scout' }>;
    const full = FORTRESS.npcGarrison.sumbawa_west.reduce((s, g) => s + g.count, 0);
    const seen = scout.fortress!.garrison.reduce((s, g) => s + g.count, 0);
    expect(seen).toBeGreaterThanOrEqual(Math.floor(full * 0.9) - 4);
    expect(seen).toBeLessThanOrEqual(Math.ceil(full * 1.1) + 4);
    expect(scout.fortress!.owner).toBeNull();
  });
});

describe('dev endpoints', () => {
  it('bot alliance holding a fortress with a garrison, fortress owner reset; 404 outside development', async () => {
    const created = await req('POST', '/api/dev/alliances', me.cookie, { members: 3, zone: 'sumbawa_east', tag: 'bht', fortressZone: 'sumbawa_east', garrison: [inf(50)] });
    expect(created.statusCode, created.body).toBe(201);
    expect((created.json() as { alliance: { tag: string } }).alliance.tag).toBe('BHT');
    expect(await ctx.prisma.allianceMember.count()).toBe(3);
    const east = await fortress('sumbawa_east');
    expect(east.ownerAllianceId).not.toBeNull();
    expect(await ctx.prisma.march.count({ where: { targetId: east.id, status: 'garrison' } })).toBe(1);
    expect((await req('POST', '/api/dev/fortress', me.cookie, { zone: 'sumbawa_east', allianceTag: null })).statusCode).toBe(200);
    const neutral = await fortress('sumbawa_east');
    expect(neutral.ownerAllianceId).toBeNull();
    expect(npcGarrisonAt(neutral, clock, TIME_SCALE).length).toBeGreaterThan(0);
    expect(await ctx.prisma.march.count({ where: { targetId: east.id, status: 'garrison' } })).toBe(0);

    const production = await buildApp({ prisma: ctx.prisma, timeScale: 1, jwtSecret: TEST_JWT_SECRET });
    try {
      for (const url of ['/api/dev/alliances', '/api/dev/fortress']) {
        expect((await production.inject({ method: 'POST', url, headers: { cookie: me.cookie }, payload: {} })).statusCode, url).toBe(404);
      }
    } finally {
      await production.close();
    }
  });
});
