import { CAMPS } from '../config/camps';
import type { ResourceKey } from '../config/resources';
import { WORLD } from '../config/world';
import type { ZoneKey } from '../config/zones';
import { createRng, randomInt, shuffle, weightedPick, type Rng } from './random';
import { chebyshev, inBounds, terrainAt, zoneAt, type TilePoint, type World } from './world';

// ---------- Resource points ----------

export interface PlannedNode extends TilePoint {
  zone: ZoneKey;
  resource: ResourceKey;
  level: number;
  /** Starting (and maximum) amount. */
  amount: number;
}

/** Amount of a resource point at a level. */
export function nodeAmount(level: number): number {
  const { baseAmount, amountGrowth } = WORLD.resourceNodes;
  return Math.round(baseAmount * amountGrowth ** (level - 1));
}

/** Marks every tile within Chebyshev `radius` of each point. */
function dilate(world: World, grid: Uint8Array, points: readonly TilePoint[], radius: number): void {
  for (const p of points) {
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        const x = p.x + dx;
        const y = p.y + dy;
        if (inBounds(world, x, y)) grid[y * world.width + x] = 1;
      }
    }
  }
}

function portTiles(world: World): TilePoint[] {
  return world.ports.flatMap((pair) => [pair.lombok, pair.sumbawa]);
}

/** Can a resource point stand on this tile (ignoring spacing to other points)? */
export function isNodeTerrain(world: World, x: number, y: number): boolean {
  if (!inBounds(world, x, y)) return false;
  const terrain = terrainAt(world, x, y);
  return terrain === 'ash_plain' || terrain === 'dead_forest' || terrain === 'volcanic';
}

/**
 * Whether an existing resource point is still valid on this world for its zone (terrain, zone,
 * distance to ports/fortresses). Spacing to other points is not checked here.
 */
export function isValidNodeSpot(world: World, p: TilePoint, zone: ZoneKey): boolean {
  const config = WORLD.resourceNodes;
  if (!isNodeTerrain(world, p.x, p.y) || zoneAt(world, p.x, p.y) !== zone) return false;
  if (portTiles(world).some((port) => chebyshev(port, p) <= config.minDistanceToPort)) return false;
  if (world.fortresses.some((fort) => chebyshev(fort, p) <= config.minDistanceToFortress)) return false;
  return true;
}

/**
 * Deterministic layout of every resource point for this world (same seed ⇒ same plan).
 * The server seeds the database from it; the dev map previews it.
 */
export function planResourceNodes(world: World): PlannedNode[] {
  const config = WORLD.resourceNodes;
  const rng = createRng(`${world.seed}:nodes:v${world.generatorVersion}`);
  const blocked = new Uint8Array(world.width * world.height);
  dilate(world, blocked, portTiles(world), config.minDistanceToPort);
  dilate(world, blocked, world.fortresses, config.minDistanceToFortress);

  const planned: PlannedNode[] = [];
  for (const zoneConfig of config.zones) {
    const candidates: TilePoint[] = [];
    for (let y = 0; y < world.height; y++) {
      for (let x = 0; x < world.width; x++) {
        if (zoneAt(world, x, y) === zoneConfig.zone && isNodeTerrain(world, x, y)) candidates.push({ x, y });
      }
    }
    shuffle(rng, candidates);
    let placed = 0;
    for (const tile of candidates) {
      if (placed >= zoneConfig.count) break;
      if (blocked[tile.y * world.width + tile.x]) continue;
      const level = randomInt(rng, zoneConfig.minLevel, zoneConfig.maxLevel);
      planned.push({
        ...tile,
        zone: zoneConfig.zone,
        resource: weightedPick(rng, zoneConfig.weights),
        level,
        amount: nodeAmount(level),
      });
      dilate(world, blocked, [tile], config.minSpacing - 1);
      placed++;
    }
  }
  return planned;
}

/**
 * Extra candidates for refilling a zone when planned spots are taken (e.g. by a city): every valid
 * tile of the zone in a deterministic shuffled order, with level and type rolled like the plan.
 */
export function refillNodeCandidates(world: World, zone: ZoneKey): PlannedNode[] {
  const zoneConfig = WORLD.resourceNodes.zones.find((z) => z.zone === zone);
  if (!zoneConfig) return [];
  const rng = createRng(`${world.seed}:refill:${zone}:v${world.generatorVersion}`);
  const tiles: TilePoint[] = [];
  for (let y = 0; y < world.height; y++) {
    for (let x = 0; x < world.width; x++) if (isValidNodeSpot(world, { x, y }, zone)) tiles.push({ x, y });
  }
  return shuffle(rng, tiles).map((tile) => {
    const level = randomInt(rng, zoneConfig.minLevel, zoneConfig.maxLevel);
    return { ...tile, zone, resource: weightedPick(rng, zoneConfig.weights), level, amount: nodeAmount(level) };
  });
}

/**
 * A new resource point for a zone at a random valid tile (respawn after depletion): same level and
 * type rules as the seeder, spaced from other points and away from cities. Null when the zone is full.
 */
