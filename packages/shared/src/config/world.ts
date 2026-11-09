import type { ResourceKey } from './resources';
import type { ZoneKey } from './zones';

/**
 * Static world map (GDD §8). Tile coordinates: x = 0..width-1 west→east, y = 0..height-1 north→south.
 * Shapes are inspired by Lombok/Sumbawa but simplified for gameplay. Changing anything that alters
 * the generated map MUST bump `generatorVersion` (the server then re-validates dynamic objects).
 */

export type Point = readonly [x: number, y: number];

export interface PortPairConfig {
  /** i18n key `ports.<key>` (names of both sides). */
  key: string;
  /** Target row on the Lombok east coast / Sumbawa west coast; the nearest coastal tile is used. */
  lombokY: number;
  sumbawaY: number;
}

export interface LandmarkConfig {
  /** i18n key `landmarks.<key>`. */
  key: 'rinjani' | 'segara_anak' | 'tambora' | 'bukit_bara' | 'kawah_obsidian' | 'padang_belerang';
  x: number;
  y: number;
  /** Area radius in tiles (cities keep ≥ cityMinDistance from its edge). */
  radius: number;
}

export interface FortressConfig {
  zone: ZoneKey;
  x: number;
  y: number;
}

export interface ZoneNodeConfig {
  zone: ZoneKey;
  count: number;
  minLevel: number;
  maxLevel: number;
  /** Relative weights of resource types (0 = never). */
  weights: Readonly<Record<ResourceKey, number>>;
}

