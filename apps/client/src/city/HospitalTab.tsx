import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  checkHealing,
  healingCost,
  healingDurationMs,
  isTierAllowed,
  TIERS,
  UNIT_TYPES,
  type CityState,
  type ResourceAmounts,
  type Tier,
  type UnitStack,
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

const stackKey = (s: { unitType: string; tier: number }) => `${s.unitType}:${s.tier}`;

export function HospitalTab({ city, amounts, serverNow }: Props) {
  const { t, i18n } = useTranslation();
  const { heal, cancelHealing } = useCity();
  const { busy, error, run } = useAction();
  const [selected, setSelected] = useState<Record<string, number>>({});

  const fmt = new Intl.NumberFormat(i18n.resolvedLanguage, { maximumFractionDigits: 0 });
  const woundedRows = city.troops.filter((row) => row.wounded > 0);
  const wounded: UnitStack[] = woundedRows.map((row) => ({ unitType: row.unitType, tier: row.tier, count: row.wounded }));
  // Clamp choices to what is still waiting (the list changes when healing finishes or wounded arrive).
  const request: UnitStack[] = wounded
    .map((row) => ({ ...row, count: Math.min(row.count, selected[stackKey(row)] ?? 0) }))
    .filter((row) => row.count > 0);
  const check = checkHealing({ wounded, queueBusy: city.healingQueue !== null, amounts }, request);
  const queued = city.healingQueue;
  const { capacity, used } = city.hospital;

  const set = (row: UnitStack, value: number) =>
    setSelected((prev) => ({ ...prev, [stackKey(row)]: Math.max(0, Math.min(row.count, Math.floor(value) || 0)) }));
  const selectAll = () => setSelected(Object.fromEntries(wounded.map((row) => [stackKey(row), row.count])));

  return (
    <>
      <section className="panel-section">
        <h3>{t('military.beds', { used: fmt.format(used), capacity: fmt.format(capacity) })}</h3>
        <span className="progress" aria-hidden="true">
          <span className="progress-fill" style={{ width: `${capacity > 0 ? Math.min(100, (used / capacity) * 100) : 0}%` }} />
        </span>
        <p className="hud-muted small">{t('military.bedsNote')}</p>
      </section>

      {queued && (
        <>
          <QueueStatus
            title={t('military.queue.healing', { count: queued.items.reduce((sum, s) => sum + s.count, 0) })}
            endsAt={queued.endsAt}
            serverNow={serverNow}
            busy={busy}
            onCancel={() => void run(cancelHealing)}
          >
            <QueueActions city={city} queue={{ kind: 'heal' }} serverNow={serverNow} />
          </QueueStatus>
          <RefundHint cost={healingCost(queued.items)} />
        </>
      )}

      <section className="panel-section">
        <h3>{t('military.woundedList')}</h3>
        {wounded.length === 0 ? (
          <p className="hud-muted">{t('military.noWounded')}</p>
        ) : (
          <>
            <ul className="heal-list">
              {wounded.map((row) => (
                <li key={stackKey(row)}>
                  <span className="heal-name">
                    {t(`units.${row.unitType}.name`)} T{row.tier}
                    <span className="hud-muted"> · {t('military.waiting', { count: row.count })}</span>
                  </span>
                  <input
                    type="number"
                    className="number-input"
                    min={0}
                    max={row.count}
                    value={Math.min(row.count, selected[stackKey(row)] ?? 0)}
                    onChange={(event) => set(row, Number(event.target.value))}
                    aria-label={t('military.healAmount', { name: t(`units.${row.unitType}.name`) })}
                  />
                  <button type="button" className="button button-small" onClick={() => set(row, row.count)}>
                    {t('military.all')}
                  </button>
                </li>
              ))}
            </ul>
            <button type="button" className="button button-small" onClick={selectAll}>
              {t('military.selectAll')}
            </button>
            {request.length > 0 && (
              <>
                <CostList cost={healingCost(request)} amounts={amounts} />
                <p className="hud-muted">{t('city.duration', { time: formatClock(healingDurationMs(request, city.timeScale)) })}</p>
              </>
            )}
            {!check.ok && check.reason !== 'nothing_selected' && (
              <p className="blocked-reason">{t(`healingBlocked.${check.reason}`)}</p>
            )}
            <button
              type="button"
              className="button button-primary"
              disabled={!check.ok || busy}
              onClick={() =>
                void run(async () => {
                  await heal(request);
                  setSelected({});
                })
              }
            >
              {busy ? t('common.loading') : t('military.heal', { count: request.reduce((sum, s) => sum + s.count, 0) })}
            </button>
          </>
        )}
      </section>

      <FormError messageKey={error} />
      {import.meta.env.DEV && <DevWoundedForm />}
    </>
  );
}

/** Development only: add wounded through the same capacity rules battles will use. */
function DevWoundedForm() {
  const { t } = useTranslation();
  const { devAddWounded } = useCity();
  const { busy, error, run } = useAction();
  const [unitType, setUnitType] = useState<UnitType>('infantry');
  const [tier, setTier] = useState<Tier>(1);
  const [count, setCount] = useState(20);
  const [died, setDied] = useState<number | null>(null);

  return (
    <section className="panel-section dev-box">
      <h3>{t('dev.title')}</h3>
      <div className="amount-row">
        <select value={unitType} onChange={(event) => setUnitType(event.target.value as UnitType)} aria-label={t('military.unit')}>
          {UNIT_TYPES.map((type) => (
            <option key={type} value={type}>
              {t(`units.${type}.name`)}
            </option>
          ))}
        </select>
        <select value={tier} onChange={(event) => setTier(Number(event.target.value) as Tier)} aria-label={t('military.tier')}>
          {TIERS.filter((value) => isTierAllowed(unitType, value)).map((value) => (
            <option key={value} value={value}>
              T{value}
            </option>
          ))}
        </select>
        <input
          type="number"
          className="number-input"
          min={1}
          value={count}
          onChange={(event) => setCount(Math.max(1, Math.floor(Number(event.target.value) || 1)))}
          aria-label={t('military.amountLabel')}
        />
        <button
          type="button"
          className="button button-small"
          disabled={busy}
          onClick={() =>
            void run(async () => {
              const dead = await devAddWounded({ unitType, tier: isTierAllowed(unitType, tier) ? tier : 1, count });
              setDied(dead.reduce((sum, s) => sum + s.count, 0));
            })
          }
        >
          {t('dev.addWounded')}
        </button>
      </div>
      {died !== null && <p className="hud-muted small">{t('dev.died', { count: died })}</p>}
      <FormError messageKey={error} />
    </section>
  );
}
