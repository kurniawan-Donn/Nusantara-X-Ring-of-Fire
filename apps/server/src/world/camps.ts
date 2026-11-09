import {
  CAMPS,
  campGarrison,
  isValidCampSpot,
  pickCampSpawn,
  scaleDuration,
  ZONE_KEYS,
  type Rng,
  type UnitStack,
  type World,
  type ZoneKey,
} from '@nusantarax/shared';
import type { AshCamp } from '../generated/prisma/client';
import type { Db } from '../city/engine';
import { parseStacks } from '../march/store';

const isZoneKey = (value: string): value is ZoneKey => (ZONE_KEYS as readonly string[]).includes(value);

/**
 * Garrison of a camp at `at`: what is left after earlier battles, or the full garrison again once
 * CAMPS.recoverMs (game time, through TIME_SCALE) has passed since its last battle.
 */
export function campGarrisonAt(camp: Pick<AshCamp, 'level' | 'garrison' | 'lastBattleAt'>, at: Date, timeScale: number): UnitStack[] {
  if (!camp.lastBattleAt) return campGarrison(camp.level);
  const recovered = at.getTime() - camp.lastBattleAt.getTime() >= scaleDuration(CAMPS.recoverMs, timeScale);
  return recovered ? campGarrison(camp.level) : parseStacks(camp.garrison);
}

/** Tiles of everything a new camp must keep away from (`nodes` = camps + resource points). */
async function campOccupancy(db: Db) {
  const [camps, nodes, cities] = await Promise.all([
    db.ashCamp.findMany({ select: { x: true, y: true } }),
    db.resourceNode.findMany({ select: { x: true, y: true } }),
    db.city.findMany({ where: { x: { not: null }, y: { not: null } }, select: { x: true, y: true } }),
  ]);
  return { nodes: [...camps, ...nodes], cities: cities.map((c) => ({ x: c.x as number, y: c.y as number })) };
}

async function createCamp(db: Db, zone: ZoneKey, world: World, rng: Rng): Promise<boolean> {
  const spawn = pickCampSpawn(world, zone, await campOccupancy(db), rng);
  if (!spawn) return false;
  await db.ashCamp.create({
    data: { x: spawn.x, y: spawn.y, zone: spawn.zone, level: spawn.level, garrison: JSON.stringify(campGarrison(spawn.level)) },
  });
  return true;
}

/**
 * Fills every zone up to its configured camp count (idempotent). Defeated camps waiting to respawn
 * count as present, so a restart does not double them.
 */
export async function seedCamps(db: Db, world: World, rng: Rng): Promise<number> {
  const [camps, pending] = await Promise.all([
    db.ashCamp.findMany({ select: { zone: true } }),
    db.nodeRespawn.findMany({ where: { kind: 'camp' }, select: { zone: true } }),
  ]);
  let created = 0;
  for (const zoneConfig of CAMPS.zones) {
    const present = [...camps, ...pending].filter((c) => c.zone === zoneConfig.zone).length;
    for (let i = present; i < zoneConfig.count; i++) {
      if (!(await createCamp(db, zoneConfig.zone, world, rng))) break;
      created++;
    }
  }
  return created;
}

/** Deletes camps whose tile is no longer valid for their zone (after a generator change). */
export async function removeInvalidCamps(db: Db, world: World): Promise<number> {
  const camps = await db.ashCamp.findMany({ select: { id: true, x: true, y: true, zone: true } });
  const invalid = camps.filter((c) => !isZoneKey(c.zone) || !isValidCampSpot(world, c, c.zone));
  if (invalid.length > 0) await db.ashCamp.deleteMany({ where: { id: { in: invalid.map((c) => c.id) } } });
  return invalid.length;
}

/** A defeated camp disappears; a new one appears in the same zone after CAMPS.respawnMs. */
export async function defeatCamp(db: Db, camp: Pick<AshCamp, 'id' | 'zone'>, at: Date, timeScale: number): Promise<void> {
  await db.ashCamp.delete({ where: { id: camp.id } });
  await db.nodeRespawn.create({ data: { kind: 'camp', zone: camp.zone, dueAt: new Date(at.getTime() + scaleDuration(CAMPS.respawnMs, timeScale)) } });
}

/** Spawns a camp for a due respawn row. False when the zone has no room right now. */
export async function respawnCamp(db: Db, zone: string, world: World, rng: Rng): Promise<boolean> {
  if (!isZoneKey(zone)) return true; // unknown zone: drop the row
  return createCamp(db, zone, world, rng);
}
