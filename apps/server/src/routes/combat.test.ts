import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  campGarrison,
  campReward,
  type ZoneKey,
  CAMPS,
  carryCapacity,
  cityStateSchema,
  computeLoot,
  createRng,
  devOpponentSchema,
  FACTIONS,
  generateWorld,
  lootableResources,
  reportsResponseSchema,
  scaleDuration,
  worldResponseSchema,
  zoneAt,
  type CityState,
  type IncomingAttack,
  type Report,
  type ReportData,
  type UnitStack,
} from '@nusantarax/shared';
import { buildApp } from '../app';
import { syncWorld } from '../world/sync';
import { revealCircle } from '../world/fog';
import { createTestContext, registerPlayer, sessionCookieFrom, TEST_JWT_SECRET, type TestContext } from '../test/context';
import { setBuilding } from '../test/buildings';

const world = generateWorld();
const T0 = new Date('2026-11-09T10:00:00.000Z');
const TIME_SCALE = 10;

let ctx: TestContext;
let clock: Date;
let me: { cookie: string; playerId: string; cityId: string };
const incomingEvents: { playerId: string; attacks: IncomingAttack[] }[] = [];

const at = (t: Date | string | number) => {
  clock = new Date(typeof t === 'string' ? Date.parse(t) : typeof t === 'number' ? t : t.getTime());
};
const run = () => ctx.app.scheduler.runOnce();
const inf = (count: number, tier: 1 | 2 | 3 = 1): UnitStack => ({ unitType: 'infantry', tier, count });

function post(url: string, payload: object, cookie = me.cookie) {
  return ctx.app.inject({ method: 'POST', url, headers: { cookie }, payload });
}
async function getCity(cookie = me.cookie): Promise<CityState> {
  return cityStateSchema.parse((await ctx.app.inject({ method: 'GET', url: '/api/city', headers: { cookie } })).json());
}
async function getWorld(cookie = me.cookie) {
  return worldResponseSchema.parse((await ctx.app.inject({ method: 'GET', url: '/api/world', headers: { cookie } })).json());
}
async function reports(cookie = me.cookie): Promise<Report[]> {
  return reportsResponseSchema.parse((await ctx.app.inject({ method: 'GET', url: '/api/reports', headers: { cookie } })).json()).reports;
}
const battleReports = async (cookie = me.cookie) =>
  (await reports(cookie)).map((r) => r.data).filter((d): d is Extract<ReportData, { kind: 'battle' }> => d.kind === 'battle');

async function setTroops(cityId: string, stacks: UnitStack[]) {
  for (const s of stacks) {
    await ctx.prisma.troops.upsert({
      where: { cityId_unitType_tier: { cityId, unitType: s.unitType, tier: s.tier } },
      create: { cityId, unitType: s.unitType, tier: s.tier, count: s.count },
      update: { count: s.count },
    });
  }
}
const setHospital = (cityId: string, level: number) =>
  setBuilding(ctx.prisma, cityId, 'field_hospital', level);

async function newPlayer(username: string, faction = 'obsidian_order') {
  const { cookie } = await registerPlayer(ctx.app, username);
  await ctx.app.inject({ method: 'POST', url: '/api/me/faction', headers: { cookie }, payload: { faction } });
  const player = await ctx.prisma.player.findFirstOrThrow({ where: { username }, include: { city: true } });
  return { cookie, playerId: player.id, cityId: player.city!.id };
}

/** Creates a test opponent through the dev endpoint, then logs in as it (impersonate). */
async function opponent(zone: string, extra: object = {}) {
  const created = await post('/api/dev/opponents', { zone, faction: 'ember_clan', ...extra });
  expect(created.statusCode).toBe(201);
  const info = devOpponentSchema.parse(created.json());
  const login = await post('/api/dev/impersonate', { username: info.username });
  expect(login.statusCode).toBe(200);
  const player = await ctx.prisma.player.findFirstOrThrow({ where: { username: info.username }, include: { city: true } });
  return { ...info, cookie: sessionCookieFrom(login), playerId: player.id, cityId: player.city!.id };
}

async function moveMeTo(zone: string) {
  const moved = await post('/api/dev/city/move', { zone });
  expect(moved.statusCode).toBe(200);
  return cityStateSchema.parse(moved.json());
}

