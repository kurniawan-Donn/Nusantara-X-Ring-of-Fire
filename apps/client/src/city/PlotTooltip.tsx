import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { isPlotOpen, levelOf, plotById, plotHqLevel, type CityState } from '@nusantarax/shared';
import type { CityHover } from '../game/cityBridge';
import { plotName, ruinVersion } from './plots';

/**
 * Tooltip of the plot under the pointer (Phase 11A-2). One DOM element that only moves when the
 * pointer moves over a plot, so it costs nothing while panning; texts wrap and are translated.
 */
export function PlotTooltip({ city, hover }: { city: CityState; hover: CityHover }) {
  const { t } = useTranslation();
  const plot = plotById(hover.plotId);
  if (!plot?.buildingType) return null;
  const building = city.buildings.find((b) => b.plotId === plot.id);
  const version = ruinVersion(plot);
  const name = plotName(t, plot);
  let line: string;
  const queued = city.queues.find((q) => q.plotId === plot.id);
  if (version) line = t('city.tooltip.ruin', { version });
  else if (queued) line = t('city.tooltip.constructing', { level: queued.toLevel });
  else if (building && building.level > 0) line = t('city.level', { level: building.level });
  else if (!isPlotOpen(plot, levelOf(city.buildings, 'hq'))) line = t('city.tooltip.locked', { level: plotHqLevel(plot) ?? 0 });
  else line = t('city.tooltip.empty');

  return createPortal(
    <div className="plot-tooltip" role="tooltip" style={{ left: hover.clientX + 14, top: hover.clientY + 16 }}>
      <strong>{name}</strong>
      <span>{line}</span>
      <span className="hud-muted">{t(`city.district.${plot.district}`)}</span>
    </div>,
    document.body,
  );
}
