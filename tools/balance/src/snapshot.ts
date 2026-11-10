/**
 * Key numbers of an analysis, saved as JSON so a later report can show "before vs after" (Phase
 * 10B-2 compares against tools/balance/data/baseline-10b1.json, taken with the 10B-1 config).
 */
import type { Analysis } from './analysis';
import { median } from './sim/material';

export interface Snapshot {
  label: string;
  takenAt: string;
  hq: { city: Record<'5' | '6' | '10', number>; gather: Record<'5' | '6' | '10', number> };
  dominant: { budget: string[]; power: string[] };
  /** Power per resource vs T1 (combat units, averaged over the three types). */
  tierValue: { t2: number; t3: number };
  /** Camp level → reward ÷ casualty cost with the minimum mixed-T1 army, and the reward. */
  camps: { level: number; ratio: number; reward: number }[];
  /** Gathering stage → income per hour of the typical march and the stage's city production. */
  gather: { stage: string; perHour: number; cityPerHour: number }[];
  /** Fortress zone → attacks of mixed T2 (562 units, 1,127 units) until captured. */
  fortress: { zone: string; attacks562: number; attacks1127: number }[];
  material: { gathererMs: number[]; raiderWestMs: number; raiderEastMs: number; windowMs: number };
}

const SIEGE_562 = 1;
const SIEGE_1127 = 2;

export function snapshot(a: Analysis, label: string, takenAt = new Date()): Snapshot {
  const at = (r: Analysis['economy']['city'], hq: number) => r.milestones.find((m) => m.hq === hq)?.reachedAtMs ?? NaN;
  const value = (tier: number) => {
    const rows = a.training.filter((r) => r.combat && r.tier === tier);
    return rows.reduce((s, r) => s + r.powerPer1000Resources, 0) / rows.length;
  };
  return {
    label,
    takenAt: takenAt.toISOString(),
    hq: {
      city: { '5': at(a.economy.city, 5), '6': at(a.economy.city, 6), '10': at(a.economy.city, 10) },
      gather: { '5': at(a.economy.gather, 5), '6': at(a.economy.gather, 6), '10': at(a.economy.gather, 10) },
    },
    dominant: { budget: [...a.duels.dominantBudget], power: [...a.duels.dominantPower] },
    tierValue: { t2: value(2) / value(1), t3: value(3) / value(1) },
    camps: a.camps.t1.map((c) => ({ level: c.level, ratio: c.ratio, reward: c.reward })),
    gather: a.gather.map((g) => ({ stage: g.stage.key, perHour: g.cycles[g.stage.pointLevel - 1]?.perHour ?? NaN, cityPerHour: g.cityPerHour })),
    fortress: a.fortress.npc.map((f) => ({ zone: f.zone, attacks562: f.sieges[SIEGE_562]?.attacks ?? NaN, attacks1127: f.sieges[SIEGE_1127]?.attacks ?? NaN })),
    material: {
      gathererMs: a.material.gatherers.map((g) => g.gatherMs),
      raiderWestMs: median(a.material.travel.sumbawa_west),
      raiderEastMs: median(a.material.travel.sumbawa_east),
      windowMs: a.material.windowMs,
    },
  };
}
