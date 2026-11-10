import { describe, expect, it } from 'vitest';
import { ERUPTION } from '../config/eruption';
import { createRng } from '../map/random';
import { chebyshev, generateWorld, terrainAt, zoneAt } from '../map/world';
import { isValidNodeSpot } from '../map/placement';
import {
  applyEruptionLoss,
  eruptionAreaTiles,
  eruptionLossTickCount,
  eruptionStageAt,
  eruptionTimeline,
  gatherElapsedMs,
  gatherEndsAt,
  isInEruptionArea,
  lossTickAt,
  marchPositionAt,
  nextEruptionEvent,
  nextEruptionStart,
  pathTouchesEruptionArea,
  pickEruptionMaterialSpawns,
  processedAfter,
  productionSegments,
  withinEruptionRadius,
  worldEruptionStage,
  type EruptionEvent,
  type EruptionProcessed,
} from './eruption';
import { deliverableGather } from './march';
import type { UnitStack } from './units';

const world = generateWorld();
const MIN = 60_000;
const T0 = Date.UTC(2026, 0, 1);
const units = (stacks: UnitStack[]) => stacks.reduce((s, x) => s + x.count, 0);

describe('eruption schedule', () => {
  it('builds the cycle from config (TIME_SCALE 1)', () => {
    const t = eruptionTimeline(T0, 1);
    expect(t.warningAt).toBe(T0 - 5 * MIN);
    expect(t.endsAt).toBe(T0 + 10 * MIN);
    // Phase 10B-2: Eruption Material stays 30 min (was 20) → ends 10 + 30 min after the start.
    expect(t.materialEndsAt).toBe(T0 + 40 * MIN);
    expect(nextEruptionStart(T0, 1)).toBe(T0 + 60 * MIN);
  });

  it('scales every duration with TIME_SCALE', () => {
    const t = eruptionTimeline(T0, 60);
    expect(t.startsAt - t.warningAt).toBe(5_000);
    expect(t.endsAt - t.startsAt).toBe(10_000);
    expect(t.materialEndsAt - t.endsAt).toBe(30_000); // 30 game minutes (Phase 10B-2)
    expect(nextEruptionStart(T0, 60) - T0).toBe(60_000);
  });

  it('skipWarning puts the warning at the start', () => {
    const t = eruptionTimeline(T0, 1, true);
    expect(t.warningAt).toBe(T0);
    expect(eruptionStageAt(t, T0)).toBe('eruption');
  });

  it('gives the stage at every boundary', () => {
    const t = eruptionTimeline(T0, 1);
    expect(eruptionStageAt(t, t.warningAt - 1)).toBe('idle');
    expect(eruptionStageAt(t, t.warningAt)).toBe('warning');
    expect(eruptionStageAt(t, t.startsAt - 1)).toBe('warning');
    expect(eruptionStageAt(t, t.startsAt)).toBe('eruption');
    expect(eruptionStageAt(t, t.endsAt - 1)).toBe('eruption');
    expect(eruptionStageAt(t, t.endsAt)).toBe('aftermath');
    expect(eruptionStageAt(t, t.materialEndsAt - 1)).toBe('aftermath');
    expect(eruptionStageAt(t, t.materialEndsAt)).toBe('idle');
  });

  it('world stage: the most severe stage of overlapping cycles wins; next = next cycle not warned yet', () => {
    const a = eruptionTimeline(T0, 1);
    const b = eruptionTimeline(T0 + 15 * MIN, 1, true); // dev-triggered during a's aftermath
    expect(worldEruptionStage([a, b], T0 + 12 * MIN)).toMatchObject({ stage: 'aftermath', endsAt: a.materialEndsAt, next: b });
    expect(worldEruptionStage([a, b], T0 + 16 * MIN)).toMatchObject({ stage: 'eruption', endsAt: b.endsAt });
    expect(worldEruptionStage([], T0)).toMatchObject({ stage: 'idle', endsAt: null, next: null });
  });

  it('walks every event of a cycle in order: warning, start, 10 loss ticks, end, expire', () => {
    const t = eruptionTimeline(T0, 10);
    let processed: EruptionProcessed = 'scheduled';
    let ticks = 0;
    const events: EruptionEvent[] = [];
    for (let e = nextEruptionEvent(t, processed, ticks, 10); e; e = nextEruptionEvent(t, processed, ticks, 10)) {
      events.push(e);
      processed = processedAfter(e.kind);
      if (e.kind === 'loss_tick') ticks = e.tick;
    }
    expect(events.map((e) => e.kind)).toEqual(['warning', 'start', ...Array(eruptionLossTickCount()).fill('loss_tick'), 'end', 'expire']);
    expect(events.map((e) => e.at)).toEqual([...events.map((e) => e.at)].sort((x, y) => x - y));
    expect(lossTickAt(T0, 1, 10)).toBe(T0 + 6_000);
    expect(lossTickAt(T0, eruptionLossTickCount(), 10)).toBe(t.endsAt);
  });
});

