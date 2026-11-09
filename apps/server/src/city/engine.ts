import {
  accrueResources,
  BUILDING_KEYS,
  cityEconomy,
  FACTION_KEYS,
  FACTIONS,
  type BuildingKey,
  type BuildingLevels,
  type CityState,
  type FactionBonuses,
  type FactionKey,
  type ResourceAmounts,
} from '@nusantarax/shared';
import type { Prisma, PrismaClient } from '../generated/prisma/client';

/** A Prisma client or the client inside an interactive transaction. */
export type Db = Prisma.TransactionClient;

export interface CompletedUpgrade {
  buildingKey: BuildingKey;
  level: number;
}

export interface CatchUpResult {
  playerId: string;
  completed?: CompletedUpgrade;
}

export function isBuildingKey(value: string): value is BuildingKey {
  return (BUILDING_KEYS as readonly string[]).includes(value);
}

function isFactionKey(value: string | null): value is FactionKey {
  return value !== null && (FACTION_KEYS as readonly string[]).includes(value);
}

function bonusesOf(faction: string | null): FactionBonuses | null {
  return isFactionKey(faction) ? FACTIONS[faction].bonuses : null;
}

function loadCity(db: Db, cityId: string) {
  return db.city.findUniqueOrThrow({
    where: { id: cityId },
    include: { resources: true, buildings: true, upgrade: true, player: { select: { id: true, faction: true } } },
  });
}

function levelsOf(buildings: { key: string; level: number }[]): BuildingLevels {
  const levels = {} as BuildingLevels;
  for (const key of BUILDING_KEYS) levels[key] = 0;
  for (const building of buildings) if (isBuildingKey(building.key)) levels[building.key] = building.level;
  return levels;
}

function amountsOf(row: ResourceAmounts): ResourceAmounts {
  return { food: row.food, obsidian: row.obsidian, sulfur: row.sulfur, geothermal: row.geothermal };
}

/**
 * Brings a city up to `now`. Run inside a transaction before every read or change of a city.
 *
 * If the queued upgrade is due, resources are first settled up to its `endsAt` with the OLD
 * levels, then the level is raised, then production continues to `now` with the NEW levels.
 * That keeps results exact no matter how late the job runs (including after server downtime).
 */
export async function catchUpCity(db: Db, cityId: string, now: Date, timeScale: number): Promise<CatchUpResult> {
  const city = await loadCity(db, cityId);
  if (!city.resources) throw new Error(`city ${cityId} has no resources row`);

  const bonuses = bonusesOf(city.player.faction);
  const levels = levelsOf(city.buildings);
  let amounts = amountsOf(city.resources);
  let at = city.resources.lastUpdatedAt.getTime();
  let completed: CompletedUpgrade | undefined;

  const upgrade = city.upgrade;
  if (upgrade && upgrade.endsAt.getTime() <= now.getTime() && isBuildingKey(upgrade.buildingKey)) {
    const until = Math.max(at, upgrade.endsAt.getTime());
    const economy = cityEconomy(levels, bonuses);
    amounts = accrueResources(amounts, economy.productionPerHour, economy.capacity, until - at, timeScale);
    at = until;

    // Conditional delete: if a concurrent cancel/completion already removed it, do nothing.
    const removed = await db.buildingUpgrade.deleteMany({ where: { id: upgrade.id } });
    if (removed.count === 1) {
      await db.building.upsert({
        where: { cityId_key: { cityId, key: upgrade.buildingKey } },
        create: { cityId, key: upgrade.buildingKey, level: upgrade.toLevel },
        update: { level: upgrade.toLevel },
      });
      levels[upgrade.buildingKey] = upgrade.toLevel;
      completed = { buildingKey: upgrade.buildingKey, level: upgrade.toLevel };
    }
  }

  const nowMs = now.getTime();
  if (nowMs > at) {
    const economy = cityEconomy(levels, bonuses);
    amounts = accrueResources(amounts, economy.productionPerHour, economy.capacity, nowMs - at, timeScale);
    at = nowMs;
  }

  await db.resources.update({ where: { cityId }, data: { ...amounts, lastUpdatedAt: new Date(at) } });
  return { playerId: city.player.id, ...(completed ? { completed } : {}) };
}

/** Snapshot of a city as stored (call after catchUpCity so resources are current). */
export async function readCityState(db: Db, cityId: string, now: Date, timeScale: number): Promise<CityState> {
  const city = await loadCity(db, cityId);
  if (!city.resources) throw new Error(`city ${cityId} has no resources row`);
  if (!isFactionKey(city.player.faction)) throw new Error(`city ${cityId} belongs to a player without faction`);

  const levels = levelsOf(city.buildings);
  const economy = cityEconomy(levels, FACTIONS[city.player.faction].bonuses);
  const upgrade = city.upgrade && isBuildingKey(city.upgrade.buildingKey) ? city.upgrade : null;

  return {
    cityId: city.id,
    faction: city.player.faction,
    buildings: levels,
    resources: amountsOf(city.resources),
    resourcesAt: city.resources.lastUpdatedAt.toISOString(),
    productionPerHour: economy.productionPerHour,
    capacity: economy.capacity,
    protectedAmount: economy.protectedAmount,
    queue: upgrade
      ? {
          buildingKey: upgrade.buildingKey as BuildingKey,
          toLevel: upgrade.toLevel,
          startsAt: upgrade.startsAt.toISOString(),
          endsAt: upgrade.endsAt.toISOString(),
        }
      : null,
    timeScale,
    serverTime: now.toISOString(),
  };
}

/** Catch up + read in one transaction. */
export function syncCity(
  prisma: PrismaClient,
  cityId: string,
  now: Date,
  timeScale: number,
): Promise<{ caught: CatchUpResult; state: CityState }> {
  return prisma.$transaction(async (tx) => {
    const caught = await catchUpCity(tx, cityId, now, timeScale);
    return { caught, state: await readCityState(tx, cityId, now, timeScale) };
  });
}
