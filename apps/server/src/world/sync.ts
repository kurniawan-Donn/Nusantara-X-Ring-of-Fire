import {
  chebyshev,
  circleTiles,
  isValidCitySpot,
  isValidNodeSpot,
  planResourceNodes,
  refillNodeCandidates,
  WORLD,
  ZONE_KEYS,
  type PlannedNode,
  type Rng,
  type World,
  type ZoneKey,
} from '@nusantarax/shared';
import type { FastifyBaseLogger } from 'fastify';
import type { PrismaClient } from '../generated/prisma/client';
import type { Db } from '../city/engine';
import { removeInvalidCamps, seedCamps } from './camps';
import { placeCity, relocateCity } from './cities';
import { revealArea } from './fog';

const META_VERSION = 'generatorVersion';
const META_SEED = 'worldSeed';

export interface WorldSyncSummary {
  /** Version/seed the dynamic objects were last validated against (null = never). */
  previous: { version: number; seed: string } | null;
  current: { version: number; seed: string };
  /** True when objects were re-validated because the generator output may have changed. */
  revalidated: boolean;
  fortressesUpdated: number;
  nodesRemoved: number;
  nodesAdded: number;
  campsRemoved: number;
  campsAdded: number;
  citiesMovedNearest: number;
  citiesMovedFallback: number;
  /** Cities that could not be moved anywhere (starting zones full); left in place. */
  citiesUnresolved: number;
  /** Cities that had no position yet (created before Phase 4). */
  citiesPlaced: number;
}

function isZoneKey(value: string): value is ZoneKey {
  return (ZONE_KEYS as readonly string[]).includes(value);
}

async function readMeta(db: Db): Promise<WorldSyncSummary['previous']> {
  const rows = await db.worldMeta.findMany({ where: { key: { in: [META_VERSION, META_SEED] } } });
  const version = rows.find((r) => r.key === META_VERSION)?.value;
  const seed = rows.find((r) => r.key === META_SEED)?.value;
  return version !== undefined && seed !== undefined ? { version: Number(version), seed } : null;
}

async function writeMeta(db: Db, world: World): Promise<void> {
  for (const [key, value] of [
    [META_VERSION, String(world.generatorVersion)],
    [META_SEED, world.seed],
  ] as const) {
    await db.worldMeta.upsert({ where: { key }, create: { key, value }, update: { value } });
  }
}

/** Fortresses always follow the config positions; zones no longer configured lose theirs. */
async function syncFortresses(db: Db, world: World): Promise<number> {
  let changed = 0;
  for (const fort of world.fortresses) {
    const existing = await db.fortress.findUnique({ where: { zone: fort.zone } });
    if (!existing) {
      await db.fortress.create({ data: { zone: fort.zone, x: fort.x, y: fort.y } });
      changed++;
    } else if (existing.x !== fort.x || existing.y !== fort.y) {
      await db.fortress.update({ where: { zone: fort.zone }, data: { x: fort.x, y: fort.y } });
      changed++;
    }
  }
  const removed = await db.fortress.deleteMany({ where: { zone: { notIn: world.fortresses.map((f) => f.zone) } } });
  return changed + removed.count;
}

/** Deletes resource points whose tile is no longer valid for their zone. */
async function removeInvalidNodes(db: Db, world: World): Promise<number> {
  const nodes = await db.resourceNode.findMany({ select: { id: true, x: true, y: true, zone: true } });
  const invalid = nodes.filter((n) => !isZoneKey(n.zone) || !isValidNodeSpot(world, n, n.zone));
  if (invalid.length > 0) await db.resourceNode.deleteMany({ where: { id: { in: invalid.map((n) => n.id) } } });
  return invalid.length;
}

/** Moves cities standing on tiles that are no longer valid (nearest in zone, else random start). */
async function relocateInvalidCities(db: Db, world: World, rng: Rng, summary: WorldSyncSummary): Promise<void> {
  const cities = await db.city.findMany({ where: { x: { not: null }, y: { not: null } }, select: { id: true, x: true, y: true, zone: true } });
  const positions = new Map(cities.map((c) => [c.id, { x: c.x as number, y: c.y as number }]));
  for (const city of cities) {
    const here = positions.get(city.id) as { x: number; y: number };
    const others = [...positions.entries()].filter(([id]) => id !== city.id).map(([, p]) => p);
    const zone = isZoneKey(city.zone) ? city.zone : WORLD.cityPlacement.startingZones[0] ?? 'lombok_west';
    // Resource points are not held against an existing city (they get re-seeded around it instead).
    if (isZoneKey(city.zone) && isValidCitySpot(world, here, { cities: others, nodes: [] }, [zone])) continue;

    const moved = await relocateCity(db, { id: city.id, ...here, zone }, world, rng);
    if (!moved) {
      summary.citiesUnresolved++;
      continue;
    }
    positions.set(city.id, { x: moved.position.x, y: moved.position.y });
    if (moved.method === 'nearest') summary.citiesMovedNearest++;
    else summary.citiesMovedFallback++;
  }
}

