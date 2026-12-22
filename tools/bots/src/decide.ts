import {
  accrueResources,
  suggestTrade,
  type TradeSuggestion,
  FACTIONS,
  pickSuggestion,
  recommendUpgrades,
  upgradeDurationMs,
  DEFAULT_AUTO_PRIORITY,
  type AutoSettingsRequest,
  armyPower,
  BUILDING_KEYS,
  PRODUCTION_BUILDING_KEYS,
  campAttackStaminaCost,
  campGarrison,
  staminaAt,
  carryCapacity,
  checkHealing,
  checkMarch,
  findPath,
  isPassableAt,
  isRevealed,
  marchSpeedProfile,
  type AttackTargetInfo,
  type MarchKind,
  checkTraining,
  checkBuild,
  checkUpgrade,
  buildQueueInput,
  canFreeFinish,
  freeFinishRealMs,
  upgradeCost,
  ITEMS,
  planSpeedup,
  QUEUES,
  remainingGameMs,
  speedupStock,
  type InventoryEntry,
  type ItemId,
  type SpeedupPlan,
  levelOf,
  plotsOfType,
  isPvpSafeZone,
  isInEruptionArea,
  pathTouchesEruptionArea,
  worldEruptionStage,
  UNITS,
  zoneAt,
  type EruptionStage,
  type BuildingKey,
  type CityState,
  type FactionBonuses,
  type ResourceAmounts,
  type Rng,
  type TilePoint,
  type UnitStack,
  type UnitType,
  type World,
  type WorldResponse,
  type QuestsResponse,
  questById,
} from '@nusantarax/shared';
import type { Strategy } from './cli';

/**
 * Pure decision helpers for the bots. Every action is checked with the same shared rules the
 * server uses (checkUpgrade, checkTraining, checkHealing, checkMarch…) so bots do not flood the
 * server with requests that would be refused anyway.
 */

/** Resources now, predicted from the last city snapshot (same formula as the browser client). */
export function resourcesNow(city: CityState, nowMs: number, clockOffsetMs = 0): ResourceAmounts {
  return accrueResources(city.resources, city.productionPerHour, city.capacity, nowMs + clockOffsetMs - Date.parse(city.resourcesAt), city.timeScale);
}

/** Stamina now (Phase 11B-1c), predicted with the server's formula. */
export function staminaNow(city: CityState, nowMs: number, clockOffsetMs = 0): number {
  return staminaAt(city.stamina.value, Date.parse(city.stamina.at), nowMs + clockOffsetMs, city.timeScale, city.stamina.max);
}

/**
 * Upgrade priorities per strategy (first possible action wins; HQ caps the others). Phase 11A-1:
 * Ash Farm comes early for every strategy because Food is the main bottleneck.
 */
export const UPGRADE_PRIORITY: Record<Strategy, BuildingKey[]> = {
  builder: ['hq', 'ash_farm', 'warehouse', 'obsidian_mine', 'sulfur_refinery', 'barracks', 'field_hospital', 'geothermal_well'],
  gatherer: ['hq', 'ash_farm', 'barracks', 'warehouse', 'obsidian_mine', 'field_hospital', 'sulfur_refinery', 'geothermal_well'],
  raider: ['barracks', 'hq', 'ash_farm', 'field_hospital', 'warehouse', 'obsidian_mine', 'sulfur_refinery', 'geothermal_well'],
};

/** A build queue action: construct an empty plot, or raise one instance. */
export type BuildAction = { kind: 'build'; key: BuildingKey; plotId: string } | { kind: 'upgrade'; key: BuildingKey; buildingId: string };

/** REST path of a build action. */
export function buildActionPath(action: BuildAction): string {
  return action.kind === 'build' ? `/api/city/plots/${action.plotId}/build` : `/api/city/buildings/${action.buildingId}/upgrade`;
}

/**
 * Best action for one building type: an empty open plot first (a new instance at level 1 is the
 * cheapest production gain), then the lowest instance that may be raised.
 */