describe('eruption area', () => {
  it('is a radius-12 Euclidean circle around the Tambora peak, land only', () => {
    const c = ERUPTION.center;
    expect(withinEruptionRadius(c.x + 12, c.y)).toBe(true);
    expect(withinEruptionRadius(c.x + 9, c.y + 9)).toBe(false); // √162 ≈ 12.7
    expect(withinEruptionRadius(c.x + 13, c.y)).toBe(false);
    const tiles = eruptionAreaTiles(world);
    expect(tiles.length).toBeGreaterThan(100);
    for (const p of tiles) {
      expect((p.x - c.x) ** 2 + (p.y - c.y) ** 2).toBeLessThanOrEqual(144);
      expect(['sea', 'lake']).not.toContain(terrainAt(world, p.x, p.y));
    }
    // Some sea inside the radius is excluded.
    let seaInside = 0;
    for (let y = c.y - 12; y <= c.y + 12; y++) for (let x = c.x - 12; x <= c.x + 12; x++) if (withinEruptionRadius(x, y) && terrainAt(world, x, y) === 'sea') seaInside++;
    expect(seaInside).toBeGreaterThan(0);
    expect(tiles.length + seaInside).toBeLessThanOrEqual(Math.ceil(Math.PI * 144) + 50);
  });

  it('detects a route touching the area', () => {
    const c = ERUPTION.center;
    const inside = eruptionAreaTiles(world)[0]!;
    expect(isInEruptionArea(world, inside.x + 0.3, inside.y - 0.2)).toBe(true);
    expect(pathTouchesEruptionArea(world, [{ x: 10, y: 40 }, inside])).toBe(true);
    expect(pathTouchesEruptionArea(world, [{ x: 10, y: 40 }, { x: c.x - 40, y: 40 }])).toBe(false);
  });
});

