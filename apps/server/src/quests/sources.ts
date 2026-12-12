import { RESOURCE_KEYS, ZONE_KEYS, type ProgressRow, type ProgressState, type ResourceKey, type ZoneKey } from '@nusantarax/shared';
import { isBuildingKey, type Db } from '../city/engine';

const isZoneKey = (v: string): v is ZoneKey => (ZONE_KEYS as readonly string[]).includes(v);
const isResourceKey = (v: string): v is ResourceKey => (RESOURCE_KEYS as readonly string[]).includes(v);

/**
 * Stored sources of quest progress (Phase 11E): the city as it is, and the rows count goals add up.
 * Nothing here is an event: re-reading gives the same answer after a restart or a lost event.
 */

/** City state for state goals (buildings with workers, zone, alliance membership). Null without a city. */
export async function progressState(db: Db, playerId: string): Promise<{ cityId: string; state: ProgressState } | null> {
  const city = await db.city.findUnique({
    where: { playerId },
    select: { id: true, zone: true, buildings: { select: { key: true, plotId: true, level: true, workers: true } } },
  });
  if (!city) return null;
  const member = await db.allianceMember.findUnique({ where: { playerId }, select: { id: true } });
  return {
    cityId: city.id,
    state: {
      buildings: city.buildings.flatMap((b: { key: string; plotId: string; level: number; workers: number }) => (isBuildingKey(b.key) ? [{ key: b.key, plotId: b.plotId, level: b.level, workers: b.workers }] : [])),
      zone: isZoneKey(city.zone) ? city.zone : 'lombok_west',
      inAlliance: member !== null,
    },
  };
}

/** A source row with what it adds, for the Dev Panel ("where does this progress come from"). */
export interface SourceRow {
  row: ProgressRow;
  source: string;
  detail: string;
}

const parse = (json: string): Record<string, unknown> => {
  try {
    const value: unknown = JSON.parse(json);
    return value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
  } catch {
    return {};
  }
};
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

/**
 * Every row since `since` (inclusive) for count goals: camp victories and gathering (reports),
 * survivors from camps/gathering (ledger), Market trades, completed builds/training/healing
 * (ActivityLog), speedups used (item operations).
 */
export async function progressSourceRows(db: Db, playerId: string, cityId: string, since: Date): Promise<SourceRow[]> {
  const out: SourceRow[] = [];
  const reports = await db.report.findMany({ where: { playerId, kind: { in: ['battle', 'gather'] }, createdAt: { gte: since } }, select: { id: true, kind: true, data: true, createdAt: true } });
  for (const r of reports) {
    const d = parse(r.data);
    const at = r.createdAt.getTime();
    if (r.kind === 'battle' && d.role === 'attacker' && d.targetKind === 'camp' && d.winner === 'attacker') {
      out.push({ row: { kind: 'camp_win', at, level: num(d.campLevel) }, source: `report:${r.id}`, detail: `camp lv${num(d.campLevel)}` });
    } else if (r.kind === 'gather' && num(d.amount) > 0 && typeof d.resource === 'string' && isResourceKey(d.resource)) {
      out.push({ row: { kind: 'gathered', at, resource: d.resource, amount: num(d.amount), material: d.material === true }, source: `report:${r.id}`, detail: `${num(d.amount)} ${d.resource}${d.material === true ? ' (material)' : ''}` });
    }
  }
  const survivors = await db.survivorLedger.findMany({ where: { cityId, source: { in: ['camp', 'gather'] }, delta: { gt: 0 }, createdAt: { gte: since } } });
  for (const s of survivors) out.push({ row: { kind: 'survivors', at: s.createdAt.getTime(), count: s.delta }, source: `survivor_ledger:${s.id}`, detail: `+${s.delta} (${s.source})` });
  const trades = await db.marketTrade.findMany({ where: { cityId, createdAt: { gte: since } } });
  for (const t of trades) out.push({ row: { kind: 'market_trade', at: t.createdAt.getTime(), value: t.value }, source: `market_trade:${t.id}`, detail: `${t.amount} ${t.fromResource} → ${t.received} ${t.toResource}` });
  const activities = await db.activityLog.findMany({ where: { playerId, at: { gte: since } } });
  for (const a of activities) {
    const at = a.at.getTime();
    if (a.kind === 'building_completed' && isBuildingKey(a.key)) out.push({ row: { kind: 'upgrade', at, key: a.key }, source: `activity:${a.id}`, detail: `${a.key} → lv${a.level ?? 0}` });
    else if (a.kind === 'training_completed') out.push({ row: { kind: 'trained', at, count: a.count }, source: `activity:${a.id}`, detail: `${a.count} ${a.key}` });
    else if (a.kind === 'healing_completed') out.push({ row: { kind: 'healed', at, count: a.count }, source: `activity:${a.id}`, detail: `${a.count} ${a.key}` });
  }
  const speedups = await db.itemOperation.findMany({ where: { playerId, source: 'speedup', createdAt: { gte: since } }, select: { id: true, result: true, createdAt: true } });
  for (const op of speedups) {
    const preview = parse(op.result).preview;
    const minutes = num(preview && typeof preview === 'object' ? (preview as Record<string, unknown>).totalGameMs : 0) / 60_000;
    if (minutes > 0) out.push({ row: { kind: 'speedup', at: op.createdAt.getTime(), minutes }, source: `item_operation:${op.id}`, detail: `${Math.round(minutes)} min` });
  }
  return out;
}

export async function progressRows(db: Db, playerId: string, cityId: string, since: Date): Promise<ProgressRow[]> {
  return (await progressSourceRows(db, playerId, cityId, since)).map((s) => s.row);
}
