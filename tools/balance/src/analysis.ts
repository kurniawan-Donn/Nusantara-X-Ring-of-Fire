/**
 * Runs every simulation once and returns the numbers the report and the proposals use, so both
 * always quote the same values.
 */
import { FACTIONS, FACTION_KEYS, FORTRESS_ZONES, type FactionKey } from '@nusantarax/shared';
import { duelMatrix, dominant, wins, type Duel } from './sim/battle';
import { CAMP_LEVELS, campRow, type CampRow } from './sim/camps';
import { simulateEconomy, type EconomyResult } from './sim/economy';
import { minimumCapture, npcGarrisonSize, siegeNpc, type SiegeResult } from './sim/fortress';
import { gatherCycle, GATHER_STAGES, type GatherCycle, type GatherStage } from './sim/gather';
import { contestThreshold, GATHERERS, materialGather, materialWindowMs, median, RAIDER, travelSamples, type MaterialGatherRow } from './sim/material';
import { productionAtLevel, trainingRows, type TrainingRow } from './sim/troops';
import type { BotRunData } from './botrunData';

export const DUEL_BUDGET = 60_000;
export const DUEL_POWER = 20_000;
export const SIEGE_BUDGETS = [30_000, 60_000, 120_000, 250_000];
export const PLAYER_GARRISONS = [500, 1500, 3000];
/** Typical production level of a stage (all producing buildings), for section e. */
export const STAGE_PRODUCTION_LEVEL: Record<GatherStage['key'], number> = { early: 2, mid: 4, late: 7 };

export interface Analysis {
  economy: { city: EconomyResult; gather: EconomyResult; factions: Record<FactionKey, EconomyResult> };
  training: TrainingRow[];
  duels: { budget: Duel[]; power: Duel[]; dominantBudget: string[]; dominantPower: string[]; winsBudget: Record<string, number>; winsPower: Record<string, number> };
  camps: { t1: CampRow[]; t1Safe: CampRow[]; t2: CampRow[] };
  gather: { stage: GatherStage; cycles: GatherCycle[]; cityPerHour: number }[];
  fortress: {
    npc: { zone: string; units: number; power: number; sieges: SiegeResult[] }[];
    player: { garrison: number; units: number; power: number; lost: number }[];
  };
  material: {
    travel: Record<'sumbawa_west' | 'sumbawa_east', number[]>;
    gatherers: MaterialGatherRow[];
    windowMs: number;
    threshold: ReturnType<typeof contestThreshold>;
    raiderLabel: string;
  };
  botrun: BotRunData | null;
  /** The previous bot run (Phase 10B-1), for comparison in section h. */
  botrunPrev: BotRunData | null;
}

export function analyse(botrun: BotRunData | null, botrunPrev: BotRunData | null = null): Analysis {
  const factions = Object.fromEntries(FACTION_KEYS.map((k) => [k, simulateEconomy({ bonuses: FACTIONS[k].bonuses, withGather: false })])) as Record<FactionKey, EconomyResult>;
  const budget = duelMatrix('budget', DUEL_BUDGET);
  const power = duelMatrix('power', DUEL_POWER);
  const travel = { sumbawa_west: travelSamples('sumbawa_west'), sumbawa_east: travelSamples('sumbawa_east') };
  const gatherers = materialGather();
  return {
    economy: { city: simulateEconomy({ bonuses: null, withGather: false }), gather: simulateEconomy({ bonuses: null, withGather: true }), factions },
    training: trainingRows(),
    duels: { budget, power, dominantBudget: dominant(budget), dominantPower: dominant(power), winsBudget: wins(budget), winsPower: wins(power) },
    camps: {
      t1: CAMP_LEVELS.map((lv) => campRow(lv, 'mix1')),
      t1Safe: CAMP_LEVELS.map((lv) => campRow(lv, 'mix1', 1.5)),
      t2: CAMP_LEVELS.map((lv) => campRow(lv, 'mix2')),
    },
    gather: GATHER_STAGES.map((stage) => {
      const p = productionAtLevel(STAGE_PRODUCTION_LEVEL[stage.key]);
      return { stage, cycles: [1, 2, 3, 4, 5, 6, 7, 8].map((lv) => gatherCycle(stage.troops, lv)), cityPerHour: p.food + p.obsidian + p.sulfur + p.geothermal };
    }),
    fortress: {
      npc: FORTRESS_ZONES.map((zone) => ({ zone, ...npcGarrisonSize(zone), sieges: SIEGE_BUDGETS.map((b) => siegeNpc(zone, 'mix2', b)) })),
      player: PLAYER_GARRISONS.map((g) => ({ garrison: g, ...minimumCapture('mix2', g, 'mix2') })),
    },
    material: {
      travel,
      gatherers,
      windowMs: materialWindowMs(),
      threshold: contestThreshold((gatherers[0] as MaterialGatherRow).carry, median(travel.sumbawa_west)),
      raiderLabel: RAIDER.map((s) => `${s.count} ${s.unitType} T${s.tier}`).join(' + '),
    },
    botrun,
    botrunPrev,
  };
}

export { GATHERERS };