describe('eruption losses (fractions carry over)', () => {
  const run = (count: number, ticks = 10) => {
    let troops: UnitStack[] = [{ unitType: 'infantry', tier: 1, count }];
    let pending = 0;
    let lost = 0;
    for (let i = 0; i < ticks; i++) {
      const r = applyEruptionLoss(troops, pending);
      troops = r.troops;
      pending = r.pending;
      lost += units(r.lost);
      expect(pending).toBeGreaterThanOrEqual(0);
      expect(pending).toBeLessThan(1);
    }
    return { lost, left: units(troops), pending };
  };

  it('5 units: 0.1 per minute, exactly one unit after 10 minutes', () => {
    const first = applyEruptionLoss([{ unitType: 'infantry', tier: 1, count: 5 }], 0);
    expect(first.lost).toEqual([]);
    expect(first.pending).toBeCloseTo(0.1);
    expect(run(5, 9).lost).toBe(0);
    expect(run(5)).toMatchObject({ lost: 1, left: 4 });
  });

  it('24 units: a unit every 2–3 minutes (4 in 10 minutes)', () => {
    // 0.48, 0.96, 1.44→1 (23), 0.90, 1.36→1 (22), 0.80, 1.24→1 (21), 0.66, 1.08→1 (20), 0.48
    const r = run(24);
    expect(r).toMatchObject({ lost: 4, left: 20 });
    expect(r.pending).toBeCloseTo(0.48, 5);
  });

  it('500 units: about 2% compounding per minute', () => {
    const r = run(500);
    // Exact compound loss would be 500 × (1 − 0.98^10) ≈ 91.5; whole units with carry-over stay within 1.
    expect(Math.abs(r.lost + r.pending - 500 * (1 - 0.98 ** 10))).toBeLessThan(1);
    expect(r.lost + r.left).toBe(500);
  });

  it('spares scouts and splits by largest remainder over combat stacks', () => {
    const r = applyEruptionLoss(
      [
        { unitType: 'infantry', tier: 1, count: 150 },
        { unitType: 'vehicle', tier: 2, count: 100 },
        { unitType: 'scout', tier: 1, count: 40 },
      ],
      0,
    );
    expect(r.lost).toEqual([
      { unitType: 'infantry', tier: 1, count: 3 },
      { unitType: 'vehicle', tier: 2, count: 2 },
    ]);
    expect(r.troops.find((s) => s.unitType === 'scout')?.count).toBe(40);
    expect(applyEruptionLoss([{ unitType: 'scout', tier: 1, count: 40 }], 0.5)).toMatchObject({ lost: [], pending: 0.5 });
  });
});

describe('march position per loss tick', () => {
  it('a march only passing through loses troops only on the minutes it is inside', () => {
    const c = ERUPTION.center;
    // A straight route west → east through the peak at 4 tiles per (scaled) minute.
    const path = Array.from({ length: 61 }, (_, i) => ({ x: c.x - 30 + i, y: c.y }));
    const times = path.map((_, i) => (i * MIN) / 4);
    const m = { status: 'outbound', path, times, startsAt: T0, target: path[path.length - 1]! };
    const insideTicks: number[] = [];
    for (let k = 1; k <= 10; k++) {
      const pos = marchPositionAt(m, lossTickAt(T0 + 2 * MIN, k, 1));
      if (isInEruptionArea(world, pos.x, pos.y)) insideTicks.push(k);
    }
    // Minute k → x offset −30 + 4(k + 2) = 4k − 22: inside the radius (−12…12) for k = 3…8 (land permitting).
    expect(insideTicks.length).toBeGreaterThan(0);
    expect(insideTicks.every((k) => k >= 3 && k <= 8)).toBe(true);
    expect(insideTicks).not.toContain(1);
    expect(insideTicks).not.toContain(2);
    expect(insideTicks).not.toContain(9);
  });

  it('gathering and garrisoned marches stand at their target', () => {
    const target = { x: 1, y: 2 };
    expect(marchPositionAt({ status: 'gathering', path: [{ x: 9, y: 9 }, target], times: [0, 1], startsAt: 0, target }, 0)).toEqual(target);
    expect(marchPositionAt({ status: 'garrison', path: [{ x: 9, y: 9 }, target], times: [0, 1], startsAt: 0, target }, 0)).toEqual(target);
  });
});

