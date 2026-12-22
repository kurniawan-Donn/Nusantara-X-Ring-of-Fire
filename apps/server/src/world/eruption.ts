import { z } from 'zod';
import {
  applyEruptionLoss,
  ERUPTION,
  ERUPTION_PROCESSED,
  eruptionLossTickCount,
  eruptionTimeline,
  gatherDurationMs,
  gatherEndsAt,
  gatherElapsedMs,
  gatheredAfter,
  deliverableGather,
  isInEruptionArea,
  marchPositionAt,
  mergeStacks,
  nextEruptionEvent,
  nextEruptionStart,
  pickEruptionMaterialSpawns,
  processedAfter,
  returnRoute,
  scaleDuration,
  UNITS,
  UNIT_TYPES,
  withinEruptionRadius,
  worldEruptionStage,
  zoneAt,
  type EruptionProcessed,
  type EruptionTimes,
  type EruptionView,
  type TimeWindow,
  type UnitStack,
  type World,
} from '@nusantarax/shared';
import type { Eruption, March } from '../generated/prisma/client';
import { catchUpCity, type Db } from '../city/engine';
import { addWounded } from '../city/military';
import { bonusesOf, createReport, startReturn, type MarchContext, type MarchOutbox } from '../march/common';
import { cargoColumns, isResourceKey, parseMarch, type MarchRecord } from '../march/store';

/**
 * Ring of Fire's Wrath (GDD §12). Each cycle is an `Eruption` row; its events (warning, start,
 * one loss tick per game minute, end, Material expiry) are processed in time order together
 * with march events by `catchUpMarches`, so the result is exact however late it runs —
 * including cycles that passed while the server was down.
 */

const isProcessed = (value: string): value is EruptionProcessed => (ERUPTION_PROCESSED as readonly string[]).includes(value);

export function timesOf(row: Pick<Eruption, 'warningAt' | 'startsAt' | 'endsAt' | 'materialEndsAt'>): EruptionTimes {
  return { warningAt: row.warningAt.getTime(), startsAt: row.startsAt.getTime(), endsAt: row.endsAt.getTime(), materialEndsAt: row.materialEndsAt.getTime() };
}

function eventOf(row: Eruption, timeScale: number) {
  return nextEruptionEvent(timesOf(row), isProcessed(row.stage) ? row.stage : 'done', row.lossTicks, timeScale);
}

/** Creates a cycle; its first event (the warning) becomes due at `warningAt`. */
export async function createEruption(db: Db, times: EruptionTimes): Promise<Eruption> {
  return db.eruption.create({
    data: {
      warningAt: new Date(times.warningAt),
      startsAt: new Date(times.startsAt),
      endsAt: new Date(times.endsAt),
      materialEndsAt: new Date(times.materialEndsAt),
      stage: 'scheduled',
      nextDueAt: new Date(times.warningAt),
    },
  });
}

/** First start ever (no unfinished cycle in the database): schedule one `firstDelayMs` from now. */
export async function ensureEruptionSchedule(db: Db, now: Date, timeScale: number): Promise<void> {
  if ((await db.eruption.count({ where: { stage: { not: 'done' } } })) > 0) return;
  await createEruption(db, eruptionTimeline(now.getTime() + scaleDuration(ERUPTION.firstDelayMs, timeScale), timeScale));
}

/** The earliest due eruption event (row), if any. */
export function nextDueEruption(db: Db, now: Date): Promise<Eruption | null> {
  return db.eruption.findFirst({ where: { nextDueAt: { lte: now } }, orderBy: [{ nextDueAt: 'asc' }, { id: 'asc' }] });
}

/** World-wide event state as clients see it (every unfinished cycle). */
export async function readEruptionView(db: Db, at: Date): Promise<EruptionView> {
  const rows = await db.eruption.findMany({ where: { stage: { not: 'done' } }, orderBy: { startsAt: 'asc' } });
  const cycles = rows.map(timesOf);
  const world = worldEruptionStage(cycles, at.getTime());
  const iso = (ms: number) => new Date(ms).toISOString();
  return {
    stage: world.stage,
    stageEndsAt: world.endsAt === null ? null : iso(world.endsAt),
    nextWarningAt: world.next ? iso(world.next.warningAt) : null,
    cycles: cycles.map((c) => ({ warningAt: iso(c.warningAt), startsAt: iso(c.startsAt), endsAt: iso(c.endsAt), materialEndsAt: iso(c.materialEndsAt) })),
    center: { ...ERUPTION.center },
    radius: ERUPTION.radius,
  };
}

