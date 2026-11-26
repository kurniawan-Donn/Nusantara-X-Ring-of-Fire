import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { devMarketLedgerResponseSchema, type CityState } from '@nusantarax/shared';
import { api } from '../api/client';
import { useCity } from '../city/CityContext';

type Ledger = ReturnType<typeof devMarketLedgerResponseSchema.parse>;

/** Panel Dev (Phase 11D): Ember Market level, reset today's quota, game day, ledger. */
export function DevMarketTools({ city, busy, run, onDone }: { city: CityState; busy: boolean; run: (fn: () => Promise<unknown>) => Promise<boolean>; onDone: () => void }) {
  const { t } = useTranslation();
  const { refresh } = useCity();
  const [level, setLevel] = useState(Math.max(1, city.market.level));
  const [ledger, setLedger] = useState<Ledger | null>(null);
  const call = (method: 'POST', url: string, body?: unknown) =>
    void run(async () => {
      await api(method, url, null, body);
      await refresh();
      onDone();
    });

  return (
    <section className="panel-section">
      <h3>{t('dev.market.title')}</h3>
      <p className="hud-muted">{t('dev.market.state', { level: city.market.level, used: Math.round(city.market.usedValue), quota: Math.round(city.market.quotaValue), day: city.market.gameDay })}</p>
      <div className="dev-row">
        <input type="number" className="number-input" min={0} max={10} value={level} onChange={(e) => setLevel(Math.max(0, Math.min(10, Math.floor(Number(e.target.value)) || 0)))} aria-label={t('dev.market.level')} />
        <button type="button" className="button button-small" disabled={busy} onClick={() => call('POST', '/api/dev/city/building', { plotId: 'ember_market', level })}>
          {t('dev.market.setLevel')}
        </button>
        <button type="button" className="button button-small" disabled={busy} onClick={() => call('POST', '/api/dev/market/reset')}>
          {t('dev.market.reset')}
        </button>
        <button type="button" className="button button-small" disabled={busy} onClick={() => void run(async () => setLedger(await api('GET', '/api/dev/market/ledger', devMarketLedgerResponseSchema)))}>
          {t('dev.market.ledger')}
        </button>
      </div>
      {ledger && (
        <ul className="dev-ledger">
          {ledger.entries.length === 0 && <li className="hud-muted">{t('dev.market.ledgerEmpty')}</li>}
          {ledger.entries.slice(0, 20).map((e, i) => (
            <li key={`${e.at}-${i}`}>
              {t('dev.market.ledgerRow', { day: e.gameDay, amount: e.amount, from: t(`resources.${e.from}`), received: e.received, to: t(`resources.${e.to}`), value: Math.round(e.value), fee: Math.round(e.feeValue) })}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
