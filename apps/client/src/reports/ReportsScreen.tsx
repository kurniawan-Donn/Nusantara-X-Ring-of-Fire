import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FACTIONS, RESOURCE_KEYS, reportsResponseSchema, type Report } from '@nusantarax/shared';
import { api, ApiError } from '../api/client';
import { useCity } from '../city/CityContext';
import { FormError } from '../ui/FormError';

/** Gather and scout reports (newest first). Opening one marks it read. */
export function ReportsScreen({ onShowOnMap }: { onShowOnMap: (tile: { x: number; y: number }) => void }) {
  const { t, i18n } = useTranslation();
  const { refresh } = useCity();
  const [reports, setReports] = useState<Report[] | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [error, setError] = useState<string>();
  const dateFmt = new Intl.DateTimeFormat(i18n.resolvedLanguage, { dateStyle: 'short', timeStyle: 'medium' });

  const load = useCallback(async () => {
    try {
      const response = await api('GET', '/api/reports', reportsResponseSchema);
      setReports(response.reports);
    } catch (err) {
      setError(err instanceof ApiError ? err.messageKey : 'errors.internal');
    }
  }, []);

  useEffect(() => {
    let active = true;
    api('GET', '/api/reports', reportsResponseSchema).then(
      (response) => {
        if (active) setReports(response.reports);
      },
      (err: unknown) => {
        if (active) setError(err instanceof ApiError ? err.messageKey : 'errors.internal');
      },
    );
    return () => {
      active = false;
    };
  }, []);

  async function open(report: Report) {
    setOpenId(report.id);
    if (report.read) return;
    try {
      await api('POST', `/api/reports/${encodeURIComponent(report.id)}/read`, null);
      setReports((list) => list?.map((r) => (r.id === report.id ? { ...r, read: true } : r)) ?? list);
      await refresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.messageKey : 'errors.internal');
    }
  }

  const opened = reports?.find((r) => r.id === openId) ?? null;

  return (
    <div className="screen screen-overlay reports-screen">
      <div className="reports-layout">
        <section className="panel reports-list">
          <header className="panel-header">
            <h2>{t('reports.title')}</h2>
            <button type="button" className="button button-small" onClick={() => void load()}>
              {t('reports.refresh')}
            </button>
          </header>
          {reports === null ? (
            <p className="hud-muted">{t('common.loading')}</p>
          ) : reports.length === 0 ? (
            <p className="hud-muted">{t('reports.empty')}</p>
          ) : (
            <ul>
              {reports.map((report) => (
                <li key={report.id}>
                  <button
                    type="button"
                    className={`report-item${report.read ? '' : ' report-unread'}${report.id === openId ? ' report-open' : ''}`}
                    onClick={() => void open(report)}
                  >
                    <strong>{t(`reports.kind.${report.data.kind}`)}</strong>
                    <span>{t('world.coords', report.data.target)} · {t(`zones.${report.data.zone}`)}</span>
                    <span className="hud-muted small">{dateFmt.format(new Date(report.createdAt))}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <FormError messageKey={error} />
        </section>

        <section className="panel report-detail">
          {!opened ? (
            <p className="hud-muted">{t('reports.pick')}</p>
          ) : (
            <>
              <header className="panel-header">
                <div>
                  <h2>{t(`reports.kind.${opened.data.kind}`)}</h2>
                  <p className="hud-muted">
                    {t('world.coords', opened.data.target)} · {t(`zones.${opened.data.zone}`)} · {dateFmt.format(new Date(opened.createdAt))}
                  </p>
                </div>
                <button type="button" className="button button-small" onClick={() => onShowOnMap(opened.data.target)}>
                  {t('reports.showOnMap')}
                </button>
              </header>
              <ReportBody report={opened} />
            </>
          )}
        </section>
      </div>
    </div>
  );
}

function ReportBody({ report }: { report: Report }) {
  const { t, i18n } = useTranslation();
  const fmt = new Intl.NumberFormat(i18n.resolvedLanguage);
  const data = report.data;

  if (data.kind === 'gather') {
    return (
      <dl className="info-list">
        <dt>{t('reports.gather.point')}</dt>
        <dd>{t('world.resourcePoint', { resource: t(`resources.${data.resource}`), level: data.level })}</dd>
        <dt>{t('reports.gather.delivered')}</dt>
        <dd>
          {fmt.format(data.amount)} {t(`resources.${data.resource}`)}
        </dd>
        <dt>{t('reports.troops')}</dt>
        <dd>{data.troops.map((s) => `${fmt.format(s.count)} ${t(`units.${s.unitType}.name`)} T${s.tier}`).join(', ')}</dd>
        {data.recalled && (
          <>
            <dt />
            <dd className="hud-muted">{t('reports.gather.recalled')}</dd>
          </>
        )}
        {data.pointGone && (
          <>
            <dt />
            <dd className="hud-muted">{t('reports.gather.pointGone')}</dd>
          </>
        )}
      </dl>
    );
  }

  return (
    <>
      <p className="hud-muted small">{t('reports.scout.estimates')}</p>
      <dl className="info-list">
        <dt>{t('world.terrain')}</dt>
        <dd>{t(`terrain.${data.terrain}`)}</dd>
      </dl>
      {data.city && (
        <section className="panel-section">
          <h3>
            {data.city.username} {data.city.isBot && <span className="badge badge-bot">{t('labels.bot')}</span>}{' '}
            <span className="badge" style={{ background: FACTIONS[data.city.faction].color }}>
              {t(`factions.${data.city.faction}.name`)}
            </span>
          </h3>
          <dl className="info-list">
            <dt>{t('reports.troops')}</dt>
            <dd>
              {data.city.troops.length === 0
                ? t('reports.scout.noTroops')
                : data.city.troops.map((s) => `~${fmt.format(s.count)} ${t(`units.${s.unitType}.name`)} T${s.tier}`).join(', ')}
            </dd>
            {RESOURCE_KEYS.map((key) => (
              <div key={key} className="info-pair">
                <dt>{t(`resources.${key}`)}</dt>
                <dd>~{fmt.format(data.city!.resources[key])}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
      {data.resourceNode && (
        <section className="panel-section">
          <h3>{t('world.resourcePoint', { resource: t(`resources.${data.resourceNode.resource}`), level: data.resourceNode.level })}</h3>
          <p>~{t('world.remaining', { amount: fmt.format(data.resourceNode.amount), max: '?' })}</p>
        </section>
      )}
      {data.fortress && (
        <section className="panel-section">
          <h3>{t('world.fortress', { zone: t(`zones.${data.fortress.zone}`) })}</h3>
          <p>
            <span className="badge badge-npc">{t('labels.npc')}</span> {t('reports.scout.garrisonUnknown')}
          </p>
        </section>
      )}
      {!data.city && !data.resourceNode && !data.fortress && <p className="hud-muted">{t('world.empty')}</p>}
    </>
  );
}
