import {
  CAMP_ITEM_DROPS,
  expectedLootItemsOf,
  healingDurationMs,
  ITEMS,
  LOOT_TABLES,
  STARTER_PACK,
  trainingDurationMs,
  type ItemId,
  type ItemStack,
  type LootTable,
  type UnitStack,
} from '@nusantarax/shared';
import { evaluateVariant, type ProfileStage } from './profiles';
import { VARIANT_B } from '../stamina11c';

/**
 * Phase 11B-2 — speedup budget (decision P2, 2026-11-17).
 *
 * Main budget: `any` + `build` speedups per game day against the daily build time of an active
 * player (20%, band 15–25%). `train` + `heal` speedups go against the daily training + healing time
 * of an active player (a raider who hunts camps and sometimes fights for a fortress), with a cap of
 * their own. `any` items fit every queue, so they are split between the two in proportion to the
 * daily time of each (a player spends a general item where the waiting is).
 *
 * Shares of the 11B sources (decision P3): starter pack 25%, camps 40%, Eruption Material 35% of the
 * 11B part (40% of the total; 60% stays for quests and dailies, 11E).
 *
 * Sources are data here (SourceVariant), so a proposal can be measured without touching the config.
 */

export const BUILD_BUDGET_SHARE = 0.2;
export const BUILD_BUDGET_BAND = [0.15, 0.25] as const;
export const SOURCES_11B_SHARE = 0.4;
export const SOURCE_SHARES = { starter: 0.25, camps: 0.4, material: 0.35 } as const;
/** The starter pack counts as spread over the first week. */
export const STARTER_DAYS = 7;
/** Peti Bara per active day: ±1–2 Material gathers brought home (one full) or captured. */
export const MATERIAL_CHESTS_PER_DAY = 3;
/** "Sometimes a fortress war": one lost attack of 600 mixed T2 (360 dead, 240 wounded) every 2 days. */
export const FORTRESS_LOSS_EVERY_DAYS = 2;
const FORTRESS_DEAD: UnitStack[] = (['infantry', 'vehicle', 'artillery'] as const).map((unitType) => ({ unitType, tier: 2, count: 120 }));
const FORTRESS_WOUNDED: UnitStack[] = (['infantry', 'vehicle', 'artillery'] as const).map((unitType) => ({ unitType, tier: 2, count: 80 }));
/** Raider activity rows: every refill used, or two thirds of it. */
export const REFILL_SHARES = [1, 2 / 3] as const;

const DAY_S = 24 * 3600;

export interface SourceVariant {
  key: string;
  label: string;
  ash: LootTable;
  ember: LootTable;
  campDrops: readonly { chance: number; secondChance: number }[];
  starter: readonly ItemStack[];
}

export const CURRENT_SOURCES: SourceVariant = {
  key: 'now',
  label: 'sekarang (config)',
  ash: LOOT_TABLES.chest_ash,
  ember: LOOT_TABLES.chest_ember,
  campDrops: CAMP_ITEM_DROPS,
  starter: STARTER_PACK,
};

/** Speedup game seconds by what they fit. */
export interface Flow {
  build: number;
  trainHeal: number;
  any: number;
}

const zero = (): Flow => ({ build: 0, trainHeal: 0, any: 0 });
const add = (a: Flow, b: Flow, times = 1): Flow => ({ build: a.build + b.build * times, trainHeal: a.trainHeal + b.trainHeal * times, any: a.any + b.any * times });

/** Speedup seconds of expected item counts (chests opened at their expected contents with this variant's tables). */
export function flowOf(items: Partial<Record<ItemId, number>>, v: SourceVariant): Flow {
  let out = zero();
  for (const [id, n] of Object.entries(items)) {
    const effect = ITEMS[id as ItemId].effect;
    if (effect.kind === 'chest') out = add(out, flowOf(expectedLootItemsOf(effect.lootTableId === 'chest_ash' ? v.ash : v.ember), v), n ?? 0);
    else if (effect.kind === 'speedup') {
      const s = effect.seconds * (n ?? 0);
      if (effect.target === 'any') out.any += s;
      else if (effect.target === 'build') out.build += s;
      else out.trainHeal += s;
    }
  }
  return out;
}

