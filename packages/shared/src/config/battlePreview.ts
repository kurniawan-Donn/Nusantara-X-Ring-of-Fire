/**
 * Win-chance indicator (Phase 11C-UI, plan 2, decision K3). Labels from the deterministic scenarios
 * of formulas/battlePreview.ts. DESIGN-TODO: review the formula and labels with the v1.3 military rework.
 */
export const BATTLE_PREVIEW = {
  /** "Mudah": won in every scenario with the largest losses (dead + wounded) below this share. */
  easyMaxLossShare: 0.2,
  /** "Sulit" also when won everywhere but the largest losses are above this share. */
  hardMinLossShare: 0.5,
  /** Scout data older than this many GAME milliseconds gets the "may have changed" warning. */
  staleAfterGameMs: 2 * 3_600_000,
  /** Server: cache per (player, target, troops, scout report) and rate limit. */
  cacheMs: 30_000,
  rateLimit: { requests: 20, windowMs: 10_000 },
  /** Client: wait this long after the troops change before asking. */
  debounceMs: 300,
} as const;

export const BATTLE_PREVIEW_LABELS = ['impossible', 'hard', 'medium', 'easy'] as const;
export type BattlePreviewLabel = (typeof BATTLE_PREVIEW_LABELS)[number];
