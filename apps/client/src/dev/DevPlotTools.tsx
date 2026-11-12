import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BUILDING_KEYS, CITY_PLOTS, isPlotOpen, levelOf, plotHqLevel, type CityState } from '@nusantarax/shared';
import { api } from '../api/client';
import { useCity } from '../city/CityContext';
import { plotName } from '../city/plots';

/** Plots that hold a building of this version (not ruins or reserve). */
const ACTIVE_PLOTS = CITY_PLOTS.filter((p) => plotHqLevel(p) !== null && p.buildingType !== null && (BUILDING_KEYS as readonly string[]).includes(p.buildingType));

/**
 * Panel Dev (Phase 11A-1): plot status of my city, and set the level of the instance on any plot
 * (level 0 removes it; unlock and HQ rules are not checked).
 */
export function DevPlotTools({ city, busy, run, onDone, onFilled }: { city: CityState; busy: boolean; run: (fn: () => Promise<unknown>) => Promise<boolean>; onDone: () => void; onFilled: (count: number) => void }) {
  const { t } = useTranslation();
  const { refresh } = useCity();
  const [plotId, setPlotId] = useState(ACTIVE_PLOTS[0]?.id ?? 'hq');
  const [level, setLevel] = useState(1);
  const hq = levelOf(city.buildings, 'hq');

  return (
    <section className="panel-section">
      <h3>{t('dev.panel.plots')}</h3>
      <div className="dev-row">
        <select value={plotId} onChange={(e) => setPlotId(e.target.value)} aria-label={t('dev.panel.plot')}>
          {ACTIVE_PLOTS.map((p) => (
            <option key={p.id} value={p.id}>
              {plotName(t, p)}
            </option>
          ))}
        </select>
        <input
          type="number"
          className="number-input"
          min={0}
          max={10}
          value={level}
          onChange={(e) => setLevel(Math.max(0, Math.min(10, Math.floor(Number(e.target.value)) || 0)))}
          aria-label={t('dev.panel.plotLevel')}
        />
        <button
          type="button"
          className="button button-small"
          disabled={busy}
          onClick={() =>
            void run(async () => {
              await api('POST', '/api/dev/city/building', null, { plotId, level });
              await refresh();
              onDone();
            })
          }
        >
          {level === 0 ? t('dev.panel.removeInstance') : t('dev.panel.setPlotLevel')}
        </button>
        <button
          type="button"
          className="button button-small"
          disabled={busy || level === 0}
          title={t('dev.panel.plotLevel')}
          onClick={() =>
            // A full, valid test city (FPS checks): the HQ first rises to this level (never lowered),
            // then every plot open at that HQ level gets the level.
            void run(async () => {
              const hqLevel = Math.max(hq, level);
              if (hqLevel !== hq) await api('POST', '/api/dev/city/building', null, { plotId: 'hq', level: hqLevel });
              const plots = ACTIVE_PLOTS.filter((p) => p.buildingType !== 'hq' && isPlotOpen(p, hqLevel));
              for (const p of plots) await api('POST', '/api/dev/city/building', null, { plotId: p.id, level });
              await refresh();
              onFilled(plots.length);
            })
          }
        >
          {t('dev.panel.fillPlots')}
        </button>
      </div>
      <ul className="dev-plot-status small">
        {ACTIVE_PLOTS.map((p) => {
          const building = city.buildings.find((b) => b.plotId === p.id);
          const state = building ? (building.level > 0 ? t('city.levelShort', { level: building.level }) : t('city.buildingShort')) : isPlotOpen(p, hq) ? t('city.emptyShort') : t('city.lockedShort', { level: plotHqLevel(p) ?? 0 });
          return (
            <li key={p.id}>
              {plotName(t, p)}: <span className="hud-muted">{state}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
