import { describe, expect, it } from 'vitest';
import { FACTIONS } from '../config/factions';
import { TERRAIN_INDEX, type TerrainKey } from '../config/terrain';
import { WORLD } from '../config/world';
import { findCitySpot } from './placement';
import { buildTimeline, findPath, isCrossing, marchSpeedProfile, positionAt, returnRoute, stepMinutes } from './path';
import { createRng } from './random';
import { generateWorld, isPassableAt, terrainAt, type PortPair, type TilePoint, type World } from './world';

const CHAR: Record<string, TerrainKey> = { '.': 'ash_plain', f: 'dead_forest', v: 'volcanic', '#': 'lava_rock', o: 'lake', '~': 'sea', P: 'port' };

/** Small hand-drawn world for exact path tests. */
function makeWorld(rows: string[], ports: PortPair[] = []): World {
  const height = rows.length;
  const width = (rows[0] as string).length;
  const terrain = new Uint8Array(width * height);
  rows.forEach((row, y) => [...row].forEach((c, x) => (terrain[y * width + x] = TERRAIN_INDEX[CHAR[c] as TerrainKey])));
  return { seed: 'test', generatorVersion: 0, width, height, terrain, zone: new Uint8Array(width * height), ports, landmarks: [], fortresses: [] };
}

const infantry = marchSpeedProfile([{ unitType: 'infantry', tier: 1, count: 10 }], null);

describe('marchSpeedProfile', () => {
  it('is 4 tiles/min × slowest unit × terrain', () => {
    expect(infantry('ash_plain')).toBe(4);
    expect(infantry('dead_forest')).toBeCloseTo(3.2);
    expect(infantry('volcanic')).toBeCloseTo(2.8);
    expect(infantry('lava_rock')).toBe(0);
    expect(infantry('sea')).toBe(2);
    const mixed = marchSpeedProfile(
      [
        { unitType: 'vehicle', tier: 1, count: 1 },
        { unitType: 'artillery', tier: 1, count: 1 },
      ],
      null,
    );
    expect(mixed('ash_plain')).toBeCloseTo(3.6); // artillery 0.9 is slowest
    expect(marchSpeedProfile([{ unitType: 'scout', tier: 1, count: 1 }], null)('ash_plain')).toBe(8);
    expect(marchSpeedProfile([], null)('ash_plain')).toBe(0);
  });

  it('applies the Ember Clan volcanic exception per unit type (slowest unit still decides)', () => {
    const ember = FACTIONS.ember_clan.bonuses;
    expect(marchSpeedProfile([{ unitType: 'infantry', tier: 1, count: 1 }], ember)('volcanic')).toBe(4);
    const mixed = marchSpeedProfile(
      [
        { unitType: 'infantry', tier: 1, count: 1 },
        { unitType: 'vehicle', tier: 1, count: 1 },
      ],
      ember,
    );
    expect(mixed('volcanic')).toBeCloseTo(4 * 1.2 * 0.7); // the vehicle still pays the penalty
  });

  it('applies the Krakatau League sea bonus', () => {
    const krakatau = FACTIONS.krakatau_league.bonuses;
    expect(marchSpeedProfile([{ unitType: 'infantry', tier: 1, count: 1 }], krakatau)('sea')).toBeCloseTo(2.4);
  });
});