/** Replaces the resource point nearest to my city with an Ash Walker camp of `level` (visible to me). */
async function campNearMe(level: number) {
  const w = await getWorld();
  const home = w.myCity!;
  const node = [...w.resourceNodes].sort((a, b) => Math.hypot(a.x - home.x, a.y - home.y) - Math.hypot(b.x - home.x, b.y - home.y))[0]!;
  await ctx.prisma.resourceNode.delete({ where: { id: node.id } });
  await ctx.prisma.ashCamp.deleteMany({ where: { x: node.x, y: node.y } });
  return ctx.prisma.ashCamp.create({
    data: { x: node.x, y: node.y, zone: zoneAt(world, node.x, node.y), level, garrison: JSON.stringify(campGarrison(level)) },
  });
}

const attack = (target: { x: number | null; y: number | null }, troops: UnitStack[], cookie = me.cookie) =>
  post('/api/marches', { kind: 'attack', target: { x: target.x, y: target.y }, troops }, cookie);

beforeEach(async () => {
  clock = T0;
  incomingEvents.length = 0;
  ctx = await createTestContext({ world, rng: createRng(5), timeScale: TIME_SCALE, now: () => clock, devTools: true }, { seededWorld: true });
  ctx.app.notifyIncoming = (playerId, attacks) => incomingEvents.push({ playerId, attacks });
  await syncWorld({ prisma: ctx.prisma, world, rng: createRng(1) });
  me = await newPlayer('penyerang');
  await setTroops(me.cityId, [inf(500), { unitType: 'scout', tier: 1, count: 5 }]);
});
afterEach(async () => {
  await ctx.close();
});

