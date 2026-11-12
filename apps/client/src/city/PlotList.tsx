import { useTranslation } from 'react-i18next';
import { CITY_PLOTS, DISTRICTS, isPlotOpen, levelOf, plotHqLevel, type CityState } from '@nusantarax/shared';
import { Drawer } from '../ui/Drawer';
import { plotName, ruinVersion } from './plots';

/**
 * Temporary list of every plot by district (Phase 11A-1), so the city stays playable before the
 * new city view of Phase 11A-2. Ruins show the version that brings their building.
 */
export function PlotList({ city, selected, onSelect, onClose }: { city: CityState; selected: string | null; onSelect: (plotId: string) => void; onClose: () => void }) {
  const { t } = useTranslation();
  const hq = levelOf(city.buildings, 'hq');
  return (
    <Drawer className="plot-list" title={t('city.plotList.title')} subtitle={t('city.plotList.hint')} onClose={onClose}>
      {DISTRICTS.map((district) => (
        <section key={district} className="panel-section">
          <h3>{t(`city.district.${district}`)}</h3>
          <ul className="plot-rows">
            {CITY_PLOTS.filter((p) => p.district === district && !p.hidden).map((plot) => {
              const building = city.buildings.find((b) => b.plotId === plot.id);
              const version = ruinVersion(plot);
              const state = version
                ? t('city.ruin', { version })
                : building && building.level > 0
                  ? t('city.levelShort', { level: building.level })
                  : building
                    ? t('city.buildingShort')
                    : isPlotOpen(plot, hq)
                      ? t('city.emptyShort')
                      : t('city.lockedShort', { level: plotHqLevel(plot) ?? 0 });
              return (
                <li key={plot.id}>
                  <button
                    type="button"
                    className="plot-row"
                    aria-current={selected === plot.id ? 'true' : undefined}
                    title={plot.buildingType ? t(`buildings.${plot.buildingType}.description`) : undefined}
                    onClick={() => onSelect(plot.id)}
                  >
                    <span>{plotName(t, plot)}</span>
                    <span className="hud-muted">{state}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </Drawer>
  );
}