function actionFor(city: CityState, amounts: ResourceAmounts, key: BuildingKey): BuildAction | null {
  // Phase 11B-2: two build slots; never the same instance twice, cap = current HQ.
  const input = { buildings: city.buildings, ...buildQueueInput(city), amounts };
  for (const plot of plotsOfType(key)) {
    if (checkBuild(input, plot.id).ok) return { kind: 'build', key, plotId: plot.id };
  }
  const instances = city.buildings.filter((b) => b.key === key && b.level > 0).sort((a, b) => a.level - b.level);
  for (const b of instances) if (checkUpgrade(input, b.id).ok) return { kind: 'upgrade', key, buildingId: b.id };
  return null;
}

/**
 * Phase 11B-1b: the next choice of the priority list (the first type whose next action is waiting
 * only for resources) costs more than the Warehouse can hold → true. Production alone would never
 * pay it, so the Warehouse has to come first.
 */
export function nextChoiceNeedsWarehouse(city: CityState, amounts: ResourceAmounts, priority: readonly BuildingKey[]): boolean {
  const input = { buildings: city.buildings, freeSlots: 1, busyBuildingIds: [], amounts };
  for (const key of priority) {
    const builds = plotsOfType(key).map((plot) => checkBuild(input, plot.id));
    const lowest = city.buildings.filter((b) => b.key === key && b.level > 0).sort((a, b) => a.level - b.level);
    const checks = [...builds, ...lowest.map((b) => checkUpgrade(input, b.id))];
    if (checks.some((c) => c.ok)) return false;
    const waiting = checks.find((c) => !c.ok && (c.reason === 'insufficient_resources' || c.reason === 'warehouse_too_small'));
    if (waiting && !waiting.ok) return waiting.reason === 'warehouse_too_small';
  }
  return false;
}

/**
 * A production type the city does not have yet, on an open plot and affordable (Phase 11F). The
 * priority list alone always found another upgrade first, so gatherers never got a Geothermal Well.
 */
export function chooseMissingProduction(city: CityState, amounts: ResourceAmounts): BuildAction | null {
  const input = { buildings: city.buildings, ...buildQueueInput(city), amounts };
  for (const key of PRODUCTION_BUILDING_KEYS) {
    if (city.buildings.some((b) => b.key === key)) continue;
    for (const plot of plotsOfType(key)) if (checkBuild(input, plot.id).ok) return { kind: 'build', key, plotId: plot.id };
  }
  return null;
}

/** First possible action in the priority list, or null. */
export function chooseUpgrade(city: CityState, amounts: ResourceAmounts, priority: readonly BuildingKey[], only?: readonly BuildingKey[]): BuildAction | null {
  // A too small Warehouse blocks the next choice for good: raise the Warehouse first.
  if ((!only || only.includes('warehouse')) && nextChoiceNeedsWarehouse(city, amounts, priority)) {
    const warehouse = actionFor(city, amounts, 'warehouse');
    if (warehouse) return warehouse;
  }
  for (const key of priority) {
    if (only && !only.includes(key)) continue;
    const action = actionFor(city, amounts, key);
    if (action) return action;
  }
  // Anything else that fits (keeps resources flowing when the favourites are blocked).
  for (const key of BUILDING_KEYS) {
    if (only && !only.includes(key)) continue;
    const action = actionFor(city, amounts, key);
    if (action) return action;
  }
  return null;
}

/**
 * A training batch: the given unit type at the best tier the barracks allows (T2 when affordable),
 * as many as the batch limit and the resources allow (halving until affordable). Null if none.
 */
