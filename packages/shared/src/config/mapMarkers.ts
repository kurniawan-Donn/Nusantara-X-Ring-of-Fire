import { WORLD } from './world';
import type { ZoneKey } from './zones';

/**
 * Map markers (the "landmark layer": named markers because World.landmarks already means the named
 * geographic areas such as Rinjani): fixed points of the map whose position, name and kind are PUBLIC and shown through
 * the Ash Fog (markers on the map and minimap). Static data only, from config, never from the
 * server payload. Dynamic data of whatever stands there (garrison, NPC presence, shield, capture
 * state) stays fog-filtered on the server.
 *
 * Only the Territory Fortresses for now. DESIGN-TODO: the Alas Strait ports are the next candidate
 * (add a kind here and a marker style in the client manifest).
 */
export const MAP_MARKER_KINDS = ['fortress'] as const;
export type MapMarkerKind = (typeof MAP_MARKER_KINDS)[number];

export interface MapMarker {
  kind: MapMarkerKind;
  /** Stable key (the fortress zone). */
  key: string;
  x: number;
  y: number;
  zone: ZoneKey;
}

/** Every marker of the world, in config order. */
export const MAP_MARKERS: readonly MapMarker[] = WORLD.fortresses.map((f) => ({ kind: 'fortress', key: f.zone, x: f.x, y: f.y, zone: f.zone }));

export function mapMarkerAt(x: number, y: number): MapMarker | null {
  return MAP_MARKERS.find((l) => l.x === x && l.y === y) ?? null;
}
