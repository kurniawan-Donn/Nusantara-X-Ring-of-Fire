import { ERUPTION } from '../config/eruption';
import { WORLD } from '../config/world';
import { UNITS } from '../config/units';
import type { ResourceKey } from '../config/resources';
import { isNodeTerrain, isValidNodeSpot, type Occupancy, type PlannedNode } from '../map/placement';
import { weightedPick, type Rng } from '../map/random';
import { chebyshev, inBounds, terrainAt, zoneAt, type TilePoint, type World } from '../map/world';
import { positionAt } from '../map/path';
import { scaleDuration } from './time';
import type { UnitStack } from './units';

// ---------- Schedule and stages ----------

/** World-wide stage of the event. `aftermath` = Eruption Material is on the map. */
export const ERUPTION_STAGES = ['idle', 'warning', 'eruption', 'aftermath'] as const;
export type EruptionStage = (typeof ERUPTION_STAGES)[number];

/** Times of one eruption cycle (epoch ms). */
export interface EruptionTimes {
  warningAt: number;
  startsAt: number;
  endsAt: number;
  materialEndsAt: number;
}

/** A closed-open time window [from, to) in epoch ms. */
export interface TimeWindow {
  from: number;
  to: number;
}

/** Full timeline of an eruption starting at `startsAt`. `skipWarning` puts the warning at the start itself. */
export function eruptionTimeline(startsAt: number, timeScale: number, skipWarning = false): EruptionTimes {
  const endsAt = startsAt + scaleDuration(ERUPTION.eruptionMs, timeScale);
  return {
    warningAt: skipWarning ? startsAt : startsAt - scaleDuration(ERUPTION.warningMs, timeScale),
    startsAt,
    endsAt,
    materialEndsAt: endsAt + scaleDuration(ERUPTION.materialMs, timeScale),
  };
}

/** Start of the eruption after the one that started at `previousStartsAt`. */
export function nextEruptionStart(previousStartsAt: number, timeScale: number): number {
  return previousStartsAt + scaleDuration(ERUPTION.intervalMs, timeScale);
}

/** Stage of one cycle at time `t`. */
export function eruptionStageAt(times: EruptionTimes, t: number): EruptionStage {
  if (t < times.warningAt) return 'idle';
  if (t < times.startsAt) return 'warning';
  if (t < times.endsAt) return 'eruption';
  if (t < times.materialEndsAt) return 'aftermath';
  return 'idle';
}

const STAGE_PRIORITY: Record<EruptionStage, number> = { idle: 0, aftermath: 1, warning: 2, eruption: 3 };

/** End of the stage a cycle is in at `t` (null when idle). */
function stageEnd(times: EruptionTimes, stage: EruptionStage): number | null {
  if (stage === 'warning') return times.startsAt;
  if (stage === 'eruption') return times.endsAt;
  if (stage === 'aftermath') return times.materialEndsAt;
  return null;
}

/**
 * World stage from every known cycle (a dev-triggered eruption may overlap an earlier aftermath):
 * the most severe stage wins. `endsAt` = end of that stage; `next` = the next cycle not started yet.
 */
export function worldEruptionStage(
  cycles: readonly EruptionTimes[],
  t: number,
): { stage: EruptionStage; endsAt: number | null; cycle: EruptionTimes | null; next: EruptionTimes | null } {
  let best: { stage: EruptionStage; endsAt: number | null; cycle: EruptionTimes | null } = { stage: 'idle', endsAt: null, cycle: null };
  let next: EruptionTimes | null = null;
  for (const c of cycles) {
    const stage = eruptionStageAt(c, t);
    if (STAGE_PRIORITY[stage] > STAGE_PRIORITY[best.stage]) best = { stage, endsAt: stageEnd(c, stage), cycle: c };
    if (t < c.warningAt && (!next || c.warningAt < next.warningAt)) next = c;
  }
  return { ...best, next };
}

/** Stage already applied to a stored cycle (side effects done up to and including it). */
export const ERUPTION_PROCESSED = ['scheduled', 'warning', 'eruption', 'aftermath', 'done'] as const;
export type EruptionProcessed = (typeof ERUPTION_PROCESSED)[number];

export type EruptionEvent =
  | { kind: 'warning'; at: number }
  | { kind: 'start'; at: number }
  /** Loss tick `tick` (1-based game minute of the eruption). */
  | { kind: 'loss_tick'; at: number; tick: number }
  | { kind: 'end'; at: number }
  | { kind: 'expire'; at: number };

/** Number of loss ticks in one eruption (one per whole game minute). */
export function eruptionLossTickCount(): number {
  return Math.floor(ERUPTION.eruptionMs / ERUPTION.lossTickMs);
}

