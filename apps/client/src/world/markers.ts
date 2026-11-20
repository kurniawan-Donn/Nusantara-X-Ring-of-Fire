import type { TFunction } from 'i18next';
import { isRevealed, MAP_MARKERS, type MapMarker, type World, type WorldResponse } from '@nusantarax/shared';
import type { MapMarkerView } from '../game/mapMarkers';

type Ownership = Pick<WorldResponse, 'territories'>;

/** Public owner of a marker's zone (territories are sent for every held zone, fog or not). */
export function markerOwner(marker: MapMarker, data: Ownership): { owner: MapMarkerView['owner']; tag: string | null } {
  const territory = data.territories.find((tr) => tr.zone === marker.zone);
  if (!territory) return { owner: 'none', tag: null };
  return { owner: territory.isMine ? 'mine' : 'other', tag: territory.allianceTag };
}

/** Every map marker with its fog state for this player; names are translated here (React side). */
export function markerViews(world: World, fog: Uint8Array, data: Ownership, t: TFunction): MapMarkerView[] {
  return MAP_MARKERS.map((marker) => ({
    kind: marker.kind,
    key: marker.key,
    x: marker.x,
    y: marker.y,
    label: t('world.fortress', { zone: t(`zones.${marker.zone}`) }),
    veiled: !isRevealed(fog, world, marker.x, marker.y),
    owner: markerOwner(marker, data).owner,
  }));
}

/** Phase 11C-UI: when the owner of a zone captured its fortress (ISO), or null for a neutral fortress. */
export function heldSince(data: Ownership, zone: MapMarker['zone']): string | null {
  return data.territories.find((tr) => tr.zone === zone)?.since ?? null;
}
