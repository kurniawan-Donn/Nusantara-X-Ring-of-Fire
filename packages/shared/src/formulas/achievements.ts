import { ACHIEVEMENTS, type AchievementDef, type AchievementMetric } from '../config/achievements';
import type { ProgressRow } from './progress';

/** Lifetime value of a metric over stored progress rows (pure). */
export function achievementValue(metric: AchievementMetric, rows: readonly ProgressRow[]): number {
  let value = 0;
  for (const row of rows) {
    switch (metric) {
      case 'upgrades':
        if (row.kind === 'upgrade') value += 1;
        break;
      case 'camps':
        if (row.kind === 'camp_win') value += 1;
        break;
      case 'camp_level_max':
        if (row.kind === 'camp_win') value = Math.max(value, row.level);
        break;
      case 'survivors':
        if (row.kind === 'survivors') value += row.count;
        break;
      case 'gathered':
        if (row.kind === 'gathered') value += row.amount;
        break;
      case 'trade_value':
        if (row.kind === 'market_trade') value += row.value;
        break;
    }
  }
  return value;
}

export interface AchievementProgress {
  id: string;
  value: number;
  /** Tiers reached (indexes), in order. */
  reached: number[];
}

/** Progress of every achievement (pure). */
export function achievementsProgress(rows: readonly ProgressRow[], defs: readonly AchievementDef[] = ACHIEVEMENTS): AchievementProgress[] {
  return defs.map((def) => {
    const value = achievementValue(def.metric, rows);
    return { id: def.id, value, reached: def.tiers.flatMap((t, i) => (value >= t.target ? [i] : [])) };
  });
}
