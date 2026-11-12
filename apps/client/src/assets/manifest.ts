import type { BuildingKey, ResourceKey, TerrainKey } from '@nusantarax/shared';

/**
 * The ONLY place where visual assets are registered.
 * Phases 0–2 use procedural placeholders; swapping in real art later means adding entries
 * to `images` (and pointing scenes at their keys) without touching game logic.
 */

export interface ImageAsset {
  /** Phaser texture key. */
  key: string;
  /** URL relative to the Vite public root or an imported asset URL. */
  url: string;
}

export const assetManifest = {
  images: [] as readonly ImageAsset[],

  placeholders: {
    /** Canvas background (volcanic ash night). */
    backgroundColor: '#15130f',
    /** Isometric diamond tile drawn with Graphics. 2:1 ratio. */
    isoTile: {
      width: 64,
      height: 32,
      fillColors: [0x4f4a3e, 0x5c5647] as const,
      strokeColor: 0x2a2620,
      strokeAlpha: 0.9,
    },
    /** Building placeholder: an isometric block in this colour. */
    buildings: {
      hq: 0xa0522d,
      ash_farm: 0x7d9b3a,
      obsidian_mine: 0x6a5a8c,
      sulfur_refinery: 0xc9a93a,
      geothermal_well: 0xc4562b,
      warehouse: 0x8a7a5c,
      barracks: 0x6b7480,
      field_hospital: 0xb8b2a6,
    } satisfies Record<BuildingKey, number>,
    buildingBlock: {
      /** Block height in px for level 1; grows per level. */
      baseHeight: 14,
      heightPerLevel: 2.5,
      /** Footprint inset so blocks sit inside their tiles (0–0.5). */
      inset: 0.14,
    },
    emptySlot: { fill: 0x8f8572, fillAlpha: 0.22, stroke: 0xd8cbb0, strokeAlpha: 0.7 },
    lockedSlot: { fill: 0x1c1915, fillAlpha: 0.6, stroke: 0x5a5040, strokeAlpha: 0.8 },
    /** Plot of a building from a later version (Phase 11A-1): rubble placeholder. */
    ruinSlot: { fill: 0x3a332a, fillAlpha: 0.75, stroke: 0x6e604c, strokeAlpha: 0.9 },
    highlight: { selected: 0xffffff, upgrading: 0xe0702a },
    label: { color: '#f3ead8', lockedColor: '#a99c86', stroke: '#15130f', fontSize: 11 },

    /** World map placeholders (Phase 4). */
    world: {
      terrain: {
        ash_plain: 0x8a8070,
        dead_forest: 0x4f5a3a,
        volcanic: 0x6b4234,
        lava_rock: 0x2a1c18,
        lake: 0x3d6f8a,
        sea: 0x1d3a4f,
        port: 0xd9b26a,
      } satisfies Record<TerrainKey, number>,
      resources: {
        food: 0x9bc25c,
        obsidian: 0x8c7fb8,
        sulfur: 0xe0c33a,
        geothermal: 0xe0602a,
      } satisfies Record<ResourceKey, number>,
      fortress: 0xc0392b,
      zoneLine: 0xf3ead8,
      label: { color: '#f3ead8', stroke: '#0d0b09', fontSize: 12 },

      /** Isometric world tile (same 2:1 diamond as the city). */
      tile: { width: 64, height: 32 },
      /** Subtle per-tile brightness variation of terrain (0 = flat). */
      terrainShade: 0.06,
      /** Tiles per chunk side; each chunk is one terrain texture + one fog texture. */
      chunkSize: 16,
      /** Fog texture resolution relative to terrain (fog edges are soft anyway). */
      fogTextureScale: 0.5,
      fog: { color: 0x0b0a09, alpha: 0.9 },
      zoom: { min: 0.25, max: 1.5, initial: 1.0, wheelFactor: 1.12, nodeLabelsFrom: 0.55 },
      /** Pointer travel (px) before a press becomes a drag instead of a click. */
      dragThreshold: 5,
      /** Outlines: my city, allied cities (Phase 7), everyone else. */
      city: { height: 22, ownOutline: 0xffffff, allyOutline: 0x5cc26b, allyOutlineWidth: 3, outline: 0x15130f },
      fortressBlock: { height: 26 },
      /** Fortress held by my alliance / another alliance (Phase 7). */
      fortressOwned: { ally: 0x3f9a4f, enemy: 0x8c2a2a },
      /** Faint tint over zones held by an alliance (Phase 7). */
      territory: { ally: 0x5cc26b, enemy: 0xe5645f, alpha: 0.14 },
      /** Ash Walker camp [NPC] (Phase 6): a low dark block. */
      camp: { color: 0x5a2a2a, height: 12, outline: 0xe0602a },
      /**
       * Ring of Fire's Wrath (Phase 9): blinking orange area during the warning, red-orange
       * overlay with ash particles during the eruption, and the Eruption Material icon.
       */
      eruption: {
        warning: { color: 0xff8a1f, alphaMin: 0.06, alphaMax: 0.38, periodMs: 900 },
        eruption: { color: 0xff3d0f, alpha: 0.34 },
        ash: { color: 0xd8cfc4, size: 5, lifespanMs: 2600, frequencyMs: 25, alpha: 0.85 },
        material: { color: 0xff9f2e, outline: 0xfff1b8, glow: 0xff5a1f, size: 0.62 },
      },
      /** Ring drawn around a shielded city. */
      shield: { color: 0x7fd3ff, width: 2, alpha: 0.9 },
      node: { size: 0.42 },
      selection: { color: 0xffffff, width: 2 },
      /** Marches on the map (Phase 5). */
      march: {
        path: { dash: 8, gap: 6, width: 2 },
        ownPath: 0xf3ead8,
        otherPath: 0xe0702a,
        /** Allied marches (Phase 7). */
        allyPath: 0x5cc26b,
        iconRadius: 7,
        ownOutline: 0xffffff,
        /** Icons float this many px above the tile centre. */
        lift: 10,
      },
      objectLabel: { color: '#f3ead8', allyColor: '#8fe39a', stroke: '#0d0b09', fontSize: 12, nodeFontSize: 10 },
      minimap: {
        /** Minimap pixels per world pixel (the minimap is the isometric map shrunk). */
        scale: 1 / 32,
        ownCity: 0xffffff,
        /** Own city marker size in minimap px (other cities are smaller). */
        ownCitySize: 7,
        citySize: 4,
        /** Fog over terrain on the minimap: lower than the main map so it stays usable for navigation. */
        fogAlpha: 0.65,
        camera: '#f3ead8',
      },
    },
  },
} as const;

/** 0xRRGGBB → "#rrggbb" (for canvas / CSS). */
export function cssColor(color: number): string {
  return `#${color.toString(16).padStart(6, '0')}`;
}