/** Eruption windows that already started by `at` and overlap [since, at]. */
export async function eruptionWindows(db: Db, since: Date, at: Date): Promise<TimeWindow[]> {
  const rows = await db.eruption.findMany({ where: { startsAt: { lte: at }, endsAt: { gt: since } }, select: { startsAt: true, endsAt: true } });
  return rows.map((r) => ({ from: r.startsAt.getTime(), to: r.endsAt.getTime() }));
}

/** Pauses of a gathering march: eruption windows since it started, when its point is inside the radius. */
export async function gatherPauses(db: Db, m: { targetX: number; targetY: number; gatherStartedAt: Date | null }, at: Date): Promise<TimeWindow[]> {
  if (!m.gatherStartedAt || !withinEruptionRadius(m.targetX, m.targetY)) return [];
  return eruptionWindows(db, m.gatherStartedAt, at);
}

/** Whole units gathered by `at` (eruption pauses excluded), before the carry-capacity cap. */
export async function gatheredSoFar(db: Db, m: MarchRecord, at: Date, timeScale: number): Promise<number> {
  const started = m.gatherStartedAt ?? at;
  const elapsed = gatherElapsedMs(started.getTime(), at.getTime(), await gatherPauses(db, m, at));
  return gatheredAfter(elapsed, m.gatherLevel ?? 1, timeScale, m.gatherAmount ?? 0, m.gatherMultiplier);
}

/** When a gathering of `amount` started at `startedAt` ends, counting the eruptions known by `at`. */
export async function gatheringEndsAt(db: Db, m: MarchRecord, startedAt: Date, amount: number, at: Date, timeScale: number): Promise<Date> {
  const duration = gatherDurationMs(amount, m.gatherLevel ?? 1, timeScale, m.gatherMultiplier);
  const pauses = await gatherPauses(db, { targetX: m.targetX, targetY: m.targetY, gatherStartedAt: startedAt }, at);
  return new Date(gatherEndsAt(startedAt.getTime(), duration, pauses));
}

/** What a gatherer may bring home: gathered so far, capped by its remaining carry capacity. */
export async function deliverable(db: Db, m: MarchRecord, gathered: number): Promise<number> {
  const player = await db.player.findUnique({ where: { id: m.playerId }, select: { faction: true } });
  return deliverableGather(gathered, m.troops, bonusesOf(player?.faction ?? null));
}

// ---------- Losses and reports ----------

const lossesSchema = z.object({
  lost: z.array(z.object({ unitType: z.enum(UNIT_TYPES), tier: z.union([z.literal(1), z.literal(2), z.literal(3)]), count: z.number().int() })).default([]),
  noBed: z.array(z.object({ unitType: z.enum(UNIT_TYPES), tier: z.union([z.literal(1), z.literal(2), z.literal(3)]), count: z.number().int() })).default([]),
});
type Losses = { lost: UnitStack[]; noBed: UnitStack[] };

function parseLosses(json: string): Losses {
  const raw: unknown = JSON.parse(json);
  if (Array.isArray(raw)) return { lost: lossesSchema.shape.lost.parse(raw) as UnitStack[], noBed: [] };
  return lossesSchema.parse(raw) as Losses;
}

/**
 * Writes the march's eruption-loss report (one per march per eruption) if it lost anything.
 * Called when the eruption ends, and before a march row disappears (home, wiped out).
 */
export async function flushEruptionReport(
  db: Db,
  m: Pick<MarchRecord, 'id' | 'playerId' | 'kind' | 'status' | 'targetX' | 'targetY' | 'eruptionLosses'>,
  ctx: MarchContext,
  reset: boolean,
): Promise<void> {
  const losses = parseLosses(m.eruptionLosses);
  if (losses.lost.length === 0) return;
  const target = { x: m.targetX, y: m.targetY };
  await createReport(db, m.playerId, {
    kind: 'eruption_loss',
    marchKind: m.kind,
    target,
    zone: zoneAt(ctx.world, target.x, target.y),
    lost: mergeStacks(losses.lost),
    garrison: m.status === 'garrison',
    noBed: mergeStacks(losses.noBed),
  });
  if (reset) await db.march.update({ where: { id: m.id }, data: { eruptionLosses: '[]', eruptionPending: 0 } });
}