describe('findPath', () => {
  it('walks straight across open ground', () => {
    const world = makeWorld(['.....', '.....']);
    const path = findPath(world, { x: 0, y: 0 }, { x: 4, y: 0 }, infantry)!;
    expect(path).toEqual([0, 1, 2, 3, 4].map((x) => ({ x, y: 0 })));
    // 4 tiles at 4 tiles/min = 1 game minute.
    expect(buildTimeline(world, path, infantry, 1).at(-1)).toBe(60_000);
    expect(buildTimeline(world, path, infantry, 10).at(-1)).toBe(6_000);
  });

  it('moves diagonally', () => {
    const world = makeWorld(['....', '....', '....', '....']);
    const path = findPath(world, { x: 0, y: 0 }, { x: 3, y: 3 }, infantry)!;
    expect(path).toHaveLength(4);
    expect(buildTimeline(world, path, infantry, 1).at(-1)).toBe(3 * Math.round((Math.SQRT2 / 4) * 60_000));
  });

  it('goes around lava through the gap', () => {
    const world = makeWorld(['.#...', '.#.#.', '...#.']);
    const path = findPath(world, { x: 0, y: 0 }, { x: 4, y: 0 }, infantry)!;
    expect(path).not.toBeNull();
    for (const p of path) expect(terrainAt(world, p.x, p.y)).not.toBe('lava_rock');
  });

  it('never cuts a corner between two blocked tiles', () => {
    const world = makeWorld(['.#', '#.']);
    expect(findPath(world, { x: 0, y: 0 }, { x: 1, y: 1 }, infantry)).toBeNull();
    const open = makeWorld(['.#', '..']);
    expect(findPath(open, { x: 0, y: 0 }, { x: 1, y: 1 }, infantry)).toEqual([
      { x: 0, y: 0 },
      { x: 0, y: 1 },
      { x: 1, y: 1 },
    ]);
  });

  it('returns null when the target is unreachable or not walkable', () => {
    const world = makeWorld(['..#..', '..#..', '..#..']);
    expect(findPath(world, { x: 0, y: 0 }, { x: 4, y: 0 }, infantry)).toBeNull();
    expect(findPath(world, { x: 0, y: 0 }, { x: 2, y: 0 }, infantry)).toBeNull();
    expect(findPath(world, { x: 0, y: 0 }, { x: 9, y: 9 }, infantry)).toBeNull();
  });

  it('crosses the sea only from a port to its partner, as one step', () => {
    const rows = ['..P~~~~P..', '...~~~~...'];
    expect(findPath(makeWorld(rows), { x: 0, y: 0 }, { x: 9, y: 0 }, infantry)).toBeNull(); // ports not paired
    const world = makeWorld(rows, [{ key: 't', lombok: { x: 2, y: 0 }, sumbawa: { x: 7, y: 0 } }]);
    const path = findPath(world, { x: 0, y: 0 }, { x: 9, y: 0 }, infantry)!;
    expect(path).toEqual([
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 2, y: 0 },
      { x: 7, y: 0 },
      { x: 8, y: 0 },
      { x: 9, y: 0 },
    ]);
    expect(isCrossing(path[2]!, path[3]!)).toBe(true);
    // 5 sea tiles at 4 × 0.5 tiles/min = 2.5 min; Krakatau sails 20% faster.
    expect(stepMinutes(world, path[2]!, path[3]!, infantry)).toBeCloseTo(2.5);
    const krakatau = marchSpeedProfile([{ unitType: 'infantry', tier: 1, count: 1 }], FACTIONS.krakatau_league.bonuses);
    expect(stepMinutes(world, path[2]!, path[3]!, krakatau)).toBeCloseTo(5 / 2.4);
  });

  it('prefers faster ground', () => {
    const world = makeWorld(['.....', 'vvvvv', '.....']);
    const path = findPath(world, { x: 0, y: 1 }, { x: 4, y: 1 }, infantry)!;
    // Leaving the volcanic row is quicker than walking along it.
    expect(path.some((p) => p.y !== 1)).toBe(true);
    const ember = marchSpeedProfile([{ unitType: 'infantry', tier: 1, count: 1 }], FACTIONS.ember_clan.bonuses);
    expect(findPath(world, { x: 0, y: 1 }, { x: 4, y: 1 }, ember)!.every((p) => p.y === 1)).toBe(true);
  });
});

describe('findPath on the real map', () => {
  const world = generateWorld();
  const start = findCitySpot(world, { cities: [], nodes: [] }, createRng(5))!;

  function assertValid(path: TilePoint[]) {
    for (let i = 0; i < path.length; i++) {
      const p = path[i]!;
      expect(isPassableAt(world, p.x, p.y)).toBe(true);
      if (i === 0) continue;
      const prev = path[i - 1]!;
      if (isCrossing(prev, p)) {
        const pair = world.ports.find(
          (pp) => (pp.lombok.x === prev.x && pp.lombok.y === prev.y && pp.sumbawa.x === p.x && pp.sumbawa.y === p.y) ||
            (pp.sumbawa.x === prev.x && pp.sumbawa.y === prev.y && pp.lombok.x === p.x && pp.lombok.y === p.y),
        );
        expect(pair, `crossing ${prev.x},${prev.y} → ${p.x},${p.y}`).toBeDefined();
      } else if (prev.x !== p.x && prev.y !== p.y) {
        expect(isPassableAt(world, prev.x, p.y) && isPassableAt(world, p.x, prev.y)).toBe(true);
      }
    }
  }

  it('reaches Sumbawa from a Lombok city through exactly one port crossing', () => {
    const fort = WORLD.fortresses.find((f) => f.zone === 'sumbawa_east')!;
    const path = findPath(world, start, fort, infantry)!;
    expect(path).not.toBeNull();
    assertValid(path);
    expect(path.filter((p, i) => i > 0 && isCrossing(path[i - 1]!, p))).toHaveLength(1);
  });

  it('reaches the Tambora caldera through the isthmus', () => {
    const { x, y } = WORLD.volcanoes.tambora;
    const path = findPath(world, start, { x, y }, infantry)!;
    expect(path).not.toBeNull();
    assertValid(path);
  });
});

describe('positionAt / returnRoute', () => {
  const path = [
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: 2, y: 0 },
  ];
  const times = [0, 1000, 3000];

  it('interpolates between points', () => {
    expect(positionAt(path, times, -5)).toEqual({ x: 0, y: 0, index: 0, done: false });
    expect(positionAt(path, times, 500)).toEqual({ x: 0.5, y: 0, index: 0, done: false });
    expect(positionAt(path, times, 2000)).toEqual({ x: 1.5, y: 0, index: 1, done: false });
    expect(positionAt(path, times, 9999)).toEqual({ x: 2, y: 0, index: 2, done: true });
  });

  it('returns home along the travelled path taking exactly the time spent', () => {
    const route = returnRoute(path, times, 2000);
    expect(route.path).toEqual([{ x: 1.5, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 0 }]);
    expect(route.times).toEqual([0, 1000, 2000]);
    // At an exact point there is no fractional start.
    expect(returnRoute(path, times, 1000)).toEqual({ path: [{ x: 1, y: 0 }, { x: 0, y: 0 }], times: [0, 1000] });
    // From the end: the whole path reversed.
    expect(returnRoute(path, times, 3000)).toEqual({ path: [...path].reverse(), times: [0, 2000, 3000] });
  });
});
