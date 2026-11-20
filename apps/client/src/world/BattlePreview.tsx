import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BATTLE_PREVIEW, battlePreviewResponseSchema, type BattlePreviewResponse, type TilePoint, type UnitStack } from '@nusantarax/shared';
import { api, ApiError } from '../api/client';
import { formatGameDuration } from '../inventory/format';

/**
 * Win-chance indicator in the attack panel (Phase 11C-UI): asks the server 300 ms after the troops
 * change. Camps use their public garrison; cities and fortresses only the player's own latest scout
 * report of that target ("Tidak diketahui, intai dulu" otherwise). The age is real time ("3 j lalu").
 */
export function BattlePreview({ target, troops, serverNow }: { target: TilePoint; troops: readonly UnitStack[]; serverNow: number }) {
  const { t, i18n } = useTranslation();
  const [result, setResult] = useState<BattlePreviewResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const request = useMemo(() => JSON.stringify({ target, troops: troops.filter((s) => s.count > 0) }), [target, troops]);

  useEffect(() => {
    const body = JSON.parse(request) as { target: TilePoint; troops: UnitStack[] };
    if (body.troops.length === 0) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      api('POST', '/api/marches/battle-preview', battlePreviewResponseSchema, body)
        .then((r) => {
          if (cancelled) return;
          setResult(r);
          setError(null);
        })
        .catch((err: unknown) => {
          if (cancelled) return;
          setResult(null);
          setError(err instanceof ApiError ? err.messageKey : 'errors.internal');
        });
    }, BATTLE_PREVIEW.debounceMs);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [request]);

  const pct = new Intl.NumberFormat(i18n.resolvedLanguage, { style: 'percent', maximumFractionDigits: 0 });
  const num = new Intl.NumberFormat(i18n.resolvedLanguage, { maximumFractionDigits: 0 });
  const range = ([a, b]: [number, number]) => (a === b ? num.format(a) : t('battlePreview.range', { min: num.format(a), max: num.format(b) }));

  if (!troops.some((s) => s.count > 0)) return null;
  if (error) return <p className="hud-muted small">{t(error)}</p>;
  if (!result) return null;
  if (!result.known) return <p className="battle-preview battle-preview-unknown">{t('battlePreview.unknown')}</p>;
  const age = result.scoutedAt ? Math.max(0, Math.round((serverNow - Date.parse(result.scoutedAt)) / 1000)) : 0;
  return (
    <section className={`battle-preview battle-preview-${result.label}`} aria-live="polite">
      <p className="battle-preview-label">
        {t(`battlePreview.label.${result.label}`)} <span className="hud-muted">{t('battlePreview.winShare', { share: pct.format(result.winShare ?? 0) })}</span>
      </p>
      {result.dead && result.wounded && <p className="hud-muted small">{t('battlePreview.losses', { dead: range(result.dead), wounded: range(result.wounded) })}</p>}
      <p className="hud-muted small">{result.basis === 'config' ? t('battlePreview.basisCamp') : age < 60 ? t('battlePreview.basisScoutNow') : t('battlePreview.basisScout', { time: formatGameDuration(t, age) })}</p>
      {result.stale && <p className="march-warning small">{t('battlePreview.stale')}</p>}
    </section>
  );
}