/**
 * One game minute of eruption: every march standing in the area (moving on its path, gathering
 * at its point, garrisoned at its fortress) loses `lossPerTick` of its combat units, with the
 * fraction carried over. The lost units become wounded carried home — or, for a garrison, enter
 * the hospital at once (like fortress casualties).
 */
async function applyLossTick(db: Db, at: Date, ctx: MarchContext, out: MarchOutbox): Promise<void> {
  const rows = await db.march.findMany({ where: { status: { in: ['outbound', 'returning', 'gathering', 'garrison'] } } });
  for (const row of rows) {
    const m = parseMarch(row);
    if (!m.troops.some((s) => UNITS[s.unitType].combat)) continue;
    const pos = marchPositionAt(
      { status: m.status, path: m.path, times: m.times, startsAt: m.startsAt.getTime(), target: { x: m.targetX, y: m.targetY } },
      at.getTime(),
    );
    if (!isInEruptionArea(ctx.world, pos.x, pos.y)) continue;
    const r = applyEruptionLoss(m.troops, row.eruptionPending);
    if (r.lost.length === 0) {
      await db.march.update({ where: { id: m.id }, data: { eruptionPending: r.pending } });
      continue;
    }
    const losses = parseLosses(row.eruptionLosses);
    losses.lost = mergeStacks([...losses.lost, ...r.lost]);
    const data: Record<string, unknown> = { troops: JSON.stringify(r.troops), eruptionPending: r.pending };
    if (m.status === 'garrison') {
      await catchUpCity(db, m.cityId, at, ctx.timeScale);
      const { died } = await addWounded(db, m.cityId, r.lost);
      losses.noBed = mergeStacks([...losses.noBed, ...died]);
    } else {
      data.wounded = JSON.stringify(mergeStacks([...m.wounded, ...r.lost]));
    }
    data.eruptionLosses = JSON.stringify(losses);
    if (m.status === 'garrison' && r.troops.length === 0) {
      // Nothing left at the fortress.
      await flushEruptionReport(db, { ...m, eruptionLosses: JSON.stringify(losses) }, ctx, false);
      await db.march.delete({ where: { id: m.id } });
    } else {
      await db.march.update({ where: { id: m.id }, data });
    }
    out.refresh(m.playerId);
  }
}

/** Eruption starts: gatherers at points inside the radius stop progressing; their end time moves back. */
async function pauseGatherers(db: Db, at: Date, ctx: MarchContext, out: MarchOutbox): Promise<void> {
  const rows = await db.march.findMany({ where: { status: 'gathering' } });
  for (const row of rows) {
    if (!withinEruptionRadius(row.targetX, row.targetY) || !row.gatherStartedAt) continue;
    const m = parseMarch(row);
    const endsAt = await gatheringEndsAt(db, m, row.gatherStartedAt, m.gatherAmount ?? 0, at, ctx.timeScale);
    if (endsAt.getTime() !== row.endsAt.getTime()) await db.march.update({ where: { id: m.id }, data: { endsAt } });
    out.refresh(m.playerId);
  }
}

/** Eruption ends: one loss report per affected march, Eruption Material appears, the next cycle is scheduled. */
async function endEruption(db: Db, row: Eruption, at: Date, ctx: MarchContext, out: MarchOutbox): Promise<void> {
  const affected = await db.march.findMany({ where: { NOT: { eruptionLosses: '[]' } } });
  for (const r of affected) {
    await flushEruptionReport(db, parseMarch(r), ctx, true);
    out.refresh(r.playerId);
  }
  await db.march.updateMany({ where: { eruptionPending: { gt: 0 } }, data: { eruptionPending: 0 } });

  const [nodes, camps, cities] = await Promise.all([
    db.resourceNode.findMany({ select: { x: true, y: true } }),
    db.ashCamp.findMany({ select: { x: true, y: true } }),
    db.city.findMany({ where: { x: { not: null }, y: { not: null } }, select: { x: true, y: true } }),
  ]);
  const picks = pickEruptionMaterialSpawns(ctx.world, { nodes: [...nodes, ...camps], cities: cities.map((c) => ({ x: c.x as number, y: c.y as number })) }, ctx.rng);
  if (picks.length > 0) {
    await db.resourceNode.createMany({
      data: picks.map((p) => ({ x: p.x, y: p.y, zone: p.zone, resource: p.resource, level: p.level, amount: p.amount, maxAmount: p.amount, eruptionId: row.id, expiresAt: row.materialEndsAt })),
    });
  }

  // Next cycle, unless one is already scheduled after this one (e.g. triggered from the dev panel).
  const later = await db.eruption.count({ where: { id: { not: row.id }, stage: { not: 'done' }, startsAt: { gt: row.startsAt } } });
  if (later === 0) await createEruption(db, eruptionTimeline(nextEruptionStart(row.startsAt.getTime(), ctx.timeScale), ctx.timeScale));
}