export function chooseTraining(city: CityState, amounts: ResourceAmounts, unitType: UnitType, maxCount = Infinity): UnitStack | null {
  const input = { barracksLevel: levelOf(city.buildings, 'barracks'), queueBusy: city.trainingQueue !== null, amounts };
  const tiers = ([2, 1] as const).filter((tier) => tier <= UNITS[unitType].maxTier);
  for (const tier of tiers) {
    const probe = checkTraining(input, { unitType, tier, count: 1 });
    if (!probe.ok && probe.reason !== 'insufficient_resources') continue;
    for (let count = Math.min(probe.batchLimit, maxCount); count >= 5; count = Math.floor(count / 2)) {
      if (checkTraining(input, { unitType, tier, count }).ok) return { unitType, tier, count };
    }
  }
  return null;
}

/** Wounded waiting for a bed → the largest affordable healing batch (all, then halves). */
export function chooseHealing(city: CityState, amounts: ResourceAmounts): UnitStack[] | null {
  if (city.healingQueue) return null;
  const wounded = city.troops.filter((t) => t.wounded > 0).map((t) => ({ unitType: t.unitType, tier: t.tier, count: t.wounded }));
  if (wounded.length === 0) return null;
  const input = { wounded, queueBusy: false, amounts };
  for (let share = 1; share >= 1 / 8; share /= 2) {
    const request = wounded.map((w) => ({ ...w, count: Math.floor(w.count * share) })).filter((w) => w.count > 0);
    if (request.length > 0 && checkHealing(input, request).ok) return request;
  }
  return null;
}

/** Healthy combat stacks in the city. */
export function combatTroops(city: CityState): UnitStack[] {
  return city.troops.filter((t) => t.count > 0 && UNITS[t.unitType].combat).map((t) => ({ unitType: t.unitType, tier: t.tier, count: t.count }));
}

/** A share of every stack (at least 1 of each non-empty stack). */
export function shareOf(stacks: readonly UnitStack[], share: number): UnitStack[] {
  return stacks.map((s) => ({ ...s, count: Math.max(1, Math.floor(s.count * share)) })).filter((s) => s.count > 0);
}

const distance = (a: TilePoint, b: TilePoint) => Math.hypot(a.x - b.x, a.y - b.y);

// ---------- Ring of Fire (Phase 9) ----------

/** World stage of the eruption event at `nowMs`, from the city snapshot's cycles. */
export function eruptionStageNow(city: CityState, nowMs: number): EruptionStage {
  const cycles = city.eruption.cycles.map((c) => ({
    warningAt: Date.parse(c.warningAt),
    startsAt: Date.parse(c.startsAt),
    endsAt: Date.parse(c.endsAt),
    materialEndsAt: Date.parse(c.materialEndsAt),
  }));
  return worldEruptionStage(cycles, nowMs).stage;
}

/** During the warning and the eruption bots keep out of the area. */
export const isEruptionDanger = (stage: EruptionStage) => stage === 'warning' || stage === 'eruption';

/** Eruption Material held by an enemy gatherer (raiders contest it), nearest first. */
export function chooseMaterialRaid(data: WorldResponse): WorldResponse['resourceNodes'][number] | null {
  const home = data.myCity;
  if (!home) return null;
  const held = data.resourceNodes.filter((n) => n.material && n.occupiedBy?.gathering && !n.occupiedBy.isMine && !n.occupiedBy.isAlly);
  held.sort((a, b) => distance(a, home) - distance(b, home));
  return held[0] ?? null;
}

/**
 * Nearest free resource point for gathering (not occupied, visible), and the troops to send:
 * enough carry for what is left, at most `maxUnits` of the city's combat troops.
 * Ring of Fire: free Eruption Material comes first; with `avoid` set (warning / eruption),
 * points inside the area are skipped.
 */