export const WORLD = {
  seed: 'nusantara-baru-1',
  /** Bump whenever the generated terrain/zones/ports could change. */
  generatorVersion: 2,
  width: 160,
  height: 64,

  /**
   * Zone boundaries by x (inclusive starts). Tambora is NOT a box: it is the whole northern
   * peninsula, found by flood-filling land from the Tambora caldera while staying within
   * `tamboraPeninsula` (y ≤ maxY and x ≤ maxX). That cut runs across the eastern isthmus,
   * which becomes the border between Tambora and Sumbawa Timur.
   */
  zoneBounds: {
    lombokEastFromX: 30,
    straitFromX: 56,
    sumbawaWestFromX: 70,
    sumbawaEastFromX: 100,
    tamboraPeninsula: { maxY: 24, maxX: 131 },
  },

  /** Rough island outlines (clockwise polygons); the coast is roughened with noise. */
  shapes: {
    lombok: [
      [10, 10], [22, 7], [36, 6], [48, 8], [54, 14], [55, 24], [53, 34], [55, 44], [52, 52], [44, 56],
      [34, 55], [26, 57], [18, 55], [12, 51], [5, 52], [4, 46], [9, 42], [12, 36], [9, 28], [8, 18],
    ] as readonly Point[],
    sumbawaMain: [
      [71, 30], [76, 27], [84, 26], [92, 27], [98, 30], [102, 34], [108, 36], [113, 34], [117, 30], [120, 26],
      [128, 26], [136, 27], [145, 27], [150, 30], [153, 34], [150, 38], [145, 43], [140, 47], [134, 50], [124, 53],
      [114, 55], [102, 56], [92, 58], [82, 57], [74, 54], [70, 48], [72, 40], [70, 34],
    ] as readonly Point[],
    /** Sanggar peninsula with the Tambora caldera, joined to the main body by an isthmus in the east. */
    tamboraPeninsula: [
      [98, 12], [104, 6], [113, 4], [121, 5], [127, 9], [130, 15], [129, 22], [127, 29], [118, 29], [114, 24],
      [106, 22], [100, 20], [97, 16],
    ] as readonly Point[],
  },

  coast: {
    /** Max coastline displacement in tiles. */
    jitter: 2.2,
    noiseScale: 0.13,
    /** Land blobs smaller than this become sea; enclosed water smaller than this becomes land. */
    minIslandTiles: 12,
    minLakeTiles: 6,
    /** Outer frame that is always sea. */
    seaMargin: 3,
  },

  terrain: {
    forestNoiseScale: 0.17,
    /** Noise value above which land becomes dead forest (≈ share of forest). */
    forestThreshold: 0.62,
    /** Inside volcanic areas, noise above this becomes sharp lava rock. */
    lavaThreshold: 0.82,
    lavaNoiseScale: 0.35,
  },

  volcanoes: {
    rinjani: { x: 42, y: 17, volcanicRadius: 8, summitRadius: 1.6 },
    tambora: {
      x: 113,
      y: 12,
      volcanicRadius: 9,
      /** Caldera rim of lava rock between these radii, open in the gap sectors. */
      rimInner: 3.0,
      rimOuter: 4.3,
      /** Gaps in the rim (degrees, 0 = east, 90 = south). */
      rimGaps: [
        [60, 110],
        [330, 20],
      ] as readonly (readonly [number, number])[],
    },
    /** Smaller volcanic fields (no summit); each is also a named fictional landmark. */
    fields: [
      { x: 20, y: 47, radius: 3.5 },
      { x: 88, y: 46, radius: 4 },
      { x: 140, y: 38, radius: 4.5 },
    ] as readonly { x: number; y: number; radius: number }[],
  },

  lakes: [{ key: 'segara_anak', x: 37, y: 18, radius: 2.3 }] as readonly { key: string; x: number; y: number; radius: number }[],

  landmarks: [
    { key: 'rinjani', x: 42, y: 17, radius: 8 },
    { key: 'segara_anak', x: 37, y: 18, radius: 3 },
    { key: 'tambora', x: 113, y: 12, radius: 9 },
    // Fictional names for the smaller volcanic fields above.
    { key: 'bukit_bara', x: 20, y: 47, radius: 3.5 },
    { key: 'kawah_obsidian', x: 88, y: 46, radius: 4 },
    { key: 'padang_belerang', x: 140, y: 38, radius: 4.5 },
  ] as readonly LandmarkConfig[],

  /** 3 port pairs across the Alas Strait. */
  portPairs: [
    { key: 'kayangan_pototano', lombokY: 14, sumbawaY: 30 },
    { key: 'tanjungabu_telukbara', lombokY: 32, sumbawaY: 40 },
    { key: 'karanghitam_batuobsidian', lombokY: 46, sumbawaY: 50 },
  ] as readonly PortPairConfig[],

  /** One Territory Fortress per war zone (fixed). The tile and its neighbours are kept walkable. */
  fortresses: [
    { zone: 'sumbawa_west', x: 86, y: 38 },
    { zone: 'tambora', x: 106, y: 17 },
    { zone: 'sumbawa_east', x: 138, y: 44 },
  ] as readonly FortressConfig[],

  /** Fog of war (GDD §8). */
  fog: {
    /** Euclidean radius revealed around a city when it is placed. */
    cityRevealRadius: 10,
  },

  /** City placement rules (Chebyshev distances in tiles). */
  cityPlacement: {
    startingZones: ['lombok_west', 'lombok_east'] as readonly ZoneKey[],
    terrains: ['ash_plain', 'dead_forest'] as const,
    minDistanceToCity: 3,
    minDistanceToPort: 3,
    minDistanceToFortress: 3,
    /** From the edge of a landmark area. */
    minDistanceToLandmark: 3,
    minDistanceToNode: 2,
  },

  /** Resource points (GDD §8). DESIGN-TODO: counts, amounts and weights are balancing values. */
  resourceNodes: {
    /** Amount at level n = baseAmount × amountGrowth^(n−1). */
    baseAmount: 5000,
    amountGrowth: 1.4,
    /** Chebyshev spacing between nodes, and from ports/fortresses. */
    minSpacing: 3,
    minDistanceToPort: 2,
    minDistanceToFortress: 2,
    zones: [
      { zone: 'lombok_west', count: 30, minLevel: 1, maxLevel: 3, weights: { food: 40, obsidian: 40, sulfur: 20, geothermal: 0 } },
      { zone: 'lombok_east', count: 30, minLevel: 1, maxLevel: 3, weights: { food: 40, obsidian: 40, sulfur: 20, geothermal: 0 } },
      { zone: 'sumbawa_west', count: 35, minLevel: 3, maxLevel: 6, weights: { food: 30, obsidian: 30, sulfur: 20, geothermal: 20 } },
      { zone: 'sumbawa_east', count: 45, minLevel: 3, maxLevel: 6, weights: { food: 30, obsidian: 30, sulfur: 20, geothermal: 20 } },
      { zone: 'tambora', count: 20, minLevel: 5, maxLevel: 8, weights: { food: 15, obsidian: 25, sulfur: 25, geothermal: 35 } },
    ] as readonly ZoneNodeConfig[],
  },
} as const;
