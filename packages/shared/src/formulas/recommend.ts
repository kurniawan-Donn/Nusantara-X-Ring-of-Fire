import type { BuildingKey } from '../config/buildings';
import { BUILDINGS, BUILDING_KEYS, isProductionBuilding } from '../config/buildings';
import { CITY_PLOTS } from '../config/cityLayout';
import { RECOMMEND, type RecommendReason } from '../config/recommend';
import type { ResourceAmounts, ResourceKey } from '../config/resources';
import { RESOURCE_KEYS } from '../config/resources';
import { levelOf } from './buildings';
import { nextHqGoal, scarcestResource } from './scarcity';
import { slotsFor } from './survivors';
import { checkBuild, checkUpgrade, type UpgradeCheck } from './upgrade';

/**
 * Upgrade recommendations (Phase 11C-UI, plan 1.1), pure and deterministic. Shown in the empty build
 * slots of the HUD (computed by the client from its city state; not an action) and used by the
 * builder bot. Candidates are every build/upgrade that is possible now or waits only for
 * resources; everything else (locked, above the HQ, maximum, already queued) is left out.
 */

export interface RecommendInstance {
  id: string;
  plotId: string;
  key: BuildingKey;
  level: number;
  workers: number;
}

export interface RecommendInput {
  buildings: readonly RecommendInstance[];
  /** Instances in a build queue (never recommended). */
  busyBuildingIds: readonly string[];
  amounts: ResourceAmounts;
  /** Production per game hour now. */
  perHour: ResourceAmounts;
  survivors: { total: number; idle: number; naturalCap: number; capacity: number; reserveIdle: number };
  /**
   * What the resources are for: the next HQ level (default) or a training batch (the client passes
   * the cost of the running batch while the Barracks trains).
   */
  goal?: { kind: 'hq' } | { kind: 'training'; cost: ResourceAmounts };
  /** Suggestions returned at most (default RECOMMEND.maxSuggestions). */
  limit?: number;
}

export interface Recommendation {
  action: 'build' | 'upgrade';
  plotId: string;
  /** Upgrade only. */
  buildingId?: string;
  key: BuildingKey;
  toLevel: number;
  reason: RecommendReason;
  /** Interpolation values for `recommend.reason.<reason>` (numbers and keys only). */
  params: Record<string, string | number>;
  affordable: boolean;
  cost: ResourceAmounts;
  /** Shortfall when not affordable. */
  missing?: ResourceAmounts;
  score: number;
}

interface Candidate {
  action: 'build' | 'upgrade';
  plotId: string;
  buildingId?: string;
  key: BuildingKey;
  level: number;
  toLevel: number;
  check: UpgradeCheck;
  order: number;
}

const PLOT_ORDER = new Map(CITY_PLOTS.map((p, i) => [p.id, i]));
const resourceOf = (key: BuildingKey): ResourceKey | null => BUILDINGS[key].production?.resource ?? null;

/** Game hours of production the shortfall needs (the slowest resource); Infinity without production. */
function shortfallHours(missing: ResourceAmounts | undefined, perHour: ResourceAmounts): number {
  if (!missing) return 0;
  let worst = 0;
  for (const r of RESOURCE_KEYS) {
    if (missing[r] <= 0) continue;
    worst = Math.max(worst, perHour[r] > 0 ? missing[r] / perHour[r] : Infinity);
  }
  return worst;
}