describe('gathering paused by eruptions', () => {
  const pause = { from: T0 + 10 * MIN, to: T0 + 20 * MIN };

  it('progress does not grow during a pause', () => {
    expect(gatherElapsedMs(T0, T0 + 10 * MIN, [pause])).toBe(10 * MIN);
    expect(gatherElapsedMs(T0, T0 + 15 * MIN, [pause])).toBe(10 * MIN);
    expect(gatherElapsedMs(T0, T0 + 25 * MIN, [pause])).toBe(15 * MIN);
    expect(gatherElapsedMs(T0 + 12 * MIN, T0 + 25 * MIN, [pause])).toBe(5 * MIN);
  });

  it('the end time moves back by the overlap', () => {
    expect(gatherEndsAt(T0, 30 * MIN, [pause])).toBe(T0 + 40 * MIN);
    expect(gatherEndsAt(T0, 5 * MIN, [pause])).toBe(T0 + 5 * MIN); // finished before the eruption
    expect(gatherEndsAt(T0 + 15 * MIN, 10 * MIN, [pause])).toBe(T0 + 30 * MIN); // arrived mid-eruption
    expect(gatherEndsAt(T0, 30 * MIN, [pause, { from: T0 + 70 * MIN, to: T0 + 80 * MIN }])).toBe(T0 + 40 * MIN);
    expect(gatherEndsAt(T0, 70 * MIN, [{ from: T0 + 70 * MIN, to: T0 + 80 * MIN }, pause])).toBe(T0 + 90 * MIN);
  });

  it('a gatherer brings home at most its remaining carry capacity', () => {
    const troops: UnitStack[] = [{ unitType: 'infantry', tier: 1, count: 10 }];
    const cap = deliverableGather(1e9, troops, null);
    expect(cap).toBeGreaterThan(0);
    expect(deliverableGather(cap - 5, troops, null)).toBe(cap - 5);
    expect(deliverableGather(cap + 500, troops, null)).toBe(cap);
    expect(deliverableGather(cap + 500, [{ unitType: 'infantry', tier: 1, count: 9 }], null)).toBeLessThan(cap);
  });
});

describe('city production segments', () => {
  it('applies −50% only inside eruption windows', () => {
    const w = { from: T0 + 10 * MIN, to: T0 + 20 * MIN };
    expect(productionSegments(T0, T0 + 30 * MIN, [w])).toEqual([
      { from: T0, to: w.from, multiplier: 1 },
      { from: w.from, to: w.to, multiplier: 0.5 },
      { from: w.to, to: T0 + 30 * MIN, multiplier: 1 },
    ]);
    expect(productionSegments(T0 + 12 * MIN, T0 + 15 * MIN, [w])).toEqual([{ from: T0 + 12 * MIN, to: T0 + 15 * MIN, multiplier: 0.5 }]);
    expect(productionSegments(T0, T0 + 5 * MIN, [w])).toEqual([{ from: T0, to: T0 + 5 * MIN, multiplier: 1 }]);
    expect(productionSegments(T0, T0, [w])).toEqual([]);
  });

  it('handles several windows (downtime across cycles)', () => {
    const ws = [0, 60, 120].map((m) => ({ from: T0 + m * MIN, to: T0 + (m + 10) * MIN }));
    const segs = productionSegments(T0 - MIN, T0 + 125 * MIN, ws);
    expect(segs.filter((s) => s.multiplier === 0.5).reduce((sum, s) => sum + s.to - s.from, 0)).toBe(25 * MIN);
    expect(segs.reduce((sum, s) => sum + s.to - s.from, 0)).toBe(126 * MIN);
  });
});

describe('Eruption Material spawns', () => {
  it('places 6 valid, spaced points inside the area', () => {
    const picked = pickEruptionMaterialSpawns(world, { cities: [], nodes: [] }, createRng('m1'));
    expect(picked).toHaveLength(ERUPTION.material.count);
    for (const p of picked) {
      expect(isInEruptionArea(world, p.x, p.y)).toBe(true);
      expect(isValidNodeSpot(world, p, zoneAt(world, p.x, p.y))).toBe(true);
      expect(['obsidian', 'geothermal']).toContain(p.resource);
      expect(p).toMatchObject({ level: ERUPTION.material.level, amount: ERUPTION.material.amount });
      for (const q of picked) if (q !== p) expect(chebyshev(p, q)).toBeGreaterThanOrEqual(ERUPTION.material.minSpacing);
    }
  });

  it('keeps away from existing points and cities', () => {
    const existing = eruptionAreaTiles(world).filter((_, i) => i % 9 === 0);
    const picked = pickEruptionMaterialSpawns(world, { cities: [], nodes: existing }, createRng('m2'));
    for (const p of picked) for (const n of existing) expect(chebyshev(p, n)).toBeGreaterThanOrEqual(ERUPTION.material.minSpacing);
  });
});