describe('Ash Walker camps', () => {
  it('are seeded per zone with levels from config and shown only on revealed tiles', async () => {
    for (const zoneConfig of CAMPS.zones) {
      const camps = await ctx.prisma.ashCamp.findMany({ where: { zone: zoneConfig.zone } });
      expect(camps.length).toBe(zoneConfig.count);
      for (const c of camps) {
        expect(c.level).toBeGreaterThanOrEqual(zoneConfig.minLevel);
        expect(c.level).toBeLessThanOrEqual(zoneConfig.maxLevel);
      }
    }
    const camp = await campNearMe(2);
    const w = await getWorld();
    expect(w.camps).toContainEqual({ id: camp.id, x: camp.x, y: camp.y, zone: camp.zone, level: 2 });
    const all = await ctx.prisma.ashCamp.count();
    expect(w.camps.length).toBeLessThan(all);
  });

  it('a strong attack wins: camp disappears, reward comes home outside the carry limit, wounded 70%', async () => {
    await setHospital(me.cityId, 1);
    const camp = await campNearMe(1);
    const before = await getCity();
    const sent = await attack(camp, [inf(200)]);
    expect(sent.statusCode).toBe(200);
    const march = cityStateSchema.parse(sent.json()).marches[0]!;
    expect(march).toMatchObject({ kind: 'attack', attack: { targetKind: 'camp', campLevel: 1 } });

    at(march.endsAt);
    await run();
    expect(await ctx.prisma.ashCamp.findUnique({ where: { id: camp.id } })).toBeNull();
    expect(await ctx.prisma.nodeRespawn.count({ where: { kind: 'camp' } })).toBe(1);
    const [report] = await battleReports();
    expect(report).toMatchObject({ role: 'attacker', targetKind: 'camp', campLevel: 1, winner: 'attacker', reward: campReward(1, camp.zone as ZoneKey) });
    expect(report!.defender).toEqual({ username: null, faction: null, isBot: false, isNpc: true });
    // Item drop (Phase 11B-1): what the report lists is what the inventory received (starter pack has 1 chest).
    const chests = await ctx.prisma.inventoryItem.findFirst({ where: { playerId: me.playerId, itemId: 'chest_ash' } });
    expect((chests?.quantity ?? 0) - 1).toBe(report!.items.filter((i) => i.itemId === 'chest_ash').reduce((sum, i) => sum + i.count, 0));
    const losses = report!.attackerArmy.wounded.concat(report!.attackerArmy.dead).reduce((s, x) => s + x.count, 0);
    const wounded = report!.attackerArmy.wounded.reduce((s, x) => s + x.count, 0);
    expect(wounded).toBe(Math.round(losses * 0.7));
    const returning = (await getCity()).marches[0]!;
    expect(returning.status).toBe('returning');
    expect(returning.cargo).toEqual(campReward(1, camp.zone as ZoneKey));
    expect(returning.wounded.reduce((s, x) => s + x.count, 0)).toBe(wounded);

    at(returning.endsAt);
    await run();
    const after = await getCity();
    expect(after.marches).toEqual([]);
    const infantry = after.troops.find((t) => t.unitType === 'infantry' && t.tier === 1)!;
    expect(infantry.count).toBe(500 - losses);
    expect(infantry.wounded).toBe(wounded); // hospital lv1 has 200 beds
    // Reward deposited (production in between also counts, so at least the reward).
    expect(after.resources.food - before.resources.food).toBeGreaterThanOrEqual(campReward(1, camp.zone as ZoneKey).food);
  });

  it('a weak attack loses; the damaged garrison stays damaged, then recovers after 15 min', async () => {
    const camp = await campNearMe(3);
    const sent = cityStateSchema.parse((await attack(camp, [inf(10)])).json());
    at(sent.marches[0]!.endsAt);
    await run();
    const [report] = await battleReports();
    expect(report!.winner).toBe('defender');
    const stored = await ctx.prisma.ashCamp.findUniqueOrThrow({ where: { id: camp.id } });
    const left = (JSON.parse(stored.garrison) as UnitStack[]).reduce((s, x) => s + x.count, 0);
    const full = campGarrison(3).reduce((s, x) => s + x.count, 0);
    expect(left).toBe(full - report!.defenderArmy.dead.reduce((s, x) => s + x.count, 0));
    expect(stored.lastBattleAt?.toISOString()).toBe(sent.marches[0]!.endsAt);

    // Scout sees the damaged garrison now, and the full one after recoverMs.
    const scout = async () => {
      const s = cityStateSchema.parse((await post('/api/marches', { kind: 'scout', target: { x: camp.x, y: camp.y }, troops: [{ unitType: 'scout', tier: 1, count: 1 }] })).json());
      const m = s.marches.find((x) => x.kind === 'scout')!;
      at(m.endsAt);
      await run();
      const r = (await reports()).find((x) => x.data.kind === 'scout')!.data as Extract<ReportData, { kind: 'scout' }>;
      at(Date.parse(m.endsAt) + m.times.at(-1)! + 1);
      await run();
      return r.camp!.garrison.reduce((sum, x) => sum + x.count, 0);
    };
    const seenDamaged = await scout();
    expect(seenDamaged).toBeGreaterThanOrEqual(Math.floor(left * 0.9) - 2);
    expect(seenDamaged).toBeLessThanOrEqual(Math.ceil(left * 1.1) + 2);
    at(stored.lastBattleAt!.getTime() + scaleDuration(CAMPS.recoverMs, TIME_SCALE));
    const seenFull = await scout();
    expect(seenFull).toBeGreaterThanOrEqual(Math.floor(full * 0.9) - 3);
  });

  it('a defeated camp respawns in the same zone after 10 minutes', async () => {
    const camp = await campNearMe(1);
    const sent = cityStateSchema.parse((await attack(camp, [inf(200)])).json());
    at(sent.marches[0]!.endsAt);
    await run();
    const inZone = await ctx.prisma.ashCamp.count({ where: { zone: camp.zone } });
    at(Date.parse(sent.marches[0]!.endsAt) + scaleDuration(CAMPS.respawnMs, TIME_SCALE));
    await run();
    expect(await ctx.prisma.ashCamp.count({ where: { zone: camp.zone } })).toBe(inZone + 1);
    expect(await ctx.prisma.nodeRespawn.count({ where: { kind: 'camp' } })).toBe(0);
  });
});

