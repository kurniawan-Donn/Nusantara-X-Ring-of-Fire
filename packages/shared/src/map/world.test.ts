import { describe, expect, it } from 'vitest';
import { isLandPassable, TERRAIN_KEYS } from '../config/terrain';
import { WORLD } from '../config/world';
import { ZONE_KEYS, type ZoneKey } from '../config/zones';
import { generateWorld, isPassableAt, terrainAt, zoneAt, zoneForCoordinate, type TilePoint, type World } from './world';

const world = generateWorld();
const STEPS: readonly [number, number][] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

function tiles(w: World, predicate: (x: number, y: number) => boolean): TilePoint[] {
  const result: TilePoint[] = [];
  for (let y = 0; y < w.height; y++) for (let x = 0; x < w.width; x++) if (predicate(x, y)) result.push({ x, y });
  return result;
}

/** 4-neighbour flood fill from `start` over tiles accepted by `step`. */
function reachable(w: World, start: TilePoint, step: (x: number, y: number) => boolean): Set<number> {
  const seen = new Set<number>([start.y * w.width + start.x]);
  const stack = [start];
  while (stack.length > 0) {
    const { x, y } = stack.pop() as TilePoint;
    for (const [dx, dy] of STEPS) {
      const nx = x + dx;
      const ny = y + dy;
      const key = ny * w.width + nx;
      if (nx < 0 || ny < 0 || nx >= w.width || ny >= w.height || seen.has(key) || !step(nx, ny)) continue;
      seen.add(key);
      stack.push({ x: nx, y: ny });
    }
  }
  return seen;
}

const isLand = (x: number, y: number) => {
  const t = terrainAt(world, x, y);
  return t !== 'sea';
};

