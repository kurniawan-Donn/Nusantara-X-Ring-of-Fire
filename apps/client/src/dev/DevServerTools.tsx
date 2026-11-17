import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { devMetricsSchema, type DevMetrics } from '@nusantarax/shared';
import { api } from '../api/client';
import { useCity } from '../city/CityContext';
import { eruptionNow, formatClock, useServerNow } from '../city/hooks';
import { useAction } from '../city/panelParts';
import { FormError } from '../ui/FormError';
import { FpsMeter } from './FpsMeter';

const METRICS_REFRESH_MS = 5000;

/**
 * Dev panel section (Phase 8): finish my city's timers, spawn an Ash Walker camp on a tile,
 * trigger a Ring of Fire eruption (Phase 9, optionally skipping the warning) with the current
 * stage and countdown, and a live summary of the server metrics.
 */
export function DevServerTools() {
  const { t, i18n } = useTranslation();
  const { refresh, city, clockOffsetMs } = useCity();
  const { busy, error, run } = useAction();
  const [skipWarning, setSkipWarning] = useState(false);
  const serverNow = useServerNow(clockOffsetMs, 500);
  const eruption = city ? eruptionNow(city.eruption, serverNow) : null;
  // The server refuses while a warning or eruption runs (409 eruption_active).
  const eruptionBusy = eruption?.stage === 'warning' || eruption?.stage === 'eruption';
  const [camp, setCamp] = useState({ x: '', y: '', level: 3 });
  const [staminaInput, setStaminaInput] = useState('0');
  // Phase 11B-2: game minutes left to set on a queue.
  const [queueTarget, setQueueTarget] = useState<'build-1' | 'build-2' | 'train' | 'heal'>('build-1');
  const [queueMinutes, setQueueMinutes] = useState('4');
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
      <FpsMeter />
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
      </div>
      <div className="dev-row">
        <label className="dev-field">
          {t('dev.queue.label')}
          <select value={queueTarget} onChange={(e) => setQueueTarget(e.target.value as typeof queueTarget)} aria-label={t('dev.queue.label')}>
            <option value="build-1">{t('dev.queue.build', { slot: 1 })}</option>
            <option value="build-2">{t('dev.queue.build', { slot: 2 })}</option>
            <option value="train">{t('dev.queue.train')}</option>
            <option value="heal">{t('dev.queue.heal')}</option>
          </select>
        </label>
        <label className="dev-field">
          {t('dev.queue.minutes')}
          <input type="number" className="number-input" min={0} value={queueMinutes} onChange={(e) => setQueueMinutes(e.target.value)} aria-label={t('dev.queue.minutes')} />
        </label>
        <button
          type="button"
          className="button button-small"
          disabled={busy}
          onClick={() =>
            void run(async () => {
              const queue = queueTarget === 'train' ? { kind: 'train' } : queueTarget === 'heal' ? { kind: 'heal' } : { kind: 'build', slot: queueTarget === 'build-1' ? 1 : 2 };
              await api('POST', '/api/dev/city/queue-remaining', null, { queue, remainingGameSeconds: Math.round((Number(queueMinutes) || 0) * 60) });
              await refresh();
              setMessage(t('dev.panel.done'));
            })
          }
        >
          {t('dev.queue.set')}
        </button>
      </div>
      <div className="dev-row">
        <button
          type="button"
          className="button button-small"
          disabled={busy || !city}
          onClick={() =>
            void run(async () => {
              await api('POST', '/api/dev/city/second-queue', null, { unlocked: !city?.secondQueueUnlocked });
              await refresh();
              setMessage(t('dev.panel.done'));
            })
          }
        >
          {t(city?.secondQueueUnlocked ? 'dev.queue.closeSecond' : 'dev.queue.openSecond')}
        </button>
      </div>
      <div className="dev-row">
        <label className="dev-field">
          {t('dev.stamina.label')}
          <input type="number" className="number-input" min={0} value={staminaInput} onChange={(e) => setStaminaInput(e.target.value)} aria-label={t('dev.stamina.label')} />
        </label>
        <button
          type="button"
          className="button button-small"
          disabled={busy}
          onClick={() =>
            void run(async () => {
              await api('POST', '/api/dev/stamina', null, { value: Number(staminaInput) || 0 });
              await refresh();
              setMessage(t('dev.panel.done'));
            })
          }
        >
          {t('dev.stamina.set')}
        </button>
      </div>
      <div className="dev-row">
        <button
          type="button"
          className="button button-small"
          disabled={busy || eruptionBusy}
          onClick={() =>
            void run(async () => {
              await api('POST', '/api/dev/eruption', null, { skipWarning });
              await refresh();
              setMessage(t(skipWarning ? 'dev.panel.eruptionStarted' : 'dev.panel.eruptionWarned'));
            })
          }
        >
          {t('dev.panel.eruption')}
        </button>
        <label className="dev-field">
          <input type="checkbox" checked={skipWarning} onChange={(e) => setSkipWarning(e.target.checked)} />
          {t('dev.panel.skipWarning')}
        </label>
      </div>
      {city && (
        <p className="hud-muted small" data-testid="dev-eruption-stage">
          {t('dev.panel.eruptionStage', {
            stage: t(`eruption.stage.${eruption?.stage ?? 'idle'}`),
            time: eruption?.endsAt
              ? formatClock(eruption.endsAt - serverNow)
              : eruption?.next
                ? formatClock(eruption.next.warningAt - serverNow)
                : '—',
          })}
        </p>
      )}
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