export function chooseGather(
  data: WorldResponse,
  city: CityState,
  bonuses: FactionBonuses | null,
  maxUnits = 300,
  eruption: { world: World; avoid: boolean } | null = null,
): { node: WorldResponse['resourceNodes'][number]; troops: UnitStack[] } | null {
  const home = data.myCity;
  if (!home) return null;
  const busy = new Set(city.marches.filter((m) => m.kind === 'gather').map((m) => `${m.target.x},${m.target.y}`));
  const nodes = data.resourceNodes
    .filter((n) => !n.occupiedBy && !busy.has(`${n.x},${n.y}`))
    .filter((n) => !(eruption?.avoid && isInEruptionArea(eruption.world, n.x, n.y)))
    .sort((a, b) => Number(b.material !== null) - Number(a.material !== null) || distance(a, home) - distance(b, home));
  const node = nodes[0];
  if (!node) return null;
  const troops: UnitStack[] = [];
  let left = maxUnits;
  for (const stack of combatTroops(city).sort((a, b) => UNITS[b.unitType].carry - UNITS[a.unitType].carry)) {
    if (left <= 0) break;
    const take = Math.min(stack.count, left);
    troops.push({ ...stack, count: take });
    left -= take;
    if (carryCapacity(troops, bonuses) >= node.amount) break;
  }
  return troops.length > 0 && carryCapacity(troops, bonuses) > 0 ? { node, troops } : null;
}

/**
 * The strongest visible Ash Walker camp the bot can beat comfortably: garrison power at most
 * `margin` × the power it would send. Prefers higher levels, then nearer camps.
 * Phase 11B-1c: only camps whose stamina cost the bot has right now (never sends without it).
 */
export function chooseCamp(data: WorldResponse, send: readonly UnitStack[], margin = 0.6, stamina = Infinity): WorldResponse['camps'][number] | null {
  const home = data.myCity;
  if (!home) return null;
  const power = armyPower(send);
  const ok = data.camps.filter((c) => armyPower(campGarrison(c.level)) <= power * margin && campAttackStaminaCost(c.level) <= stamina + 1e-9);
  ok.sort((a, b) => b.level - a.level || distance(a, home) - distance(b, home));
  return ok[0] ?? null;
}

export interface KnownPower {
  power: number;
  atMs: number;
}

/**
 * A player city to raid in a war zone: not mine, not an ally, not shielded, not in Lombok, only
 * bots when `peaceful`. With a fresh scout estimate (power ≤ 70% of what we send) → attack;
 * without one → scout it first. Null when nothing qualifies.
 */
export function choosePlayerTarget(
  world: World,
  data: WorldResponse,
  send: readonly UnitStack[],
  known: ReadonlyMap<string, KnownPower>,
  options: { peaceful: boolean; nowMs: number; freshMs: number; rng: Rng },
): { action: 'attack' | 'scout'; target: TilePoint; username: string } | null {
  const home = data.myCity;
  if (!home || isPvpSafeZone(zoneAt(world, home.x, home.y))) return null;
  const power = armyPower(send);
  const candidates = data.cities
    .filter((c) => !c.isMine && !c.isAlly && !c.shielded && !isPvpSafeZone(c.zone) && (!options.peaceful || c.isBot))
    .sort((a, b) => distance(a, home) - distance(b, home))
    .slice(0, 5);
  for (const c of candidates) {
    const estimate = known.get(`${c.x},${c.y}`);
    if (estimate && options.nowMs - estimate.atMs <= options.freshMs) {
      if (estimate.power <= power * 0.7) return { action: 'attack', target: { x: c.x, y: c.y }, username: c.username };
      continue;
    }
    return { action: 'scout', target: { x: c.x, y: c.y }, username: c.username };
  }
  return null;
}

/** Fortress the alliance should take next: weakest zone first, skipping ones it already holds. */
export function chooseFortressTarget(data: WorldResponse): WorldResponse['fortresses'][number] | null {
  const order = ['sumbawa_west', 'sumbawa_east', 'tambora'];
  const candidates = data.fortresses.filter((f) => !f.owner?.isMine).sort((a, b) => order.indexOf(a.zone) - order.indexOf(b.zone));
  return candidates[0] ?? null;
}

