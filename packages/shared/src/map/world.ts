import { isLandPassable, TERRAIN_INDEX, TERRAIN_KEYS, type TerrainKey } from '../config/terrain';
import { WORLD, type FortressConfig, type LandmarkConfig, type Point } from '../config/world';
import { ZONE_KEYS, type ZoneKey } from '../config/zones';
import { createNoise2D } from './random';

export interface TilePoint {
  x: number;
  y: number;
}

export interface PortPair {
  /** i18n key `ports.<key>.*`. */
  key: string;
  lombok: TilePoint;
  sumbawa: TilePoint;
}

/** The generated static map. Same seed + generatorVersion ⇒ identical world on server and client. */
export interface World {
  seed: string;
  generatorVersion: number;
  width: number;
  height: number;
  /** TERRAIN_KEYS index per tile, row-major (y * width + x). */
  terrain: Uint8Array;
  /** ZONE_KEYS index per tile. */
  zone: Uint8Array;
  ports: PortPair[];
  landmarks: readonly LandmarkConfig[];
  fortresses: readonly FortressConfig[];
}

const ZONE_INDEX = Object.fromEntries(ZONE_KEYS.map((key, index) => [key, index])) as Record<ZoneKey, number>;
const T = TERRAIN_INDEX;

// ---------- Tile helpers (used by server, client and tests) ----------

export function inBounds(world: Pick<World, 'width' | 'height'>, x: number, y: number): boolean {
  return Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < world.width && y < world.height;
}

export function tileIndex(world: Pick<World, 'width'>, x: number, y: number): number {
  return y * world.width + x;
}

export function terrainAt(world: World, x: number, y: number): TerrainKey {
  return TERRAIN_KEYS[world.terrain[tileIndex(world, x, y)] ?? T.sea] ?? 'sea';
}

export function zoneAt(world: World, x: number, y: number): ZoneKey {
  return ZONE_KEYS[world.zone[tileIndex(world, x, y)] ?? 0] ?? 'alas_strait';
}

/** Walkable land tile (ports included). */
export function isPassableAt(world: World, x: number, y: number): boolean {
  return inBounds(world, x, y) && isLandPassable(terrainAt(world, x, y));
}