describe('player vs player', () => {
  it('attacks an enemy city in Sumbawa: battle, loot from above the protected amount, reports for both, incoming notice', async () => {
    await moveMeTo('sumbawa_west');
    const enemy = await opponent('sumbawa_west', { troops: [inf(20)], resources: { food: 50_000, obsidian: 50_000, sulfur: 1000, geothermal: 0 } });
    await setHospital(enemy.cityId, 1);
    // Back to my own session (impersonate switched only the cookie we hold for the enemy).
    const sent = await attack(enemy, [inf(300)]);
    expect(sent.statusCode).toBe(200);
    const march = cityStateSchema.parse(sent.json()).marches[0]!;

    // Defender sees the incoming attack (state + push).
    const enemyCity = await getCity(enemy.cookie);
    expect(enemyCity.incomingAttacks).toEqual([
      expect.objectContaining({ id: march.id, attacker: { username: 'penyerang', faction: 'obsidian_order', isBot: false }, arrivesAt: march.endsAt }),
    ]);
    expect(incomingEvents.at(-1)).toMatchObject({ playerId: enemy.playerId, attacks: [expect.objectContaining({ id: march.id })] });

    at(march.endsAt);
    await run();
    expect((await getCity(enemy.cookie)).incomingAttacks).toEqual([]);
    const [mine] = await battleReports();
    const [theirs] = await battleReports(enemy.cookie);
    expect(mine).toMatchObject({ role: 'attacker', targetKind: 'city', winner: 'attacker' });
    expect(theirs).toMatchObject({ role: 'defender', targetKind: 'city', winner: 'attacker', attacker: { username: 'penyerang' } });
    expect(theirs!.rounds).toEqual(mine!.rounds);

    // Loot = proportional share of what is above the protected amount, up to remaining carry.
    const remainingCarry = carryCapacity(mine!.attackerArmy.remaining, FACTIONS.obsidian_order.bonuses);
    expect(mine!.loot).toEqual(computeLoot(lootableResources({ food: 50_000, obsidian: 50_000, sulfur: 1000, geothermal: 0 }, 1), remainingCarry));
    const enemyAfter = await getCity(enemy.cookie);
    expect(Math.floor(enemyAfter.resources.food)).toBe(50_000 - mine!.loot.food);
    // Defender casualties: 60% wounded into the hospital, the rest dead.
    const defLost = theirs!.defenderArmy.wounded.concat(theirs!.defenderArmy.dead).reduce((s, x) => s + x.count, 0);
    expect(defLost).toBe(20);
    expect(enemyAfter.troops.find((t) => t.unitType === 'infantry')?.wounded).toBe(12);
    expect(enemyAfter.troops.find((t) => t.unitType === 'infantry')?.count ?? 0).toBe(0);

    const back = (await getCity()).marches[0]!;
    expect(back.cargo).toEqual(mine!.loot);
    expect(back.wounded.reduce((s, x) => s + x.count, 0)).toBe(mine!.attackerArmy.wounded.reduce((s, x) => s + x.count, 0));
  });

  it('removes the attacker’s shield when the attack is SENT (not on arrival)', async () => {
    await moveMeTo('sumbawa_west');
    const enemy = await opponent('sumbawa_west', { troops: [inf(5)] });
    expect((await post('/api/dev/shield', { minutes: 60 })).statusCode).toBe(200);
    expect((await getCity()).shieldUntil).not.toBeNull();
    const sent = cityStateSchema.parse((await attack(enemy, [inf(50)])).json());
    expect(sent.shieldUntil).toBeNull();
    // Attacking a camp keeps the shield.
    await post('/api/dev/shield', { minutes: 60 });
    const camp = await campNearMe(1);
    const second = cityStateSchema.parse((await attack(camp, [inf(50)])).json());
    expect(second.shieldUntil).not.toBeNull();
  });

  it('refuses attacks from or into Lombok, on shielded cities, own targets, with scouts, or on empty tiles', async () => {
    const enemySumbawa = await opponent('sumbawa_west', { troops: [inf(5)] });
    const reason = async (target: { x: number | null; y: number | null }, troops: UnitStack[] = [inf(10)]) => {
      const r = await attack(target, troops);
      return r.statusCode === 409 ? (r.json() as { reason: string }).reason : `status ${r.statusCode}`;
    };
    // I am in Lombok.
    expect(await reason(enemySumbawa)).toBe('pvp_safe_zone');
    const myCity = (await getWorld()).myCity!;
    expect(await reason(myCity)).toBe('own_target');

    await moveMeTo('sumbawa_west');
    const enemyLombok = await opponent('lombok_west', { troops: [inf(5)] });
    expect(await reason(enemyLombok)).toBe('pvp_safe_zone');
    await post('/api/dev/shield', { username: enemySumbawa.username, minutes: 30 });
    expect(await reason(enemySumbawa)).toBe('target_shielded');
    await post('/api/dev/shield', { username: enemySumbawa.username, minutes: null });
    expect(await reason(enemySumbawa, [inf(5), { unitType: 'scout', tier: 1, count: 1 }])).toBe('scouts_not_allowed');
    const here = (await getWorld()).myCity!;
    const empty = { x: here.x + 2, y: here.y };
    await revealCircle(ctx.prisma, me.playerId, empty, 2, world);
    expect(await reason(empty)).toMatch(/nothing_to_attack|invalid_target/);
    expect((await attack(enemySumbawa, [inf(5)])).statusCode).toBe(200);
  });

  it('an attack whose target got a shield on the way is called off and comes back', async () => {
    await moveMeTo('sumbawa_west');
    const enemy = await opponent('sumbawa_west', { troops: [inf(5)] });
    const sent = cityStateSchema.parse((await attack(enemy, [inf(50)])).json());
    await post('/api/dev/shield', { username: enemy.username, minutes: 600 });
    at(sent.marches[0]!.endsAt);
    await run();
    const [first] = await reports();
    expect(first!.data).toMatchObject({ kind: 'attack_cancelled', reason: 'target_shielded' });
    expect((await getCity()).marches[0]).toMatchObject({ status: 'returning' });
    expect(await battleReports(enemy.cookie)).toEqual([]);
  });
});