describe('generateWorld', () => {
  it('is deterministic for a seed and cached', () => {
    expect(generateWorld(WORLD.seed)).toBe(world);
    const again = generateWorld('determinism-check');
    // A fresh generation of the same seed in a new cache entry must match exactly.
    const copy = { ...again, terrain: Uint8Array.from(again.terrain) };
    expect(generateWorld('determinism-check').terrain).toEqual(copy.terrain);
  });

  it('changes with the seed', () => {
    const other = generateWorld('another-seed');
    let differences = 0;
    for (let i = 0; i < world.terrain.length; i++) if (world.terrain[i] !== other.terrain[i]) differences++;
    expect(differences).toBeGreaterThan(50);
  });

  it('has the configured size and version', () => {
    expect(world.width).toBe(160);
    expect(world.height).toBe(64);
    expect(world.terrain).toHaveLength(160 * 64);
    expect(world.generatorVersion).toBe(WORLD.generatorVersion);
  });

  it('assigns zones by the GDD x ranges outside the Tambora peninsula', () => {
    expect(zoneForCoordinate(4)).toBe('lombok_west');
    expect(zoneForCoordinate(30)).toBe('lombok_east');
    expect(zoneForCoordinate(55)).toBe('lombok_east');
    expect(zoneForCoordinate(56)).toBe('alas_strait');
    expect(zoneForCoordinate(69)).toBe('alas_strait');
    expect(zoneForCoordinate(70)).toBe('sumbawa_west');
    expect(zoneForCoordinate(100)).toBe('sumbawa_east');
    expect(zoneAt(world, 110, 40)).toBe('sumbawa_east');
  });

  it('keeps a sea margin of at least 3 tiles on every edge', () => {
    for (let y = 0; y < world.height; y++) {
      for (let x = 0; x < world.width; x++) {
        const edge = x < 3 || y < 3 || x >= world.width - 3 || y >= world.height - 3;
        if (edge) expect(terrainAt(world, x, y), `(${x},${y})`).toBe('sea');
      }
    }
  });

  it('makes Tambora the whole northern peninsula, bordering Sumbawa Timur only at the eastern isthmus', () => {
    const { tambora } = WORLD.volcanoes;
    const cut = WORLD.zoneBounds.tamboraPeninsula;
    expect(zoneAt(world, tambora.x, tambora.y)).toBe('tambora');

    const tamboraTiles = tiles(world, (x, y) => zoneAt(world, x, y) === 'tambora');
    // All land, one connected piece, inside the peninsula bounds.
    for (const t of tamboraTiles) {
      expect(terrainAt(world, t.x, t.y)).not.toBe('sea');
      expect(t.y).toBeLessThanOrEqual(cut.maxY);
      expect(t.x).toBeLessThanOrEqual(cut.maxX);
    }
    const region = reachable(world, { x: tambora.x, y: tambora.y }, (x, y) => zoneAt(world, x, y) === 'tambora');
    expect(region.size).toBe(tamboraTiles.length);

    // Every land neighbour outside Tambora lies across the cut and belongs to Sumbawa Timur.
    const borders: TilePoint[] = [];
    for (const t of tamboraTiles) {
      for (const [dx, dy] of STEPS) {
        const nx = t.x + dx;
        const ny = t.y + dy;
        if (terrainAt(world, nx, ny) === 'sea' || zoneAt(world, nx, ny) === 'tambora') continue;
        expect(ny > cut.maxY || nx > cut.maxX, `(${nx},${ny}) touches Tambora inside the peninsula`).toBe(true);
        expect(zoneAt(world, nx, ny)).toBe('sumbawa_east');
        borders.push({ x: nx, y: ny });
      }
    }
    expect(borders.length).toBeGreaterThan(0);
    // The peninsula includes its western tip (west of x = 100) as well.
    expect(tamboraTiles.some((t) => t.x < WORLD.zoneBounds.sumbawaEastFromX)).toBe(true);
  });

  it('gives every zone tiles, and every land zone walkable tiles', () => {
    for (const zone of ZONE_KEYS) {
      const zoneTiles = tiles(world, (x, y) => zoneAt(world, x, y) === zone);
      expect(zoneTiles.length, zone).toBeGreaterThan(0);
      if (zone !== 'alas_strait') {
        expect(zoneTiles.filter((t) => isPassableAt(world, t.x, t.y)).length, zone).toBeGreaterThan(100);
      }
    }
  });

  it('keeps the Alas Strait all sea', () => {
    for (let y = 0; y < world.height; y++) {
      for (let x = WORLD.zoneBounds.straitFromX; x < WORLD.zoneBounds.sumbawaWestFromX; x++) {
        expect(terrainAt(world, x, y)).toBe('sea');
      }
    }
  });

  it('uses every terrain type', () => {
    const used = new Set(Array.from(world.terrain, (i) => TERRAIN_KEYS[i]));
    for (const terrain of TERRAIN_KEYS) expect(used.has(terrain), terrain).toBe(true);
  });

  it('places 3 port pairs on coastal tiles facing the strait', () => {
    expect(world.ports).toHaveLength(3);
    const all = world.ports.flatMap((p) => [p.lombok, p.sumbawa]);
    expect(new Set(all.map((p) => `${p.x},${p.y}`)).size).toBe(6);
    for (const pair of world.ports) {
      expect(terrainAt(world, pair.lombok.x, pair.lombok.y)).toBe('port');
      expect(terrainAt(world, pair.sumbawa.x, pair.sumbawa.y)).toBe('port');
      expect(pair.lombok.x).toBeLessThan(WORLD.zoneBounds.straitFromX);
      expect(pair.sumbawa.x).toBeGreaterThanOrEqual(WORLD.zoneBounds.sumbawaWestFromX);
      expect(terrainAt(world, pair.lombok.x + 1, pair.lombok.y)).toBe('sea');
      expect(terrainAt(world, pair.sumbawa.x - 1, pair.sumbawa.y)).toBe('sea');
      // Each port has a walkable land neighbour.
      expect(STEPS.some(([dx, dy]) => isPassableAt(world, pair.lombok.x + dx, pair.lombok.y + dy))).toBe(true);
      expect(STEPS.some(([dx, dy]) => isPassableAt(world, pair.sumbawa.x + dx, pair.sumbawa.y + dy))).toBe(true);
    }
    const portCount = Array.from(world.terrain).filter((i) => TERRAIN_KEYS[i] === 'port').length;
    expect(portCount).toBe(6);
  });

  it('does not connect Lombok and Sumbawa over land', () => {
    const start = world.ports[0]?.lombok as TilePoint;
    const lombokLand = reachable(world, start, isLand);
    for (const key of lombokLand) expect(key % world.width).toBeLessThan(WORLD.zoneBounds.straitFromX);
  });

  it('has exactly one walkable region per island (no isolated pockets)', () => {
    for (const side of ['lombok', 'sumbawa'] as const) {
      const onSide = (x: number) => (side === 'lombok' ? x < WORLD.zoneBounds.straitFromX : x >= WORLD.zoneBounds.sumbawaWestFromX);
      const walkable = tiles(world, (x, y) => onSide(x) && isPassableAt(world, x, y));
      const start = world.ports[0]?.[side] as TilePoint;
      const region = reachable(world, start, (x, y) => isPassableAt(world, x, y));
      expect(region.size, side).toBe(walkable.length);
    }
  });

  it('keeps every island in one piece of land (no stray islets)', () => {
    const land = tiles(world, isLand);
    const fromLombok = reachable(world, world.ports[0]?.lombok as TilePoint, isLand);
    const fromSumbawa = reachable(world, world.ports[0]?.sumbawa as TilePoint, isLand);
    for (const t of land) {
      const key = t.y * world.width + t.x;
      expect(fromLombok.has(key) || fromSumbawa.has(key)).toBe(true);
    }
  });

  it('places the landmarks in their zones', () => {
    const near = (cx: number, cy: number, r: number, terrain: string, zone: ZoneKey) =>
      tiles(world, (x, y) => Math.hypot(x - cx, y - cy) <= r && terrainAt(world, x, y) === terrain && zoneAt(world, x, y) === zone).length;
    const { rinjani, tambora } = WORLD.volcanoes;
    expect(near(rinjani.x, rinjani.y, rinjani.volcanicRadius, 'volcanic', 'lombok_east')).toBeGreaterThan(40);
    expect(near(rinjani.x, rinjani.y, rinjani.volcanicRadius, 'lava_rock', 'lombok_east')).toBeGreaterThan(0);
    const lake = WORLD.lakes[0] as { x: number; y: number; radius: number };
    expect(near(lake.x, lake.y, lake.radius, 'lake', 'lombok_east')).toBeGreaterThan(5);
    expect(near(tambora.x, tambora.y, tambora.volcanicRadius, 'volcanic', 'tambora')).toBeGreaterThan(40);
    expect(near(tambora.x, tambora.y, tambora.rimOuter, 'lava_rock', 'tambora')).toBeGreaterThan(10);
    // The caldera floor is reachable through the rim gaps.
    expect(isPassableAt(world, tambora.x, tambora.y)).toBe(true);
  });

  it('names every volcanic field as a fictional landmark in its zone', () => {
    const expected: Record<string, ZoneKey> = {
      bukit_bara: 'lombok_west',
      kawah_obsidian: 'sumbawa_west',
      padang_belerang: 'sumbawa_east',
    };
    for (const [key, zone] of Object.entries(expected)) {
      const landmark = world.landmarks.find((l) => l.key === key);
      expect(landmark, key).toBeDefined();
      expect(zoneAt(world, landmark!.x, landmark!.y)).toBe(zone);
      const volcanic = tiles(world, (x, y) => Math.hypot(x - landmark!.x, y - landmark!.y) <= landmark!.radius && terrainAt(world, x, y) === 'volcanic');
      expect(volcanic.length, key).toBeGreaterThan(10);
    }
    // Every field in the volcano config has a landmark at the same spot.
    for (const field of WORLD.volcanoes.fields) {
      expect(world.landmarks.some((l) => l.x === field.x && l.y === field.y)).toBe(true);
    }
  });

  it('puts one walkable fortress in each war zone', () => {
    expect(world.fortresses.map((f) => f.zone).sort()).toEqual(['sumbawa_east', 'sumbawa_west', 'tambora']);
    for (const fort of world.fortresses) {
      expect(zoneAt(world, fort.x, fort.y)).toBe(fort.zone);
      expect(isLandPassable(terrainAt(world, fort.x, fort.y))).toBe(true);
    }
  });
});