export function recommendUpgrades(input: RecommendInput): Recommendation[] {
  const checkInput = { buildings: input.buildings, freeSlots: 1, busyBuildingIds: input.busyBuildingIds, amounts: input.amounts };
  const hq = levelOf(input.buildings, 'hq');

  // Every candidate that is possible now or waits only for resources.
  const candidates: Candidate[] = [];
  const usable = (c: UpgradeCheck) => c.ok || c.reason === 'insufficient_resources';
  for (const plot of CITY_PLOTS) {
    if (plot.buildingType === null || !(BUILDING_KEYS as readonly string[]).includes(plot.buildingType)) continue;
    const key = plot.buildingType as BuildingKey;
    const building = input.buildings.find((b) => b.plotId === plot.id);
    const order = PLOT_ORDER.get(plot.id) ?? 999;
    if (!building) {
      const check = checkBuild(checkInput, plot.id);
      if (usable(check)) candidates.push({ action: 'build', plotId: plot.id, key, level: 0, toLevel: 1, check, order });
    } else if (building.level > 0) {
      const check = checkUpgrade(checkInput, building.id);
      if (usable(check)) candidates.push({ action: 'upgrade', plotId: plot.id, buildingId: building.id, key, level: building.level, toLevel: building.level + 1, check, order });
    }
  }

  // Best reason per candidate.
  const best = new Map<Candidate, { reason: RecommendReason; score: number; params: Record<string, string | number> }>();
  const offer = (c: Candidate | undefined, reason: RecommendReason, score: number, params: Record<string, string | number> = {}) => {
    if (!c) return;
    const old = best.get(c);
    if (!old || score > old.score) best.set(c, { reason, score, params });
  };
  const S = RECOMMEND.scores;
  const lowest = (list: Candidate[]) => [...list].sort((a, b) => a.level - b.level || a.order - b.order)[0];

  // The HQ, or the Warehouse it needs.
  const hqBuilding = input.buildings.find((b) => b.key === 'hq');
  const hqCheck = hqBuilding ? checkUpgrade(checkInput, hqBuilding.id) : null;
  if (hqCheck && !hqCheck.ok && hqCheck.reason === 'warehouse_too_small') {
    offer(candidates.find((c) => c.key === 'warehouse'), 'warehouse_for_hq', S.warehouse_for_hq, { hqLevel: hq + 1 });
  }
  offer(candidates.find((c) => c.key === 'hq'), 'hq_next', S.hq_next, { level: hq + 1 });

  // New production plots.
  for (const c of candidates) if (c.action === 'build' && isProductionBuilding(c.key)) offer(c, 'new_plot', S.new_plot);

  // The scarcest resource of the goal: its lowest instance.
  const goal = input.goal ?? { kind: 'hq' as const };
  const goalCost = goal.kind === 'training' ? goal.cost : (nextHqGoal(input.buildings)?.cost ?? null);
  const scarce = goalCost ? scarcestResource(goalCost, input.amounts, input.perHour) : null;
  if (scarce) {
    const bonus = RECOMMEND.scarceBonusMax * Math.min(1, scarce.waitHours / RECOMMEND.scarceFullWaitHours);
    const pick = lowest(candidates.filter((c) => c.action === 'upgrade' && resourceOf(c.key) === scarce.resource));
    if (goal.kind === 'training') offer(pick, 'scarce_for_training', S.scarce_resource + bonus, { resource: scarce.resource });
    else offer(pick, 'scarce_resource', S.scarce_resource + bonus, { resource: scarce.resource, hqLevel: hq + 1 });
  }

  // A new work slot while survivors are idle beyond the builders kept on purpose.
  const idle = input.survivors.idle - input.survivors.reserveIdle;
  if (idle > 0) {
    for (const c of candidates) {
      if (c.action === 'upgrade' && slotsFor(c.key, c.toLevel) > slotsFor(c.key, c.level)) offer(c, 'worker_slots', S.worker_slots, { idle });
    }
  }

  // The Lodge once natural arrivals stopped.
  if (input.survivors.total >= input.survivors.naturalCap) {
    offer(candidates.find((c) => c.key === 'survivor_lodge'), 'lodge_room', S.lodge_room);
  }

  // Production instances left behind.
  for (const c of candidates) {
    if (c.action === 'upgrade' && isProductionBuilding(c.key) && c.level <= hq - RECOMMEND.keepUpBehind) offer(c, 'keep_up', S.keep_up, { hqLevel: hq });
  }

  const out: Recommendation[] = [];
  for (const [c, r] of best) {
    const affordable = c.check.ok;
    const missing = c.check.ok ? undefined : c.check.missing;
    const cost = c.check.ok ? c.check.cost : (c.check.cost as ResourceAmounts);
    let score = r.score;
    if (affordable) score += RECOMMEND.affordableBonus;
    else if (shortfallHours(missing, input.perHour) > RECOMMEND.slowShortfallHours) score -= RECOMMEND.slowShortfallPenalty;
    out.push({
      action: c.action,
      plotId: c.plotId,
      ...(c.buildingId ? { buildingId: c.buildingId } : {}),
      key: c.key,
      toLevel: c.toLevel,
      reason: r.reason,
      params: r.params,
      affordable,
      cost,
      ...(missing ? { missing } : {}),
      score,
    });
  }
  const order = (r: Recommendation) => PLOT_ORDER.get(r.plotId) ?? 999;
  return out.sort((a, b) => b.score - a.score || a.toLevel - b.toLevel || order(a) - order(b)).slice(0, input.limit ?? RECOMMEND.maxSuggestions);
}