describe('occupied resource points', () => {
  it('in a war zone the attacker fights the gatherer, takes its cargo up to its carry, the rest stays in the point', async () => {
    await moveMeTo('sumbawa_west');
    const enemy = await opponent('sumbawa_west', { troops: [inf(40)] });
    // A resource point near the enemy, visible to both.
    const enemyCity = await ctx.prisma.city.findUniqueOrThrow({ where: { id: enemy.cityId } });
    const nodes = await ctx.prisma.resourceNode.findMany({ where: { zone: 'sumbawa_west' } });
    const node = nodes.sort((a, b) => Math.hypot(a.x - enemyCity.x!, a.y - enemyCity.y!) - Math.hypot(b.x - enemyCity.x!, b.y - enemyCity.y!))[0]!;
    await revealCircle(ctx.prisma, enemy.playerId, node, 1, world);
    await revealCircle(ctx.prisma, me.playerId, node, 1, world);

    const g = cityStateSchema.parse((await post('/api/marches', { kind: 'gather', target: { x: node.x, y: node.y }, troops: [inf(40)] }, enemy.cookie)).json());
    const gather = g.marches[0]!;
    at(gather.endsAt);
    await run();
    expect((await getWorld()).resourceNodes.find((n) => n.id === node.id)?.occupiedBy).toMatchObject({ username: enemy.username, gathering: true, isMine: false });

    const sent = cityStateSchema.parse((await attack(node, [inf(300)])).json());
    const march = sent.marches[0]!;
    expect(march.attack?.targetKind).toBe('gather');
    // Make sure the gatherer is still gathering when we arrive.
    const occupantRow = await ctx.prisma.march.findFirstOrThrow({ where: { playerId: enemy.playerId } });
    await ctx.prisma.march.update({ where: { id: occupantRow.id }, data: { endsAt: new Date(Date.parse(march.endsAt) + 3_600_000) } });
    const amountBefore = (await ctx.prisma.resourceNode.findUniqueOrThrow({ where: { id: node.id } })).amount;

    at(march.endsAt);
    await run();
    const [mine] = await battleReports();
    const [theirs] = await battleReports(enemy.cookie);
    expect(mine).toMatchObject({ role: 'attacker', targetKind: 'gather', winner: 'attacker' });
    expect(theirs).toMatchObject({ role: 'defender', targetKind: 'gather' });
    const taken = mine!.loot[node.resource as 'food'];
    expect(taken).toBeGreaterThan(0);
    expect((await ctx.prisma.resourceNode.findUniqueOrThrow({ where: { id: node.id } })).amount).toBe(amountBefore - taken);
    // Gatherer: either wiped out, or heading home empty-handed.
    const occupantAfter = await ctx.prisma.march.findFirst({ where: { playerId: enemy.playerId } });
    if (occupantAfter) expect(occupantAfter).toMatchObject({ status: 'returning', cargoFood: 0, cargoObsidian: 0, cargoSulfur: 0, cargoGeothermal: 0, nodeId: null });
    // The attacker does not start gathering: it heads home with the loot.
    expect((await getCity()).marches[0]).toMatchObject({ status: 'returning', kind: 'attack' });
  });

  it('in Lombok an occupied point cannot be attacked', async () => {
    const other = await newPlayer('tetangga');
    await setTroops(other.cityId, [inf(20)]);
    const node = (await getWorld()).resourceNodes[0]!;
    await revealCircle(ctx.prisma, other.playerId, node, 1, world);
    expect((await post('/api/marches', { kind: 'gather', target: { x: node.x, y: node.y }, troops: [inf(20)] }, other.cookie)).statusCode).toBe(200);
    const r = await attack(node, [inf(50)]);
    expect(r.statusCode).toBe(409);
    expect(r.json()).toMatchObject({ reason: 'pvp_safe_zone' });
  });
});

