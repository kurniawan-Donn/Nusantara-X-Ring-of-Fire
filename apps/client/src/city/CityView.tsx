import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { cityBridge, type CityHover, type CityViewModel } from '../game/cityBridge';
import { BuildingPanel } from './BuildingPanel';
import { useCity } from './CityContext';
import { CityHud } from './CityHud';
import { CitySummary } from './CitySummary';
import { CityToolbar } from './CityToolbar';
import { useShowNames } from './showNames';
import { plotViews } from './plotViews';
import { predictResources, useServerNow } from './hooks';
import type { PanelTarget } from './panelTarget';
import { PlotTooltip } from './PlotTooltip';

/** City view over the City scene (Phase 11A-2): HUD, city summary, toolbar, tooltip and the plot panel. */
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
  const [buildMode, setBuildMode] = useState(false);
  const [showNames, setShowNames] = useShowNames();
  const [hover, setHover] = useState<CityHover | null>(null);
  const serverNow = useServerNow(clockOffsetMs, 1000);

  // Canvas clicks select plots; clicking empty ground clears the selection.
  useEffect(() => cityBridge.onSelect((plotId) => setPanel(plotId ? { plotId, tab: 'building' } : null)), []);
  useEffect(() => cityBridge.hover.on(setHover), []);
  // A panel opened from elsewhere (queue list, map) brings its plot into view.
  useEffect(() => {
    if (initialPanel) cityBridge.focusPlot.emit(initialPanel.plotId);
  }, [initialPanel]);

  // Translate everything the scene draws, then hand it over (the scene only redraws what changed).
  const view = useMemo<CityViewModel | null>(
    () => (city ? { plots: plotViews(city, t, serverNow, clockOffsetMs), selected: panel?.plotId ?? null, buildMode, showNames } : null),
    [city, t, serverNow, clockOffsetMs, panel?.plotId, buildMode, showNames],
  );
  useEffect(() => {
    if (view) cityBridge.setView(view);
  }, [view]);

  const amounts = city ? predictResources(city, serverNow) : null;
  const open = (target: PanelTarget) => {
    setPanel(target);
    cityBridge.focusPlot.emit(target.plotId);
  };

  return (
    <>
      <CityHud onOpen={open} onFocusMarch={onFocusMarch} onGoHome={() => cityBridge.focusHq.emit()} />
      <CityToolbar buildMode={buildMode} onBuildMode={setBuildMode} showNames={showNames} onShowNames={setShowNames} />
      {city && <CitySummary city={city} />}
      {city && hover && <PlotTooltip city={city} hover={hover} />}
      {city && amounts && panel && (
        <BuildingPanel
          key={`${panel.plotId}:${panel.market ? `${panel.market.from}-${panel.market.to}-${panel.market.amount}` : ''}`}
          plotId={panel.plotId}
          tab={panel.tab}
          city={city}
          amounts={amounts}
          serverNow={serverNow}
          onTab={(tab) => setPanel({ plotId: panel.plotId, tab })}
          onClose={() => setPanel(null)}
          onOpenPlot={(plotId) => open({ plotId, tab: 'building' })}
          {...(panel.market ? { market: panel.market } : {})}
        />
      )}
    </>
  );
}
