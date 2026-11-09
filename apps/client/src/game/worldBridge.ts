import type { ResourceKey, TilePoint, World } from '@nusantarax/shared';

/** What the world scene draws. Labels are already translated by React. */
export interface WorldViewModel {
  world: World;
  /** Fog bitset; the scene only redraws fog of chunks whose bits changed. */
  fog: Uint8Array;
  cities: Array<TilePoint & { id: string; color: number; isMine: boolean; label: string }>;
  nodes: Array<TilePoint & { id: string; resource: ResourceKey; level: number; label: string }>;
  fortresses: Array<TilePoint & { id: string; label: string }>;
  selected: TilePoint | null;
  /** The player's own city (camera starts there). */
  myCity: TilePoint | null;
}

/** Visible area of the camera in world pixels (for the minimap). */
export interface CameraRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

type Listener<T> = (value: T) => void;

class Channel<T> {
  private readonly listeners = new Set<Listener<T>>();
  private last: T | undefined;
  constructor(private readonly replay: boolean) {}
  emit(value: T): void {
    if (this.replay) this.last = value;
    for (const listener of this.listeners) listener(value);
  }
  on(listener: Listener<T>): () => void {
    this.listeners.add(listener);
    if (this.replay && this.last !== undefined) listener(this.last);
    return () => this.listeners.delete(listener);
  }
}

/**
 * Bridge between React (data, i18n, HUD) and the Phaser world scene (drawing, input).
 * Same idea as cityBridge: React pushes view models and commands, the scene reports input.
 */
export const worldBridge = {
  /** React → scene: what to draw (latest value replayed to a scene that starts later). */
  view: new Channel<WorldViewModel>(true),
  /** React → scene: move the camera to a tile, or to a world-pixel point (minimap). */
  centerOnTile: new Channel<TilePoint>(false),
  centerOnPoint: new Channel<{ x: number; y: number }>(false),
  /** Scene → React. */
  select: new Channel<TilePoint | null>(false),
  hover: new Channel<TilePoint | null>(false),
  camera: new Channel<CameraRect>(true),
};
