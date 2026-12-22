import {
  CAMPS,
  campGarrison,
  campLevelZones,
  campReward,
  COMBAT,
  expectedCampChestResources,
  healingDurationMs,
  maxMarches,
  RESOURCE_KEYS,
  resolveBattle,
  splitCasualties,
  standardPath,
  trainingDurationMs,
  UNITS,
  type ResourceAmounts,
  type UnitStack,
  type ZoneKey,
} from '@nusantarax/shared';
import { byBudget, COMPOSITIONS, type Composition } from './battle';
import { campRow, casualtyCost, minimumWin } from './camps';
import { gatherCycle, stageForHq, travelMs } from './gather';

/**
 * Phase 11B-2 (9a) — income per hour of the three bot profiles at three stages of progress, so camp
 * rewards can be compared with gathering instead of with HQ costs.
 *
 * Assumptions (game time, TIME_SCALE=1, one city on the standard path, no PvP, no bonuses):
 *   - builder: city production only.
 *   - gatherer: production + maxMarches(HQ) gathering marches (typical army and point of the stage).
 *   - raider: production + camp attacks with 1.2 × the smallest winning army, on the camp level of
 *     its zone that pays best per hour. Attack rate = the lowest of
 *       (a) marches ÷ round trip (CAMP_DISTANCE_TILES each way),
 *       (b) 1 ÷ training time of the dead (training queue, ×4 since 11B-1b),
 *       (c) 1 ÷ healing time of the wounded (healing queue, ×3 since 11B-1b).
 *     Net income per attack = reward (zone) + expected chest resources − resource cost of the
 *     casualties (retraining the dead, healing the wounded). Chest speedups are a separate budget.
 */
export const CAMP_DISTANCE_TILES = 12;
export const RAID_ARMY_FACTOR = 1.2;
/** Target of 9a: raider ÷ gatherer income from outside the city within this band. */
export const RAIDER_TARGET = [0.8, 1.2] as const;

export interface ProfileStage {
  key: 'lombok' | 'sumbawa' | 'tambora';
  label: string;
  hq: number;
  zone: ZoneKey;
  composition: string;
}

export const PROFILE_STAGES: readonly ProfileStage[] = [
  { key: 'lombok', label: 'Lombok (Markas 5)', hq: 5, zone: 'lombok_west', composition: 'mix1' },
  { key: 'sumbawa', label: 'Sumbawa (Markas 7)', hq: 7, zone: 'sumbawa_west', composition: 'mix2' },
  { key: 'tambora', label: 'Kaldera Tambora (Markas 9)', hq: 9, zone: 'tambora', composition: 'mix2' },
];

const HOUR = 3_600_000;
const sum = (a: ResourceAmounts) => RESOURCE_KEYS.reduce((s, r) => s + a[r], 0);
const units = (stacks: readonly UnitStack[]) => stacks.reduce((s, x) => s + x.count, 0);

export interface RaidOption {
  level: number;
  armyUnits: number;
  reward: number;
  chestResources: number;
  lossCost: number;
  dead: number;
  wounded: number;
  /** Attacks per hour and what limits them. */
  perHour: number;
  limit: 'march' | 'training' | 'healing' | 'stamina';
  /** Game ms to retrain the dead and heal the wounded of one attack (Phase 11B-2 budget). */
  trainMs: number;
  healMs: number;
  net: number;
  netPerHour: number;
}

/** One camp level in a zone attacked again and again by a raider at `hq`. `multiplier` = what-if on the zone multiplier. */
export function raidOption(level: number, zone: ZoneKey, hq: number, compositionKey: string, multiplier = 1): RaidOption {
  const composition = COMPOSITIONS.find((c) => c.key === compositionKey) as Composition;
  const army = byBudget(composition, minimumWin(level, composition).budget * RAID_ARMY_FACTOR);
  const result = resolveBattle(army, campGarrison(level));
  const cas = casualtyCost(result.attacker.losses, COMBAT.woundedShare.attackerPve);
  const split = splitCasualties(result.attacker.losses, COMBAT.woundedShare.attackerPve);
  const reward = sum(campReward(level, zone)) * multiplier;
  const chestResources = expectedCampChestResources(level);
  const slowest = Math.min(...army.map((t) => UNITS[t.unitType].speed));
  const roundTrip = 2 * travelMs(CAMP_DISTANCE_TILES, slowest);
  const trainMs = split.dead.reduce((s, d) => s + trainingDurationMs(d.unitType, d.tier, d.count, 1), 0);
  const healMs = split.wounded.length > 0 ? healingDurationMs(split.wounded, 1) : 0;
  const rates = { march: maxMarches(hq) * (HOUR / roundTrip), training: trainMs > 0 ? HOUR / trainMs : Infinity, healing: healMs > 0 ? HOUR / healMs : Infinity };
  const limit = (['march', 'training', 'healing'] as const).reduce((a, b) => (rates[b] < rates[a] ? b : a)) as RaidOption['limit'];
  const perHour = Math.min(rates.march, rates.training, rates.healing);
  const net = reward + chestResources - cas.cost;
  return { level, armyUnits: units(army), reward, chestResources, lossCost: cas.cost, dead: units(split.dead), wounded: units(split.wounded), perHour, limit, trainMs, healMs, net, netPerHour: net * perHour };
}