const NEIGHBORS_4: readonly Point[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

export function chebyshev(a: TilePoint, b: TilePoint): number {
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
}

/**
 * Zone of a coordinate by the x boundaries only. Tambora is never returned here: it is the
 * flood-filled northern peninsula, so use zoneAt(world, x, y) for real tiles.
 */
export function zoneForCoordinate(x: number): ZoneKey {
  const b = WORLD.zoneBounds;
  if (x < b.lombokEastFromX) return 'lombok_west';
  if (x < b.straitFromX) return 'lombok_east';
  if (x < b.sumbawaWestFromX) return 'alas_strait';
  if (x < b.sumbawaEastFromX) return 'sumbawa_west';
  return 'sumbawa_east';
}

// ---------- Generation ----------

function insidePolygon(px: number, py: number, polygon: readonly Point[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, yi] = polygon[i] as Point;
    const [xj, yj] = polygon[j] as Point;
    if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Labels 4-connected components of tiles matching `member`; returns component id per tile (-1 = none). */
function components(width: number, height: number, member: (i: number) => boolean): { label: Int32Array; sizes: number[] } {
  const label = new Int32Array(width * height).fill(-1);
  const sizes: number[] = [];
  const stack: number[] = [];
  for (let start = 0; start < width * height; start++) {
    if (label[start] !== -1 || !member(start)) continue;
    const id = sizes.length;
    let size = 0;
    label[start] = id;
    stack.push(start);
    while (stack.length > 0) {
      const i = stack.pop() as number;
      size++;
      const x = i % width;
      const y = (i - x) / width;
      for (const [dx, dy] of NEIGHBORS_4) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
        const n = ny * width + nx;
        if (label[n] === -1 && member(n)) {
          label[n] = id;
          stack.push(n);
        }
      }
    }
    sizes.push(size);
  }
  return { label, sizes };
}

function inRimGap(angleDeg: number, gaps: readonly (readonly [number, number])[]): boolean {
  const a = ((angleDeg % 360) + 360) % 360;
  return gaps.some(([from, to]) => (from <= to ? a >= from && a <= to : a >= from || a <= to));
}

function generate(seed: string): World {
  const { width, height } = WORLD;
  const size = width * height;
  const terrain = new Uint8Array(size).fill(T.sea);
  const zone = new Uint8Array(size);
  const coastX = createNoise2D(`${seed}:coast-x`);
  const coastY = createNoise2D(`${seed}:coast-y`);
  const forest = createNoise2D(`${seed}:forest`);
  const lavaNoise = createNoise2D(`${seed}:lava`);
  const volcanoNoise = createNoise2D(`${seed}:volcano`);
  const { coast } = WORLD;
  const shapes = [WORLD.shapes.lombok, WORLD.shapes.sumbawaMain, WORLD.shapes.tamboraPeninsula];

  // 1) Land mask: polygons sampled at a noise-displaced point → rough coastline.
  const land = new Uint8Array(size);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      zone[i] = ZONE_INDEX[zoneForCoordinate(x)];
      const margin = coast.seaMargin;
      if (x < margin || y < margin || x >= width - margin || y >= height - margin) continue;
      if (x >= WORLD.zoneBounds.straitFromX && x < WORLD.zoneBounds.sumbawaWestFromX) continue;
      const jx = (coastX(x * coast.noiseScale, y * coast.noiseScale) - 0.5) * 2 * coast.jitter;
      const jy = (coastY(x * coast.noiseScale, y * coast.noiseScale) - 0.5) * 2 * coast.jitter;
      if (shapes.some((shape) => insidePolygon(x + 0.5 + jx, y + 0.5 + jy, shape))) land[i] = 1;
    }
  }

  // 2) Keep only the main island on each side of the strait; fill tiny enclosed waters.
  const landComponents = components(width, height, (i) => land[i] === 1);
  const largest = { west: -1, east: -1 };
  const largestSize = { west: 0, east: 0 };
  for (let i = 0; i < size; i++) {
    const id = landComponents.label[i] as number;
    if (id < 0) continue;
    const side = i % width < WORLD.zoneBounds.straitFromX ? 'west' : 'east';
    const compSize = landComponents.sizes[id] as number;
    if (compSize > largestSize[side]) {
      largestSize[side] = compSize;
      largest[side] = id;
    }
  }
  for (let i = 0; i < size; i++) {
    const id = landComponents.label[i] as number;
    if (id >= 0 && id !== largest.west && id !== largest.east) land[i] = 0;
  }
  const water = components(width, height, (i) => land[i] === 0);
  const touchesFrame = new Set<number>();
  for (let x = 0; x < width; x++) {
    touchesFrame.add(water.label[x] as number);
    touchesFrame.add(water.label[(height - 1) * width + x] as number);
  }
  const enclosedLakes = new Set<number>();
  for (let id = 0; id < water.sizes.length; id++) {
    if (touchesFrame.has(id)) continue;
    if ((water.sizes[id] as number) < coast.minLakeTiles) continue;
    enclosedLakes.add(id);
  }
  for (let i = 0; i < size; i++) {
    const id = water.label[i] as number;
    if (land[i] === 0 && id >= 0 && !touchesFrame.has(id) && !enclosedLakes.has(id)) land[i] = 1;
  }

  // 2b) Tambora zone = the whole northern peninsula: flood-fill land from the caldera,
  //     never crossing the cut across the eastern isthmus (that cut is the Sumbawa Timur border).
  {
    const cut = WORLD.zoneBounds.tamboraPeninsula;
    const start = WORLD.volcanoes.tambora.y * width + WORLD.volcanoes.tambora.x;
    if (land[start] !== 1) throw new Error('Tambora caldera centre is not on land');
    const inPeninsula = (x: number, y: number) => y <= cut.maxY && x <= cut.maxX && x >= WORLD.zoneBounds.sumbawaWestFromX;
    const stack = [start];
    zone[start] = ZONE_INDEX.tambora;
    while (stack.length > 0) {
      const i = stack.pop() as number;
      const x = i % width;
      const y = (i - x) / width;
      for (const [dx, dy] of NEIGHBORS_4) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= width || ny >= height || !inPeninsula(nx, ny)) continue;
        const n = ny * width + nx;
        if (land[n] === 1 && zone[n] !== ZONE_INDEX.tambora) {
          zone[n] = ZONE_INDEX.tambora;
          stack.push(n);
        }
      }
    }
  }

  // 3) Terrain on land.
  const { rinjani, tambora, fields } = WORLD.volcanoes;
  const volcanic = [
    { x: rinjani.x, y: rinjani.y, radius: rinjani.volcanicRadius },
    { x: tambora.x, y: tambora.y, radius: tambora.volcanicRadius },
    ...fields,
  ];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      if (land[i] === 0) {
        if (enclosedLakes.has(water.label[i] as number)) terrain[i] = T.lake;
        continue;
      }
      let kind: number = T.ash_plain;
      if (forest(x * WORLD.terrain.forestNoiseScale, y * WORLD.terrain.forestNoiseScale) > WORLD.terrain.forestThreshold) {
        kind = T.dead_forest;
      }
      const wobble = (volcanoNoise(x * 0.25, y * 0.25) - 0.5) * 3;
      if (volcanic.some((v) => Math.hypot(x - v.x, y - v.y) < v.radius + wobble)) {
        kind = T.volcanic;
        if (lavaNoise(x * WORLD.terrain.lavaNoiseScale, y * WORLD.terrain.lavaNoiseScale) > WORLD.terrain.lavaThreshold) {
          kind = T.lava_rock;
        }
      }
      if (Math.hypot(x - rinjani.x, y - rinjani.y) < rinjani.summitRadius) kind = T.lava_rock;
      const td = Math.hypot(x - tambora.x, y - tambora.y);
      if (td >= tambora.rimInner && td <= tambora.rimOuter) {
        const angle = (Math.atan2(y - tambora.y, x - tambora.x) * 180) / Math.PI;
        kind = inRimGap(angle, tambora.rimGaps) ? T.volcanic : T.lava_rock;
      } else if (td < tambora.rimInner) {
        kind = T.volcanic; // caldera floor
      }
      for (const lake of WORLD.lakes) if (Math.hypot(x - lake.x, y - lake.y) < lake.radius) kind = T.lake;
      terrain[i] = kind;
    }
  }

  // 4) Fortress tiles and their neighbours stay walkable.
  for (const fort of WORLD.fortresses) {
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const i = (fort.y + dy) * width + (fort.x + dx);
        if (land[i] === 1) terrain[i] = T.ash_plain;
      }
    }
  }

  // 5) Connectivity: on each island, only the largest walkable region stays walkable.
  //    Smaller walkable pockets (cut off by lava/lakes) are intentionally turned into lava rock.
  const walkable = components(width, height, (i) => isLandPassable(TERRAIN_KEYS[terrain[i] as number] ?? 'sea'));
  const keep = { west: -1, east: -1 };
  const keepSize = { west: 0, east: 0 };
  for (let i = 0; i < size; i++) {
    const id = walkable.label[i] as number;
    if (id < 0) continue;
    const side = i % width < WORLD.zoneBounds.straitFromX ? 'west' : 'east';
    if ((walkable.sizes[id] as number) > keepSize[side]) {
      keepSize[side] = walkable.sizes[id] as number;
      keep[side] = id;
    }
  }
  for (let i = 0; i < size; i++) {
    const id = walkable.label[i] as number;
    if (id >= 0 && id !== keep.west && id !== keep.east) terrain[i] = T.lava_rock;
  }

  // 6) Ports: the walkable coastal tile facing the strait closest to each target row.
  const isSea = (x: number, y: number) => x >= 0 && x < width && terrain[y * width + x] === T.sea;
  const findPort = (targetY: number, side: 'lombok' | 'sumbawa', taken: TilePoint[]): TilePoint => {
    let best: TilePoint | null = null;
    let bestScore = Number.POSITIVE_INFINITY;
    for (let y = Math.max(0, targetY - 6); y <= Math.min(height - 1, targetY + 6); y++) {
      for (let x = 0; x < width; x++) {
        const i = y * width + x;
        if (!isLandPassable(TERRAIN_KEYS[terrain[i] as number] ?? 'sea')) continue;
        const facing = side === 'lombok' ? x < WORLD.zoneBounds.straitFromX && isSea(x + 1, y) : x >= WORLD.zoneBounds.sumbawaWestFromX && isSea(x - 1, y);
        if (!facing) continue;
        const towardStrait = side === 'lombok' ? WORLD.zoneBounds.straitFromX - x : x - WORLD.zoneBounds.sumbawaWestFromX;
        if (towardStrait > 8) continue;
        if (taken.some((p) => chebyshev(p, { x, y }) < 4)) continue;
        const score = Math.abs(y - targetY) * 10 + towardStrait;
        if (score < bestScore) {
          bestScore = score;
          best = { x, y };
        }
      }
    }
    if (!best) throw new Error(`no coastal tile for ${side} port near y=${targetY}`);
    return best;
  };
  const ports: PortPair[] = [];
  const taken: TilePoint[] = [];
  for (const pair of WORLD.portPairs) {
    const lombok = findPort(pair.lombokY, 'lombok', taken);
    const sumbawa = findPort(pair.sumbawaY, 'sumbawa', taken);
    taken.push(lombok, sumbawa);
    terrain[lombok.y * width + lombok.x] = T.port;
    terrain[sumbawa.y * width + sumbawa.x] = T.port;
    ports.push({ key: pair.key, lombok, sumbawa });
  }

  return {
    seed,
    generatorVersion: WORLD.generatorVersion,
    width,
    height,
    terrain,
    zone,
    ports,
    landmarks: WORLD.landmarks,
    fortresses: WORLD.fortresses,
  };
}

const cache = new Map<string, World>();

/** Generates (once per seed, then cached) the static world. Treat the result as read-only. */
export function generateWorld(seed: string = WORLD.seed): World {
  let world = cache.get(seed);
  if (!world) {
    world = generate(seed);
    cache.set(seed, world);
  }
  return world;
}
