import { refundMarchStamina } from '../players/stamina';
import {
  addResources,
  campItemDrop,
  rescueRoll,
  type SurvivorGain,
  campReward,
  ERUPTION_ITEM_REWARDS,
  carryCapacity,
  COMBAT,
  computeLoot,
  isPvpSafeZone,
  isShielded,
  lootableResources,
  mergeStacks,
  resolveBattle,
  returnRoute,
  splitCasualties,
  subtractResources,
  UNITS,
  zoneAt,
  ZONE_KEYS,
  type BattleModifiers,
  type BattleParticipant,
  type BattleResult,
  type FactionKey,
  type ReportData,
  type ReportDataInput,
  type ResourceAmounts,
  type UnitStack,
  type ZoneKey,
} from '@nusantarax/shared';
import { catchUpCity, toStack, type Db } from '../city/engine';
import { areAllies } from '../alliance/store';
import { addWounded } from '../city/military';
import { campGarrisonAt, defeatCamp } from '../world/camps';
import { grantItems } from '../items/store';
import { grantSurvivors } from '../survivors/store';
import { resolveFortressAttack } from './fortressBattle';
import { flushEruptionReport, gatheredSoFar, gatheringEndsAt } from '../world/eruption';
import { bonusesOf, coversCity, createReport, drainNode, startReturn, type MarchContext, type MarchOutbox } from './common';
import { cargoFrom, cargoOf, cargoColumns, isResourceKey, parseMarch, type MarchRecord } from './store';

type BattleReport = Extract<ReportData, { kind: 'battle' }>;
export type Army = BattleReport['attackerArmy'];
type AttackCancelReason = Extract<ReportDataInput, { kind: 'attack_cancelled' }>['reason'];

export const EMPTY: ResourceAmounts = { food: 0, obsidian: 0, sulfur: 0, geothermal: 0 };
export const NPC: BattleParticipant = { username: null, faction: null, isBot: false, isNpc: true };
const isZoneKey = (value: string): value is ZoneKey => (ZONE_KEYS as readonly string[]).includes(value);

export function modsOf(faction: string | null): BattleModifiers {
  return { vehicleAttackMultiplier: bonusesOf(faction)?.vehicleAttackMultiplier ?? 1 };
}

export function participant(player: { username: string; faction: string | null; isBot: boolean }): BattleParticipant {
  return { username: player.username, faction: (player.faction as FactionKey | null) ?? null, isBot: player.isBot, isNpc: false };
}

export function army(side: BattleResult['attacker'], split: { wounded: UnitStack[]; dead: UnitStack[] }, noBed: UnitStack[] = []): Army {
  return { start: side.start, wounded: split.wounded, dead: split.dead, remaining: side.remaining, noBed };
}

const nonCombat = (stacks: readonly UnitStack[]) => stacks.filter((s) => s.count > 0 && !UNITS[s.unitType].combat);

/** The attack march heads home with its survivors, its new wounded and its plunder. */
export async function returnAfterBattle(
  db: Db,
  m: MarchRecord,
  at: Date,
  survivors: UnitStack[],
  wounded: UnitStack[],
  cargo: ResourceAmounts,
  ctx: MarchContext,
): Promise<void> {
  const allWounded = mergeStacks([...m.wounded, ...wounded]);
  if (survivors.length === 0 && allWounded.length === 0) {
    await flushEruptionReport(db, m, ctx, false);
    await db.march.delete({ where: { id: m.id } });
    return;
  }
  const home = returnRoute(m.path, m.times, m.times[m.times.length - 1] ?? 0);
  await startReturn(db, m, at, home, {
    troops: JSON.stringify(survivors),
    wounded: JSON.stringify(allWounded),
    ...cargoFrom(addResources(cargoOf(m), cargo)),
  });
}