/** What stands on a tile for an attack/garrison, from the (fog-filtered) world data — same as the browser client. */
export function attackTargetAt(world: World, data: WorldResponse, tile: TilePoint): AttackTargetInfo | null {
  const fort = data.fortresses.find((f) => f.x === tile.x && f.y === tile.y);
  if (fort) return { kind: 'fortress', ownedByMyAlliance: fort.owner?.isMine ?? false, ownedByAlliance: fort.owner !== null, garrisonUnits: fort.garrisonUnits ?? 0 };
  const camp = data.camps.find((c) => c.x === tile.x && c.y === tile.y);
  if (camp) return { kind: 'camp', level: camp.level };
  const city = data.cities.find((c) => tile.x - c.x >= 0 && tile.x - c.x <= 1 && tile.y - c.y >= 0 && tile.y - c.y <= 1);
  if (city) return { kind: 'city', mine: city.isMine, shielded: city.shielded, zone: city.zone, ally: city.isAlly };
  const node = data.resourceNodes.find((n) => n.x === tile.x && n.y === tile.y);
  if (node?.occupiedBy) return { kind: 'gather', mine: node.occupiedBy.isMine, zone: zoneAt(world, tile.x, tile.y), ally: node.occupiedBy.isAlly };
  return null;
}

/**
 * Full client-side check of a march with the shared checkMarch (path included), so refused
 * marches are not even sent. Returns the reason when it would be refused.
 */
export function precheckMarch(
  world: World,
  data: WorldResponse,
  fog: Uint8Array,
  city: CityState,
  bonuses: FactionBonuses | null,
  kind: MarchKind,
  target: TilePoint,
  troops: UnitStack[],
  /** Warning / eruption under way: refuse routes or targets inside the area (`eruption_area`). */
  avoidEruption: boolean = false,
): { ok: true } | { ok: false; reason: string } {
  const home = data.myCity;
  if (!home) return { ok: false, reason: 'no_city' };
  const ownTile = target.x - home.x >= 0 && target.x - home.x <= 1 && target.y - home.y >= 0 && target.y - home.y <= 1;
  const node = data.resourceNodes.find((n) => n.x === target.x && n.y === target.y) ?? null;
  const speed = marchSpeedProfile(troops, bonuses, city.territoryBonuses.marchSpeed);
  const path = !ownTile ? findPath(world, home, target, speed) : null;
  const check = checkMarch({
    kind,
    available: combatTroops(city).concat(city.troops.filter((t) => t.count > 0 && !UNITS[t.unitType].combat).map((t) => ({ unitType: t.unitType, tier: t.tier, count: t.count }))),
    troops,
    activeMarches: city.marches.length,
    hqLevel: levelOf(city.buildings, 'hq'),
    targetValid: isPassableAt(world, target.x, target.y) && (kind === 'attack' || !ownTile),
    targetVisible: isRevealed(fog, world, target.x, target.y),
    node: node ? { occupied: node.occupiedBy !== null } : null,
    hasPath: path !== null,
    bonuses,
    attackTarget: kind === 'attack' || kind === 'garrison' ? attackTargetAt(world, data, target) : null,
    attackerZone: city.zone,
    hasAlliance: city.alliance !== null,
    stamina: staminaNow(city, Date.now()),
  });
  if (!check.ok) return { ok: false, reason: check.reason };
  if (avoidEruption && (isInEruptionArea(world, target.x, target.y) || (path !== null && pathTouchesEruptionArea(world, path)))) return { ok: false, reason: 'eruption_area' };
  return { ok: true };
}

// ---------- Phase 11B-2: free finish, speedups, chests and packs ----------

/** Lowest build slot that may be finished for free right now (server checks again), or null. */
export function chooseFreeFinish(city: CityState, nowMs: number, clockOffsetMs = 0): number | null {
  const now = nowMs + clockOffsetMs;
  for (const q of [...city.queues].sort((a, b) => a.slot - b.slot)) {
    const end = Date.parse(q.endsAt);
    if (end > now && canFreeFinish(end, now, city.timeScale)) return q.slot;
  }
  return null;
}