describe('downtime', () => {
  it('battles that happen while the server is down are processed in endsAt → id order, after the defender’s own earlier events', async () => {
    await moveMeTo('sumbawa_west');
    const enemy = await opponent('sumbawa_west', { troops: [inf(30)] });
    const second = await opponent('sumbawa_west', { troops: [inf(400)] });

    // The defender sends 30 out gathering; they come home BEFORE the first attack lands.
    const enemyCity = await ctx.prisma.city.findUniqueOrThrow({ where: { id: enemy.cityId } });
    const node = (await ctx.prisma.resourceNode.findMany({ where: { zone: 'sumbawa_west' } })).sort(
      (a, b) => Math.hypot(a.x - enemyCity.x!, a.y - enemyCity.y!) - Math.hypot(b.x - enemyCity.x!, b.y - enemyCity.y!),
    )[0]!;
    await revealCircle(ctx.prisma, enemy.playerId, node, 1, world);
    await revealCircle(ctx.prisma, second.playerId, { x: enemyCity.x!, y: enemyCity.y! }, 2, world);
    expect((await post('/api/marches', { kind: 'gather', target: { x: node.x, y: node.y }, troops: [inf(30)] }, enemy.cookie)).statusCode).toBe(200);

    expect((await attack(enemy, [inf(60)])).statusCode).toBe(200);
    expect((await attack(enemy, [inf(300)], second.cookie)).statusCode).toBe(200);

    // Pin the times: gatherer home at +100 s, my attack lands at +200 s, the second at +200 s too
    // (same endsAt → id order decides), all while the server is down.
    const gatherer = await ctx.prisma.march.findFirstOrThrow({ where: { playerId: enemy.playerId } });
    await ctx.prisma.march.update({
      where: { id: gatherer.id },
      data: { status: 'returning', path: JSON.stringify([node, { x: enemyCity.x, y: enemyCity.y }]), times: JSON.stringify([0, 100_000]), startsAt: T0, endsAt: new Date(T0.getTime() + 100_000), nodeId: null },
    });
    const attacks = await ctx.prisma.march.findMany({ where: { kind: 'attack' }, orderBy: { id: 'asc' } });
    for (const a of attacks) await ctx.prisma.march.update({ where: { id: a.id }, data: { endsAt: new Date(T0.getTime() + 200_000) } });

    await ctx.app.close();
    at(T0.getTime() + 250_000);
    ctx.app = await buildApp({ prisma: ctx.prisma, timeScale: TIME_SCALE, jwtSecret: TEST_JWT_SECRET, now: () => clock, world, rng: createRng(3), devTools: true });
    await ctx.app.scheduler.runOnce();

    const defenderReports = (await battleReports(enemy.cookie)).reverse(); // oldest first
    expect(defenderReports).toHaveLength(2);
    // First battle (lower id): the 30 returned gatherers + 30 at home defend.
    expect(defenderReports[0]!.defenderArmy.start).toEqual([inf(30)]); // all 30 were out gathering and came home first
    expect(defenderReports[0]!.attacker.username).toBe(attacks[0]!.playerId === me.playerId ? 'penyerang' : second.username);
    // Second battle sees exactly what the first one left.
    expect(defenderReports[1]!.defenderArmy.start).toEqual(defenderReports[0]!.defenderArmy.remaining);
  });
});