export const chestFlow = (v: SourceVariant, chest: 'chest_ash' | 'chest_ember') => flowOf({ [chest]: 1 }, v);
export const starterFlow = (v: SourceVariant) => flowOf(Object.fromEntries(v.starter.map((s) => [s.itemId, s.count])), v);
export const expectedChests = (v: SourceVariant, level: number) => {
  const d = v.campDrops[Math.min(v.campDrops.length, Math.max(1, level)) - 1];
  return d ? d.chance + d.secondChance : 0;
};

export interface StageTimes {
  stage: ProfileStage;
  campLevel: number;
  attacksPerDay: number;
  /** Game seconds per day of training + healing (camps + fortress share). */
  trainHealPerDay: number;
}

/** Raider of variant B (config) at each stage: stamina-limited attacks, their retraining and healing. */
export function stageTimes(): StageTimes[] {
  const fortress = (FORTRESS_DEAD.reduce((s, d) => s + trainingDurationMs(d.unitType, d.tier, d.count, 1), 0) + healingDurationMs(FORTRESS_WOUNDED, 1)) / 1000 / FORTRESS_LOSS_EVERY_DAYS;
  return evaluateVariant(VARIANT_B).stages.map((s) => {
    const attacksPerDay = s.best.perHour * 24;
    return { stage: s.stage, campLevel: s.best.level, attacksPerDay, trainHealPerDay: attacksPerDay * ((s.best.trainMs + s.best.healMs) / 1000) + fortress };
  });
}

export interface BudgetRow {
  stage: ProfileStage;
  refill: number;
  /** Share of `any` items counted against building. */
  anyToBuild: number;
  /** Game seconds per day, build side (any share + build) and train/heal side, per source. */
  build: { starter: number; camps: number; material: number; total: number };
  trainHeal: { starter: number; camps: number; material: number; total: number };
  chestsPerDay: number;
}

/** Per stage and activity: what each 11B source gives per day on each side. */
export function budgetRows(v: SourceVariant, buildPerDayS: number): BudgetRow[] {
  const rows: BudgetRow[] = [];
  for (const st of stageTimes()) {
    const anyToBuild = buildPerDayS / (buildPerDayS + st.trainHealPerDay);
    for (const refill of REFILL_SHARES) {
      const chests = st.attacksPerDay * refill * expectedChests(v, st.campLevel);
      const sides = (f: Flow) => ({ b: f.build + f.any * anyToBuild, t: f.trainHeal + f.any * (1 - anyToBuild) });
      const starter = sides(add(zero(), starterFlow(v), 1 / STARTER_DAYS));
      const camps = sides(add(zero(), chestFlow(v, 'chest_ash'), chests));
      const material = sides(add(zero(), chestFlow(v, 'chest_ember'), MATERIAL_CHESTS_PER_DAY));
      rows.push({
        stage: st.stage,
        refill,
        anyToBuild,
        build: { starter: starter.b, camps: camps.b, material: material.b, total: starter.b + camps.b + material.b },
        trainHeal: { starter: starter.t, camps: camps.t, material: material.t, total: starter.t + camps.t + material.t },
        chestsPerDay: chests,
      });
    }
  }
  return rows;
}

/** Daily speedup ITEMS of a variant for a progression simulation (camps at a stage, Material, 11E reserve). */
export function itemsPerDay(v: SourceVariant, campChestsPerDay: number, extra: Partial<Record<ItemId, number>> = {}): Partial<Record<ItemId, number>> {
  const out: Partial<Record<ItemId, number>> = { ...extra };
  const addItems = (items: Partial<Record<ItemId, number>>, times: number) => {
    for (const [id, n] of Object.entries(items)) out[id as ItemId] = (out[id as ItemId] ?? 0) + (n ?? 0) * times;
  };
  addItems(expectedLootItemsOf(v.ash), campChestsPerDay);
  addItems(expectedLootItemsOf(v.ember), MATERIAL_CHESTS_PER_DAY);
  return out;
}

