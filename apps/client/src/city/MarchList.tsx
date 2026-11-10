import { useTranslation } from 'react-i18next';
import { gatherElapsedMs, gatheredAfter, positionAt, type CityState, type MarchView } from '@nusantarax/shared';
import { useCity } from './CityContext';
import { formatClock } from './hooks';
import { useAction } from './panelParts';
import { FormError } from '../ui/FormError';

interface Props {
  city: CityState;
  serverNow: number;
  /** Show this (fractional) tile on the map. */
  onFocus: (tile: { x: number; y: number }) => void;
}

/** Where a march is right now (gathering marches stand at their target). */
export function marchPosition(march: MarchView, serverNow: number): { x: number; y: number } {
  if (march.status === 'gathering') return march.target;
  return positionAt(march.path, march.times, serverNow - Date.parse(march.startsAt));
}

/** Active marches: status, countdown, gathering progress, recall, click to jump on the map. */
export function MarchList({ city, serverNow, onFocus }: Props) {
  const { t, i18n } = useTranslation();
  const { recallMarch } = useCity();
  const { busy, error, run } = useAction();
  const fmt = new Intl.NumberFormat(i18n.resolvedLanguage);
  if (city.marches.length === 0) return null;

  return (
    <div className="march-list">
      {city.marches.map((march) => {
        const remaining = Date.parse(march.endsAt) - serverNow;
        const gathered =
          march.status === 'gathering' && march.gather?.startedAt && march.gather.amount !== null
            ? gatheredAfter(
                gatherElapsedMs(
                  Date.parse(march.gather.startedAt),
                  serverNow,
                  march.gather.pauses.map((p) => ({ from: Date.parse(p.from), to: Date.parse(p.to) })),
                ),
                march.gather.level,
                city.timeScale,
                march.gather.amount,
                march.gather.multiplier,
              )
            : null;
        return (
          <div key={march.id} className="queue march-row">
            <button type="button" className="march-focus" onClick={() => onFocus(marchPosition(march, serverNow))}>
              <span className="queue-title">
                {t(`march.kind.${march.kind}`)} → ({march.target.x}, {march.target.y}) · {t(`march.status.${march.status}`)}
                {gathered !== null && march.gather && (
                  <span className="hud-muted">
                    {' '}
                    · {fmt.format(gathered)} / {fmt.format(march.gather.amount ?? 0)} {t(`resources.${march.gather.resource}`)}
                  </span>
                )}
                {march.wounded.length > 0 && (
                  <span className="hud-muted"> · {t('march.wounded', { count: march.wounded.reduce((sum, s) => sum + s.count, 0) })}</span>
                )}
              </span>
              <span className="queue-time">
                {march.status === 'garrison' ? t('march.stationed') : remaining > 0 ? formatClock(remaining) : t('city.queue.finishing')}
              </span>
            </button>
            {march.status !== 'returning' && (
              <button type="button" className="button button-small" disabled={busy} onClick={() => void run(() => recallMarch(march.id))}>
                {t('march.recall')}
              </button>
            )}
          </div>
        );
      })}
      <FormError messageKey={error} />
    </div>
  );
}
