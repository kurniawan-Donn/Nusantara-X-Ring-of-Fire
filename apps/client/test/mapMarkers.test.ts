import { describe, expect, it } from 'vitest';
import type { TFunction } from 'i18next';
import { createFog, generateWorld, MAP_MARKERS, revealTiles } from '@nusantarax/shared';
import { assetManifest } from '../src/assets/manifest';
import { markerLabelScale, markerSignature } from '../src/game/mapMarkers';
import { markerOwner, markerViews } from '../src/world/markers';

const world = generateWorld();
const t = ((key: string, values?: Record<string, unknown>) => (values ? `${key}:${JSON.stringify(values)}` : key)) as unknown as TFunction;
const limits = { min: 1, max: 4 };

describe('map markers (fortresses through the fog)', () => {
  it('every fortress has a marker; veiled while its tile is fogged, open once revealed', () => {
    const fog = createFog(world);
    const veiled = markerViews(world, fog, { territories: [] }, t);
    expect(veiled.map((m) => m.key)).toEqual(MAP_MARKERS.map((m) => m.key));
    expect(veiled.every((m) => m.veiled && m.owner === 'none')).toBe(true);
    const first = MAP_MARKERS[0]!;
    revealTiles(fog, world, [{ x: first.x, y: first.y }]);
    const after = markerViews(world, fog, { territories: [] }, t);
    expect(after[0]!.veiled).toBe(false);
    expect(after.slice(1).every((m) => m.veiled)).toBe(true);
  });

  it('ownership is public: the marker carries the zone owner even while veiled', () => {
    const first = MAP_MARKERS[0]!;
    const data = { territories: [{ zone: first.zone, allianceTag: 'HLD', isMine: false }] };
    expect(markerOwner(first, data)).toEqual({ owner: 'other', tag: 'HLD' });
    expect(markerOwner(MAP_MARKERS[1]!, data)).toEqual({ owner: 'none', tag: null });
    expect(markerViews(world, createFog(world), data, t)[0]).toMatchObject({ veiled: true, owner: 'other' });
    expect(markerOwner(first, { territories: [{ zone: first.zone, allianceTag: 'AKU', isMine: true }] }).owner).toBe('mine');
  });

  it('labels keep their on-screen size: 1 / zoom within limits', () => {
    expect(markerLabelScale(1, limits)).toBe(1);
    expect(markerLabelScale(0.5, limits)).toBe(2);
    expect(markerLabelScale(0.25, limits)).toBe(4); // minimum map zoom: still full size
    expect(markerLabelScale(0.2, limits)).toBe(4); // 5 limited to max
    expect(markerLabelScale(1.5, limits)).toBe(1); // never smaller than the normal labels
    expect(markerLabelScale(0, limits)).toBe(4);
    // On screen: scale × zoom stays 1 across the usual zoom range.
    for (const zoom of [0.25, 0.4, 0.6, 0.8, 1]) expect(markerLabelScale(zoom, limits) * zoom).toBeCloseTo(1, 9);
  });

  it('the manifest limit keeps labels full size down to the minimum map zoom', () => {
    const world = assetManifest.placeholders.world;
    const scale = world.marker.label.scale;
    expect(markerLabelScale(world.zoom.min, scale) * world.zoom.min).toBeCloseTo(1, 9);
  });

  it('the signature changes only when what is drawn changes', () => {
    const fog = createFog(world);
    const a = markerViews(world, fog, { territories: [] }, t);
    expect(markerSignature(a)).toBe(markerSignature(markerViews(world, fog, { territories: [] }, t)));
    const first = MAP_MARKERS[0]!;
    expect(markerSignature(markerViews(world, fog, { territories: [{ zone: first.zone, allianceTag: 'X', isMine: false }] }, t))).not.toBe(markerSignature(a));
    revealTiles(fog, world, [{ x: first.x, y: first.y }]);
    expect(markerSignature(markerViews(world, fog, { territories: [] }, t))).not.toBe(markerSignature(a));
  });
});
