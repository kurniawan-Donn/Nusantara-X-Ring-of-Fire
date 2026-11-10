import type { FactionBonuses } from '../config/factions';
import { MARCH } from '../config/march';
import { TERRAIN, type TerrainKey } from '../config/terrain';
import { UNITS, type UnitType } from '../config/units';
import { scaleDuration } from '../formulas/time';
import type { UnitStack } from '../formulas/units';
import { inBounds, terrainAt, type TilePoint, type World } from './world';

/** Tiles per game minute a march moves on a terrain (0 = impassable for it). */
export type SpeedProfile = (terrain: TerrainKey) => number;

/** Terrain multiplier for one unit type, including faction exceptions. */
function terrainMultiplier(unitType: UnitType, terrain: TerrainKey, bonuses: FactionBonuses | null): number {
  if (terrain === 'volcanic' && unitType === 'infantry' && bonuses?.infantryIgnoresVolcanicPenalty) return 1;
  if (terrain === 'sea') return TERRAIN.sea.speedMultiplier * (bonuses?.seaSpeedMultiplier ?? 1);
  return TERRAIN[terrain].speedMultiplier;
}

/**
 * Speed of a whole march per terrain: the slowest unit type present decides
 * (unit speed × that unit's terrain multiplier) × base tiles per minute.
 */
/** `speedMultiplier`: territory bonus (Tambora +10%) for marches sent while it is owned. */
export function marchSpeedProfile(troops: readonly UnitStack[], bonuses: FactionBonuses | null, speedMultiplier = 1): SpeedProfile {
  const types = [...new Set(troops.filter((t) => t.count > 0).map((t) => t.unitType))];
  return (terrain) => {
    if (types.length === 0) return 0;
    let slowest = Number.POSITIVE_INFINITY;
    for (const type of types) slowest = Math.min(slowest, UNITS[type].speed * terrainMultiplier(type, terrain, bonuses));
    return slowest * MARCH.baseTilesPerMinute * speedMultiplier;
  };
}

/** Partner port of a port tile, or null. */
export function partnerPort(world: World, p: TilePoint): TilePoint | null {
  for (const pair of world.ports) {
    if (pair.lombok.x === p.x && pair.lombok.y === p.y) return pair.sumbawa;
    if (pair.sumbawa.x === p.x && pair.sumbawa.y === p.y) return pair.lombok;
  }
  return null;
}

/** True when the step a→b is a sea crossing between paired ports (not a land step). */
export function isCrossing(a: TilePoint, b: TilePoint): boolean {
  return Math.abs(a.x - b.x) > 1 || Math.abs(a.y - b.y) > 1;
}

/**
 * Game minutes for one path step. Land: distance (1 or √2) ÷ average speed of both tiles.
 * Port crossing: straight-line distance ÷ sea speed.
 */
export function stepMinutes(world: World, a: TilePoint, b: TilePoint, speed: SpeedProfile): number {
  const distance = Math.hypot(b.x - a.x, b.y - a.y);
  if (isCrossing(a, b)) {
    const v = speed('sea');
    return v > 0 ? distance / v : Number.POSITIVE_INFINITY;
  }
  const va = speed(terrainAt(world, a.x, a.y));
  const vb = speed(terrainAt(world, b.x, b.y));
  if (va <= 0 || vb <= 0) return Number.POSITIVE_INFINITY;
  return distance / ((va + vb) / 2);
}

const STEPS: readonly (readonly [number, number])[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];

/** Min-heap on `cost` (A* open set). */
class Heap {
  private items: { node: number; cost: number }[] = [];
  get size() {
    return this.items.length;
  }
  push(node: number, cost: number) {
    const items = this.items;
    items.push({ node, cost });
    let i = items.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if ((items[parent] as { cost: number }).cost <= cost) break;
      [items[i], items[parent]] = [items[parent] as { node: number; cost: number }, items[i] as { node: number; cost: number }];
      i = parent;
    }
  }
  pop(): number {
    const items = this.items;
    const top = items[0] as { node: number };
    const last = items.pop() as { node: number; cost: number };
    if (items.length > 0) {
      items[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < items.length && (items[l] as { cost: number }).cost < (items[m] as { cost: number }).cost) m = l;
        if (r < items.length && (items[r] as { cost: number }).cost < (items[m] as { cost: number }).cost) m = r;
        if (m === i) break;
        [items[i], items[m]] = [items[m] as { node: number; cost: number }, items[i] as { node: number; cost: number }];
        i = m;
      }
    }
    return top.node;
  }
}

/**
 * A* over the tile grid, minimising travel time.
 * - 8 directions; a diagonal is only allowed when both orthogonal neighbours are walkable (no corner cutting).
 * - Sea is never walked tile by tile: a port connects to its partner port by one crossing step.
 * Returns the tile list from `from` to `to` (both included) or null when there is no path.
 */