/**
 * Builder: an HQ upgrade with more than QUEUES.botAutoSpeedupMinSeconds of GAME time left gets the
 * automatic `no_waste` choice (same planSpeedup as the server; the bot sends it as `expect`).
 */
export function chooseHqSpeedup(city: CityState, inventory: readonly InventoryEntry[], nowMs: number, clockOffsetMs = 0): { slot: number; plan: SpeedupPlan } | null {
  const hq = city.queues.find((q) => q.buildingKey === 'hq');
  if (!hq) return null;
  const left = remainingGameMs(Date.parse(hq.endsAt), nowMs + clockOffsetMs, city.timeScale);
  if (left <= QUEUES.botAutoSpeedupMinSeconds * 1000) return null;
  const plan = planSpeedup(left, speedupStock(inventory, 'build'), 'no_waste');
  return plan.items.length > 0 ? { slot: hq.slot, plan } : null;
}

/**
 * A resource pack to use "only when needed": the first choice of the priority list waits for
 * resources and a pack of a missing resource fits under the Warehouse capacity. Null otherwise.
 */
export function choosePack(city: CityState, amounts: ResourceAmounts, inventory: readonly InventoryEntry[], priority: readonly BuildingKey[]): ItemId | null {
  const input = { buildings: city.buildings, ...buildQueueInput(city), amounts };
  if (input.freeSlots === 0) return null;
  for (const key of priority) {
    const checks = [
      ...plotsOfType(key).map((plot) => checkBuild(input, plot.id)),
      ...city.buildings.filter((b) => b.key === key && b.level > 0).map((b) => checkUpgrade(input, b.id)),
    ];
    if (checks.some((c) => c.ok)) return null;
    const waiting = checks.find((c) => !c.ok && c.reason === 'insufficient_resources');
    if (!waiting || waiting.ok || !waiting.missing) continue;
    const missing = waiting.missing;
    for (const entry of inventory) {
      const effect = ITEMS[entry.itemId].effect;
      if (effect.kind !== 'resource' || missing[effect.resource] <= 0) continue;
      if (amounts[effect.resource] + effect.amount <= city.capacity) return entry.itemId;
    }
    return null;
  }
  return null;
}

/**
 * A chest to open "only when needed": a builder with less than one hour of build speedups, or
 * anyone waiting for resources with no pack left (Peti Bara may hold packs). Null otherwise.
 */
export function chooseChest(strategy: Strategy, inventory: readonly InventoryEntry[], waitingForResources: boolean): ItemId | null {
  const owned = (id: ItemId) => inventory.some((e) => e.itemId === id && e.quantity > 0);
  const buildSpeedupS = speedupStock(inventory, 'build').reduce((s, k) => s + k.seconds * k.count, 0);
  const packs = inventory.some((e) => ITEMS[e.itemId].effect.kind === 'resource' && e.quantity > 0);
  if (strategy === 'builder' && buildSpeedupS < 3600) {
    if (owned('chest_ash')) return 'chest_ash';
    if (owned('chest_ember')) return 'chest_ember';
  }
  // Only the Peti Bara can hold resource packs.
  if (waitingForResources && !packs && owned('chest_ember')) return 'chest_ember';
  return null;
}

/** Idempotency key for one item intent (bots never retry with another key). */
export function requestKey(rng: Rng): string {
  return Array.from({ length: 24 }, () => Math.floor(rng() * 36).toString(36)).join('');
}

/**
 * Resources a bot may spend on training: what is left after keeping the next HQ upgrade's cost
 * (Phase 11B-2 bot run: without --boost, training every cycle ate the Food the HQ needed).
 */