export interface ProfileRow {
  stage: ProfileStage;
  production: number;
  gatherPerHour: number;
  gatherMarches: number;
  options: RaidOption[];
  best: RaidOption;
  /** Raider ÷ gatherer, income from outside the city only. */
  ratio: number;
  /** Share of total income from outside the city. */
  share: { gatherer: number; raider: number };
}

const levelsOf = (zone: ZoneKey) => campLevelZones().filter((c) => c.zone === zone).map((c) => c.level);

let pathCache: ReturnType<typeof standardPath> | null = null;

export function profileRow(stage: ProfileStage, multiplier = 1): ProfileRow {
  const path = (pathCache ??= standardPath()).find((r) => r.hq === stage.hq);
  const production = path ? sum(path.v11.production) : 0;
  const gatherStage = stageForHq(stage.hq);
  const marches = maxMarches(stage.hq);
  const gatherPerHour = marches * gatherCycle(gatherStage.troops, gatherStage.pointLevel).perHour;
  const options = levelsOf(stage.zone).map((level) => raidOption(level, stage.zone, stage.hq, stage.composition, multiplier));
  const best = options.reduce((a, b) => (b.netPerHour > a.netPerHour ? b : a));
  return {
    stage,
    production,
    gatherPerHour,
    gatherMarches: marches,
    options,
    best,
    ratio: best.netPerHour / gatherPerHour,
    share: { gatherer: gatherPerHour / (production + gatherPerHour), raider: Math.max(0, best.netPerHour) / (production + Math.max(0, best.netPerHour)) },
  };
}

export const profileTable = (): ProfileRow[] => PROFILE_STAGES.map((s) => profileRow(s));

export interface CapRow {
  level: number;
  zone: ZoneKey;
  cap: number;
  /** Highest reward ÷ casualty cost over every composition (smallest winning army), chest resources included. */
  worst: number;
  worstComposition: string;
}

/** The ratio check of 9a for every (level, zone) a camp spawns at. */
export function rewardCapRows(): CapRow[] {
  return campLevelZones().map(({ level, zone }) => {
    let worst = 0;
    let worstComposition = '';
    for (const c of COMPOSITIONS) {
      const row = campRow(level, c.key, 1, zone);
      const ratio = (row.reward + expectedCampChestResources(level)) / row.lossCost;
      if (ratio > worst) {
        worst = ratio;
        worstComposition = c.label;
      }
    }
    return { level, zone, cap: CAMPS.rewardRatioCap[zone], worst, worstComposition };
  });
}

// ---------------------------------------------------------------- Phase 11B-1c: stamina variants

/** One candidate for stamina + camp rewards (11B-1c, decision C4). Rewards are totals per level (the base, × zone multiplier). */
export interface StaminaVariant {
  key: 'A' | 'B';
  label: string;
  max: number;
  regenPerHour: number;
  /** Stamina cost per camp level (index 0 = level 1). */
  costs: readonly number[];
  /** Zone multiplier of Sumbawa (west + east) and Tambora; Lombok stays 1. */
  zoneMultiplier: { sumbawa: number; tambora: number };
  /** Base reward per level (total of the four resources; the resource mix of config is kept). */
  rewardBase: readonly number[];
}

/** Raider target of 11B-1c: income from camps ÷ gatherer income per hour. */
export const STAMINA_TARGET = [1, 1.5] as const;
/** Floor (10B-2) on reward ÷ casualty cost; caps per zone are CAMPS.rewardRatioCap. */
export const REWARD_FLOOR = 2;

const multiplierOf = (v: StaminaVariant, zone: ZoneKey) =>
  zone.startsWith('lombok') ? 1 : zone === 'tambora' ? v.zoneMultiplier.tambora : v.zoneMultiplier.sumbawa;
export const variantReward = (v: StaminaVariant, level: number, zone: ZoneKey) => Math.round(((v.rewardBase[level - 1] ?? 0) * multiplierOf(v, zone)) / 10) * 10;

