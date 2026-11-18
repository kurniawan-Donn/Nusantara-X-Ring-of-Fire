import {
  autoAssignPlan,
  BUILDINGS,
  cityEconomy,
  effectiveWorkers,
  healingTimeMultiplier,
  priorityHint,
  productionPerHour,
  RESOURCE_KEYS,
  scarcestForNextHq,
  slotsFor,
  SURVIVOR_HINT_MIN_MOVES,
  SURVIVORS,
  totalWorkers,
  trainingTimeMultiplier,
  type BuildingInstance,
  type CityState,
  type FactionBonuses,
  type ResolvedAutoPriority,
  type ResourceAmounts,
  type ResourceKey,
} from '@nusantarax/shared';

/** Survivors in the UI (Phase 11C-2), pure: worker effects, free slots, HUD alert, Lodge panel hint. */

export type WorkerEffect =
  | { kind: 'production'; resource: ResourceKey; perHour: number; share: number }
  | { kind: 'training'; share: number }
  | { kind: 'healing'; share: number }
  | null;

/** What the workers of one instance add now (production per hour, or time saved as a share). */
export function workerEffect(building: Pick<BuildingInstance, 'key' | 'level' | 'workers'>, bonuses: FactionBonuses | null): WorkerEffect {
  const w = effectiveWorkers(building.key, building.level, building.workers);
  if (building.key === 'barracks') return { kind: 'training', share: 1 - trainingTimeMultiplier(w) };
  if (building.key === 'field_hospital') return { kind: 'healing', share: 1 - healingTimeMultiplier(w) };
  const out = productionPerHour(building.key, building.level, bonuses);
  if (!out) return null;
  const share = w * SURVIVORS.productionBonusPerWorker;
  return { kind: 'production', resource: out.resource, perHour: out.perHour * share, share };
}

/** Work slots not filled yet, over every instance. */
export function freeSlots(buildings: readonly BuildingInstance[]): number {
  return buildings.reduce((n, b) => n + slotsFor(b.key, b.level), 0) - totalWorkers(buildings);
}

/** HUD dot: survivors idle beyond the builders kept on purpose while work slots are empty. */
export function survivorAlert(city: Pick<CityState, 'buildings' | 'survivors'>): boolean {
  return city.survivors.idle > city.survivors.auto.reserveIdle && freeSlots(city.buildings) > 0;
}

/** Instances with work slots (Lodge panel list), in plot order. */
export function slotInstances(buildings: readonly BuildingInstance[]): BuildingInstance[] {
  return buildings.filter((b) => slotsFor(b.key, b.level) > 0);
}

/** Production per hour without workers (the weights of "Atur otomatis"). */
const baseProduction = (buildings: readonly BuildingInstance[], bonuses: FactionBonuses | null) =>
  cityEconomy(
    buildings.map((b) => ({ key: b.key, level: b.level, workers: 0 })),
    bonuses,
  ).productionPerHour;

/** The bottleneck of the next HQ upgrade now (explains the default priority); null when nothing is missing. */
export function scarcestNow(city: Pick<CityState, 'buildings'>, amounts: ResourceAmounts, bonuses: FactionBonuses | null) {
  return scarcestForNextHq(city.buildings, amounts, baseProduction(city.buildings, bonuses));
}

export interface LodgeHint {
  show: boolean;
  priority: ResolvedAutoPriority;
  /** For a resource priority: workers on it now and in the plan; workers elsewhere. */
  resource: ResourceKey | null;
  onResource: number;
  plannedOnResource: number;
  elsewhere: number;
  moves: number;
}

/** "Your assignment is far from the chosen priority" (Lodge panel), from the same plan the server uses. */
export function lodgeHint(city: Pick<CityState, 'buildings' | 'survivors'>, amounts: ResourceAmounts): LodgeHint {
  const { priority, reserveIdle } = city.survivors.auto;
  const plan = autoAssignPlan(city.buildings, city.survivors.total, priority, reserveIdle, amounts);
  const resource = (RESOURCE_KEYS as readonly string[]).includes(plan.priority) ? (plan.priority as ResourceKey) : null;
  return { priority: plan.priority, resource, ...priorityHint(city.buildings, plan.plan, resource, SURVIVOR_HINT_MIN_MOVES) };
}

/** Resource of a production building key (labels). */
export const resourceOfKey = (key: BuildingInstance['key']): ResourceKey | null => BUILDINGS[key].production?.resource ?? null;
