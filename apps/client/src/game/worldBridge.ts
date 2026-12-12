import type { MapMarkerView } from './mapMarkers';
import type { EruptionTimes, ResourceKey, TilePoint, World, ZoneKey } from '@nusantarax/shared';

/** A march as the scene draws it: position comes from path + times + the corrected server clock. */
export interface MarchViewModel {
  id: string;
  isMine: boolean;
  /** Belongs to a member of my alliance. */
  isAlly: boolean;
  color: number;
  /** Current leg (points may be fractional). */
  path: { x: number; y: number }[];
  /** ms offsets from startsAt for each point. */
  times: number[];
  /** Epoch ms (server clock) when the leg started. */
  startsAt: number;
  /** Gathering marches stand still at the target. */
  stationary: boolean;
  target: TilePoint;
  label: string;
}

/** What the world scene draws. Labels are already translated by React. */
export interface WorldViewModel {
  world: World;
  /** Fog bitset; the scene only redraws fog of chunks whose bits changed. */
  fog: Uint8Array;
  cities: Array<TilePoint & { id: string; color: number; isMine: boolean; isAlly: boolean; shielded: boolean; label: string }>;
  /** `material`: Eruption Material point (Phase 9), drawn with its own icon. */
  nodes: Array<TilePoint & { id: string; resource: ResourceKey; level: number; label: string; material: boolean }>;
  /** Ring of Fire cycles (epoch ms, server clock); the scene derives the stage every frame. */
  eruptionCycles: EruptionTimes[];
  fortresses: Array<TilePoint & { id: string; label: string; /** Held by my alliance, another one, or NPC. */ owner: 'mine' | 'other' | 'npc' }>;
  /** Fixed public points (fortresses) with their fog state; veiled ones are drawn above the fog. */
  markers: MapMarkerView[];
  /** Zones held by an alliance (tinted). */
  territories: Array<{ zone: ZoneKey; isMine: boolean }>;
  /** Ash Walker camps [NPC]; label already includes the [NPC] tag and level. */
  camps: Array<TilePoint & { id: string; level: number; label: string }>;
  marches: MarchViewModel[];
  /** serverClock − Date.now(); march positions use Date.now() + this (no jumps when data refreshes). */
  clockOffsetMs: number;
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

let pendingFocus: { x: number; y: number } | null = null;
/** Phase 11E: what a quest's "Pergi" looks for on the map (resolved by WorldView once its data is in). */
export type WorldFind = { kind: 'camp'; minLevel: number } | { kind: 'resource'; material: boolean };
let pendingFind: WorldFind | null = null;

/**
 * Bridge between React (data, i18n, HUD) and the Phaser world scene (drawing, input).
 * Same idea as cityBridge: React pushes view models and commands, the scene reports input.
 */
export const worldBridge = {
  /** React → scene: what to draw (latest value replayed to a scene that starts later). */
  view: new Channel<WorldViewModel>(true),
  /** React → scene: move the camera to a (fractional) tile, or to a world-pixel point (minimap). */
  centerOnTile: new Channel<{ x: number; y: number }>(false),
  centerOnPoint: new Channel<{ x: number; y: number }>(false),
  /** Scene → React. */
  select: new Channel<TilePoint | null>(false),
  hover: new Channel<TilePoint | null>(false),
  camera: new Channel<CameraRect>(true),

  /**
   * Ask the map to look at a tile, even if the map scene is not running yet (e.g. clicking a
   * march in the city view): delivered now if the scene listens, else consumed when it starts.
   */
  requestFocus(tile: { x: number; y: number }): void {
    pendingFocus = tile;
    worldBridge.centerOnTile.emit(tile);
  },
  /** React → map screen: look at the nearest object of this kind (quest "Pergi"). */
  find: new Channel<WorldFind>(false),
  requestFind(find: WorldFind): void {
    pendingFind = find;
    worldBridge.find.emit(find);
  },
  takePendingFind(): WorldFind | null {
    const find = pendingFind;
    pendingFind = null;
    return find;
  },
  /** Called by the scene once its camera is placed. */
  takePendingFocus(): { x: number; y: number } | null {
    const focus = pendingFocus;
    pendingFocus = null;
    return focus;
  },
};
