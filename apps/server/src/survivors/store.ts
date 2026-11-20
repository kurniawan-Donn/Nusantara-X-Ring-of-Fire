import { lodgeCapacity, type SurvivorSource } from '@nusantarax/shared';
import { instancesOf, isLegacyCity, type Db } from '../city/engine';
import { autoSettingsOf, replanWorkers, writeWorkers } from './auto';

/**
 * Survivor storage (Phase 11C). `grantSurvivors` is the single entry for every source (natural
 * arrivals in catchUpCity excepted, which write their own one-row-per-catch-up ledger entry):
 * camps, gathering, quests (11E), the v1.1 update, dev tools. Survivors above the Lodge capacity
 * are refused (not kept); the caller shows them in its report. Survivors are never lost.
 */
export interface SurvivorGrant {
  granted: number;
  rejected: number;
  total: number;
  /** The idempotency key was used before: nothing changed now. */
  replayed: boolean;
}

export async function lodgeLevelOf(db: Db, cityId: string): Promise<number> {
  const lodge = await db.building.findFirst({ where: { cityId, key: 'survivor_lodge' }, select: { level: true } });
  return lodge?.level ?? 0;
}

export async function grantSurvivors(
  db: Db,
  cityId: string,
  amount: number,
  source: SurvivorSource,
  at: Date,
  options: { idempotencyKey?: string; reference?: string } = {},
): Promise<SurvivorGrant> {
  if (options.idempotencyKey) {
    const previous = await db.survivorLedger.findUnique({ where: { cityId_idempotencyKey: { cityId, idempotencyKey: options.idempotencyKey } } });
    if (previous) return { granted: previous.delta, rejected: 0, total: previous.total, replayed: true };
  }
  const city = await db.city.findUniqueOrThrow({ where: { id: cityId }, select: { survivors: true } });
  const room = Math.max(0, lodgeCapacity(await lodgeLevelOf(db, cityId)) - city.survivors);
  const granted = Math.max(0, Math.min(Math.floor(amount), room));
  const rejected = Math.max(0, Math.floor(amount) - granted);
  const total = city.survivors + granted;
  if (granted > 0) await db.city.update({ where: { id: cityId }, data: { survivors: total } });
  if (granted > 0 || options.idempotencyKey) {
    await db.survivorLedger.create({
      data: { cityId, delta: granted, total, source, reference: options.reference ?? null, idempotencyKey: options.idempotencyKey ?? null, createdAt: at },
    });
  }
  if (granted > 0) await reassignIfAuto(db, cityId, at);
  return { granted, rejected, total, replayed: false };
}

/**
 * "Atur ulang otomatis" after survivors arrive outside catchUpCity (camp, gathering, dev, quests).
 * Every caller caught the city up to `at` first, so the new workers count from this instant; if the
 * production is not settled to `at`, nothing moves now (the next trigger re-plans).
 */
export async function reassignIfAuto(db: Db, cityId: string, at: Date): Promise<boolean> {
  return replanCity(db, cityId, at);
}

/**
 * A brand-new city with "Atur ulang otomatis" on (Phase 11C-2): plan once at creation, so the starting
 * survivors work at once (no production has run yet, so the time check does not apply).
 */
export async function planNewCity(db: Db, cityId: string): Promise<boolean> {
  return replanCity(db, cityId, null);
}

async function replanCity(db: Db, cityId: string, at: Date | null): Promise<boolean> {
  const city = await db.city.findUniqueOrThrow({ where: { id: cityId }, include: { buildings: true, resources: true } });
  if (!city.autoReassign || isLegacyCity(city) || !city.resources) return false;
  if (at !== null && city.resources.lastUpdatedAt.getTime() !== at.getTime()) return false;
  const instances = instancesOf(city.buildings);
  const stored = new Map(instances.map((b) => [b.id, b.workers]));
  const r = city.resources;
  if (!replanWorkers(instances, city.survivors, autoSettingsOf(city), { food: r.food, obsidian: r.obsidian, sulfur: r.sulfur, geothermal: r.geothermal })) return false;
  await writeWorkers(db, instances, stored);
  return true;
}

/** Dev tool: change survivors by `delta` (never below the workers or 0, never above capacity). */
export async function changeSurvivorsDev(db: Db, cityId: string, delta: number, at: Date): Promise<number> {
  if (delta > 0) return (await grantSurvivors(db, cityId, delta, 'dev', at)).total;
  const city = await db.city.findUniqueOrThrow({ where: { id: cityId }, select: { survivors: true } });
  const workers = (await db.building.aggregate({ where: { cityId }, _sum: { workers: true } }))._sum.workers ?? 0;
  const total = Math.max(workers, city.survivors + delta);
  if (total !== city.survivors) {
    await db.city.update({ where: { id: cityId }, data: { survivors: total } });
    await db.survivorLedger.create({ data: { cityId, delta: total - city.survivors, total, source: 'dev', createdAt: at } });
  }
  return total;
}
