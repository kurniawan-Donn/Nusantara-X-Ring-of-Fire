import type { BattlePreviewResponse, CityState } from '@nusantarax/shared';

/** What the attack panel says about an attack (v1.1.1), pure: the win sentence and the bed warning. */

export const WIN_SENTENCES = ['lose', 'maybe', 'win', 'winNoLoss', 'winScouted', 'winScoutedNoLoss'] as const;
export const BED_WARNINGS = ['none', 'building', 'short'] as const;

/** i18n key (`battlePreview.sentence.*`) of the win sentence, and its numbers. */
export function winSentence(preview: BattlePreviewResponse): { key: (typeof WIN_SENTENCES)[number]; winShare: number; loss: number } | null {
  if (!preview.known || preview.winShare === undefined) return null;
  const winShare = preview.winShare;
  const loss = preview.lossShare?.[1] ?? 0;
  if (winShare <= 0) return { key: 'lose', winShare, loss };
  if (winShare < 1) return { key: 'maybe', winShare, loss };
  // "Certain" only against a public camp garrison; a scouted enemy may have changed since.
  if (preview.basis === 'scout') return { key: loss > 0 ? 'winScouted' : 'winScoutedNoLoss', winShare, loss };
  return { key: loss > 0 ? 'win' : 'winNoLoss', winShare, loss };
}

export interface BedWarning {
  /** none = no Hospital; building = the first level is still being built; short = fewer free beds than expected wounded. */
  kind: (typeof BED_WARNINGS)[number];
  /** Free beds once the wounded already on their way home have arrived. */
  free: number;
  wounded: number;
}

/**
 * The red warning: only when wounded units would really find no bed. `wounded` = the largest
 * estimate of the preview; null = enemy unknown (then only a missing Hospital is certain enough).
 */
export function bedWarning(city: Pick<CityState, 'buildings' | 'hospital' | 'marches'>, wounded: number | null): BedWarning | null {
  const hospital = city.buildings.find((b) => b.key === 'field_hospital');
  const comingHome = city.marches.reduce((n, m) => n + m.wounded.reduce((s, w) => s + w.count, 0), 0);
  const free = Math.max(0, city.hospital.capacity - city.hospital.used - comingHome);
  if (wounded === 0) return null;
  if (!hospital || hospital.level < 1) return { kind: hospital ? 'building' : 'none', free: 0, wounded: wounded ?? 0 };
  return wounded !== null && wounded > free ? { kind: 'short', free, wounded } : null;
}