export function spendableAfterHqReserve(city: CityState, amounts: ResourceAmounts): ResourceAmounts {
  const hq = levelOf(city.buildings, 'hq');
  if (hq >= 10) return amounts;
  const cost = upgradeCost('hq', hq + 1);
  return {
    food: Math.max(0, amounts.food - cost.food),
    obsidian: Math.max(0, amounts.obsidian - cost.obsidian),
    sulfur: Math.max(0, amounts.sulfur - cost.sulfur),
    geothermal: Math.max(0, amounts.geothermal - cost.geothermal),
  };
}

/**
 * Real ms until the next build slot enters the free finish window (0 = in it now), or null.
 * At TIME_SCALE 60 the window is 5 real seconds, shorter than a bot cycle, so the builder wakes up
 * for it instead of waiting for its next random cycle.
 */
export function msUntilFreeFinish(city: CityState, nowMs: number, clockOffsetMs = 0): number | null {
  const now = nowMs + clockOffsetMs;
  const window = freeFinishRealMs(city.timeScale);
  let best: number | null = null;
  for (const q of city.queues) {
    const end = Date.parse(q.endsAt);
    if (end <= now) continue;
    const wait = Math.max(0, end - window - now);
    if (best === null || wait < best) best = wait;
  }
  return best;
}

/**
 * Builder (Phase 11C-UI fix): the HUD's own suggestions — the shared recommendUpgrades acted on with
 * pickSuggestion, exactly as the balance report's "follower" (at least as fast as the diligent
 * player). Waiting for a card means doing nothing now (training still uses only what the HQ does not
 * need). With no suggestion at all (everything maxed), the old priority order.
 */
export function chooseBuilderUpgrade(city: CityState, amounts: ResourceAmounts, nowMs = Date.now(), clockOffsetMs = 0): BuildAction | null {
  const { freeSlots } = buildQueueInput(city);
  if (freeSlots <= 0) return null;
  const suggestions = recommendUpgrades({
    buildings: city.buildings,
    busyBuildingIds: city.queues.map((q) => q.buildingId),
    amounts,
    perHour: city.productionPerHour,
    survivors: { ...city.survivors, reserveIdle: city.survivors.auto.reserveIdle },
    market: { usedValue: city.market.usedValue },
    limit: Infinity,
  });
  if (suggestions.length === 0) return chooseUpgrade(city, spendableAfterHqReserve(city, amounts), UPGRADE_PRIORITY.builder);
  const hqQueue = city.queues.find((q) => q.buildingKey === 'hq');
  const bonuses = FACTIONS[city.faction].bonuses;
  const chosen = pickSuggestion(
    suggestions,
    hqQueue !== undefined,
    city.productionPerHour,
    hqQueue ? { hqRemainingMs: Date.parse(hqQueue.endsAt) - (nowMs + clockOffsetMs), durationMs: (r) => upgradeDurationMs(r.key, r.toLevel, bonuses, city.timeScale) } : undefined,
  );
  if (!chosen || chosen.wait) return null;
  const r = suggestions[chosen.index]!;
  return r.action === 'build' ? { kind: 'build', key: r.key, plotId: r.plotId } : { kind: 'upgrade', key: r.key, buildingId: r.buildingId! };
}

/**
 * Phase 11C-2: every bot uses the default "Atur otomatis" priority ("scarcest for the next HQ") with
 * "Atur ulang otomatis" on and nobody kept idle — strategy (a) of the balance report, whose results
 * hold with the game's re-plan triggers. Returns the request when the city's setting differs.
 */
export function chooseAutoSettings(city: CityState): Omit<AutoSettingsRequest, 'idempotencyKey'> | null {
  const want = { priority: DEFAULT_AUTO_PRIORITY, reserveIdle: 0, reassign: true };
  const have = city.survivors.auto;
  return have.priority === want.priority && have.reserveIdle === want.reserveIdle && have.reassign === want.reassign ? null : want;
}

/**
 * Lodge rule of the balance simulation (LODGE_RULE): raise the Lodge once natural arrivals stopped
 * (survivors at the natural limit), keeping it at least one level below the HQ.
 */
