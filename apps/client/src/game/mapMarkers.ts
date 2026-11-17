import type { MapMarkerKind, TilePoint } from '@nusantarax/shared';

/**
 * Map markers (fortress markers through the Ash Fog): pure helpers for the world scene and the
 * minimap. A marker is drawn "veiled" while its tile is fogged; revealed objects are drawn by the
 * normal object layer.
 */
export interface MapMarkerView extends TilePoint {
  kind: MapMarkerKind;
  key: string;
  /** Already translated (name of the fortress). */
  label: string;
  /** Tile still inside the player's fog: only public data is known. */
  veiled: boolean;
  /** Public zone ownership (Phase 7B): my alliance, another one, or nobody. */
  owner: 'mine' | 'other' | 'none';
}

/**
 * Scale of a marker label so it keeps about the same size ON SCREEN at every zoom: 1 / zoom,
 * limited so labels neither vanish when zoomed far out nor grow when zoomed in.
 */
export function markerLabelScale(zoom: number, limits: { min: number; max: number }): number {
  if (!(zoom > 0)) return limits.max;
  return Math.min(limits.max, Math.max(limits.min, 1 / zoom));
}

/** Changes only when something the marker layer draws changes (the scene skips redraws otherwise). */
export function markerSignature(markers: readonly MapMarkerView[]): string {
  return markers.map((m) => `${m.kind}:${m.key}:${m.x},${m.y}:${m.veiled ? 'v' : 'o'}:${m.owner}:${m.label}`).join('|');
}
