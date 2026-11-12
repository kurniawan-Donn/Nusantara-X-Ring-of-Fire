import { allocateWounded, hospitalCapacity, mergeStacks, type UnitStack } from '@nusantarax/shared';
import { addTroops, toStack, type Db } from './engine';

export interface AddWoundedResult {
  /** Units that got a hospital bed. */
  admitted: UnitStack[];
  /** Units that found no free bed and died. */
  died: UnitStack[];
}

/**
 * Puts wounded units into a city's Field Hospital, up to its free capacity; the rest die.
 * Beds already taken by waiting wounded AND by units being healed count as used.
 *
 * The caller has already removed these units from wherever they fought (Phase 6 battles),
 * and must run this inside a transaction after `catchUpCity` (so finished healing frees beds first).
 */
export async function addWounded(db: Db, cityId: string, units: readonly UnitStack[]): Promise<AddWoundedResult> {
  const [hospital, troops, healing] = await Promise.all([
    db.building.findFirst({ where: { cityId, key: 'field_hospital' }, select: { level: true }, orderBy: { level: 'desc' } }),
    db.troops.findMany({ where: { cityId }, select: { wounded: true } }),
    db.healingQueue.findUnique({ where: { cityId }, include: { items: true } }),
  ]);

  const used =
    troops.reduce((sum, row) => sum + row.wounded, 0) +
    (healing?.items ?? []).map(toStack).reduce((sum, stack) => sum + (stack?.count ?? 0), 0);
  const freeBeds = Math.max(0, hospitalCapacity(hospital?.level ?? 0) - used);

  const result = allocateWounded(mergeStacks(units), freeBeds);
  for (const stack of result.admitted) await addTroops(db, cityId, stack, 'wounded');
  return result;
}
