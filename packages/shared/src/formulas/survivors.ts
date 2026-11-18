import type { BuildingKey } from '../config/buildings';
import { BUILDINGS, isProductionBuilding } from '../config/buildings';
import type { ResourceAmounts, ResourceKey } from '../config/resources';
import { RESOURCE_KEYS } from '../config/resources';
import { SURVIVORS, type ResolvedAutoPriority } from '../config/survivors';
import type { Rng } from '../map/random';
import { productionPerHour } from './buildings';
import { scaleDuration } from './time';

/** Survivors (Phase 11C), pure: capacity, slots, arrivals, rescues, finds, bonuses, auto assign. */

const clampLevel = (level: number) => Math.min(SURVIVORS.lodgeCapacity.length, Math.max(0, Math.floor(level)));

/** Lodge capacity (0 without a Lodge). */
export function lodgeCapacity(lodgeLevel: number): number {
  const l = clampLevel(lodgeLevel);
  return l === 0 ? 0 : (SURVIVORS.lodgeCapacity[l - 1] ?? 0);
}

/** Natural arrivals stop here: floor(capacity × naturalShare). */
export function naturalCap(lodgeLevel: number): number {
  return Math.floor(lodgeCapacity(lodgeLevel) * SURVIVORS.naturalShare);
}

export function hasWorkSlots(key: BuildingKey): boolean {
  return SURVIVORS.slotBuildings.includes(key);
}

/** Work slots of one instance (0 for buildings without slots or level 0). */
export function slotsFor(key: BuildingKey, level: number): number {
  if (!hasWorkSlots(key) || level <= 0) return 0;
  return SURVIVORS.slotsByLevel[Math.min(SURVIVORS.slotsByLevel.length, level) - 1] ?? 0;
}

/** Workers that count (never above the slots, e.g. after a dev tool lowered a level). */
export const effectiveWorkers = (key: BuildingKey, level: number, workers: number) => Math.max(0, Math.min(workers, slotsFor(key, level)));

/** Real ms between natural arrivals at this world speed. */
export const naturalIntervalRealMs = (timeScale: number) => scaleDuration(SURVIVORS.naturalIntervalSeconds * 1000, timeScale);

export interface NaturalArrivals {
  /** Real timestamps of the arrivals in (from, until]. */
  arrivals: number[];
  /** Next arrival (real ms), or null when the natural limit is reached. */
  nextAtMs: number | null;
}

/**
 * Natural arrivals up to `untilMs` (lazy, timestamp based). One every naturalIntervalRealMs from
 * `nextAtMs` while total < cap; none above the cap, however long the gap (server downtime).
 */
export function naturalArrivals(total: number, nextAtMs: number | null, untilMs: number, cap: number, timeScale: number): NaturalArrivals {
  if (nextAtMs === null || total >= cap) return { arrivals: [], nextAtMs: total >= cap ? null : nextAtMs };
  const interval = naturalIntervalRealMs(timeScale);
  const arrivals: number[] = [];
  let at = nextAtMs;
  let count = total;
  while (at <= untilMs && count < cap) {
    arrivals.push(at);
    count++;
    at += interval;
  }
  return { arrivals, nextAtMs: count >= cap ? null : at };
}

/** Expected survivors per camp victory at a camp level. */
export function expectedRescue(campLevel: number): number {
  const i = Math.min(SURVIVORS.rescuePerWin.length, Math.max(1, campLevel)) - 1;
  return SURVIVORS.rescuePerWin[i] ?? 0;
}

/** floor(E) + one more with chance E − floor(E) (decision K3). */
export function rollWithExpectation(expected: number, rng: Rng): number {
  const whole = Math.floor(expected);
  return whole + (rng() < expected - whole ? 1 : 0);
}

export const rescueRoll = (campLevel: number, rng: Rng) => rollWithExpectation(expectedRescue(campLevel), rng);

