import {
  COMBAT,
  fortressCaptured,
  isPvpSafeZone,
  mergeStacks,
  resolveBattle,
  splitCasualties,
  splitLossesByOwner,
  subtractStacks,
  zoneAt,
  ZONE_KEYS,
  type BattleParticipant,
  type UnitStack,
  type ZoneKey,
} from '@nusantarax/shared';
import { membershipOf } from '../alliance/store';
import { memberIdsOf } from '../alliance/territory';
import { catchUpCity, type Db } from '../city/engine';
import { addWounded } from '../city/military';
import { GARRISON_ENDS_AT, npcGarrisonAt, setFortressOwner, stationedGarrisons } from '../world/fortress';
import { army, cancelMarch, EMPTY, modsOf, NPC, participant, returnAfterBattle, type Army } from './battle';
import { createReport, type MarchContext, type MarchOutbox } from './common';
import { flushEruptionReport } from '../world/eruption';
import type { MarchRecord } from './store';

const isZoneKey = (value: string): value is ZoneKey => (ZONE_KEYS as readonly string[]).includes(value);

/** Wounded of a city enter its hospital at `at` (after settling it); returns those without a bed. */
async function hospitalise(db: Db, cityId: string, wounded: UnitStack[], at: Date, timeScale: number): Promise<UnitStack[]> {
  if (wounded.length === 0) return [];
  await catchUpCity(db, cityId, at, timeScale);
  return (await addWounded(db, cityId, wounded)).died;
}

/**
 * An attack reaches a Territory Fortress (GDD §11):
 * - Eligibility is checked again: attacker in an alliance, city in a war zone, not its own fortress.
 * - Defenders: the NPC garrison (damage stays until it recovers) or every garrison march merged.
 *   Player casualties are split back per garrison march (per type + tier, proportional); their
 *   wounded (60%) enter each owner's hospital at once.
 * - Captured only when all defenders are gone: the attacker's survivors stay as garrison and its
 *   wounded are sent to its hospital at once (DESIGN-TODO); otherwise the attacker goes home.
 * Reports go to the attacker and to every garrison owner.
 */