export function findPath(world: World, from: TilePoint, to: TilePoint, speed: SpeedProfile): TilePoint[] | null {
  const walkable = (x: number, y: number) => inBounds(world, x, y) && speed(terrainAt(world, x, y)) > 0 && TERRAIN[terrainAt(world, x, y)].passable === 'yes';
  if (!walkable(from.x, from.y) || !walkable(to.x, to.y)) return null;
  if (from.x === to.x && from.y === to.y) return [{ ...from }];

  const width = world.width;
  const maxSpeed = Math.max(...(['ash_plain', 'dead_forest', 'volcanic', 'port', 'sea'] as const).map(speed));
  const heuristic = (x: number, y: number) => Math.hypot(to.x - x, to.y - y) / maxSpeed;
  const goal = to.y * width + to.x;
  const start = from.y * width + from.x;
  const g = new Float64Array(world.width * world.height).fill(Number.POSITIVE_INFINITY);
  const came = new Int32Array(world.width * world.height).fill(-1);
  const closed = new Uint8Array(world.width * world.height);
  const open = new Heap();
  g[start] = 0;
  open.push(start, heuristic(from.x, from.y));

  while (open.size > 0) {
    const current = open.pop();
    if (current === goal) break;
    if (closed[current]) continue;
    closed[current] = 1;
    const cx = current % width;
    const cy = (current - cx) / width;
    const here = { x: cx, y: cy };

    const relax = (nx: number, ny: number) => {
      const n = ny * width + nx;
      if (closed[n]) return;
      const cost = (g[current] as number) + stepMinutes(world, here, { x: nx, y: ny }, speed);
      if (cost < (g[n] as number)) {
        g[n] = cost;
        came[n] = current;
        open.push(n, cost + heuristic(nx, ny));
      }
    };

    for (const [dx, dy] of STEPS) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (!walkable(nx, ny)) continue;
      if (dx !== 0 && dy !== 0 && (!walkable(cx + dx, cy) || !walkable(cx, cy + dy))) continue;
      relax(nx, ny);
    }
    const partner = partnerPort(world, here);
    if (partner && walkable(partner.x, partner.y)) relax(partner.x, partner.y);
  }

  if (!Number.isFinite(g[goal] as number)) return null;
  const path: TilePoint[] = [];
  for (let n = goal; n !== -1; n = came[n] as number) {
    path.push({ x: n % width, y: Math.floor(n / width) });
    if (n === start) break;
  }
  return path.reverse();
}

/**
 * Cumulative real-time offsets (ms) for each path point: times[0] = 0, then each step's game
 * minutes turned into ms and passed through scaleDuration (TIME_SCALE).
 */
export function buildTimeline(world: World, path: readonly TilePoint[], speed: SpeedProfile, timeScale: number): number[] {
  const times = [0];
  for (let i = 1; i < path.length; i++) {
    const minutes = stepMinutes(world, path[i - 1] as TilePoint, path[i] as TilePoint, speed);
    times.push((times[i - 1] as number) + scaleDuration(Math.round(minutes * 60_000), timeScale));
  }
  return times;
}

export interface MarchPosition {
  /** Fractional tile coordinates (for drawing). */
  x: number;
  y: number;
  /** Index of the last path point already reached. */
  index: number;
  /** True once the end of the path is reached. */
  done: boolean;
}

/** Where a march is `elapsedMs` after leaving the first point (linear between points). */
export function positionAt(path: readonly TilePoint[], times: readonly number[], elapsedMs: number): MarchPosition {
  const last = path.length - 1;
  if (last <= 0 || elapsedMs <= 0) {
    const p = path[0] as TilePoint;
    return { x: p.x, y: p.y, index: 0, done: last <= 0 };
  }
  if (elapsedMs >= (times[last] as number)) {
    const p = path[last] as TilePoint;
    return { x: p.x, y: p.y, index: last, done: true };
  }
  let i = 0;
  while (i < last && (times[i + 1] as number) <= elapsedMs) i++;
  const a = path[i] as TilePoint;
  const b = path[i + 1] as TilePoint;
  const span = (times[i + 1] as number) - (times[i] as number);
  const f = span > 0 ? (elapsedMs - (times[i] as number)) / span : 1;
  return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, index: i, done: false };
}

/**
 * The way home from `elapsedMs` along the path already travelled, with exact timings:
 * reaching point j (j ≤ current index) takes `elapsedMs − times[j]` — the same time spent getting there.
 * The first point is the current (possibly fractional) position.
 */
export function returnRoute(path: readonly TilePoint[], times: readonly number[], elapsedMs: number): { path: TilePoint[]; times: number[] } {
  const total = times[times.length - 1] as number;
  const e = Math.min(Math.max(0, elapsedMs), total);
  const pos = positionAt(path, times, e);
  const points: TilePoint[] = [];
  const offsets: number[] = [];
  const atPoint = e === (times[pos.index] as number);
  if (!atPoint) {
    points.push({ x: pos.x, y: pos.y });
    offsets.push(0);
  }
  for (let j = pos.index; j >= 0; j--) {
    points.push({ ...(path[j] as TilePoint) });
    offsets.push(e - (times[j] as number));
  }
  return { path: points, times: offsets };
}