/** Chance that a gathering march home finds a survivor, from the load it delivered. */
export function foundChance(deliveredLoad: number): number {
  if (deliveredLoad <= 0) return 0;
  return Math.min(SURVIVORS.found.maxChance, deliveredLoad / SURVIVORS.found.loadForFull);
}

/** 1 with foundChance; no draw at all when nothing was delivered (keeps the rng sequence). */
export function foundRoll(deliveredLoad: number, rng: Rng): number {
  const chance = foundChance(deliveredLoad);
  return chance > 0 && rng() < chance ? 1 : 0;
}

/** Production multiplier of one instance with `workers` (1 + w × bonus). */
export function workerProductionMultiplier(workers: number): number {
  return 1 + Math.max(0, workers) * SURVIVORS.productionBonusPerWorker;
}

/** Training / healing time multiplier from Barracks / Hospital workers (locked when a batch starts). */
export const trainingTimeMultiplier = (workers: number) => Math.max(0, 1 - Math.max(0, workers) * SURVIVORS.trainingTimeReductionPerWorker);
export const healingTimeMultiplier = (workers: number) => Math.max(0, 1 - Math.max(0, workers) * SURVIVORS.healingTimeReductionPerWorker);

/** Build speed bonus share of idle survivors (0–idleBuildSpeedMax). */
export function idleBuildBonus(idle: number): number {
  return Math.min(SURVIVORS.idleBuildSpeedMax, Math.max(0, idle) * SURVIVORS.idleBuildSpeedPerSurvivor);
}

/** Build duration multiplier from idle builders: duration ÷ (1 + bonus) (locked when a build starts). */
export const idleBuildDurationMultiplier = (idle: number) => 1 / (1 + idleBuildBonus(idle));

// ---- Assignment ----

export interface WorkInstance {
  id: string;
  plotId: string;
  key: BuildingKey;
  level: number;
  workers: number;
}

export const SURVIVOR_BLOCK_REASONS = ['no_slots', 'over_slots', 'not_enough_survivors', 'not_found'] as const;
export type SurvivorBlockReason = (typeof SURVIVOR_BLOCK_REASONS)[number];

export const totalWorkers = (instances: readonly WorkInstance[]) => instances.reduce((s, b) => s + effectiveWorkers(b.key, b.level, b.workers), 0);

/** Whether `buildingId` may get `workers` (≤ its slots, total workers ≤ survivors). */
export function checkAssign(instances: readonly WorkInstance[], survivors: number, buildingId: string, workers: number): { ok: true } | { ok: false; reason: SurvivorBlockReason } {
  const target = instances.find((b) => b.id === buildingId);
  if (!target) return { ok: false, reason: 'not_found' };
  const slots = slotsFor(target.key, target.level);
  if (slots === 0) return { ok: false, reason: 'no_slots' };
  if (workers > slots) return { ok: false, reason: 'over_slots' };
  const others = totalWorkers(instances.filter((b) => b.id !== buildingId));
  if (others + workers > survivors) return { ok: false, reason: 'not_enough_survivors' };
  return { ok: true };
}

/**
 * "Atur otomatis" (decision K4), deterministic, rebuilt from zero:
 *   available = total − reserveIdle; every free slot is a candidate valued
 *   production: perHour(instance) × bonusPerWorker × weight(resource),
 *   and filled greedily (ties: higher level, then plot order — `instances` order).
 * Weights:
 *   balanced  1 ÷ city production of the resource; Barracks and Hospital get 1 worker each last;
 *   military  Food and Obsidian first (1 ÷ production), then Barracks and Hospital, then the rest;
 *   a single resource: that resource first, then as balanced.
 */
