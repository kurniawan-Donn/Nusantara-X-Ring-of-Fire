import type { PlotType } from '@nusantarax/shared';

/** What the city scene should draw, one entry per visible plot. Labels are already translated by React. */
export interface CityViewModel {
  plots: Array<{
    plotId: string;
    /** Colour key; null for plots without a type. */
    type: PlotType | null;
    tileX: number;
    tileY: number;
    size: number;
    level: number;
    /** ruin = building of a later version (Phase 11A-1). */
    status: 'built' | 'empty' | 'locked' | 'ruin';
    upgrading: boolean;
    /** Two lines: name and level/status. */
    label: string;
  }>;
  selected: string | null;
}

type Listener<T> = (value: T) => void;

/**
 * Tiny bridge between React (state, i18n) and Phaser (drawing, clicks).
 * React pushes view models; the scene pushes plot selections. The latest view is replayed to
 * late subscribers, so it does not matter whether the scene or React is ready first.
 */
class CityBridge {
  private latestView: CityViewModel | null = null;
  private readonly viewListeners = new Set<Listener<CityViewModel>>();
  private readonly selectListeners = new Set<Listener<string | null>>();

  setView(view: CityViewModel): void {
    this.latestView = view;
    for (const listener of this.viewListeners) listener(view);
  }

  onView(listener: Listener<CityViewModel>): () => void {
    this.viewListeners.add(listener);
    if (this.latestView) listener(this.latestView);
    return () => this.viewListeners.delete(listener);
  }

  select(plotId: string | null): void {
    for (const listener of this.selectListeners) listener(plotId);
  }

  onSelect(listener: Listener<string | null>): () => void {
    this.selectListeners.add(listener);
    return () => this.selectListeners.delete(listener);
  }
}

export const cityBridge = new CityBridge();
