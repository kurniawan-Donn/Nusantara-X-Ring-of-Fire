import type { FactionBonuses } from '@nusantarax/shared';

export interface BonusLine {
  /** i18n key under `factionBonus.` */
  key: keyof FactionBonuses;
  /** Formatted percentage such as "+5%" or "−10%"; absent for on/off bonuses. */
  value?: string;
}

function percent(multiplier: number): string {
  const delta = Math.round((multiplier - 1) * 100);
  return `${delta > 0 ? '+' : '−'}${Math.abs(delta)}%`;
}

/** Turns a faction's bonus data into display lines, skipping neutral values. */
export function describeBonuses(bonuses: FactionBonuses): BonusLine[] {
  const lines: BonusLine[] = [];
  for (const key of Object.keys(bonuses) as (keyof FactionBonuses)[]) {
    const value = bonuses[key];
    if (typeof value === 'boolean') {
      if (value) lines.push({ key });
    } else if (value !== 1) {
      lines.push({ key, value: percent(value) });
    }
  }
  return lines;
}