export function pickNodeSpawn(world: World, zone: ZoneKey, occupied: Occupancy, rng: Rng): PlannedNode | null {
  const zoneConfig = WORLD.resourceNodes.zones.find((z) => z.zone === zone);
  if (!zoneConfig) return null;
  const spots: TilePoint[] = [];
  for (let y = 0; y < world.height; y++) {
    for (let x = 0; x < world.width; x++) {
      const p = { x, y };
      if (!isValidNodeSpot(world, p, zone)) continue;
      if (occupied.nodes.some((n) => chebyshev(n, p) < WORLD.resourceNodes.minSpacing)) continue;
      if (occupied.cities.some((c) => chebyshev(c, p) < WORLD.cityPlacement.minDistanceToNode)) continue;
      spots.push(p);
    }
  }
  if (spots.length === 0) return null;
  const tile = spots[Math.floor(rng() * spots.length)] as TilePoint;
  const level = randomInt(rng, zoneConfig.minLevel, zoneConfig.maxLevel);
  return { ...tile, zone, resource: weightedPick(rng, zoneConfig.weights), level, amount: nodeAmount(level) };
}

// ---------- Ash Walker camps ----------

export interface PlannedCamp extends TilePoint {
  zone: ZoneKey;
  level: number;
}

/** Camps stand on the same tiles as resource points (terrain, zone, away from ports/fortresses). */
export function isValidCampSpot(world: World, p: TilePoint, zone: ZoneKey): boolean {
  return isValidNodeSpot(world, p, zone);
}

/**
 * A camp for a zone at a random valid tile (seeding and respawn): level rolled from the zone's
 * range, spaced from other camps and resource points (`occupied.nodes`) and from cities.
 * Null when the zone has no room or no camp config.
 */
export function pickCampSpawn(world: World, zone: ZoneKey, occupied: Occupancy, rng: Rng): PlannedCamp | null {
  const zoneConfig = CAMPS.zones.find((z) => z.zone === zone);
  if (!zoneConfig) return null;
  const spots: TilePoint[] = [];
  for (let y = 0; y < world.height; y++) {
    for (let x = 0; x < world.width; x++) {
      const p = { x, y };
      if (!isValidCampSpot(world, p, zone)) continue;
      if (occupied.nodes.some((n) => chebyshev(n, p) < CAMPS.minSpacing)) continue;
      if (occupied.cities.some((c) => chebyshev(c, p) < CAMPS.minDistanceToCity)) continue;
      spots.push(p);
    }
  }
  if (spots.length === 0) return null;
  const tile = spots[Math.floor(rng() * spots.length)] as TilePoint;
  return { ...tile, zone, level: randomInt(rng, zoneConfig.minLevel, zoneConfig.maxLevel) };
}

// ---------- Cities ----------

export interface Occupancy {
  cities: readonly TilePoint[];
  nodes: readonly TilePoint[];
}

/** Whether a city may stand on `p` (zones default to the starting zones). */
export function isValidCitySpot(
  world: World,
  p: TilePoint,
  occupied: Occupancy,
  zones: readonly ZoneKey[] = WORLD.cityPlacement.startingZones,
): boolean {
  const rules = WORLD.cityPlacement;
  if (!inBounds(world, p.x, p.y)) return false;
  if (!(rules.terrains as readonly string[]).includes(terrainAt(world, p.x, p.y))) return false;
  if (!zones.includes(zoneAt(world, p.x, p.y))) return false;
  if (portTiles(world).some((port) => chebyshev(port, p) < rules.minDistanceToPort)) return false;
  if (world.fortresses.some((fort) => chebyshev(fort, p) < rules.minDistanceToFortress)) return false;
  if (world.landmarks.some((l) => Math.hypot(l.x - p.x, l.y - p.y) < l.radius + rules.minDistanceToLandmark)) return false;
  if (occupied.cities.some((city) => chebyshev(city, p) < rules.minDistanceToCity)) return false;
  if (occupied.nodes.some((node) => chebyshev(node, p) < rules.minDistanceToNode)) return false;
  return true;
}

function validSpots(world: World, occupied: Occupancy, zones: readonly ZoneKey[]): TilePoint[] {
  const spots: TilePoint[] = [];
  for (let y = 0; y < world.height; y++) {
    for (let x = 0; x < world.width; x++) {
      if (zones.includes(zoneAt(world, x, y)) && isValidCitySpot(world, { x, y }, occupied, zones)) spots.push({ x, y });
    }
  }
  return spots;
}

/** Random valid spot in the given zones (default: starting zones), or null when the zones are full. */
export function findCitySpot(
  world: World,
  occupied: Occupancy,
  rng: Rng,
  zones: readonly ZoneKey[] = WORLD.cityPlacement.startingZones,
): TilePoint | null {
  const spots = validSpots(world, occupied, zones);
  if (spots.length === 0) return null;
  return spots[Math.floor(rng() * spots.length)] ?? null;
}

/** Valid spot in `zone` nearest to `from` (ties: north first, then west), or null. */
export function findNearestCitySpot(world: World, from: TilePoint, zone: ZoneKey, occupied: Occupancy): TilePoint | null {
  let best: TilePoint | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const spot of validSpots(world, occupied, [zone])) {
    const distance = Math.hypot(spot.x - from.x, spot.y - from.y);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = spot;
    }
  }
  return best;
}
