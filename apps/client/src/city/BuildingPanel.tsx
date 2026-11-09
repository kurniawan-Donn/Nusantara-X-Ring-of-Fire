import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  BUILDINGS,
  cancelRefund,
  checkUpgrade,
  ECONOMY,
  FACTIONS,
  productionPerHour,
  protectedAmount,
  RESOURCE_KEYS,
  upgradeCost,
  upgradeDurationMs,
  warehouseCapacity,
  type BuildingKey,
  type CityState,
  type ResourceAmounts,
} from '@nusantarax/shared';
import { ApiError } from '../api/client';
import { FormError } from '../ui/FormError';
import { useCity } from './CityContext';
import { formatClock } from './hooks';

interface Props {
  buildingKey: BuildingKey;
  city: CityState;
  amounts: ResourceAmounts;
  serverNow: number;
  onClose: () => void;
}

interface EffectLine {
  labelKey: string;
  current: string;
  next?: string;
}

export function BuildingPanel({ buildingKey, city, amounts, serverNow, onClose }: Props) {
  const { t, i18n } = useTranslation();
  const { upgrade, cancelUpgrade } = useCity();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [confirmCancel, setConfirmCancel] = useState(false);

  const fmt = new Intl.NumberFormat(i18n.resolvedLanguage, { maximumFractionDigits: 0 });
  const config = BUILDINGS[buildingKey];
  const bonuses = FACTIONS[city.faction].bonuses;
  const level = city.buildings[buildingKey];
  const nextLevel = level + 1;
  const hasNext = nextLevel <= ECONOMY.maxBuildingLevel;
  const queued = city.queue?.buildingKey === buildingKey ? city.queue : null;
  const check = checkUpgrade({ levels: city.buildings, queueBusy: city.queue !== null, amounts }, buildingKey);

  // What this building does now vs. after the next level.
  const effects: EffectLine[] = [];
  const nextOrUndefined = (value: string) => (hasNext ? value : undefined);
  if (config.production) {
    const now = productionPerHour(buildingKey, level, bonuses);
    const next = hasNext ? productionPerHour(buildingKey, nextLevel, bonuses) : null;
    effects.push({
      labelKey: `city.effect.production.${config.production.resource}`,
      current: t('hud.perHour', { value: fmt.format(now?.perHour ?? 0) }),
      next: next ? t('hud.perHour', { value: fmt.format(next.perHour) }) : undefined,
    });
  }
  if (buildingKey === 'warehouse') {
    effects.push({
      labelKey: 'city.effect.capacity',
      current: fmt.format(warehouseCapacity(level)),
      next: nextOrUndefined(fmt.format(warehouseCapacity(nextLevel))),
    });
    effects.push({
      labelKey: 'city.effect.protected',
      current: fmt.format(protectedAmount(level)),
      next: nextOrUndefined(fmt.format(protectedAmount(nextLevel))),
    });
  }
  if (buildingKey === 'hq') {
    effects.push({ labelKey: 'city.effect.levelCap', current: String(level), next: nextOrUndefined(String(nextLevel)) });
  }
  const perLevel = config.effects?.trainingBatchPerLevel ?? config.effects?.woundedCapacityPerLevel;
  if (perLevel) {
    const labelKey = config.effects?.trainingBatchPerLevel ? 'city.effect.trainingBatch' : 'city.effect.woundedCapacity';
    effects.push({ labelKey, current: fmt.format(perLevel * level), next: nextOrUndefined(fmt.format(perLevel * nextLevel)) });
  }

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(undefined);
    try {
      await action();
      setConfirmCancel(false);
    } catch (err) {
      setError(err instanceof ApiError ? err.messageKey : 'errors.internal');
    } finally {
      setBusy(false);
    }
  }

  const cost = hasNext ? upgradeCost(buildingKey, nextLevel) : null;
  const durationMs = hasNext ? upgradeDurationMs(buildingKey, nextLevel, bonuses, city.timeScale) : 0;
  const blockedText = !check.ok
    ? t(`upgradeBlocked.${check.reason}`, { level: check.requiredHqLevel ?? 0 })
    : null;

  return (
    <aside className="panel building-panel" aria-label={t(`buildings.${buildingKey}.name`)}>
      <header className="panel-header">
        <div>
          <h2>{t(`buildings.${buildingKey}.name`)}</h2>
          <p className="hud-muted">{level > 0 ? t('city.level', { level }) : t('city.notBuilt')}</p>
        </div>
        <button type="button" className="icon-button" onClick={onClose} aria-label={t('common.close')}>
          ×
        </button>
      </header>

      <p className="building-description">{t(`buildings.${buildingKey}.description`)}</p>

      {effects.length > 0 && (
        <table className="effects">
          <thead>
            <tr>
              <th />
              <th>{t('city.now')}</th>
              {hasNext && <th>{t('city.next', { level: nextLevel })}</th>}
            </tr>
          </thead>
          <tbody>
            {effects.map((line) => (
              <tr key={line.labelKey}>
                <th scope="row">{t(line.labelKey)}</th>
                <td>{line.current}</td>
                {hasNext && <td className="effect-next">{line.next}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {queued ? (
        <section className="panel-section">
          <h3>{t('city.inProgress', { level: queued.toLevel })}</h3>
          <p className="countdown">{formatClock(Date.parse(queued.endsAt) - serverNow)}</p>
          {confirmCancel ? (
            <div className="confirm">
              <p>{t('city.cancelConfirm', { percent: Math.round(ECONOMY.cancelRefundShare * 100) })}</p>
              <div className="button-row">
                <button type="button" className="button button-danger" disabled={busy} onClick={() => void run(cancelUpgrade)}>
                  {t('city.cancelYes')}
                </button>
                <button type="button" className="button" disabled={busy} onClick={() => setConfirmCancel(false)}>
                  {t('common.back')}
                </button>
              </div>
            </div>
          ) : (
            <button type="button" className="button" onClick={() => setConfirmCancel(true)}>
              {t('city.cancel')}
            </button>
          )}
          <RefundHint city={city} />
        </section>
      ) : hasNext && cost ? (
        <section className="panel-section">
          <h3>{level === 0 ? t('city.buildCost') : t('city.upgradeCost', { level: nextLevel })}</h3>
          <ul className="cost-list">
            {RESOURCE_KEYS.filter((key) => cost[key] > 0).map((key) => {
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
          <p className="hud-muted">{t('city.duration', { time: formatClock(durationMs) })}</p>
          {blockedText && <p className="blocked-reason">{blockedText}</p>}
          <button
            type="button"
            className="button button-primary"
            disabled={!check.ok || busy}
            onClick={() => void run(() => upgrade(buildingKey))}
          >
            {busy ? t('common.loading') : level === 0 ? t('city.build') : t('city.upgradeTo', { level: nextLevel })}
          </button>
        </section>
      ) : (
        <p className="hud-muted">{t('upgradeBlocked.max_level')}</p>
      )}

      <FormError messageKey={error} />
    </aside>
  );
}

function RefundHint({ city }: { city: CityState }) {
  const { t, i18n } = useTranslation();
  if (!city.queue) return null;
  const fmt = new Intl.NumberFormat(i18n.resolvedLanguage);
  const refund = cancelRefund(upgradeCost(city.queue.buildingKey, city.queue.toLevel));
  const parts = RESOURCE_KEYS.filter((key) => refund[key] > 0).map((key) => `${fmt.format(refund[key])} ${t(`resources.${key}`)}`);
  return <p className="hud-muted small">{t('city.refundHint', { refund: parts.join(', ') })}</p>;
}