export async function resolveFortressAttack(db: Db, m: MarchRecord, at: Date, ctx: MarchContext, out: MarchOutbox): Promise<void> {
  const target = { x: m.targetX, y: m.targetY };
  const fort = m.targetId ? await db.fortress.findUnique({ where: { id: m.targetId } }) : null;
  if (!fort || !isZoneKey(fort.zone)) return cancelMarch(db, m, at, ctx, out, 'target_gone');
  const attackerCity = await db.city.findUniqueOrThrow({ where: { id: m.cityId }, include: { player: true } });
  const membership = await membershipOf(db, m.playerId);
  if (!membership) return cancelMarch(db, m, at, ctx, out, 'no_alliance');
  if (!isZoneKey(attackerCity.zone) || isPvpSafeZone(attackerCity.zone)) return cancelMarch(db, m, at, ctx, out, 'not_in_war_zone');
  if (fort.ownerAllianceId === membership.allianceId) return cancelMarch(db, m, at, ctx, out, 'same_alliance');

  const zone = fort.zone;
  // Members of the owning alliance had this attack in their incoming list: it is over now.
  if (fort.ownerAllianceId) for (const id of await memberIdsOf(db, fort.ownerAllianceId)) out.incomingChanged.add(id);
  const previousOwner = fort.ownerAllianceId ? await db.alliance.findUnique({ where: { id: fort.ownerAllianceId }, select: { name: true, tag: true } }) : null;
  const playerHeld = fort.ownerAllianceId !== null;
  const garrisons = playerHeld ? await stationedGarrisons(db, fort.id) : [];
  const defenders = playerHeld ? mergeStacks(garrisons.flatMap((g) => g.troops)) : npcGarrisonAt(fort, at, ctx.timeScale);

  const attacker = attackerCity.player;
  const result = resolveBattle(m.troops, defenders, modsOf(attacker.faction));
  const attackerSplit = splitCasualties(result.attacker.losses, playerHeld ? COMBAT.woundedShare.attackerPvp : COMBAT.woundedShare.attackerPve);

  // ---- Defender casualties ----
  const owners: (BattleParticipant & { army: Army })[] = [];
  const ownerIds: string[] = [];
  let defenderWounded: UnitStack[] = [];
  let defenderDead: UnitStack[] = [];
  let defenderNoBed: UnitStack[] = [];
  if (playerHeld) {
    const split = splitLossesByOwner(
      garrisons.map((g) => ({ key: g, troops: g.troops })),
      result.defender.losses,
    );
    const byPlayer = new Map<string, { start: UnitStack[]; losses: UnitStack[]; remaining: UnitStack[]; wounded: UnitStack[]; dead: UnitStack[]; noBed: UnitStack[] }>();
    for (const { key: g, losses } of split) {
      const remaining = subtractStacks(g.troops, losses);
      const cas = splitCasualties(losses, COMBAT.woundedShare.defender);
      const noBed = await hospitalise(db, g.cityId, cas.wounded, at, ctx.timeScale);
      if (remaining.length === 0) {
        await flushEruptionReport(db, g, ctx, false);
        await db.march.delete({ where: { id: g.id } });
      }
      else if (losses.length > 0) await db.march.update({ where: { id: g.id }, data: { troops: JSON.stringify(remaining) } });
      const entry = byPlayer.get(g.playerId) ?? { start: [], losses: [], remaining: [], wounded: [], dead: [], noBed: [] };
      entry.start.push(...g.troops);
      entry.remaining.push(...remaining);
      entry.wounded.push(...cas.wounded);
      entry.dead.push(...cas.dead);
      entry.noBed.push(...noBed);
      byPlayer.set(g.playerId, entry);
    }
    for (const [playerId, e] of byPlayer) {
      const player = await db.player.findUniqueOrThrow({ where: { id: playerId }, select: { username: true, faction: true, isBot: true } });
      owners.push({
        ...participant(player),
        army: { start: mergeStacks(e.start), wounded: mergeStacks(e.wounded), dead: mergeStacks(e.dead), remaining: mergeStacks(e.remaining), noBed: mergeStacks(e.noBed) },
      });
      ownerIds.push(playerId);
      defenderWounded.push(...e.wounded);
      defenderDead.push(...e.dead);
      defenderNoBed.push(...e.noBed);
    }
    defenderWounded = mergeStacks(defenderWounded);
    defenderDead = mergeStacks(defenderDead);
    defenderNoBed = mergeStacks(defenderNoBed);
  } else {
    // NPC losses simply disappear; the damaged garrison stays until it recovers.
    defenderDead = result.defender.losses;
    await db.fortress.update({ where: { id: fort.id }, data: { npcGarrison: JSON.stringify(result.defender.remaining), lastBattleAt: at } });
  }

  // ---- Outcome ----
  const captured = fortressCaptured(result);
  if (captured) {
    await setFortressOwner(db, fort, membership.allianceId, at, ctx);
    const noBed = await hospitalise(db, m.cityId, mergeStacks([...m.wounded, ...attackerSplit.wounded]), at, ctx.timeScale);
    if (noBed.length > 0) await createReport(db, m.playerId, { kind: 'hospital_full', target, zone, died: noBed });
    await db.march.update({
      where: { id: m.id },
      data: { status: 'garrison', endsAt: GARRISON_ENDS_AT, troops: JSON.stringify(result.attacker.remaining), wounded: '[]', revealedIndex: Math.max(0, m.path.length - 1) },
    });
  } else {
    await returnAfterBattle(db, m, at, result.attacker.remaining, attackerSplit.wounded, EMPTY, ctx);
  }

  const report = {
    kind: 'battle' as const,
    target,
    zone: zoneAt(ctx.world, target.x, target.y),
    targetKind: 'fortress' as const,
    campLevel: null,
    attacker: participant(attacker),
    defender: previousOwner ? { username: `[${previousOwner.tag}] ${previousOwner.name}`, faction: null, isBot: false, isNpc: false } : NPC,
    winner: result.winner,
    rounds: result.rounds,
    attackerArmy: army(result.attacker, attackerSplit),
    defenderArmy: army(result.defender, { wounded: defenderWounded, dead: defenderDead }, defenderNoBed),
    loot: EMPTY,
    reward: null,
    fortress: { zone, captured, previousOwner: previousOwner ? { name: previousOwner.name, tag: previousOwner.tag } : null },
    owners,
  };
  await createReport(db, m.playerId, { ...report, role: 'attacker' });
  for (const id of ownerIds) await createReport(db, id, { ...report, role: 'defender' });

  out.complete(m.playerId, {
    kind: 'march',
    event: captured ? 'fortress_captured' : result.winner === 'attacker' ? 'battle_won' : 'battle_lost',
    marchKind: 'attack',
    target,
  });
  for (const id of ownerIds) out.complete(id, { kind: 'defended', won: !captured, attacker: attacker.username, where: 'fortress' });
}