describe('developer endpoints', () => {
  it('move my city to a zone or a tile, refusing invalid tiles and active marches', async () => {
    const moved = await moveMeTo('sumbawa_east');
    const city = await ctx.prisma.city.findUniqueOrThrow({ where: { id: me.cityId } });
    expect(city.zone).toBe('sumbawa_east');
    expect(moved.cityId).toBe(me.cityId);
    expect((await post('/api/dev/city/move', { x: 60, y: 30 })).json()).toMatchObject({ error: 'placement_failed' });
    const camp = await campNearMe(1);
    await attack(camp, [inf(10)]);
    expect((await post('/api/dev/city/move', { zone: 'lombok_west' })).json()).toMatchObject({ error: 'marches_active' });
  });

  it('impersonate works only for bot accounts, even in development', async () => {
    await newPlayer('manusia');
    const human = await post('/api/dev/impersonate', { username: 'manusia' });
    expect(human.statusCode).toBe(403);
    expect(human.json()).toMatchObject({ error: 'not_a_bot' });
    expect(human.cookies.find((c) => c.name === 'nx_session')).toBeUndefined();
    expect((await post('/api/dev/impersonate', { username: 'tidak_ada' })).statusCode).toBe(404);
    const bot = await opponent('sumbawa_west');
    const meAsBot = await ctx.app.inject({ method: 'GET', url: '/api/me', headers: { cookie: bot.cookie } });
    expect(meAsBot.json()).toMatchObject({ player: { username: bot.username, isBot: true } });
  });

  it('create opponents with troops/resources in a zone and list them; shield set and clear', async () => {
    const enemy = await opponent('tambora', { troops: [inf(7, 2)], resources: { food: 1234, obsidian: 0, sulfur: 0, geothermal: 0 } });
    expect(enemy.zone).toBe('tambora');
    const state = await getCity(enemy.cookie);
    expect(state.troops).toEqual([{ unitType: 'infantry', tier: 2, count: 7, wounded: 0 }]);
    expect(Math.floor(state.resources.food)).toBe(1234);
    expect(state.shieldUntil).toBeNull();
    const list = (await ctx.app.inject({ method: 'GET', url: '/api/dev/opponents', headers: { cookie: me.cookie } })).json() as { opponents: { username: string }[] };
    expect(list.opponents.map((o) => o.username)).toContain(enemy.username);
    const set = await post('/api/dev/shield', { username: enemy.username, minutes: 20 });
    expect(Date.parse((set.json() as { shieldUntil: string }).shieldUntil)).toBe(T0.getTime() + scaleDuration(20 * 60_000, TIME_SCALE));
    expect((await post('/api/dev/shield', { username: enemy.username, minutes: null })).json()).toMatchObject({ shieldUntil: null });
  });

  it('do not exist outside development (404)', async () => {
    const production = await buildApp({ prisma: ctx.prisma, timeScale: 1, jwtSecret: TEST_JWT_SECRET });
    try {
      const routes: [string, string][] = [
        ['POST', '/api/dev/resources'],
        ['POST', '/api/dev/wounded'],
        ['POST', '/api/dev/city/move'],
        ['GET', '/api/dev/opponents'],
        ['POST', '/api/dev/opponents'],
        ['POST', '/api/dev/shield'],
        ['POST', '/api/dev/impersonate'],
      ];
      for (const [method, url] of routes) {
        const response = await production.inject({ method: method as 'GET' | 'POST', url, headers: { cookie: me.cookie }, ...(method === 'POST' ? { payload: {} } : {}) });
        expect(response.statusCode, url).toBe(404);
      }
    } finally {
      await production.close();
    }
  });
});