/** Time of loss tick `tick` (1-based) of an eruption starting at `startsAt`. */
export function lossTickAt(startsAt: number, tick: number, timeScale: number): number {
  return startsAt + scaleDuration(tick * ERUPTION.lossTickMs, timeScale);
}

/** The next thing to process for a stored cycle, or null when it is done. */
export function nextEruptionEvent(times: EruptionTimes, processed: EruptionProcessed, lossTicks: number, timeScale: number): EruptionEvent | null {
  switch (processed) {
    case 'scheduled':
      return { kind: 'warning', at: times.warningAt };
    case 'warning':
      return { kind: 'start', at: times.startsAt };
    case 'eruption':
      return lossTicks < eruptionLossTickCount()
        ? { kind: 'loss_tick', at: lossTickAt(times.startsAt, lossTicks + 1, timeScale), tick: lossTicks + 1 }
        : { kind: 'end', at: times.endsAt };
    case 'aftermath':
      return { kind: 'expire', at: times.materialEndsAt };
    case 'done':
      return null;
  }
}

/** Processed stage after applying an event. */
export function processedAfter(event: EruptionEvent['kind']): EruptionProcessed {
  return event === 'warning' ? 'warning' : event === 'start' || event === 'loss_tick' ? 'eruption' : event === 'end' ? 'aftermath' : 'done';
}

// ---------- Area ----------

/** Within the eruption radius of the Tambora peak (Euclidean, by rounded tile). No terrain check. */
export function withinEruptionRadius(x: number, y: number): boolean {
  const dx = Math.round(x) - ERUPTION.center.x;
  const dy = Math.round(y) - ERUPTION.center.y;
  return dx * dx + dy * dy <= ERUPTION.radius * ERUPTION.radius;
}

/** Affected tile: inside the radius and on land (not sea or lake). Fractional positions are rounded. */
export function isInEruptionArea(world: World, x: number, y: number): boolean {
  const tx = Math.round(x);
  const ty = Math.round(y);
  if (!inBounds(world, tx, ty) || !withinEruptionRadius(tx, ty)) return false;
  const terrain = terrainAt(world, tx, ty);
  return terrain !== 'sea' && terrain !== 'lake';
}

const areaCache = new WeakMap<World, TilePoint[]>();

/** Every affected tile (cached per world). */
export function eruptionAreaTiles(world: World): TilePoint[] {
  let tiles = areaCache.get(world);
  if (!tiles) {
    tiles = [];
    const r = ERUPTION.radius;
    for (let y = ERUPTION.center.y - r; y <= ERUPTION.center.y + r; y++) {
      for (let x = ERUPTION.center.x - r; x <= ERUPTION.center.x + r; x++) if (isInEruptionArea(world, x, y)) tiles.push({ x, y });
    }
    areaCache.set(world, tiles);
  }
  return tiles;
}

/** Whether a march route (or its destination) enters the area. */
export function pathTouchesEruptionArea(world: World, path: readonly { x: number; y: number }[]): boolean {
  return path.some((p) => isInEruptionArea(world, p.x, p.y));
}

/** Where a march stands at `at`: on its path while moving, at its target while gathering / garrisoned. */
export function marchPositionAt(
  m: { status: string; path: readonly TilePoint[]; times: readonly number[]; startsAt: number; target: TilePoint },
  at: number,
): { x: number; y: number } {
  if (m.status === 'gathering' || m.status === 'garrison') return m.target;
  const p = positionAt(m.path, m.times, at - m.startsAt);
  return { x: p.x, y: p.y };
}

// ---------- Troop losses ----------

/**
 * One loss tick for a march: `rate` of its combat units (scouts are spared) is added to the
 * fractional `pending` loss; only whole units are taken, split over the stacks by largest
 * remainder, and the fraction carries to the next tick (so small marches are hit fairly).
 */
export function applyEruptionLoss(
  troops: readonly UnitStack[],
  pending: number,
  rate: number = ERUPTION.lossPerTick,
): { troops: UnitStack[]; lost: UnitStack[]; pending: number } {
  const combat = troops.filter((s) => s.count > 0 && UNITS[s.unitType].combat);
  const total = combat.reduce((sum, s) => sum + s.count, 0);
  if (total === 0) return { troops: troops.map((s) => ({ ...s })), lost: [], pending };
  let due = pending + total * rate;
  // Guard against 0.1 × 10 = 0.9999999.
  const whole = Math.min(total, Math.floor(due + 1e-9));
  due = Math.max(0, due - whole);

  const shares = combat.map((s, i) => {
    const exact = (whole * s.count) / total;
    return { i, take: Math.floor(exact), rest: exact - Math.floor(exact) };
  });
  let left = whole - shares.reduce((sum, s) => sum + s.take, 0);
  for (const s of [...shares].sort((a, b) => b.rest - a.rest || a.i - b.i)) {
    if (left <= 0) break;
    if (s.take < (combat[s.i] as UnitStack).count) {
      s.take++;
      left--;
    }
  }
  const lostByKey = new Map<string, number>();
  for (const s of shares) {
    const stack = combat[s.i] as UnitStack;
    if (s.take > 0) lostByKey.set(`${stack.unitType}:${stack.tier}`, (lostByKey.get(`${stack.unitType}:${stack.tier}`) ?? 0) + s.take);
  }
  const lost: UnitStack[] = [];
  const remaining: UnitStack[] = [];
  for (const s of troops) {
    const key = `${s.unitType}:${s.tier}`;
    const take = Math.min(s.count, lostByKey.get(key) ?? 0);
    if (take > 0) {
      lost.push({ unitType: s.unitType, tier: s.tier, count: take });
      lostByKey.set(key, (lostByKey.get(key) ?? 0) - take);
    }
    if (s.count - take > 0) remaining.push({ ...s, count: s.count - take });
  }
  return { troops: remaining, lost, pending: due };
}