export const DAY_SECONDS = DAY_S;

/**
 * Proposal for checkpoint 2 (NOT in the config): smaller chests, same drop chances.
 *   - Peti Ash Walker: 1 draw instead of 2, same weights (chance per camp level unchanged, still
 *     rising with the level).
 *   - Peti Bara Letusan: 2 draws instead of 3, at least one uncommon (was rare), no 3 h / 8 h, a
 *     few 1 h; resource packs keep their expected count per chest (0,96).
 */
export const PROPOSED_SOURCES: SourceVariant = {
  key: 'proposal',
  label: 'usulan',
  ash: { ...LOOT_TABLES.chest_ash, rolls: 1 },
  ember: {
    rolls: 2,
    guaranteeRarity: 'uncommon',
    entries: [
      { itemId: 'speed_any_5m', weight: 14 },
      { itemId: 'speed_any_15m', weight: 21 },
      { itemId: 'speed_build_15m', weight: 7 },
      { itemId: 'speed_train_15m', weight: 4 },
      { itemId: 'speed_any_1h', weight: 6 },
      { itemId: 'res_food_m', weight: 12 },
      { itemId: 'res_obsidian_m', weight: 12 },
      { itemId: 'res_sulfur_m', weight: 9 },
      { itemId: 'res_geo_s', weight: 15 },
    ],
  },
  campDrops: CAMP_ITEM_DROPS,
  starter: STARTER_PACK,
};

/** Phase 11B-2 proposal for the train + heal side: speedups cover at most this share of the daily
 * training + healing time of an active raider (11B gets SOURCES_11B_SHARE of it). More generous than
 * building: raids are limited by stamina, so faster training mostly shortens recovery after a war. */
export const TRAIN_HEAL_BUDGET_SHARE = 0.25;
export const TRAIN_HEAL_BUDGET_BAND = [0.2, 0.3] as const;

/**
 * Scenario c of the progression simulation: the final budget for building.
 *   - minute 0: the starter pack (chest opened at its expected contents);
 *   - every day: camp chests of an active raider in Lombok (every refill used) and the Material
 *     chests, `any` items counted at the Lombok build share (the rest goes to training), train/heal
 *     items left out; plus the 11E reserve (60% of the total) as build speedups.
 */
export function scenarioCItems(v: SourceVariant, buildPerDayS: number, overrides: { starter?: readonly ItemStack[]; flowFromHq?: number; startAtHq?: number } = {}) {
  const lombok = stageTimes()[0]!;
  const anyToBuild = buildPerDayS / (buildPerDayS + lombok.trainHealPerDay);
  const daily = itemsPerDay(v, lombok.attacksPerDay * expectedChests(v, lombok.campLevel));
  const perDay: Partial<Record<ItemId, number>> = {};
  for (const [id, n] of Object.entries(daily)) {
    const effect = ITEMS[id as ItemId].effect;
    if (effect.kind !== 'speedup' || effect.target === 'train' || effect.target === 'heal') continue;
    perDay[id as ItemId] = (n ?? 0) * (effect.target === 'any' ? anyToBuild : 1);
  }
  const reserve11e = (BUILD_BUDGET_SHARE * (1 - SOURCES_11B_SHARE) * buildPerDayS) / 3600;
  perDay.speed_build_1h = (perDay.speed_build_1h ?? 0) + reserve11e;
  return { start: overrides.starter ?? v.starter, perDay, ...(overrides.flowFromHq ? { flowFromHq: overrides.flowFromHq } : {}), ...(overrides.startAtHq ? { startAtHq: overrides.startAtHq } : {}), anyToBuild };
}
