import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FACTIONS, effectiveWorkers, slotsFor, type BuildingInstance, type CityState } from '@nusantarax/shared';
import { hudAssets } from '../assets/manifest';
import { newRequestKey } from '../inventory/InventoryContext';
import { FormError } from '../ui/FormError';
import { useCity } from './CityContext';
import { useAction } from './panelParts';
import { workerEffect } from './survivorsView';

/**
 * "Pekerja 1/2 [−][+]" of one building instance with work slots (Phase 11C-2), and what the workers
 * add. Time bonuses only apply to batches that start later (they are locked when a queue starts).
 */
export function WorkerRow({ city, building }: { city: CityState; building: BuildingInstance }) {
  const { t, i18n } = useTranslation();
  const { assignWorkers } = useCity();
  const { busy, error, run } = useAction();
  const [key, setKey] = useState(newRequestKey);
  const slots = slotsFor(building.key, building.level);
  if (slots === 0) return null;

  const workers = effectiveWorkers(building.key, building.level, building.workers);
  const idle = city.survivors.idle;
  const effect = workerEffect(building, FACTIONS[city.faction].bonuses);
  const num = new Intl.NumberFormat(i18n.resolvedLanguage, { maximumFractionDigits: 0 });
  const pct = new Intl.NumberFormat(i18n.resolvedLanguage, { style: 'percent', maximumFractionDigits: 0 });
  const set = (target: number) =>
    void run(async () => {
      await assignWorkers(building.id, target, key);
      setKey(newRequestKey());
    });

  return (
    <section className="panel-section worker-row">
      <h3>{t('survivors.workers.title')}</h3>
      <div className="worker-row-controls">
        <img className="hud-icon" src={hudAssets.icons.survivor.url} alt="" width={20} height={20} />
        <span className="worker-row-count">{t('survivors.workers.count', { workers, slots })}</span>
        <button type="button" className="button button-small" disabled={busy || workers === 0} onClick={() => set(workers - 1)} aria-label={t('survivors.workers.remove')}>
          −
        </button>
        <button type="button" className="button button-small" disabled={busy || workers >= slots || idle === 0} onClick={() => set(workers + 1)} aria-label={t('survivors.workers.add')}>
          +
        </button>
        <span className="hud-muted">{t('survivors.workers.idle', { count: idle })}</span>
      </div>
      {effect?.kind === 'production' && (
        <p className="hud-muted">
          {t('survivors.workers.effect.production', { share: pct.format(effect.share), value: num.format(effect.perHour), resource: t(`resources.${effect.resource}`) })}
        </p>
      )}
      {effect?.kind === 'training' && <p className="hud-muted">{t('survivors.workers.effect.training', { share: pct.format(effect.share) })}</p>}
      {effect?.kind === 'healing' && <p className="hud-muted">{t('survivors.workers.effect.healing', { share: pct.format(effect.share) })}</p>}
      {effect && effect.kind !== 'production' && <p className="hud-muted">{t('survivors.workers.lockedHint')}</p>}
      {city.survivors.auto.reassign && <p className="hud-warning">{t('survivors.workers.autoOverride')}</p>}
      <FormError messageKey={error} />
    </section>
  );
}
