import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { levelOf, marketFee, RESOURCE_KEYS, type CityState, type ResourceAmounts, type ResourceKey } from '@nusantarax/shared';
import { hudAssets, itemIcon } from '../assets/manifest';
import { useCity } from '../city/CityContext';
import { formatClock } from '../city/hooks';
import { useAction } from '../city/panelParts';
import { newRequestKey } from '../inventory/InventoryContext';
import { formatGameDuration } from '../inventory/format';
import { FormError } from '../ui/FormError';
import { cityTradeAdvice, maxTradable, msUntilQuotaReset, noMaxReason, previewTrade, shownRate, type MarketPrefill } from './marketView';

/**
 * Ember Market panel (Phase 11D): pick what to sell and what to receive, the amount (slider and
 * field), the rate, fee and result, today's quota with the reset countdown (real time), the
 * Warehouse warning, "Isi untuk kebutuhan berikutnya" (suggestTrade) and the last trades.
 * The server decides with the same shared checkTrade.
 */
export function MarketPanel({ city, amounts, serverNow, prefill }: { city: CityState; amounts: ResourceAmounts; serverNow: number; prefill?: MarketPrefill }) {
  const { t, i18n } = useTranslation();
  const { marketTrade } = useCity();
  const { busy, error, run } = useAction();
  const [from, setFrom] = useState<ResourceKey>(prefill?.from ?? 'obsidian');
  const [to, setTo] = useState<ResourceKey>(prefill?.to ?? 'food');
  const [amount, setAmount] = useState(prefill?.amount ?? 0);
  const [key, setKey] = useState(newRequestKey);
  /** What the last trade brought in (shown where the next result will be). */
  const [received, setReceived] = useState<{ amount: number; to: ResourceKey } | null>(null);
  const num = new Intl.NumberFormat(i18n.resolvedLanguage, { maximumFractionDigits: 0 });
  const dec = new Intl.NumberFormat(i18n.resolvedLanguage, { maximumFractionDigits: 3 });
  const pct = new Intl.NumberFormat(i18n.resolvedLanguage, { style: 'percent', maximumFractionDigits: 0 });
  const level = levelOf(city.buildings, 'ember_market');
  const max = maxTradable(city, amounts, from, to);
  const check = amount > 0 ? previewTrade(city, amounts, from, to, amount) : null;
  const advice = cityTradeAdvice(city, amounts);
  const suggestion = advice.trade;
  const noMax = noMaxReason(city, amounts, from, to);
  const quotaLeft = Math.max(0, city.market.quotaValue - city.market.usedValue);
  const resetMs = msUntilQuotaReset(city, serverNow);
  const res = (r: ResourceKey) => t(`resources.${r}`);
  const pick = (setter: (r: ResourceKey) => void, current: ResourceKey, label: string) => (
    <div className="market-picker" role="radiogroup" aria-label={label}>
      {RESOURCE_KEYS.map((r) => (
        <button key={r} type="button" role="radio" aria-checked={current === r} className={`market-resource${current === r ? ' market-resource-on' : ''}`} onClick={() => setter(r)} title={res(r)}>
          <img src={itemIcon(`resource_${r}`).url} alt="" width={24} height={24} />
          <span>{res(r)}</span>
        </button>
      ))}
    </div>
  );
  const blocked = check && !check.ok ? check : null;

  return (
    <section className="panel-section market-panel">
      <h3>
        <img className="hud-icon" src={hudAssets.icons.market.url} alt="" width={20} height={20} /> {t('market.title')}
      </h3>
      <p className="hud-muted small">
        {t('market.quota', { left: num.format(quotaLeft), total: num.format(city.market.quotaValue) })} · {t('market.reset', { time: formatClock(resetMs), game: formatGameDuration(t, (resetMs / 1000) * city.timeScale) })}
      </p>
      <p className="hud-muted small">{t('market.sell')}</p>
      {pick(setFrom, from, t('market.sell'))}
      <p className="hud-muted small">{t('market.receive')}</p>
      {pick(setTo, to, t('market.receive'))}
      <label className="field">
        <span>{t('market.amount', { have: num.format(Math.floor(amounts[from])) })}</span>
        <input type="range" min={0} max={Math.max(0, max)} step={1} value={Math.min(amount, Math.max(0, max))} onChange={(e) => setAmount(Math.floor(Number(e.target.value)) || 0)} disabled={max <= 0} aria-label={t('market.amountSlider')} />
        <input type="number" className="number-input" min={0} value={amount} onChange={(e) => setAmount(Math.max(0, Math.floor(Number(e.target.value)) || 0))} />
      </label>
      <div className="market-actions">
        <button type="button" className="button button-small" disabled={max <= 0} onClick={() => setAmount(max)}>
          {t('market.fillMax')}
        </button>
        <button
          type="button"
          className="button button-small"
          disabled={!suggestion}
          onClick={() => {
            if (!suggestion) return;
            setFrom(suggestion.from);
            setTo(suggestion.to);
            setAmount(suggestion.amount);
          }}
        >
          {t('market.fillNext')}
        </button>
      </div>
      {/* v1.1.1: a disabled button always says why. */}
      {noMax && <p className="blocked-reason small">{t(`market.noMax.${noMax}`, { from: res(from), to: res(to) })}</p>}
      {!advice.trade && !(noMax === 'quota' && advice.reason === 'quota') && (
        <p className="hud-muted small" data-testid="market-no-next">
          {t(`market.noNext.${advice.reason}`, { resource: advice.resource ? res(advice.resource) : '' })}
        </p>
      )}
      <dl className="info-list">
        <dt>{t('market.rate')}</dt>
        <dd>{from === to ? '—' : t('market.rateValue', { from: res(from), rate: dec.format(shownRate(from, to, level)), to: res(to) })}</dd>
        <dt>{t('market.fee')}</dt>
        <dd>{pct.format(marketFee(level))}</dd>
        <dt>{t('market.result')}</dt>
        <dd role="status">
          {check?.ok ? (
            t('market.resultValue', { value: num.format(check.received), resource: res(to) })
          ) : received && amount === 0 ? (
            <span className="market-done">{t('market.done', { value: num.format(received.amount), resource: res(received.to) })}</span>
          ) : (
            '—'
          )}
        </dd>
      </dl>
      {blocked && (
        <p className="blocked-reason">
          {t(`marketBlocked.${blocked.reason}`, { left: num.format(blocked.quotaLeft ?? quotaLeft), max: num.format(blocked.maxAmount ?? 0), resource: res(from) })}
        </p>
      )}
      {!check && !noMax && <p className="hud-muted small">{t('market.pickAmount')}</p>}
      <button
        type="button"
        className="button button-primary"
        disabled={busy || !check?.ok}
        onClick={() =>
          void run(async () => {
            setReceived(null);
            await marketTrade(from, to, amount, key);
            if (check?.ok) setReceived({ amount: check.received, to });
            setKey(newRequestKey());
            setAmount(0);
          })
        }
      >
        {busy ? t('common.loading') : t('market.trade')}
      </button>
      <FormError messageKey={error} />
      {city.market.recent.length > 0 && (
        <>
          <h4>{t('market.history')}</h4>
          <ul className="market-history">
            {city.market.recent.map((r) => (
              <li key={`${r.at}-${r.from}-${r.to}`}>
                {t('market.historyRow', { amount: num.format(r.amount), from: res(r.from), received: num.format(r.received), to: res(r.to), ago: formatGameDuration(t, Math.max(0, (serverNow - Date.parse(r.at)) / 1000)) })}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
