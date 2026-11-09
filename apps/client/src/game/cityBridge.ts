import type { BuildingKey } from '@nusantarax/shared';

/** What the city scene should draw. Labels are already translated by React. */
export interface CityViewModel {
  buildings: Array<{
    key: BuildingKey;
    level: number;
    status: 'built' | 'empty' | 'locked';
    upgrading: boolean;
    /** Two lines: name and level/status. */
    label: string;
  }>;
  selected: BuildingKey | null;
}

type Listener<T> = (value: T) => void;

/**
 * Tiny bridge between React (state, i18n) and Phaser (drawing, clicks).
 * React pushes view models; the scene pushes selections. The latest view is replayed to
 * late subscribers, so it does not matter whether the scene or React is ready first.
 */
class CityBridge {
  private latestView: CityViewModel | null = null;
  private readonly viewListeners = new Set<Listener<CityViewModel>>();
  private readonly selectListeners = new Set<Listener<BuildingKey | null>>();

  setView(view: CityViewModel): void {
    this.latestView = view;
    for (const listener of this.viewListeners) listener(view);
  }

  onView(listener: Listener<CityViewModel>): () => void {
    this.viewListeners.add(listener);
    if (this.latestView) listener(this.latestView);
    return () => this.viewListeners.delete(listener);
  }

  select(key: BuildingKey | null): void {
    for (const listener of this.selectListeners) listener(key);
  }

  onSelect(listener: Listener<BuildingKey | null>): () => void {
    this.selectListeners.add(listener);
    return () => this.selectListeners.delete(listener);
  }
}

export const cityBridge = new CityBridge();
