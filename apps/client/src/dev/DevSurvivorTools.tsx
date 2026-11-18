import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { devSurvivorLedgerResponseSchema, plotById, slotsFor, type CityState, type SurvivorLedgerEntry } from '@nusantarax/shared';
import { api } from '../api/client';
import { useCity } from '../city/CityContext';
import { plotName } from '../city/plots';

/**
 * Panel Dev (Phase 11C-2): add/remove survivors, set the next natural arrival (game seconds), set the
 * workers of any instance (slot and survivor rules not checked), and read the survivor ledger.
 */
export function DevSurvivorTools({ city, busy, run, onDone }: { city: CityState; busy: boolean; run: (fn: () => Promise<unknown>) => Promise<boolean>; onDone: () => void }) {
  const { t } = useTranslation();
  const { refresh } = useCity();
  const [delta, setDelta] = useState(1);
  const [nextSeconds, setNextSeconds] = useState(60);
  const instances = city.buildings.filter((b) => slotsFor(b.key, b.level) > 0);
  const [buildingId, setBuildingId] = useState(instances[0]?.id ?? '');
  const [workers, setWorkers] = useState(1);
  const [ledger, setLedger] = useState<SurvivorLedgerEntry[] | null>(null);
  const call = (url: string, body: unknown) =>
    void run(async () => {
      await api('POST', url, null, body);
      await refresh();
      onDone();
    });

  return (
    <section className="panel-section">
      <h3>{t('dev.survivors.title')}</h3>
      <p className="hud-muted">{t('dev.survivors.state', { total: city.survivors.total, idle: city.survivors.idle, capacity: city.survivors.capacity })}</p>
      <div className="dev-row">
        <input type="number" className="number-input" min={-100} max={100} value={delta} onChange={(e) => setDelta(Math.max(-100, Math.min(100, Math.floor(Number(e.target.value)) || 0)))} aria-label={t('dev.survivors.delta')} />
        <button type="button" className="button button-small" disabled={busy || delta === 0} onClick={() => call('/api/dev/survivors', { delta })}>
          {t('dev.survivors.change')}
        </button>
      </div>
      <div className="dev-row">
        <input type="number" className="number-input" min={0} value={nextSeconds} onChange={(e) => setNextSeconds(Math.max(0, Math.floor(Number(e.target.value)) || 0))} aria-label={t('dev.survivors.nextSeconds')} />
        <button type="button" className="button button-small" disabled={busy} onClick={() => call('/api/dev/survivors/next', { inGameSeconds: nextSeconds })}>
          {t('dev.survivors.setNext')}
        </button>
        <button type="button" className="button button-small" disabled={busy} onClick={() => call('/api/dev/survivors/next', { inGameSeconds: null })}>
          {t('dev.survivors.clearNext')}
        </button>
      </div>
      {instances.length > 0 && (
        <div className="dev-row">
          <select value={buildingId} onChange={(e) => setBuildingId(e.target.value)} aria-label={t('dev.survivors.instance')}>
            {instances.map((b) => {
              const plot = plotById(b.plotId);
              return (
                <option key={b.id} value={b.id}>
                  {t('dev.survivors.instanceOption', { name: plot ? plotName(t, plot) : b.plotId, workers: b.workers, slots: slotsFor(b.key, b.level) })}
                </option>
              );
            })}
          </select>
          <input type="number" className="number-input" min={0} max={3} value={workers} onChange={(e) => setWorkers(Math.max(0, Math.min(3, Math.floor(Number(e.target.value)) || 0)))} aria-label={t('dev.survivors.workers')} />
          <button type="button" className="button button-small" disabled={busy || !buildingId} onClick={() => call('/api/dev/survivors/workers', { buildingId, workers })}>
            {t('dev.survivors.setWorkers')}
          </button>
        </div>
      )}
      <div className="dev-row">
        <button
          type="button"
          className="button button-small"
          disabled={busy}
          onClick={() => void run(async () => setLedger((await api('GET', '/api/dev/survivors/ledger', devSurvivorLedgerResponseSchema)).entries))}
        >
          {t('dev.survivors.ledger')}
        </button>
      </div>
      {ledger && (
        <ul className="dev-ledger">
          {ledger.length === 0 && <li className="hud-muted">{t('dev.survivors.ledgerEmpty')}</li>}
          {ledger.slice(0, 20).map((e, i) => (
            <li key={`${e.at}-${i}`}>{t('dev.survivors.ledgerRow', { at: new Date(e.at).toLocaleTimeString(), delta: e.delta > 0 ? `+${e.delta}` : String(e.delta), total: e.total, source: t(`dev.survivors.source.${e.source}`) })}</li>
          ))}
        </ul>
      )}
    </section>
  );
}
