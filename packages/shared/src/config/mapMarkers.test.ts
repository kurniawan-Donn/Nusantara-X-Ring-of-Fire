import { describe, expect, it } from 'vitest';
import { MAP_MARKERS, mapMarkerAt } from './mapMarkers';
import { WORLD } from './world';
import { isFortressZone } from '../formulas/fortress';

describe('landmarks (public static map points)', () => {
  it('lists every Territory Fortress of the config once, with its zone as key', () => {
    expect(MAP_MARKERS).toHaveLength(WORLD.fortresses.length);
    for (const f of WORLD.fortresses) {
      expect(mapMarkerAt(f.x, f.y)).toEqual({ kind: 'fortress', key: f.zone, x: f.x, y: f.y, zone: f.zone });
      expect(isFortressZone(f.zone)).toBe(true);
    }
    expect(new Set(MAP_MARKERS.map((l) => l.key)).size).toBe(MAP_MARKERS.length);
  });

  it('finds nothing on ordinary tiles', () => {
    expect(mapMarkerAt(0, 0)).toBeNull();
  });
});
