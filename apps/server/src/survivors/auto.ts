import {
  AUTO_ASSIGN_PRIORITIES,
  autoAssignPlan,
  DEFAULT_AUTO_PRIORITY,
  SURVIVORS,
  type AutoAssignPriority,
  type BuildingInstance,
  type BuildingKey,
  type ResourceAmounts,
} from '@nusantarax/shared';
import type { Db } from '../city/engine';

/**
 * "Atur otomatis" settings per city and "Atur ulang otomatis" (Phase 11C-2). With the option on, the
 * assignment is re-planned with the chosen priority when survivors grow (natural arrivals inside
 * catchUpCity at their own instant, camp/gather/dev grants), when the HQ levels up, and when a
 * building with work slots finishes an upgrade. Manual changes stay possible and are overwritten at
 * the next trigger. Time bonuses stay locked in running queues (they were fixed when they started).
 */
export interface AutoSettings {
  priority: AutoAssignPriority;
  reserveIdle: number;
  reassign: boolean;
}

export function autoSettingsOf(city: { autoAssignPriority: string; autoAssignReserve: number; autoReassign: boolean }): AutoSettings {
  const known = (AUTO_ASSIGN_PRIORITIES as readonly string[]).includes(city.autoAssignPriority);
  return { priority: known ? (city.autoAssignPriority as AutoAssignPriority) : DEFAULT_AUTO_PRIORITY, reserveIdle: city.autoAssignReserve, reassign: city.autoReassign };
}

/** Upgrades that trigger a re-plan: the HQ (a new goal for 'scarcest') and buildings with work slots. */
export const triggersReassign = (key: BuildingKey) => key === 'hq' || SURVIVORS.slotBuildings.includes(key);

/** Re-plans the instances in memory (their `workers` change). Returns whether anything moved. */
export function replanWorkers(instances: BuildingInstance[], survivors: number, settings: AutoSettings, amounts: ResourceAmounts): boolean {
  const { plan } = autoAssignPlan(instances, survivors, settings.priority, settings.reserveIdle, amounts);
  let moved = false;
  for (const b of instances) {
    const target = plan.get(b.id) ?? 0;
    if (target !== b.workers) {
      b.workers = target;
      moved = true;
    }
  }
  return moved;
}

/** Stores the workers of every instance whose count differs from `stored` (id → workers in the database). */
export async function writeWorkers(db: Db, instances: readonly BuildingInstance[], stored: ReadonlyMap<string, number>): Promise<void> {
  for (const b of instances) {
    if ((stored.get(b.id) ?? 0) !== b.workers) await db.building.update({ where: { id: b.id }, data: { workers: b.workers } });
  }
}
