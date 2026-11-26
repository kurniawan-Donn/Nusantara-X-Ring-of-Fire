import type { BuildingKey } from '../config/buildings';
import { BUILDINGS, BUILDING_KEYS, isProductionBuilding } from '../config/buildings';
import { CITY_PLOTS } from '../config/cityLayout';
import { RECOMMEND, type RecommendReason } from '../config/recommend';
import type { ResourceAmounts, ResourceKey } from '../config/resources';
import { RESOURCE_KEYS } from '../config/resources';
import { levelOf } from './buildings';
import { marketDailyQuota } from './market';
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
  /** Phase 11D: today's Market use (output value), for the "raise the Market" card. */
  market?: { usedValue: number };
  /** What-if scores (balance tool only); the game always uses RECOMMEND.scores. */
  scores?: Partial<Record<keyof typeof RECOMMEND.scores, number>>;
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
  const S = { ...RECOMMEND.scores, ...input.scores };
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
    offer(candidates.find((c) => c.key === 'survivor_lodge' && c.level < hq - RECOMMEND.lodgeBelowHq), 'lodge_room', S.lodge_room);
  }

  // Phase 11D: the Ember Market — build it once its plot opens; keep it at most marketBelowHq levels
  // below the HQ (the quota of a low Market is smaller than one trade); raise it when today's quota is used up.
  for (const c of candidates) {
    if (c.key !== 'ember_market') continue;
    if (c.action === 'build') offer(c, 'market_open', S.market_open);
    else if (c.level < hq - RECOMMEND.marketBelowHq) offer(c, 'market_behind', S.market_behind, { level: c.toLevel });
    else if (input.market && input.market.usedValue >= marketDailyQuota(c.level) * RECOMMEND.marketQuotaUsedShare) offer(c, 'market_quota', S.market_quota, { level: c.toLevel });
  }

  // Production instances left behind: the lowest level first, then the resource the HQ waits on
  // longest (a tie-break below one point, so the reason order never changes).
  const hqGoal = nextHqGoal(input.buildings)?.cost ?? null;
  const waitFor = (r: ResourceKey | null) => {
    if (!hqGoal || !r) return 0;
    const short = Math.max(0, hqGoal[r] - input.amounts[r]);
    if (short <= 0) return 0;
    if (input.perHour[r] <= 0) return 1;
    const hours = short / input.perHour[r];
    return hours / (hours + 50); // monotone in the wait, below 1, still distinct for long waits
  };
  for (const c of candidates) {
    if (c.action === 'upgrade' && isProductionBuilding(c.key) && c.level <= hq - RECOMMEND.keepUpBehind) {
      offer(c, 'keep_up', S.keep_up - c.level * 0.01 + waitFor(resourceOf(c.key)) * 0.009, { hqLevel: hq });
    }
  }

  const out: Recommendation[] = [];
  for (const [c, r] of best) {
    const affordable = c.check.ok;
    const missing = c.check.ok ? undefined : c.check.missing;
    const cost = c.check.ok ? c.check.cost : (c.check.cost as ResourceAmounts);
    let score = r.score;
    if (affordable) score += RECOMMEND.affordableBonus;
    else if (!RECOMMEND.slowShortfallExempt.includes(r.reason) && shortfallHours(missing, input.perHour) > RECOMMEND.slowShortfallHours) score -= RECOMMEND.slowShortfallPenalty;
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

/**
 * Which suggestion to act on (Phase 11C-UI fix, shared by the builder bot and the balance follower):
 * top to bottom over the cards that rank at or above the next HQ: the first one, built when affordable
 * or waited for when production covers its shortfall within `slowShortfallHours`; otherwise the next. Lower cards would take
 * the build slots, the stock and the speedups the HQ is waiting for: the balance report
 * "Saran upgrade" measured this (a follower that filled the slots with low cards reached HQ 8 later
 * than the diligent player). While the HQ builds, a lower card may still start when it ends before
 * the HQ does (it then takes neither the slot nor the speedups the HQ needs when it completes).
 * Returns the card and whether to wait for it, or null (nothing to do now).
 */
export function pickSuggestion(
  suggestions: readonly Recommendation[],
  hqBusy: boolean,
  perHour: ResourceAmounts,
  /** While the HQ builds: its remaining time and each card's build time (same clock); a lower card may start if it ends first. */
  during?: { hqRemainingMs: number; durationMs: (r: Recommendation) => number },
): { index: number; wait: boolean } | null {
  for (let i = 0; i < suggestions.length; i++) {
    const r = suggestions[i]!;
    const sideBuild = hqBusy && during !== undefined && !cardAllowed(suggestions, i, hqBusy) && during.durationMs(r) <= during.hqRemainingMs;
    if (!cardAllowed(suggestions, i, hqBusy) && !sideBuild) continue;
    if (r.affordable) return { index: i, wait: false };
    if (sideBuild) continue; // side builds never make the player wait
    // Not affordable yet: wait for it when production covers the shortfall soon (the same 2-hour
    // limit as the card penalty); a longer wait lets the next card go first.
    if (shortfallHours(r.missing, perHour) <= RECOMMEND.slowShortfallHours) return { index: i, wait: true };
  }
  return null;
}

/**
 * Whether card `i` may be acted on now: at or above the HQ card (or the Warehouse the HQ needs when
 * the HQ cannot be listed yet). While the HQ is already in a queue it is not listed: then only cards
 * scored at least like the HQ (`RECOMMEND.scores.hq_next`). At the maximum HQ everything goes.
 */
export function cardAllowed(suggestions: readonly Recommendation[], i: number, hqBusy: boolean, hqScore: number = RECOMMEND.scores.hq_next): boolean {
  const anchor = suggestions.findIndex((r) => r.key === 'hq' || r.reason === 'warehouse_for_hq');
  if (anchor >= 0) return i <= anchor;
  return hqBusy ? suggestions[i]!.score >= hqScore : true;
}
