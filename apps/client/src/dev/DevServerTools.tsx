import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { devMetricsSchema, type DevMetrics } from '@nusantarax/shared';
import { api } from '../api/client';
import { useCity } from '../city/CityContext';
import { useAction } from '../city/panelParts';
import { FormError } from '../ui/FormError';

const METRICS_REFRESH_MS = 5000;

/**
 * Dev panel section (Phase 8): finish my city's timers, spawn an Ash Walker camp on a tile,
 * the (disabled until Phase 9) eruption trigger, and a live summary of the server metrics.
 */
export function DevServerTools() {
  const { t, i18n } = useTranslation();
  const { refresh } = useCity();
  const { busy, error, run } = useAction();
  const [camp, setCamp] = useState({ x: '', y: '', level: 3 });
  const [message, setMessage] = useState<string | null>(null);
  const [metrics, setMetrics] = useState<DevMetrics | null>(null);
  const fmt = new Intl.NumberFormat(i18n.resolvedLanguage, { maximumFractionDigits: 1 });

  useEffect(() => {
    let active = true;
    const load = () =>
      api('GET', '/api/dev/metrics', devMetricsSchema).then(
        (m) => active && setMetrics(m),
        () => undefined,
      );
    void load();
    const timer = setInterval(() => void load(), METRICS_REFRESH_MS);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  return (
    <section className="panel-section">
      <h3>{t('dev.panel.server')}</h3>
      <div className="dev-row">
        <button
          type="button"
          className="button button-small"
          disabled={busy}
          onClick={() =>
            void run(async () => {
              await api('POST', '/api/dev/city/finish', null);
              await refresh();
              setMessage(t('dev.panel.done'));
            })
          }
        >
          {t('dev.panel.finishTimers')}
        </button>
        <button type="button" className="button button-small" disabled title={t('dev.panel.eruptionLater')}>
          {t('dev.panel.eruption')}
        </button>
      </div>
      <div className="dev-row">
        <input className="number-input" placeholder={t('dev.panel.x')} value={camp.x} onChange={(e) => setCamp({ ...camp, x: e.target.value })} aria-label={t('dev.panel.x')} />
        <input className="number-input" placeholder={t('dev.panel.y')} value={camp.y} onChange={(e) => setCamp({ ...camp, y: e.target.value })} aria-label={t('dev.panel.y')} />
        <label className="dev-field">
          {t('dev.panel.campLevel')}
          <input
            type="number"
            className="number-input"
            min={1}
            max={8}
            value={camp.level}
            onChange={(e) => setCamp({ ...camp, level: Math.max(1, Math.min(8, Math.floor(Number(e.target.value)) || 1)) })}
          />
        </label>
        <button
          type="button"
          className="button button-small"
          disabled={busy}
          onClick={() =>
            void run(async () => {
              await api('POST', '/api/dev/camps', null, { x: Number(camp.x), y: Number(camp.y), level: camp.level });
              setMessage(t('dev.panel.campSpawned', { x: camp.x, y: camp.y }));
            })
          }
        >
          {t('dev.panel.spawnCamp')}
        </button>
      </div>
      {metrics && (
        <dl className="info-list dev-metrics">
          <dt>{t('dev.metrics.requests')}</dt>
          <dd>{fmt.format(metrics.requestsPerMinute)}</dd>
          <dt>{t('dev.metrics.tick')}</dt>
          <dd className={metrics.tick.lastMinute.maxMs > 200 ? 'blocked-reason' : undefined}>
            {t('dev.metrics.avgMax', { avg: fmt.format(metrics.tick.lastMinute.avgMs), max: fmt.format(metrics.tick.lastMinute.maxMs) })}
            {metrics.tick.slowTicks > 0 && <> · {t('dev.metrics.slow', { count: metrics.tick.slowTicks })}</>}
          </dd>
          <dt>{t('dev.metrics.catchUp')}</dt>
          <dd>
            {t('dev.metrics.avgMax', { avg: fmt.format(metrics.catchUp.lastMinute.avgMs), max: fmt.format(metrics.catchUp.lastMinute.maxMs) })} ·{' '}
            {t('dev.metrics.runs', { count: metrics.catchUp.lastMinute.count })}
          </dd>
          <dt>{t('dev.metrics.marches')}</dt>
          <dd>
            {fmt.format(metrics.activeMarches)}
            {Object.keys(metrics.marches).length > 0 && (
              <span className="hud-muted"> ({Object.entries(metrics.marches).map(([status, n]) => `${t(`march.status.${status}`)} ${n}`).join(', ')})</span>
            )}
          </dd>
          <dt>{t('dev.metrics.players')}</dt>
          <dd>{t('dev.metrics.playersValue', { players: metrics.players, bots: metrics.bots })}</dd>
        </dl>
      )}
      {message && <p className="hud-muted small">{message}</p>}
      <FormError messageKey={error} />
    </section>
  );
}
