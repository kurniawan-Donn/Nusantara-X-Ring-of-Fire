import type { TFunction } from 'i18next';
import { plotById, plotsOfType, type BuildingKey, type PlotConfig } from '@nusantarax/shared';

/** Plot of instance #1 of a building type (the only plot of unique buildings). */
export function firstPlot(key: BuildingKey): string {
  return plotsOfType(key)[0]?.id ?? key;
}

/** "Ladang Abu #2" when the type has several plots, else just the building name. */
export function plotName(t: TFunction, plot: PlotConfig | string): string {
  const p = typeof plot === 'string' ? plotById(plot) : plot;
  if (!p?.buildingType) return t('city.reserve');
  const name = t(`buildings.${p.buildingType}.name`);
  return plotsOfType(p.buildingType).length > 1 ? t('city.instanceName', { name, n: p.instanceIndex }) : name;
}

/** Version a ruin plot waits for, or null for active plots. */
export function ruinVersion(plot: PlotConfig): string | null {
  return 'version' in plot.unlock ? plot.unlock.version : null;
}
