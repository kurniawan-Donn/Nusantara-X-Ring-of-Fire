import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AUTO_ASSIGN_PRIORITIES, effectiveWorkers, FACTIONS, plotById, slotsFor, type AutoAssignPriority, type CityState, type ResourceAmounts } from '@nusantarax/shared';
import { hudAssets } from '../assets/manifest';
import { newRequestKey } from '../inventory/InventoryContext';
import { FormError } from '../ui/FormError';
import { useCity } from './CityContext';
import { formatClock } from './hooks';
import { useAction } from './panelParts';
import { plotName } from './plots';
import { lodgeHint, scarcestNow, slotInstances, workerEffect } from './survivorsView';

interface Props {
  city: CityState;
  amounts: ResourceAmounts;
  serverNow: number;
  onOpenPlot: (plotId: string) => void;
}

/**
 * Survivor Lodge panel (Phase 11C-2): survivors, natural arrivals, builder bonus, "Atur otomatis"
 * (default "scarcest for the next HQ"), "Atur ulang otomatis", the hint when the assignment is far
 * from the chosen priority, and every instance with work slots.
 */
export function LodgePanel({ city, amounts, serverNow, onOpenPlot }: Props) {
  const { t, i18n } = useTranslation();
  const { autoAssign, setAutoSettings } = useCity();
  const { busy, error, run } = useAction();
  const sv = city.survivors;
  const [priority, setPriority] = useState<AutoAssignPriority>(sv.auto.priority);
  const [reserve, setReserve] = useState(sv.auto.reserveIdle);
  const [key, setKey] = useState(newRequestKey);
  const bonuses = FACTIONS[city.faction].bonuses;
  const pct = new Intl.NumberFormat(i18n.resolvedLanguage, { style: 'percent', maximumFractionDigits: 0 });
  const num = new Intl.NumberFormat(i18n.resolvedLanguage, { maximumFractionDigits: 0 });
  const working = sv.total - sv.idle;
  const bottleneck = scarcestNow(city, amounts, bonuses);
  const hint = lodgeHint(city, amounts);
  const nextIn = sv.nextArrivalAt ? Date.parse(sv.nextArrivalAt) - serverNow : null;
  const send = (action: () => Promise<void>) =>
    void run(async () => {
      await action();
      setKey(newRequestKey());
    });

  return (
    <>
      <section className="panel-section lodge-summary">
        <h3>
          <img className="hud-icon" src={hudAssets.icons.survivor.url} alt="" width={20} height={20} /> {t('survivors.lodge.title')}
        </h3>
        <dl className="info-list">
          <dt>{t('survivors.lodge.total')}</dt>
          <dd>{t('survivors.lodge.totalValue', { total: sv.total, capacity: sv.capacity })}</dd>
          <dt>{t('survivors.lodge.working')}</dt>
          <dd>{working}</dd>
          <dt>{t('survivors.lodge.idle')}</dt>
          <dd>{t('survivors.lodge.idleValue', { count: sv.idle, bonus: pct.format(sv.idleBuildBonus) })}</dd>
          <dt>{t('survivors.lodge.natural')}</dt>
          <dd>
            {sv.total >= sv.capacity
              ? t('survivors.lodge.full')
              : nextIn !== null
                ? t('survivors.lodge.nextArrival', { time: formatClock(nextIn), cap: sv.naturalCap })
                : t('survivors.lodge.naturalReached', { cap: sv.naturalCap })}
          </dd>
        </dl>
      </section>

      <section className="panel-section lodge-auto">
        <h3>{t('survivors.auto.title')}</h3>
        <label className="field">
          <span>{t('survivors.auto.priority')}</span>
          <select value={priority} onChange={(e) => setPriority(e.target.value as AutoAssignPriority)}>
            {AUTO_ASSIGN_PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {t(`survivors.priority.${p}`)}
              </option>
            ))}
          </select>
        </label>
        <p className="hud-muted">{t(`survivors.priorityHelp.${priority}`)}</p>
        {priority === 'scarcest' && (
          <p className="hud-muted">
            {bottleneck
              ? t('survivors.auto.bottleneck', { resource: t(`resources.${bottleneck.resource}`), level: bottleneck.hqLevel, missing: num.format(bottleneck.shortfall) })
              : t('survivors.auto.noBottleneck')}
          </p>
        )}
        <label className="field">
          <span>{t('survivors.auto.reserve')}</span>
          <input
            type="number"
            className="number-input"
            min={0}
            max={Math.max(0, sv.total)}
            value={reserve}
            onChange={(e) => setReserve(Math.max(0, Math.min(100, Math.floor(Number(e.target.value)) || 0)))}
          />
        </label>
        <button type="button" className="button button-primary" disabled={busy} onClick={() => send(() => autoAssign(priority, reserve, key))}>
          {busy ? t('common.loading') : t('survivors.auto.apply')}
        </button>
        <label className="checkbox-field">
          <input type="checkbox" checked={sv.auto.reassign} disabled={busy} onChange={(e) => send(() => setAutoSettings(priority, reserve, e.target.checked, key))} />
          <span>{t('survivors.auto.reassign')}</span>
        </label>
        <p className="hud-muted">{t('survivors.auto.reassignHelp')}</p>
        {hint.show && (
          <p className="hud-warning" role="status">
            {hint.resource
              ? t('survivors.hint.resource', { resource: t(`resources.${hint.resource}`), on: hint.onResource, planned: hint.plannedOnResource, elsewhere: hint.elsewhere })
              : t('survivors.hint.generic', { moves: hint.moves })}
          </p>
        )}
        <FormError messageKey={error} />
      </section>

      <section className="panel-section lodge-instances">
        <h3>{t('survivors.lodge.instances')}</h3>
        <ul className="lodge-instance-list">
          {slotInstances(city.buildings).map((b) => {
            const plot = plotById(b.plotId);
            const effect = workerEffect(b, bonuses);
            const w = effectiveWorkers(b.key, b.level, b.workers);
            return (
              <li key={b.id}>
                <button type="button" className="lodge-instance" onClick={() => onOpenPlot(b.plotId)}>
                  <span>{plot ? plotName(t, plot) : b.plotId}</span>
                  <span className="hud-muted">{t('city.level', { level: b.level })}</span>
                  <span>{t('survivors.workers.count', { workers: w, slots: slotsFor(b.key, b.level) })}</span>
                  <span className="hud-muted">
                    {effect?.kind === 'production' && w > 0 && t('hud.perHour', { value: num.format(effect.perHour) })}
                    {effect && effect.kind !== 'production' && w > 0 && t('survivors.workers.timeShort', { share: pct.format(effect.share) })}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>
    </>
  );
}
