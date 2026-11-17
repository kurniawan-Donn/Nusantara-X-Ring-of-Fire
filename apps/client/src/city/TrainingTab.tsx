import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  levelOf,
  checkTraining,
  isTierAllowed,
  RESOURCE_KEYS,
  TIER_RULES,
  TIERS,
  trainingCost,
  trainingCostPerUnit,
  trainingDurationMs,
  UNIT_TYPES,
  unitPower,
  unitStats,
  type CityState,
  type ResourceAmounts,
  type Tier,
  type UnitType,
} from '@nusantarax/shared';
import { FormError } from '../ui/FormError';
import { useCity } from './CityContext';
import { formatClock } from './hooks';
import { CostList, QueueStatus, RefundHint, useAction } from './panelParts';
import { QueueActions } from './QueueActions';

interface Props {
  city: CityState;
  amounts: ResourceAmounts;
  serverNow: number;
}

/** Largest batch the player can pay for right now. */
function affordableCount(unitType: UnitType, tier: Tier, amounts: ResourceAmounts): number {
  const perUnit = trainingCostPerUnit(unitType, tier);
  let max = Number.POSITIVE_INFINITY;
  for (const key of RESOURCE_KEYS) if (perUnit[key] > 0) max = Math.min(max, Math.floor(Math.floor(amounts[key]) / perUnit[key]));
  return Number.isFinite(max) ? max : 0;
}

export function TrainingTab({ city, amounts, serverNow }: Props) {
  const { t, i18n } = useTranslation();
  const { train, cancelTraining } = useCity();
  const { busy, error, run } = useAction();
  const [unitType, setUnitType] = useState<UnitType>('infantry');
  const [tier, setTier] = useState<Tier>(1);
  const [count, setCount] = useState(10);

  const fmt = new Intl.NumberFormat(i18n.resolvedLanguage, { maximumFractionDigits: 1 });
  const barracksLevel = levelOf(city.buildings, 'barracks');
  const effectiveTier: Tier = isTierAllowed(unitType, tier) ? tier : 1;
  const request = { unitType, tier: effectiveTier, count };
  const check = checkTraining({ barracksLevel, queueBusy: city.trainingQueue !== null, amounts }, request);
  const batchLimit = check.batchLimit;
  const maxAffordable = Math.min(batchLimit, affordableCount(unitType, effectiveTier, amounts));
  const sliderMax = Math.max(1, batchLimit);
  const stats = unitStats(unitType, effectiveTier);
  const queued = city.trainingQueue;

  const blockedText = !check.ok
    ? t(`trainingBlocked.${check.reason}`, { level: check.requiredBarracksLevel ?? 0, limit: batchLimit })
    : null;

  return (
    <>
      {queued && (
        <>
          <QueueStatus
            title={t('military.queue.training', { count: queued.count, name: t(`units.${queued.unitType}.name`), tier: queued.tier })}
            endsAt={queued.endsAt}
            serverNow={serverNow}
            busy={busy}
            onCancel={() => void run(cancelTraining)}
          >
            <QueueActions city={city} queue={{ kind: 'train' }} serverNow={serverNow} />
          </QueueStatus>
          <RefundHint cost={trainingCost(queued.unitType, queued.tier, queued.count)} />
        </>
      )}

      <section className="panel-section">
        <h3>{t('military.chooseUnit')}</h3>
        <div className="unit-grid" role="radiogroup">
          {UNIT_TYPES.map((type) => (
            <button
              key={type}
              type="button"
              role="radio"
              aria-checked={unitType === type}
              className="unit-card"
              onClick={() => setUnitType(type)}
            >
              <strong>{t(`units.${type}.name`)}</strong>
              <span className="hud-muted small">{t(`units.${type}.type`)}</span>
            </button>
          ))}
        </div>

        <div className="tier-row" role="radiogroup" aria-label={t('military.tier')}>
          {TIERS.map((value) => {
            const allowed = isTierAllowed(unitType, value);
            const locked = barracksLevel < TIER_RULES[value].barracksLevel;
            return (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={effectiveTier === value}
                className="lang-button"
                disabled={!allowed}
                title={
                  !allowed
                    ? t('trainingBlocked.scout_tier')
                    : locked
                      ? t('trainingBlocked.tier_locked', { level: TIER_RULES[value].barracksLevel })
                      : undefined
                }
                onClick={() => setTier(value)}
              >
                {locked && allowed ? '🔒 ' : ''}T{value}
              </button>
            );
          })}
        </div>

        <p className="hud-muted small">{t(`units.${unitType}.description`)}</p>
        <dl className="stat-grid">
          <dt>{t('military.stats.attack')}</dt>
          <dd>{fmt.format(stats.attack)}</dd>
          <dt>{t('military.stats.defense')}</dt>
          <dd>{fmt.format(stats.defense)}</dd>
          <dt>{t('military.stats.hp')}</dt>
          <dd>{fmt.format(stats.hp)}</dd>
          <dt>{t('military.stats.speed')}</dt>
          <dd>{fmt.format(stats.speed)}</dd>
          <dt>{t('military.stats.carry')}</dt>
          <dd>{fmt.format(stats.carry)}</dd>
          <dt>{t('military.stats.power')}</dt>
          <dd>{fmt.format(unitPower(unitType, effectiveTier))}</dd>
        </dl>
      </section>

      <section className="panel-section">
        <h3>{t('military.amount', { limit: batchLimit })}</h3>
        <div className="amount-row">
          <input
            type="range"
            min={1}
            max={sliderMax}
            value={Math.min(count, sliderMax)}
            onChange={(event) => setCount(Number(event.target.value))}
            aria-label={t('military.amountLabel')}
          />
          <input
            type="number"
            className="number-input"
            min={1}
            max={sliderMax}
            value={count}
            onChange={(event) => setCount(Math.max(0, Math.floor(Number(event.target.value) || 0)))}
            aria-label={t('military.amountLabel')}
          />
          <button type="button" className="button button-small" disabled={maxAffordable < 1} onClick={() => setCount(maxAffordable)}>
            {t('military.max', { value: maxAffordable })}
          </button>
        </div>
        <CostList cost={trainingCost(unitType, effectiveTier, Math.max(0, count))} amounts={amounts} />
        <p className="hud-muted">
          {t('city.duration', { time: formatClock(trainingDurationMs(unitType, effectiveTier, Math.max(0, count), city.timeScale)) })}
        </p>
        {blockedText && <p className="blocked-reason">{blockedText}</p>}
        <button type="button" className="button button-primary" disabled={!check.ok || busy} onClick={() => void run(() => train(request))}>
          {busy ? t('common.loading') : t('military.train', { count, name: t(`units.${unitType}.name`) })}
        </button>
      </section>

      <FormError messageKey={error} />
    </>
  );
}