export function chooseLodgeUpgrade(city: CityState, amounts: ResourceAmounts): BuildAction | null {
  const lodge = levelOf(city.buildings, 'survivor_lodge');
  if (city.survivors.total < city.survivors.naturalCap || lodge >= levelOf(city.buildings, 'hq') - 1) return null;
  return chooseUpgrade(city, amounts, ['survivor_lodge'], ['survivor_lodge']);
}

/**
 * Phase 11D: the trade the HUD card would suggest (shared suggestTrade): only when the next upgrade
 * waits on exactly one resource and another one has a surplus beyond the next two goals.
 */
export function chooseTrade(city: CityState, amounts: ResourceAmounts): TradeSuggestion | null {
  return suggestTrade({
    buildings: city.buildings,
    busyBuildingIds: city.queues.map((q) => q.buildingId),
    amounts,
    perHour: city.productionPerHour,
    survivors: { ...city.survivors, reserveIdle: city.survivors.auto.reserveIdle },
    market: { level: city.market.level, usedValue: city.market.usedValue },
    capacity: city.capacity,
    hqBusy: city.queues.some((q) => q.buildingKey === 'hq'),
    freeSlots: buildQueueInput(city).freeSlots,
  });
}

/** Phase 11D (gatherer, raider): keep the Ember Market at HQ − 2 (the builder follows the HUD cards). */
export function chooseMarketUpgrade(city: CityState, amounts: ResourceAmounts): BuildAction | null {
  const market = levelOf(city.buildings, 'ember_market');
  if (market >= levelOf(city.buildings, 'hq') - 2) return null;
  return chooseUpgrade(city, amounts, ['ember_market'], ['ember_market']);
}

/**
 * Phase 11E: the next reward to claim — a done quest, else a complete chapter — skipping those the
 * server refused for now (`lodge_full`: survivors that do not fit until the Lodge is raised).
 * The builder needs no other quest rule: the tracker highlights the quest the top upgrade suggestion
 * advances, and the builder already follows that suggestion (recommendUpgrades + pickSuggestion).
 */
export function chooseClaim(view: QuestsResponse | null, skip: ReadonlySet<string> = new Set()): { kind: 'quest' | 'chapter' | 'daily' | 'achievement'; id: string } | null {
  if (!view) return null;
  // Phase 11E-2: daily milestones first (they reset at 00.00 WIB; the server grants missed ones anyway).
  const daily = view.daily;
  const milestone = daily ? daily.milestones.findIndex((m, i) => m.reached && !m.claimed && !skip.has(`daily:${daily.day}:${i}`)) : -1;
  if (milestone >= 0) return { kind: 'daily', id: String(milestone) };
  const quest = view.quests.find((q) => q.status === 'done' && !skip.has(`quest:${q.id}`));
  if (quest) return { kind: 'quest', id: quest.id };
  const chapter = view.chapters.find((c) => c.status === 'complete' && !skip.has(`chapter:${c.id}`));
  if (chapter) return { kind: 'chapter', id: chapter.id };
  // Phase 11E-3: the lowest unclaimed tier of an achievement (tiers are claimed in order).
  for (const a of view.achievements ?? []) {
    const tier = a.tiers.findIndex((x) => !x.claimed);
    if (tier >= 0 && a.tiers[tier]!.reached && !skip.has(`achievement:${a.id}:${tier}`)) return { kind: 'achievement', id: `${a.id}:${tier}` };
  }
  return null;
}

/**
 * Phase 11E: troops a REQUIRED training quest still needs (0 when none is open). The builder trains
 * them even from the HQ savings, so a pure builder is never stuck on a chapter's shared quest.
 */
export function questTrainingNeed(view: QuestsResponse | null): number {
  if (!view) return 0;
  let need = 0;
  for (const q of view.quests) {
    const def = q.status === 'active' ? questById(q.id) : undefined;
    if (def?.required && def.goal.kind === 'units_trained') need = Math.max(need, Math.ceil(q.target - q.value));
  }
  return need;
}