export function planAutoAssign(
  instances: readonly WorkInstance[],
  survivors: number,
  priority: ResolvedAutoPriority,
  reserveIdle: number,
  cityProduction: ResourceAmounts,
): Map<string, number> {
  const plan = new Map(instances.map((b) => [b.id, 0]));
  let left = Math.max(0, survivors - Math.max(0, reserveIdle));
  const order = new Map(instances.map((b, i) => [b.id, i]));
  const perResource = (r: ResourceKey) => 1 / Math.max(1, cityProduction[r]);
  const firstResources: readonly ResourceKey[] =
    priority === 'military' ? ['food', 'obsidian'] : priority === 'balanced' ? RESOURCE_KEYS : [priority];

  const production = instances.filter((b) => isProductionBuilding(b.key) && slotsFor(b.key, b.level) > 0);
  const military = instances.filter((b) => (b.key === 'barracks' || b.key === 'field_hospital') && slotsFor(b.key, b.level) > 0);
  const value = (b: WorkInstance) => {
    const out = productionPerHour(b.key, b.level, null);
    return out ? out.perHour * perResource(out.resource) : 0;
  };
  const byValue = (list: WorkInstance[]) =>
    [...list].sort((a, b) => value(b) - value(a) || b.level - a.level || (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
  const fill = (list: WorkInstance[], perInstanceCap = Infinity) => {
    // Linear bonus per worker: a slot is worth the same until the instance is full, so filling by
    // value (instance by instance) is optimal.
    for (const b of byValue(list)) {
      const room = Math.min(slotsFor(b.key, b.level), perInstanceCap) - (plan.get(b.id) ?? 0);
      const give = Math.max(0, Math.min(room, left));
      plan.set(b.id, (plan.get(b.id) ?? 0) + give);
      left -= give;
      if (left === 0) return;
    }
  };
  const resourceOf = (b: WorkInstance) => BUILDINGS[b.key].production?.resource;
  // Balanced: round-robin by value across instances, one worker per pass (spreads the bonus).
  const fillSpread = (list: WorkInstance[]) => {
    for (let pass = 1; pass <= 3 && left > 0; pass++) fill(list, pass);
  };

  if (priority === 'balanced') {
    fillSpread(production);
    fill(military, 1);
    fill(military);
  } else if (priority === 'military') {
    fillSpread(production.filter((b) => firstResources.includes(resourceOf(b) as ResourceKey)));
    fill(military);
    fillSpread(production);
  } else {
    fill(production.filter((b) => resourceOf(b) === priority));
    fillSpread(production);
    fill(military, 1);
    fill(military);
  }
  return plan;
}

/**
 * Workers the plan would place or move: the larger of the workers it takes away and the workers it
 * adds (idle survivors put to work count too).
 */
export function assignmentMoves(instances: readonly WorkInstance[], plan: ReadonlyMap<string, number>): number {
  let removed = 0;
  let added = 0;
  for (const b of instances) {
    const diff = (plan.get(b.id) ?? 0) - effectiveWorkers(b.key, b.level, b.workers);
    if (diff > 0) added += diff;
    else removed -= diff;
  }
  return Math.max(removed, added);
}

const resourceOfInstance = (b: WorkInstance): ResourceKey | null => (isProductionBuilding(b.key) ? (BUILDINGS[b.key].production?.resource ?? null) : null);

/**
 * Lodge panel hint (Phase 11C-2): how far the current assignment is from the plan of the chosen
 * priority, and, for a resource priority, the workers on that resource now and in the plan and the
 * workers elsewhere. `show` once the plan moves at least `minMoves` workers.
 */
export function priorityHint(
  instances: readonly WorkInstance[],
  plan: ReadonlyMap<string, number>,
  resource: ResourceKey | null,
  minMoves: number,
): { show: boolean; moves: number; onResource: number; plannedOnResource: number; elsewhere: number } {
  const moves = assignmentMoves(instances, plan);
  let onResource = 0;
  let plannedOnResource = 0;
  let elsewhere = 0;
  for (const b of instances) {
    const w = effectiveWorkers(b.key, b.level, b.workers);
    if (resource !== null && resourceOfInstance(b) === resource) {
      onResource += w;
      plannedOnResource += plan.get(b.id) ?? 0;
    } else elsewhere += w;
  }
  return { show: moves >= minMoves, moves, onResource, plannedOnResource, elsewhere };
}
