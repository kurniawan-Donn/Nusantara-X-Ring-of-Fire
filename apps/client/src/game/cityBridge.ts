import type { District, PlotType } from '@nusantarax/shared';
import type { IconKind } from '../assets/manifest';

/** Visual state of a plot (Phase 11A-2). */
export type PlotStatus = 'built' | 'empty' | 'locked' | 'ruin' | 'constructing';

/** One visible plot as the scene draws it. Texts are already translated by React. */
export interface CityPlotView {
  plotId: string;
  /** Building or ruin type; null for plots without a type. */
  type: PlotType | null;
  tileX: number;
  tileY: number;
  size: 2 | 3;
  district: District;
  /** Level of the building (0 while it is being constructed or for empty plots). */
  level: number;
  status: PlotStatus;
  /** A built plot whose next level is being built (scaffolding over the building). */
  upgrading: boolean;
  /** Empty and open: highlighted in build mode. */
  buildable: boolean;
  /** "Ladang Abu #2". */
  name: string;
  /** Second line: "Lv 3", "Markas 5", "v1.3", remaining time while building. */
  detail: string;
  /** Short badge text below the name zoom (level, HQ requirement or empty). */
  badge: string;
  icon: IconKind | null;
  /** Construction timer in local `Date.now()` ms (null when nothing is being built). */
  progress: { startsAt: number; endsAt: number } | null;
}

export interface CityViewModel {
  plots: CityPlotView[];
  selected: string | null;
  buildMode: boolean;
  /** All plot names on (toolbar "Show names"); otherwise only the hovered/selected plot shows its name. */
  showNames: boolean;
}

/** Plot under the pointer, with the pointer position in page px (for the DOM tooltip). */
export interface CityHover {
  plotId: string;
  clientX: number;
  clientY: number;
}

type Listener<T> = (value: T) => void;

class Channel<T> {
  private readonly listeners = new Set<Listener<T>>();
  emit(value: T): void {
    for (const listener of this.listeners) listener(value);
  }
  on(listener: Listener<T>): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
}

/**
 * Bridge between React (state, i18n) and the City scene (drawing, camera, clicks).
 * React pushes view models and camera requests; the scene pushes selections and hovers. The
 * latest view is replayed to late subscribers, so it does not matter which side is ready first.
 */
class CityBridge {
  private latestView: CityViewModel | null = null;
  private readonly viewListeners = new Set<Listener<CityViewModel>>();
  private readonly selectListeners = new Set<Listener<string | null>>();
  /** Scene → React: plot under the pointer (null when none). */
  readonly hover = new Channel<CityHover | null>();
  /** React → scene: pan to a plot and flash it (city summary). */
  readonly focusPlot = new Channel<string>();
  /** React → scene: back to the HQ at the default zoom. */
  readonly focusHq = new Channel<void>();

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
