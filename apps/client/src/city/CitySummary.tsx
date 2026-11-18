import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import type { CityState } from '@nusantarax/shared';
import { cityBridge } from '../game/cityBridge';
import { HudSlot, useCollapsed } from '../ui/HudLayout';
import { hudAssets } from '../assets/manifest';
import { citySummary } from './plotViews';
import { survivorAlert } from './survivorsView';

/**
 * City summary (Phase 11A-2): per building type "built/open", the maximum only when more plots
 * are still to open ("3/3 · maks 5"), and a dot when an open plot is empty. Clicking a type moves
 * the camera to its next plot (cycling) with a short highlight; it does not open a panel.
 * Phase 11C-2: "Penyintas 12/30" stays visible (also collapsed), with a dot when survivors idle beyond
 * the builders kept on purpose while work slots are empty; it moves the camera to the Lodge.
 */
export function CitySummary({ city }: { city: CityState }) {
  const { t } = useTranslation();
  const [collapsed, setCollapsed] = useCollapsed('citySummary', false);
  const next = useRef(new Map<string, number>());
  const rows = citySummary(city);

  const focusNext = (key: string, plotIds: string[]) => {
    const i = next.current.get(key) ?? 0;
    next.current.set(key, (i + 1) % plotIds.length);
    const plotId = plotIds[i % plotIds.length];
    if (plotId) cityBridge.focusPlot.emit(plotId);
  };

  return (
    <HudSlot name="right">
      <section className="hud city-summary" data-collapsed={collapsed ? 'true' : 'false'}>
        <header className="city-summary-header">
          <h3>{t('city.summary.title')}</h3>
          <button
            type="button"
            className="icon-button"
            onClick={() => setCollapsed(!collapsed)}
            aria-expanded={!collapsed}
            aria-label={t(collapsed ? 'common.expand' : 'common.collapse')}
            title={t(collapsed ? 'common.expand' : 'common.collapse')}
          >
            {collapsed ? '▸' : '▾'}
          </button>
        </header>
        <button
          type="button"
          className="city-summary-row city-summary-survivors"
          title={t('survivors.hud.tooltip', { idle: city.survivors.idle, naturalCap: city.survivors.naturalCap })}
          onClick={() => cityBridge.focusPlot.emit('survivor_lodge')}
        >
          <span className="city-summary-name">
            {survivorAlert(city) && <span className="city-summary-ready" aria-label={t('survivors.hud.alert')} />}
            <img className="hud-icon" src={hudAssets.icons.survivor.url} alt="" width={16} height={16} />
            {t('survivors.hud.label')}
          </span>
          <span className="city-summary-count">{t('survivors.hud.count', { total: city.survivors.total, capacity: city.survivors.capacity })}</span>
        </button>
        {!collapsed && (
          <ul className="city-summary-rows">
            {rows.map((row) => (
              <li key={row.key}>
                <button
                  type="button"
                  className="city-summary-row"
                  title={t('city.summary.tooltip', { built: row.built, open: row.open, max: row.max })}
                  onClick={() => focusNext(row.key, row.plotIds)}
                >
                  <span className="city-summary-name">
                    {row.ready > 0 && <span className="city-summary-ready" aria-label={t('city.summary.ready')} />}
                    {t(`buildings.${row.key}.name`)}
                  </span>
                  <span className="city-summary-count">
                    {t('city.summary.count', { built: row.built, open: row.open })}
                    {row.open < row.max && <small className="hud-muted">{t('city.summary.max', { max: row.max })}</small>}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </HudSlot>
  );
}