/**
 * The cycle's Eruption Material vanishes: gatherers there head home with what they gathered
 * (capped by carry capacity); marches still on the way find nothing and come back empty.
 */
async function expireMaterial(db: Db, row: Eruption, at: Date, ctx: MarchContext, out: MarchOutbox): Promise<void> {
  const nodes = await db.resourceNode.findMany({ where: { eruptionId: row.id } });
  for (const node of nodes) {
    const gatherers = await db.march.findMany({ where: { nodeId: node.id, status: 'gathering' } });
    for (const g of gatherers) {
      const m = parseMarch(g);
      const amount = await deliverable(db, m, await gatheredSoFar(db, m, at, ctx.timeScale));
      const home = returnRoute(m.path, m.times, m.times[m.times.length - 1] ?? 0);
      await startReturn(db, m, at, home, { ...cargoColumns(isResourceKey(m.gatherResource) ? m.gatherResource : null, amount), nodeId: null, pointExpired: true });
      out.refresh(m.playerId);
    }
  }
  await db.resourceNode.deleteMany({ where: { eruptionId: row.id } });
}

/**
 * Deletes finished cycles nobody needs any more (Phase 10A). A finished eruption window is still
 * read by (a) cities inside the radius that have not been caught up since before it ended
 * (production −50% segment) and (b) gatherers inside the radius that started before it ended
 * (paused gathering). So only `done` cycles that ended before the oldest such city / gatherer
 * (and before `at`) are removed; everything else is kept. Returns the number removed.
 */
export async function pruneEruptions(db: Db, at: Date): Promise<number> {
  const removed = await db.eruption.deleteMany({ where: { stage: 'done', endsAt: { lt: await eruptionCutoff(db, at) } } });
  return removed.count;
}

/** Finished cycles that ended before this instant are not read by any city or gatherer any more. */
async function eruptionCutoff(db: Db, at: Date): Promise<Date> {
  const r = ERUPTION.radius;
  const box = { x: { gte: ERUPTION.center.x - r, lte: ERUPTION.center.x + r }, y: { gte: ERUPTION.center.y - r, lte: ERUPTION.center.y + r } };
  const [cities, gatherers] = await Promise.all([
    db.city.findMany({ where: box, select: { x: true, y: true, resources: { select: { lastUpdatedAt: true } } } }),
    db.march.findMany({
      where: { status: 'gathering', gatherStartedAt: { not: null }, targetX: box.x, targetY: box.y },
      select: { targetX: true, targetY: true, gatherStartedAt: true },
    }),
  ]);
  let cutoff = at.getTime();
  for (const c of cities) {
    if (c.x !== null && c.y !== null && c.resources && withinEruptionRadius(c.x, c.y)) cutoff = Math.min(cutoff, c.resources.lastUpdatedAt.getTime());
  }
  for (const g of gatherers) {
    if (g.gatherStartedAt && withinEruptionRadius(g.targetX, g.targetY)) cutoff = Math.min(cutoff, g.gatherStartedAt.getTime());
  }
  return new Date(cutoff);
}

/**
 * Whether a full eruption leaves this march exactly as it was, wherever it stands during it: no
 * gathering inside the radius (its end time would move), nothing carried over from an earlier
 * eruption, and too few combat units to lose even one over all loss ticks (the fraction is reset
 * at the end), or a route / post outside the area.
 */
function untouchedByEruption(world: World, row: March): boolean {
  if (row.eruptionPending !== 0 || row.eruptionLosses !== '[]') return false;
  if (row.status === 'gathering' && withinEruptionRadius(row.targetX, row.targetY)) return false;
  const m = parseMarch(row);
  const standing = m.status === 'garrison' || m.status === 'gathering';
  const inArea = standing ? isInEruptionArea(world, m.targetX, m.targetY) : m.path.some((p) => withinEruptionRadius(p.x, p.y));
  if (!inArea) return true;
  let pending = 0;
  for (let tick = 0; tick < eruptionLossTickCount(); tick++) {
    const r = applyEruptionLoss(m.troops, pending);
    if (r.lost.length > 0) return false;
    pending = r.pending;
  }
  return true;
}

