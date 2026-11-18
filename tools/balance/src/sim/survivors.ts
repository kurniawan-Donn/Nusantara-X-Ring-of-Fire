import {
  maxMarches,
  productionPerHour,
  RESOURCE_KEYS,
  SURVIVORS,
  STAMINA,
  slotsFor,
  isProductionBuilding,
  type BuildingKey,
  type FactionBonuses,
  type ResourceAmounts,
} from '@nusantarax/shared';
import { gatherCycle, stageForHq } from './gather';

/**
 * Phase 11C — survivors in the city simulation (what-if: every number can be overridden here;
 * the config is never changed). Formulas mirror packages/shared/src/formulas/survivors.ts.
 *
 * Profiles (active play, game time, one city on the diligent path of sim/queues.ts):
 *   builder   natural arrivals only (no camps, no gathering);
 *   gatherer  natural + finds: maxMarches(HQ) gathering marches all day long (gatherCycle of the
 *             stage), each home trip finds one with min(maxChance, load ÷ loadForFull);
 *   raider    natural + rescues: every stamina refill spent on the camp level of its stage
 *             (Lombok lv3 until HQ 6, Sumbawa lv6 for HQ 6–8, Tambora lv7 from HQ 9), E(L) per win.
 */
export type SurvivorProfile = 'builder' | 'gatherer' | 'raider';

export interface SurvivorParams {
  lodgeCapacity: readonly number[];
  naturalShare: number;
  naturalIntervalSeconds: number;
  productionBonusPerWorker: number;
  idleBuildSpeedPerSurvivor: number;
  idleBuildSpeedMax: number;
  rescuePerWin: readonly number[];
  found: { loadForFull: number; maxChance: number };
}

export const CONFIG_SURVIVORS: SurvivorParams = {
  lodgeCapacity: SURVIVORS.lodgeCapacity,
  naturalShare: SURVIVORS.naturalShare,
  naturalIntervalSeconds: SURVIVORS.naturalIntervalSeconds,
  productionBonusPerWorker: SURVIVORS.productionBonusPerWorker,
  idleBuildSpeedPerSurvivor: SURVIVORS.idleBuildSpeedPerSurvivor,
  idleBuildSpeedMax: SURVIVORS.idleBuildSpeedMax,
  rescuePerWin: SURVIVORS.rescuePerWin,
  found: SURVIVORS.found,
};

export const capacityOf = (p: SurvivorParams, lodge: number) => (lodge <= 0 ? 0 : (p.lodgeCapacity[Math.min(p.lodgeCapacity.length, lodge) - 1] ?? 0));
export const naturalCapOf = (p: SurvivorParams, lodge: number) => Math.floor(capacityOf(p, lodge) * p.naturalShare);
export const idleMultiplier = (p: SurvivorParams, idle: number) => 1 / (1 + Math.min(p.idleBuildSpeedMax, Math.max(0, idle) * p.idleBuildSpeedPerSurvivor));

/** Camp level an active raider of this HQ hunts (stamina-limited best level, report 11B-1c). */
export const raiderCampLevel = (hq: number) => (hq >= 9 ? 7 : hq >= 6 ? 6 : 3);

/** Expected survivors per game day from the profile's activity (natural arrivals not included). */
export function activityPerDay(p: SurvivorParams, profile: SurvivorProfile, hq: number): number {
  if (profile === 'raider') {
    const level = raiderCampLevel(hq);
    const attacks = (STAMINA.regenPerHour * 24) / (STAMINA.campAttackCost[level - 1] ?? Infinity);
    return attacks * (p.rescuePerWin[level - 1] ?? 0);
  }
  if (profile === 'gatherer') {
    const stage = stageForHq(hq);
    const cycle = gatherCycle(stage.troops, stage.pointLevel);
    const trips = maxMarches(hq) * ((24 * 3_600_000) / cycle.cycleMs);
    return trips * Math.min(p.found.maxChance, cycle.load / p.found.loadForFull);
  }
  return 0;
}

/** Production per hour with workers (bonus per worker from the params; capped at the slots). */
export function productionWithWorkers(
  buildings: readonly { key: BuildingKey; level: number; workers?: number }[],
  bonuses: FactionBonuses | null,
  bonusPerWorker: number,
): { withWorkers: ResourceAmounts; base: ResourceAmounts } {
  const withWorkers: ResourceAmounts = { food: 0, obsidian: 0, sulfur: 0, geothermal: 0 };
  const base: ResourceAmounts = { food: 0, obsidian: 0, sulfur: 0, geothermal: 0 };
  for (const b of buildings) {
    if (!isProductionBuilding(b.key)) continue;
    const out = productionPerHour(b.key, b.level, bonuses);
    if (!out) continue;
    const w = Math.min(b.workers ?? 0, slotsFor(b.key, b.level));
    base[out.resource] += out.perHour;
    withWorkers[out.resource] += out.perHour * (1 + w * bonusPerWorker);
  }
  return { withWorkers, base };
}

export const sumAmounts = (a: ResourceAmounts) => RESOURCE_KEYS.reduce((s, r) => s + a[r], 0);


/** Draft numbers of the 11C plan (before the balance commit), kept for the report's comparison. */
export const DRAFT_SURVIVORS: SurvivorParams = {
  ...CONFIG_SURVIVORS,
  naturalIntervalSeconds: 3 * 3600,
  productionBonusPerWorker: 0.1,
  rescuePerWin: [0.04, 0.04, 0.07, 0.14, 0.25, 0.36, 0.5, 0.6],
  found: { loadForFull: 40_000, maxChance: 0.3 },
};
/** Lodge base costs (Food / Obsidian) compared in the report; the config holds the final one. */
export const DRAFT_LODGE_BASE = { food: 150, obsidian: 120 }; // = Barracks (decision K1)
export const FIRST_BALANCE_LODGE_BASE = { food: 75, obsidian: 60 }; // first balance (2026-11-17, replaced)
/** First balance numbers (2026-11-17, replaced by candidate C): +10% per worker. */
export const FIRST_BALANCE_SURVIVORS: SurvivorParams = { ...CONFIG_SURVIVORS, productionBonusPerWorker: 0.1 };
/** Final numbers (candidate C, decided 2026-11-18) = the config. */
export const PROPOSED_SURVIVORS: SurvivorParams = CONFIG_SURVIVORS;

export interface LodgeRule {
  lodgeWhenFree: number;
  lodgeTrigger: 'full' | 'natural';
  lodgeBelowHq: number;
}
/**
 * Player rule of the simulation (candidate C): raise the Lodge when natural arrivals stop, but keep it
 * at least one level below the HQ (the HQ goes first).
 */
export const LODGE_RULE: LodgeRule = { lodgeWhenFree: 1, lodgeTrigger: 'natural', lodgeBelowHq: 1 };
/** Rule of the first balance (2026-11-17): Lodge up to the HQ level. */
export const FIRST_BALANCE_LODGE_RULE: LodgeRule = { ...LODGE_RULE, lodgeBelowHq: 0 };
