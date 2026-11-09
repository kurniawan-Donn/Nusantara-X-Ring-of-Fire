import {
  findCitySpot,
  findNearestCitySpot,
  WORLD,
  zoneAt,
  type Occupancy,
  type Rng,
  type TilePoint,
  type World,
  type ZoneKey,
} from '@nusantarax/shared';
import type { Db } from '../city/engine';
import { revealCircle } from './fog';

/** Cities that already stand on the map (optionally excluding one), and every resource point and Ash Walker camp. */
export async function loadOccupancy(db: Db, exceptCityId?: string): Promise<Occupancy> {
  const [cities, nodes, camps] = await Promise.all([
    db.city.findMany({
      where: { x: { not: null }, y: { not: null }, ...(exceptCityId ? { id: { not: exceptCityId } } : {}) },
      select: { x: true, y: true },
    }),
    db.resourceNode.findMany({ select: { x: true, y: true } }),
    db.ashCamp.findMany({ select: { x: true, y: true } }),
  ]);
  return { cities: cities.map((c) => ({ x: c.x as number, y: c.y as number })), nodes: [...nodes, ...camps] };
}

/** Moves a city onto a tile, stores the tile's zone and clears the owner's fog around it. */
export async function putCityAt(db: Db, cityId: string, spot: TilePoint, world: World): Promise<{ x: number; y: number; zone: ZoneKey }> {
  const zone = zoneAt(world, spot.x, spot.y);
  const city = await db.city.update({ where: { id: cityId }, data: { x: spot.x, y: spot.y, zone }, select: { playerId: true } });
  await revealCircle(db, city.playerId, spot, WORLD.fog.cityRevealRadius, world);
  return { x: spot.x, y: spot.y, zone };
}

/**
 * Places a city on a random valid tile of the starting zones (both Lombok zones).
 * Returns null when the starting zones are full.
 */
export async function placeCity(db: Db, cityId: string, world: World, rng: Rng): Promise<{ x: number; y: number; zone: ZoneKey } | null> {
  const spot = findCitySpot(world, await loadOccupancy(db, cityId), rng);
  return spot ? putCityAt(db, cityId, spot, world) : null;
}

/**
 * For a city whose tile is no longer valid: the nearest valid tile in its own zone,
 * else a random tile in the starting zones. Returns the new position and how it was chosen.
 */
export async function relocateCity(
  db: Db,
  city: { id: string; x: number; y: number; zone: ZoneKey },
  world: World,
  rng: Rng,
): Promise<{ position: { x: number; y: number; zone: ZoneKey }; method: 'nearest' | 'fallback' } | null> {
  const occupancy = await loadOccupancy(db, city.id);
  const nearest = findNearestCitySpot(world, city, city.zone, occupancy);
  if (nearest) return { position: await putCityAt(db, city.id, nearest, world), method: 'nearest' };
  const fallback = findCitySpot(world, occupancy, rng);
  if (fallback) return { position: await putCityAt(db, city.id, fallback, world), method: 'fallback' };
  return null;
}
