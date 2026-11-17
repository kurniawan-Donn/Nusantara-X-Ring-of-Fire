import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { cancelRefund, ECONOMY, RESOURCE_KEYS, type ResourceAmounts } from '@nusantarax/shared';
import { ApiError } from '../api/client';
import { formatClock } from './hooks';

/** Cost lines with "have" hints for whatever is short. */
export function CostList({ cost, amounts }: { cost: ResourceAmounts; amounts: ResourceAmounts }) {
  const { t, i18n } = useTranslation();
  const fmt = new Intl.NumberFormat(i18n.resolvedLanguage, { maximumFractionDigits: 0 });
  const lines = RESOURCE_KEYS.filter((key) => cost[key] > 0);
  if (lines.length === 0) return <p className="hud-muted">{t('city.free')}</p>;
  return (
    <ul className="cost-list">
      {lines.map((key) => {
        const enough = Math.floor(amounts[key]) >= cost[key];
        return (
          <li key={key} className={enough ? '' : 'cost-missing'}>
            <span className={`resource-dot resource-dot-${key}`} aria-hidden="true" />
            {t(`resources.${key}`)}: <strong>{fmt.format(cost[key])}</strong>
            {!enough && <span className="hud-muted"> ({t('city.have', { value: fmt.format(Math.floor(amounts[key])) })})</span>}
          </li>
        );
      })}
    </ul>
  );
}

/** Runs an action with busy state and an i18n error key. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  async function run(action: () => Promise<unknown>): Promise<boolean> {
    setBusy(true);
    setError(undefined);
    try {
      await action();
      return true;
    } catch (err) {
      setError(err instanceof ApiError ? err.messageKey : 'errors.internal');
      return false;
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, run, setError };
}

interface QueueStatusProps {
  title: string;
  endsAt: string;
  serverNow: number;
  busy: boolean;
  onCancel: () => void;
  /** Speedup / free finish buttons (Phase 11B-2). */
  children?: ReactNode;
}

/** Countdown of a running queue item with a two-step cancel (refund share shown). */
export function QueueStatus({ title, endsAt, serverNow, busy, onCancel, children }: QueueStatusProps) {
  const { t } = useTranslation();
  const [confirming, setConfirming] = useState(false);
  return (
    <section className="panel-section">
      <h3>{title}</h3>
      <p className="countdown">{formatClock(Date.parse(endsAt) - serverNow)}</p>
      {children}
      {confirming ? (
        <div className="confirm">
          <p>{t('city.cancelConfirm', { percent: Math.round(ECONOMY.cancelRefundShare * 100) })}</p>
          <div className="button-row">
            <button type="button" className="button button-danger" disabled={busy} onClick={onCancel}>
              {t('city.cancelYes')}
            </button>
            <button type="button" className="button" disabled={busy} onClick={() => setConfirming(false)}>
              {t('common.back')}
            </button>
          </div>
        </div>
      ) : (
        <button type="button" className="button" onClick={() => setConfirming(true)}>
          {t('city.cancel')}
        </button>
      )}
    </section>
  );
}

/** What a cancel would give back for an item that cost `cost`. */
export function RefundHint({ cost }: { cost: ResourceAmounts }) {
  const { t, i18n } = useTranslation();
  const fmt = new Intl.NumberFormat(i18n.resolvedLanguage);
  const refund = cancelRefund(cost);
  const parts = RESOURCE_KEYS.filter((key) => refund[key] > 0).map((key) => `${fmt.format(refund[key])} ${t(`resources.${key}`)}`);
  if (parts.length === 0) return null;
  return <p className="hud-muted small">{t('city.refundHint', { refund: parts.join(', ') })}</p>;
}