/**
 * Phase 11F: after a long downtime thousands of cycles are overdue (one per game hour, 14 events
 * each) and nearly all of them change nothing. Cycles that lie completely between now and the next
 * march event, with every march untouched by an eruption, are skipped in one step with the same
 * result as processing each event: the schedule chains exactly as in `endEruption`, the Material
 * would have come and gone, and the windows still read by a city or gatherer are stored as finished
 * cycles. Returns the number of cycles skipped (0 = process the event normally).
 */
export async function skipQuietCycles(db: Db, row: Eruption, now: Date, ctx: MarchContext, out: MarchOutbox): Promise<number> {
  if (row.stage !== 'scheduled' || row.materialEndsAt.getTime() > now.getTime()) return 0;
  // Overlapping cycles (triggered from the dev panel) keep the exact path.
  if ((await db.eruption.count({ where: { stage: { not: 'done' }, id: { not: row.id } } })) > 0) return 0;
  const marches = await db.march.findMany();
  let limit = now.getTime();
  for (const m of marches) {
    if (!untouchedByEruption(ctx.world, m)) return 0;
    limit = Math.min(limit, m.endsAt.getTime());
  }

  const finished: EruptionTimes[] = [];
  let cycle = timesOf(row);
  while (cycle.materialEndsAt <= limit) {
    const next = eruptionTimeline(nextEruptionStart(cycle.startsAt, ctx.timeScale), ctx.timeScale);
    if (next.warningAt < cycle.materialEndsAt) break; // cycles would overlap: never with the current config
    finished.push(cycle);
    cycle = next;
  }
  const last = finished.at(-1);
  if (!last) return 0;

  const at = new Date(last.materialEndsAt);
  const cutoff = (await eruptionCutoff(db, at)).getTime();
  const kept = finished.filter((c) => c.endsAt >= cutoff);
  await db.eruption.delete({ where: { id: row.id } });
  for (let i = 0; i < kept.length; i += 500) {
    await db.eruption.createMany({
      data: kept.slice(i, i + 500).map((c) => ({
        warningAt: new Date(c.warningAt),
        startsAt: new Date(c.startsAt),
        endsAt: new Date(c.endsAt),
        materialEndsAt: new Date(c.materialEndsAt),
        stage: 'done',
        lossTicks: eruptionLossTickCount(),
        nextDueAt: null,
      })),
    });
  }
  await createEruption(db, cycle);
  await pruneEruptions(db, at);
  out.eruption = { eruption: await readEruptionView(db, at), stage: 'idle' };
  return finished.length;
}

/** Applies the next due event of one cycle and records its progress. */
export async function processEruptionEvent(db: Db, row: Eruption, ctx: MarchContext, out: MarchOutbox): Promise<void> {
  const event = eventOf(row, ctx.timeScale);
  if (!event) {
    await db.eruption.update({ where: { id: row.id }, data: { nextDueAt: null } });
    return;
  }
  const at = new Date(event.at);
  let lossTicks = row.lossTicks;
  switch (event.kind) {
    case 'warning':
      break;
    case 'start':
      await pauseGatherers(db, at, ctx, out);
      break;
    case 'loss_tick':
      await applyLossTick(db, at, ctx, out);
      lossTicks = event.tick;
      break;
    case 'end':
      await endEruption(db, row, at, ctx, out);
      break;
    case 'expire':
      await expireMaterial(db, row, at, ctx, out);
      break;
  }
  const stage = processedAfter(event.kind);
  const next = nextEruptionEvent(timesOf(row), stage, lossTicks, ctx.timeScale);
  await db.eruption.update({ where: { id: row.id }, data: { stage, lossTicks, nextDueAt: next ? new Date(next.at) : null } });
  // A cycle just finished: drop older finished cycles no city or gatherer still needs.
  if (event.kind === 'expire') await pruneEruptions(db, at);
  if (event.kind !== 'loss_tick') {
    const eruption = await readEruptionView(db, at);
    out.eruption = { eruption, stage: event.kind === 'warning' ? 'warning' : event.kind === 'start' ? 'eruption' : event.kind === 'end' ? 'aftermath' : 'idle' };
  }
}