/** No battle (or no garrison post): the target is gone, shielded, in a safe zone… The march comes back. */
export async function cancelMarch(
  db: Db,
  m: MarchRecord,
  at: Date,
  ctx: MarchContext,
  out: MarchOutbox,
  reason: AttackCancelReason,
): Promise<void> {
  const target = { x: m.targetX, y: m.targetY };
  // No battle happened: the stamina of a camp attack comes back (Phase 11B-1c).
  await refundMarchStamina(db, m, at, ctx.timeScale);
  await createReport(db, m.playerId, { kind: 'attack_cancelled', target, zone: zoneAt(ctx.world, target.x, target.y), reason, troops: m.troops });
  await startReturn(db, m, at, returnRoute(m.path, m.times, m.times[m.times.length - 1] ?? 0));
  out.complete(m.playerId, { kind: 'march', event: 'attack_cancelled', marchKind: m.kind, target });
}

/**
 * An attack march reaches its target (GDD §7): Ash Walker camp, an enemy city, or an enemy march
 * gathering at a resource point. Runs inside the world-wide catch-up, in endsAt → id order, so the
 * defender's own earlier events (marches home, finished training) are already applied.
 */
export async function resolveAttack(db: Db, m: MarchRecord, at: Date, ctx: MarchContext, out: MarchOutbox): Promise<void> {
  if (m.targetKind === 'fortress') return resolveFortressAttack(db, m, at, ctx, out);
  const target = { x: m.targetX, y: m.targetY };
  const zone = zoneAt(ctx.world, target.x, target.y);
  const attackerCity = await db.city.findUniqueOrThrow({ where: { id: m.cityId }, include: { player: true } });
  const attacker = attackerCity.player;
  const attackerZone = isZoneKey(attackerCity.zone) ? attackerCity.zone : zone;
  const base = { kind: 'battle' as const, target, zone, attacker: participant(attacker) };

  if (m.targetKind === 'camp') {
    const camp = await db.ashCamp.findUnique({ where: { x_y: target } });
    if (!camp) return cancelMarch(db, m, at, ctx, out, 'target_gone');
    const result = resolveBattle(m.troops, campGarrisonAt(camp, at, ctx.timeScale), modsOf(attacker.faction));
    const attackerSplit = splitCasualties(result.attacker.losses, COMBAT.woundedShare.attackerPve);
    const won = result.winner === 'attacker';
    const reward = won ? campReward(camp.level, isZoneKey(camp.zone) ? camp.zone : zone) : null;
    if (won) await defeatCamp(db, camp, at, ctx.timeScale);
    else await db.ashCamp.update({ where: { id: camp.id }, data: { garrison: JSON.stringify(result.defender.remaining), lastBattleAt: at } });
    // Item drop (Phase 11B-1): granted at the battle; the resource reward still travels home.
    const items = won ? campItemDrop(camp.level, ctx.rng) : [];
    if (items.length > 0) {
      await grantItems(db, m.playerId, items, 'camp_drop', at, { reference: m.id });
      out.gainItems(m.playerId, items, 'camp_drop');
    }
    // Survivors rescued (Phase 11C): settled into the city at the battle; refused when the Lodge is full.
    const rescued = won ? rescueRoll(camp.level, ctx.rng) : 0;
    let survivors: SurvivorGain | null = null;
    if (rescued > 0) {
      await catchUpCity(db, m.cityId, at, ctx.timeScale);
      const grant = await grantSurvivors(db, m.cityId, rescued, 'camp', at, { reference: m.id });
      survivors = { count: grant.granted, rejected: grant.rejected };
      out.complete(m.playerId, { kind: 'survivors', source: 'camp', count: grant.granted, rejected: grant.rejected });
    }

    await createReport(db, m.playerId, {
      ...base,
      role: 'attacker',
      targetKind: 'camp',
      campLevel: camp.level,
      defender: NPC,
      winner: result.winner,
      rounds: result.rounds,
      attackerArmy: army(result.attacker, attackerSplit),
      // NPC casualties simply disappear.
      defenderArmy: army(result.defender, { wounded: [], dead: result.defender.losses }),
      loot: EMPTY,
      reward,
      items,
      survivors,
    }, at);
    await returnAfterBattle(db, m, at, result.attacker.remaining, attackerSplit.wounded, reward ?? EMPTY, ctx);
    out.complete(m.playerId, { kind: 'march', event: won ? 'battle_won' : 'battle_lost', marchKind: 'attack', target });
    return;
  }

  if (m.targetKind === 'city') {
    const candidates = await db.city.findMany({
      where: { x: { gte: target.x - 1, lte: target.x }, y: { gte: target.y - 1, lte: target.y } },
      include: { player: true, buildings: { where: { key: 'warehouse' } } },
    });
    const city = candidates.find((c) => coversCity(c, target) && c.playerId !== m.playerId);
    if (m.targetPlayerId) out.incomingChanged.add(m.targetPlayerId);
    if (!city) return cancelMarch(db, m, at, ctx, out, 'target_gone');
    const cityZone = isZoneKey(city.zone) ? city.zone : zone;
    if (isPvpSafeZone(cityZone) || isPvpSafeZone(attackerZone)) return cancelMarch(db, m, at, ctx, out, 'pvp_safe_zone');
    if (await areAllies(db, m.playerId, city.playerId)) return cancelMarch(db, m, at, ctx, out, 'same_alliance');
    if (isShielded(city.shieldUntil, at)) return cancelMarch(db, m, at, ctx, out, 'target_shielded');

    // Defender = healthy troops in the city right now (training, wounded and marching units are not there).
    await catchUpCity(db, city.id, at, ctx.timeScale);
    const troopRows = await db.troops.findMany({ where: { cityId: city.id, count: { gt: 0 } } });
    const defenders = troopRows.map((row) => toStack(row)).filter((s): s is UnitStack => s !== null);
    const result = resolveBattle(m.troops, defenders, modsOf(attacker.faction), modsOf(city.player.faction));

    for (const loss of result.defender.losses) {
      await db.troops.update({
        where: { cityId_unitType_tier: { cityId: city.id, unitType: loss.unitType, tier: loss.tier } },
        data: { count: { decrement: loss.count } },
      });
    }
    const defenderSplit = splitCasualties(result.defender.losses, COMBAT.woundedShare.defender);
    const { died: noBed } = await addWounded(db, city.id, defenderSplit.wounded);
    const attackerSplit = splitCasualties(result.attacker.losses, COMBAT.woundedShare.attackerPvp);

    let loot = EMPTY;
    if (result.winner === 'attacker') {
      const resources = await db.resources.findUniqueOrThrow({ where: { cityId: city.id } });
      const available = lootableResources(resources, city.buildings[0]?.level ?? 0);
      loot = computeLoot(available, carryCapacity(result.attacker.remaining, bonusesOf(attacker.faction)));
      await db.resources.update({ where: { cityId: city.id }, data: subtractResources(resources, loot) });
    }

    const report = {
      ...base,
      targetKind: 'city' as const,
      campLevel: null,
      defender: participant(city.player),
      winner: result.winner,
      rounds: result.rounds,
      attackerArmy: army(result.attacker, attackerSplit),
      defenderArmy: army(result.defender, defenderSplit, noBed),
      loot,
      reward: null,
    };
    await createReport(db, m.playerId, { ...report, role: 'attacker' });
    await createReport(db, city.playerId, { ...report, role: 'defender' });
    await returnAfterBattle(db, m, at, result.attacker.remaining, attackerSplit.wounded, loot, ctx);
    out.complete(m.playerId, { kind: 'march', event: result.winner === 'attacker' ? 'battle_won' : 'battle_lost', marchKind: 'attack', target });
    out.complete(city.playerId, { kind: 'defended', won: result.winner === 'defender', attacker: attacker.username, where: 'city' });
    return;
  }

  // Occupied resource point (war zones): fight the march gathering there.
  const node = await db.resourceNode.findUnique({ where: { x_y: target } });
  const occupantRow = node
    ? await db.march.findFirst({ where: { nodeId: node.id, status: 'gathering' }, include: { player: true } })
    : null;
  // DESIGN-TODO: a gatherer still on its way (outbound) is not attacked; the attack is called off.
  if (!node || !occupantRow || occupantRow.playerId === m.playerId) return cancelMarch(db, m, at, ctx, out, 'target_gone');
  if (isPvpSafeZone(zone) || isPvpSafeZone(attackerZone)) return cancelMarch(db, m, at, ctx, out, 'pvp_safe_zone');
  if (await areAllies(db, m.playerId, occupantRow.playerId)) return cancelMarch(db, m, at, ctx, out, 'same_alliance');

  const occupant = parseMarch(occupantRow);
  // Eruption pauses do not count towards what the gatherer has collected.
  const gathered = await gatheredSoFar(db, occupant, at, ctx.timeScale);
  const result = resolveBattle(m.troops, occupant.troops, modsOf(attacker.faction), modsOf(occupantRow.player.faction));
  const attackerSplit = splitCasualties(result.attacker.losses, COMBAT.woundedShare.attackerPvp);
  // DESIGN-TODO: a gatherer under attack uses the defender share (60%); its wounded travel home with it.
  const defenderSplit = splitCasualties(result.defender.losses, COMBAT.woundedShare.defender);
  const occupantTroops = mergeStacks([...result.defender.remaining, ...nonCombat(occupant.troops)]);
  const occupantWounded = mergeStacks([...occupant.wounded, ...defenderSplit.wounded]);
  const resource = isResourceKey(occupant.gatherResource) ? occupant.gatherResource : null;

  let loot = EMPTY;
  if (result.winner === 'attacker') {
    // The gatherer loses its cargo; the attacker takes what fits, the rest stays in the point.
    const take = Math.min(gathered, carryCapacity(result.attacker.remaining, bonusesOf(attacker.faction)));
    if (resource && take > 0) {
      loot = { ...EMPTY, [resource]: take };
      await drainNode(db, node.id, take, at, ctx);
    }
    if (occupantTroops.length === 0 && occupantWounded.length === 0) {
      await flushEruptionReport(db, occupant, ctx, false);
      await db.march.delete({ where: { id: occupant.id } });
    } else {
      await startReturn(db, occupant, at, returnRoute(occupant.path, occupant.times, occupant.times[occupant.times.length - 1] ?? 0), {
        troops: JSON.stringify(occupantTroops),
        wounded: JSON.stringify(occupantWounded),
        ...cargoColumns(null, 0),
        nodeId: null,
      });
    }
  } else {
    // The gatherer keeps gathering with fewer troops: what it can carry may shrink.
    const amount = Math.max(gathered, Math.min(occupant.gatherAmount ?? 0, carryCapacity(occupantTroops, bonusesOf(occupantRow.player.faction))));
    const ends = (await gatheringEndsAt(db, occupant, occupant.gatherStartedAt ?? at, amount, at, ctx.timeScale)).getTime();
    await db.march.update({
      where: { id: occupant.id },
      data: {
        troops: JSON.stringify(occupantTroops),
        wounded: JSON.stringify(occupantWounded),
        gatherAmount: amount,
        endsAt: new Date(Math.max(ends, at.getTime())),
      },
    });
  }

  const report = {
    ...base,
    targetKind: 'gather' as const,
    campLevel: null,
    defender: participant(occupantRow.player),
    winner: result.winner,
    rounds: result.rounds,
    attackerArmy: army(result.attacker, attackerSplit),
    defenderArmy: army(result.defender, defenderSplit),
    loot,
    reward: null,
  };
  // Taking an Eruption Material point from its gatherer (Phase 11B-1).
  const captured = result.winner === 'attacker' && node.eruptionId !== null ? [...ERUPTION_ITEM_REWARDS.captured] : [];
  if (captured.length > 0) {
    await grantItems(db, m.playerId, captured, 'eruption_material', at, { reference: m.id });
    out.gainItems(m.playerId, captured, 'eruption_material');
  }
  await createReport(db, m.playerId, { ...report, role: 'attacker', items: captured });
  await createReport(db, occupant.playerId, { ...report, role: 'defender' });
  await returnAfterBattle(db, m, at, result.attacker.remaining, attackerSplit.wounded, loot, ctx);
  out.complete(m.playerId, { kind: 'march', event: result.winner === 'attacker' ? 'battle_won' : 'battle_lost', marchKind: 'attack', target });
  out.complete(occupant.playerId, { kind: 'defended', won: result.winner === 'defender', attacker: attacker.username, where: 'gather' });
}
