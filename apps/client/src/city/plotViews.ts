import type { TFunction } from 'i18next';
import { CITY_PLOTS, isPlotOpen, levelOf, plotHqLevel, type CityState, type PlotConfig } from '@nusantarax/shared';
import type { CityPlotView } from '../game/cityBridge';
import { formatClock } from './hooks';
import { plotName, ruinVersion } from './plots';

/**
 * React side of the city scene (Phase 11A-2): turns the city state into the per-plot view model
 * the scene draws. All texts are translated here. Pure apart from `t`.
 */
export function plotViews(city: CityState, t: TFunction, serverNow: number, clockOffsetMs: number): CityPlotView[] {
  const hq = levelOf(city.buildings, 'hq');
  return CITY_PLOTS.filter((p) => !p.hidden).map((plot) => plotView(plot, city, hq, t, serverNow, clockOffsetMs));
}

function plotView(plot: PlotConfig, city: CityState, hq: number, t: TFunction, serverNow: number, clockOffsetMs: number): CityPlotView {
  const building = city.buildings.find((b) => b.plotId === plot.id);
  const level = building?.level ?? 0;
  const version = ruinVersion(plot);
  const queue = city.queues.find((q) => q.plotId === plot.id) ?? null;
  const open = isPlotOpen(plot, hq);
  const status: CityPlotView['status'] = version ? 'ruin' : queue ? 'constructing' : level > 0 ? 'built' : open ? 'empty' : 'locked';
  const required = plotHqLevel(plot) ?? 0;
  const busy =
    (plot.buildingType === 'barracks' && city.trainingQueue !== null) || (plot.buildingType === 'field_hospital' && city.healingQueue !== null);

  let detail: string;
  let badge: string;
  let icon: CityPlotView['icon'] = null;
  switch (status) {
    case 'ruin':
      detail = t('city.ruinShort', { version });
      badge = '';
      icon = 'ruin';
      break;
    case 'constructing': {
      const remaining = queue ? Date.parse(queue.endsAt) - serverNow : 0;
      detail = t('city.constructingShort', { level: queue?.toLevel ?? level + 1, time: formatClock(remaining) });
      badge = level > 0 ? String(level) : '';
      icon = 'construction';
      break;
    }
    case 'built':
      detail = t('city.levelShort', { level }) + (busy ? ` · ${t('city.busyShort')}` : '');
      badge = String(level);
      break;
    case 'empty':
      detail = t('city.emptyShort');
      badge = '';
      icon = 'buildable';
      break;
    default:
      detail = t('city.lockedShort', { level: required });
      badge = String(required);
      icon = 'locked';
  }
  return {
    plotId: plot.id,
    type: plot.buildingType,
    tileX: plot.tileX,
    tileY: plot.tileY,
    size: plot.size,
    district: plot.district,
    level,
    status,
    upgrading: status === 'constructing' && level > 0,
    buildable: status === 'empty',
    name: plotName(t, plot),
    detail,
    badge,
    icon,
    // Server clock → local Date.now() for the scene's progress bar.
    progress: queue ? { startsAt: Date.parse(queue.startsAt) - clockOffsetMs, endsAt: Date.parse(queue.endsAt) - clockOffsetMs } : null,
  };
}

export interface SummaryRow {
  key: string;
  built: number;
  open: number;
  max: number;
  /** Open plots that are empty (ready to build). */
  ready: number;
  /** Plots of this type, in instance order (camera cycles through them). */
  plotIds: string[];
}

/** City summary per building type: built / open / maximum (Phase 11A-2). */
export function citySummary(city: CityState): SummaryRow[] {
  const hq = levelOf(city.buildings, 'hq');
  const rows = new Map<string, SummaryRow>();
  for (const plot of CITY_PLOTS) {
    if (!plot.buildingType || ruinVersion(plot)) continue;
    const row = rows.get(plot.buildingType) ?? { key: plot.buildingType, built: 0, open: 0, max: 0, ready: 0, plotIds: [] };
    row.max++;
    row.plotIds.push(plot.id);
    const building = city.buildings.find((b) => b.plotId === plot.id);
    if (building && building.level > 0) row.built++;
    if (isPlotOpen(plot, hq)) {
      row.open++;
      if (!building) row.ready++;
    }
    rows.set(plot.buildingType, row);
  }
  return [...rows.values()];
}