/**
 * Smallest resource cost of the casualties over the compositions (the most favourable army).
 * Decision C3 (11B-1c): Lombok is checked with T1 compositions only, as in 10B-2 (lv1 with mixed T2
 * is a known exception, locked by "Lombok unchanged").
 */
const minLossCache = new Map<string, number>();
export function minCasualtyCost(level: number, t1Only = false): number {
  const key = `${level}:${t1Only}`;
  const cached = minLossCache.get(key);
  if (cached !== undefined) return cached;
  const comps = COMPOSITIONS.filter((c) => !t1Only || c.parts.every((p) => p.tier === 1));
  const value = Math.min(...comps.map((c) => campRow(level, c.key).lossCost));
  minLossCache.set(key, value);
  return value;
}

export interface VariantLevelRow {
  level: number;
  zone: ZoneKey;
  reward: number;
  cost: number;
  /** Reward ÷ casualty cost with the stage's raid army (1.2 × minimum, stage composition). */
  ratio: number;
  /** Highest reward ÷ casualty cost over every composition (minimum army) — checked against the zone cap. */
  worst: number;
  cap: number;
  netPerStamina: number;
  floorOk: boolean;
  capOk: boolean;
}

export interface VariantStageRow {
  stage: ProfileStage;
  gatherPerHour: number;
  best: RaidOption & { stamina: number; staminaRate: number };
  raiderPerHour: number;
  ratio: number;
  /** Attacks one full stamina bar pays for at the best level, and the game hours a full bar takes to refill. */
  fullBarAttacks: number;
  refillHours: number;
  /** Spending a full bar in one sitting: game hours (limited by marches / training / healing), income, and the same income in hours of gathering. */
  burst: { hours: number; income: number; gatherHours: number };
}

export interface VariantResult {
  variant: StaminaVariant;
  stages: VariantStageRow[];
  levels: VariantLevelRow[];
  ok: boolean;
}

export function evaluateVariant(v: StaminaVariant): VariantResult {
  const levels: VariantLevelRow[] = campLevelZones().map(({ level, zone }) => {
    const reward = variantReward(v, level, zone);
    const stage = PROFILE_STAGES.find((s) => (zone.startsWith('lombok') ? s.key === 'lombok' : zone === 'tambora' ? s.key === 'tambora' : s.key === 'sumbawa')) as ProfileStage;
    const loss = raidOption(level, zone, stage.hq, stage.composition).lossCost;
    const cost = v.costs[level - 1] ?? Infinity;
    const worst = reward / minCasualtyCost(level, zone.startsWith('lombok'));
    const cap = CAMPS.rewardRatioCap[zone];
    return { level, zone, reward, cost, ratio: reward / loss, worst, cap, netPerStamina: (reward - loss) / cost, floorOk: reward / loss >= REWARD_FLOOR - 1e-9, capOk: worst <= cap + 1e-9 };
  });
  const stages = PROFILE_STAGES.map((stage) => {
    const base = profileRow(stage);
    const options = base.options.map((o) => {
      const reward = variantReward(v, o.level, stage.zone);
      const scaled = raidOption(o.level, stage.zone, stage.hq, stage.composition, reward / (o.reward || 1));
      const cost = v.costs[o.level - 1] ?? Infinity;
      const staminaRate = v.regenPerHour / cost;
      const perHour = Math.min(scaled.perHour, staminaRate);
      return { ...scaled, stamina: cost, staminaRate, perHour, netPerHour: scaled.net * perHour, limit: perHour === staminaRate ? ('stamina' as const) : scaled.limit };
    });
    const best = options.reduce((a, b) => (b.netPerHour > a.netPerHour ? b : a));
    const fullBarAttacks = Math.floor(v.max / best.stamina);
    const otherRate = Math.min(...[best.perHour === best.staminaRate ? raidOption(best.level, stage.zone, stage.hq, stage.composition).perHour : best.perHour]);
    const burstHours = fullBarAttacks / otherRate;
    const income = fullBarAttacks * best.net;
    return {
      stage,
      gatherPerHour: base.gatherPerHour,
      best: best as VariantStageRow['best'],
      raiderPerHour: best.netPerHour,
      ratio: best.netPerHour / base.gatherPerHour,
      fullBarAttacks,
      refillHours: v.max / v.regenPerHour,
      burst: { hours: burstHours, income, gatherHours: income / base.gatherPerHour },
    };
  });
  const ok = stages.every((s) => s.ratio >= STAMINA_TARGET[0] - 1e-9 && s.ratio <= STAMINA_TARGET[1] + 1e-9) && levels.every((l) => l.floorOk && l.capOk);
  return { variant: v, stages, levels, ok };
}