/** Fills every zone up to its configured count from the deterministic plan (idempotent). */
async function seedNodes(db: Db, world: World): Promise<number> {
  const plan = planResourceNodes(world);
  const existing = await db.resourceNode.findMany({ select: { x: true, y: true, zone: true, eruptionId: true } });
  // Depleted points waiting to respawn count as present (otherwise a restart would add them twice).
  const pending = await db.nodeRespawn.findMany({ where: { kind: 'resource' }, select: { zone: true } });
  const cities = await db.city.findMany({ where: { x: { not: null }, y: { not: null } }, select: { x: true, y: true } });
  const taken: { x: number; y: number; zone: string }[] = [...existing];
  const cityTiles = cities.map((c) => ({ x: c.x as number, y: c.y as number }));
  const toCreate: { x: number; y: number; zone: string; resource: string; level: number; amount: number; maxAmount: number }[] = [];

  for (const zoneConfig of WORLD.resourceNodes.zones) {
    // Eruption Material is temporary and does not count towards a zone's ordinary points.
    let missing = zoneConfig.count - existing.filter((n) => n.zone === zoneConfig.zone && n.eruptionId === null).length - toCreate.filter((n) => n.zone === zoneConfig.zone).length - pending.filter((p) => p.zone === zoneConfig.zone).length;
    if (missing <= 0) continue;
    const fits = (node: PlannedNode) =>
      !taken.some((t) => chebyshev(t, node) < WORLD.resourceNodes.minSpacing) &&
      !cityTiles.some((c) => chebyshev(c, node) < WORLD.cityPlacement.minDistanceToNode);
    const take = (node: PlannedNode) => {
      toCreate.push({ x: node.x, y: node.y, zone: node.zone, resource: node.resource, level: node.level, amount: node.amount, maxAmount: node.amount });
      taken.push(node);
      missing--;
    };
    // Planned spots first; only if some are blocked (e.g. a city stands there) use deterministic extras.
    for (const node of plan) if (missing > 0 && node.zone === zoneConfig.zone && fits(node)) take(node);
    if (missing > 0) for (const node of refillNodeCandidates(world, zoneConfig.zone)) if (missing > 0 && fits(node)) take(node);
  }
  if (toCreate.length > 0) await db.resourceNode.createMany({ data: toCreate });
  return toCreate.length;
}

/**
 * Runs on every server start. Keeps the dynamic objects consistent with the static map:
 * - when the generator version or seed changed (or was never recorded): removes resource points
 *   on tiles that are no longer valid and moves cities off invalid tiles;
 * - always: fortresses follow the config, missing resource points are seeded, cities without a
 *   position are placed, and every city's surroundings are revealed for its owner.
 */
export async function syncWorld(options: { prisma: PrismaClient; world: World; rng: Rng; log?: FastifyBaseLogger }): Promise<WorldSyncSummary> {
  const { prisma, world, rng } = options;
  const summary = await prisma.$transaction(
    async (tx) => {
      const previous = await readMeta(tx);
      const revalidated = !previous || previous.version !== world.generatorVersion || previous.seed !== world.seed;
      const result: WorldSyncSummary = {
        previous,
        current: { version: world.generatorVersion, seed: world.seed },
        revalidated,
        fortressesUpdated: 0,
        nodesRemoved: 0,
        nodesAdded: 0,
        campsRemoved: 0,
        campsAdded: 0,
        citiesMovedNearest: 0,
        citiesMovedFallback: 0,
        citiesUnresolved: 0,
        citiesPlaced: 0,
      };

      result.fortressesUpdated = await syncFortresses(tx, world);
      if (revalidated) {
        result.nodesRemoved = await removeInvalidNodes(tx, world);
        result.campsRemoved = await removeInvalidCamps(tx, world);
        await relocateInvalidCities(tx, world, rng, result);
      }

      const unplaced = await tx.city.findMany({ where: { OR: [{ x: null }, { y: null }] }, select: { id: true } });
      for (const city of unplaced) {
        if (await placeCity(tx, city.id, world, rng)) result.citiesPlaced++;
        else result.citiesUnresolved++;
      }

      result.nodesAdded = await seedNodes(tx, world);
      result.campsAdded = await seedCamps(tx, world, rng);

      // Every city's owner sees its surroundings (no-op when already revealed).
      const placed = await tx.city.findMany({ where: { x: { not: null }, y: { not: null } }, select: { playerId: true, x: true, y: true } });
      for (const city of placed) {
        await revealArea(tx, city.playerId, circleTiles({ x: city.x as number, y: city.y as number }, WORLD.fog.cityRevealRadius, world), world);
      }

      await writeMeta(tx, world);
      return result;
    },
    { timeout: 60_000 },
  );

  options.log?.info(
    {
      worldSync: {
        from: summary.previous ? `v${summary.previous.version} (${summary.previous.seed})` : 'none',
        to: `v${summary.current.version} (${summary.current.seed})`,
        revalidated: summary.revalidated,
        fortressesUpdated: summary.fortressesUpdated,
        nodesRemoved: summary.nodesRemoved,
        nodesAdded: summary.nodesAdded,
        campsRemoved: summary.campsRemoved,
        campsAdded: summary.campsAdded,
        citiesMovedNearest: summary.citiesMovedNearest,
        citiesMovedFallback: summary.citiesMovedFallback,
        citiesUnresolved: summary.citiesUnresolved,
        citiesPlaced: summary.citiesPlaced,
      },
    },
    summary.revalidated ? 'world synced (generator version changed: objects re-validated)' : 'world synced',
  );
  return summary;
}