// ---------- Gathering paused by eruptions ----------

/** Length of the overlap of a window with [from, to). */
export function overlapMs(w: TimeWindow, from: number, to: number): number {
  return Math.max(0, Math.min(w.to, to) - Math.max(w.from, from));
}

/** Gathering time that counts between `startedAt` and `at`: eruption windows (pauses) do not. */
export function gatherElapsedMs(startedAt: number, at: number, pauses: readonly TimeWindow[]): number {
  if (at <= startedAt) return 0;
  return Math.max(0, at - startedAt - pauses.reduce((sum, w) => sum + overlapMs(w, startedAt, at), 0));
}

/** When gathering for `durationMs` from `startedAt` finishes, pushed back by every pause it overlaps. */
export function gatherEndsAt(startedAt: number, durationMs: number, pauses: readonly TimeWindow[]): number {
  let t = startedAt;
  let remaining = durationMs;
  for (const w of [...pauses].sort((a, b) => a.from - b.from)) {
    if (w.to <= t) continue;
    if (w.from >= t + remaining) break;
    if (w.from > t) remaining -= w.from - t;
    t = w.to;
  }
  return t + remaining;
}

// ---------- City production ----------

export interface ProductionSegment {
  from: number;
  to: number;
  multiplier: number;
}

/** Splits [from, to) into segments with the eruption production multiplier inside the windows (city in the area). */
export function productionSegments(from: number, to: number, windows: readonly TimeWindow[], multiplier: number = ERUPTION.productionMultiplier): ProductionSegment[] {
  if (to <= from) return [];
  const cuts = new Set<number>([from, to]);
  for (const w of windows) {
    if (w.from > from && w.from < to) cuts.add(w.from);
    if (w.to > from && w.to < to) cuts.add(w.to);
  }
  const points = [...cuts].sort((a, b) => a - b);
  const segments: ProductionSegment[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i] as number;
    const b = points[i + 1] as number;
    const inside = windows.some((w) => w.from <= a && w.to >= b);
    const m = inside ? multiplier : 1;
    const last = segments[segments.length - 1];
    if (last && last.multiplier === m) last.to = b;
    else segments.push({ from: a, to: b, multiplier: m });
  }
  return segments;
}

// ---------- Eruption Material ----------

/** Can an Eruption Material point stand here (area, point terrain, away from ports/fortresses)? */
export function isValidMaterialSpot(world: World, p: TilePoint): boolean {
  return isInEruptionArea(world, p.x, p.y) && isNodeTerrain(world, p.x, p.y) && isValidNodeSpot(world, p, zoneAt(world, p.x, p.y));
}

/**
 * Up to `count` Eruption Material points at random valid tiles of the area, spaced from each other,
 * from existing points/camps (`occupied.nodes`) and from cities.
 */
export function pickEruptionMaterialSpawns(world: World, occupied: Occupancy, rng: Rng, count: number = ERUPTION.material.count): PlannedNode[] {
  const spacing = ERUPTION.material.minSpacing;
  const taken: TilePoint[] = [...occupied.nodes];
  const spots = eruptionAreaTiles(world).filter(
    (p) => isValidMaterialSpot(world, p) && !occupied.cities.some((c) => chebyshev(c, p) < WORLD.cityPlacement.minDistanceToNode),
  );
  const picked: PlannedNode[] = [];
  while (picked.length < count) {
    const free = spots.filter((p) => !taken.some((t) => chebyshev(t, p) < spacing));
    if (free.length === 0) break;
    const tile = free[Math.floor(rng() * free.length)] as TilePoint;
    taken.push(tile);
    picked.push({
      ...tile,
      zone: zoneAt(world, tile.x, tile.y),
      resource: weightedPick(rng, ERUPTION.material.weights) as ResourceKey,
      level: ERUPTION.material.level,
      amount: ERUPTION.material.amount,
    });
  }
  return picked;
}
