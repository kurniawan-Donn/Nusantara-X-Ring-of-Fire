import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CITY_PLOTS, isPlotOpen, levelOf, plotHqLevel } from '@nusantarax/shared';
import { cityBridge, type CityViewModel } from '../game/cityBridge';
import { BuildingPanel } from './BuildingPanel';
import { useCity } from './CityContext';
import { CityHud } from './CityHud';
import { predictResources, useServerNow } from './hooks';
import type { PanelTarget } from './panelTarget';
import { PlotList } from './PlotList';
import { plotName, ruinVersion } from './plots';

/** City view over the City scene: shared HUD, the plot panel, and the temporary plot list. */
export function CityView({
  initialPanel = null,
  onFocusMarch,
}: {
  initialPanel?: PanelTarget | null;
  /** Switch to the map and look at a march. */
  onFocusMarch: (tile: { x: number; y: number }) => void;
}) {
  const { t } = useTranslation();
  const { city, clockOffsetMs } = useCity();
  const [panel, setPanel] = useState<PanelTarget | null>(initialPanel);
  const [listOpen, setListOpen] = useState(false);
  const serverNow = useServerNow(clockOffsetMs);

  // Canvas clicks select plots (or clear the selection).
  useEffect(() => cityBridge.onSelect((plotId) => setPanel(plotId ? { plotId, tab: 'building' } : null)), []);

  // Translate everything the scene draws, then hand it over.
  const view = useMemo<CityViewModel | null>(() => {
    if (!city) return null;
    const hq = levelOf(city.buildings, 'hq');
    return {
      selected: panel?.plotId ?? null,
      plots: CITY_PLOTS.filter((p) => !p.hidden).map((plot) => {
        const building = city.buildings.find((b) => b.plotId === plot.id);
        const level = building?.level ?? 0;
        const version = ruinVersion(plot);
        const upgrading = city.queue?.plotId === plot.id;
        const status = version ? 'ruin' : level > 0 ? 'built' : isPlotOpen(plot, hq) ? 'empty' : 'locked';
        const busyMark =
          (plot.buildingType === 'barracks' && city.trainingQueue) || (plot.buildingType === 'field_hospital' && city.healingQueue) ? ' ⚙' : '';
        const second =
          status === 'ruin'
            ? t('city.ruinShort', { version })
            : status === 'built'
              ? t('city.levelShort', { level }) + (upgrading ? ' ↑' : '') + busyMark
              : status === 'locked'
                ? t('city.lockedShort', { level: plotHqLevel(plot) ?? 0 })
                : upgrading
                  ? t('city.buildingShort')
                  : t('city.emptyShort');
        return {
          plotId: plot.id,
          type: plot.buildingType,
          tileX: plot.tileX,
          tileY: plot.tileY,
          size: plot.size,
          level,
          status,
          upgrading,
          label: `${plotName(t, plot)}\n${second}`,
        };
      }),
    };
  }, [city, panel?.plotId, t]);

  useEffect(() => {
    if (view) cityBridge.setView(view);
  }, [view]);

  const amounts = city ? predictResources(city, serverNow) : null;

  return (
    <>
      <CityHud onOpen={setPanel} onFocusMarch={onFocusMarch} onPlotList={() => setListOpen(!listOpen)} />
      {city && listOpen && <PlotList city={city} selected={panel?.plotId ?? null} onSelect={(plotId) => setPanel({ plotId, tab: 'building' })} onClose={() => setListOpen(false)} />}
      {city && amounts && panel && (
        <BuildingPanel
          key={panel.plotId}
          plotId={panel.plotId}
          tab={panel.tab}
          city={city}
          amounts={amounts}
          serverNow={serverNow}
          onTab={(tab) => setPanel({ plotId: panel.plotId, tab })}
          onClose={() => setPanel(null)}
        />
      )}
    </>
  );
}
