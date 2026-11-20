import {
  SURVIVORS,
  CITY_LAYOUT,
  CITY_MIGRATION,
  FACTION_KEYS,
  FACTIONS,
  planCityMigration,
  RESOURCE_KEYS,
  startingBuildings,
  validateCityLayout,
  type BuildingKey,
  type FactionKey,
  type ResourceAmounts,
} from '@nusantarax/shared';
import type { FastifyBaseLogger } from 'fastify';
import type { PrismaClient } from '../generated/prisma/client';
import { createReport } from '../march/common';
import { catchUpCity, isBuildingKey, type Db } from './engine';

/** Fields for `city.create` at server time `at`: the starting buildings on their plots, already on the current layout. */
export function newCityLayout(at: Date) {
  // Phase 11C: the Lodge comes with the starting buildings; 2 idle survivors (ledger starts there).
  // Natural arrivals wait for Lodge level 2 (decision K2): the level-1 natural limit is 2.
  const start = SURVIVORS.newCity.survivors;
  return {
    layoutVersion: CITY_LAYOUT.version,
    buildings: { create: startingBuildings() },
    survivors: start,
    // Phase 11C-2: "Atur ulang otomatis" on for new cities (older cities keep the migration default, off).
    autoReassign: SURVIVORS.newCity.autoReassign,
    survivorLedger: { create: [{ delta: start, total: start, source: 'natural', idempotencyKey: SURVIVORS.newCity.grantKey, createdAt: at }] },
  };
}

export interface CityLayoutMigration {
  cityId: string;
  playerId: string;
  username: string;
  isBot: boolean;
  /** Hourly production before / after (faction bonus included, territory bonus excluded). */
  before: ResourceAmounts;
  after: ResourceAmounts;
  compensation: ResourceAmounts;
  /** Built plots after the migration (plotId → level). */
  plots: Record<string, number>;
}

const isFaction = (value: string | null): value is FactionKey => value !== null && (FACTION_KEYS as readonly string[]).includes(value);

/**
 * Moves one v1.0 city onto the plot layout (Phase 11A-1), inside a transaction:
 *   1. catchUpCity settles production up to `now` with the v1.0 formulas (the city still has
 *      layoutVersion 0), also completing upgrades that came due before;
 *   2. planCityMigration decides the level of every open plot; missing instances are created
 *      (the v1.0 building and its running upgrade stay on plot #1);
 *   3. a remaining shortfall is paid once (resources + "Kompensasi pembaruan kota" report);
 *   4. layoutVersion is set, so production follows the v1.1 tables from `now` on.
 * Returns null when the city is already on the current layout.
 */
export async function migrateCityLayout(db: Db, cityId: string, now: Date, timeScale: number): Promise<CityLayoutMigration | null> {
  const head = await db.city.findUniqueOrThrow({ where: { id: cityId }, select: { layoutVersion: true } });
  if (head.layoutVersion >= CITY_LAYOUT.version) return null;

  await catchUpCity(db, cityId, now, timeScale);
  const city = await db.city.findUniqueOrThrow({
    where: { id: cityId },
    include: { buildings: true, player: { select: { id: true, username: true, isBot: true, faction: true } } },
  });
  const oldLevels: Partial<Record<BuildingKey, number>> = {};
  for (const b of city.buildings) if (isBuildingKey(b.key)) oldLevels[b.key] = Math.max(oldLevels[b.key] ?? 0, b.level);
  const plan = planCityMigration(oldLevels, isFaction(city.player.faction) ? FACTIONS[city.player.faction].bonuses : null);

  const byPlot = new Map(city.buildings.map((b) => [b.plotId, b]));
  for (const p of plan.plots) {
    const existing = byPlot.get(p.plotId);
    if (!existing) await db.building.create({ data: { cityId, plotId: p.plotId, key: p.key, level: p.level } });
    else if (existing.level !== p.level) await db.building.update({ where: { id: existing.id }, data: { level: p.level } });
  }

  if (RESOURCE_KEYS.some((r) => plan.compensation[r] > 0)) {
    await db.resources.update({
      where: { cityId },
      data: Object.fromEntries(RESOURCE_KEYS.map((r) => [r, { increment: plan.compensation[r] }])),
    });
    await createReport(db, city.player.id, {
      kind: 'city_compensation',
      before: plan.before,
      after: plan.after,
      shortfallPerHour: plan.shortfallPerHour,
      hours: CITY_MIGRATION.compensationHours,
      compensation: plan.compensation,
    });
  }
  await db.city.update({ where: { id: cityId }, data: { layoutVersion: CITY_LAYOUT.version } });

  const plots: Record<string, number> = {};
  for (const p of plan.plots) plots[p.plotId] = p.level;
  return {
    cityId,
    playerId: city.player.id,
    username: city.player.username,
    isBot: city.player.isBot,
    before: plan.before,
    after: plan.after,
    compensation: plan.compensation,
    plots,
  };
}

/**
 * Server start: validates CITY_LAYOUT (throws when invalid) and migrates every city still on an
 * older layout, one transaction per city, before the scheduler or any request runs.
 */
export async function syncCityLayout(options: {
  prisma: PrismaClient;
  now?: () => Date;
  timeScale: number;
  log?: FastifyBaseLogger;
}): Promise<CityLayoutMigration[]> {
  const errors = validateCityLayout(CITY_LAYOUT);
  if (errors.length > 0) throw new Error(`invalid CITY_LAYOUT: ${errors.join('; ')}`);
  const pending = await options.prisma.city.findMany({ where: { layoutVersion: { lt: CITY_LAYOUT.version } }, select: { id: true } });
  const results: CityLayoutMigration[] = [];
  for (const { id } of pending) {
    const at = options.now?.() ?? new Date();
    const result = await options.prisma.$transaction((tx) => migrateCityLayout(tx, id, at, options.timeScale));
    if (!result) continue;
    results.push(result);
    if (RESOURCE_KEYS.some((r) => result.compensation[r] > 0)) {
      options.log?.warn({ cityId: id, username: result.username, compensation: result.compensation }, 'city layout migration: production shortfall compensated');
    }
  }
  if (results.length > 0) options.log?.info({ cities: results.length, version: CITY_LAYOUT.version }, 'cities moved onto the plot layout');
  return results;
}
