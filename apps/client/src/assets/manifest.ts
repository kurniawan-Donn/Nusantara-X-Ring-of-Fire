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
    },
  },
} as const;

/** 0xRRGGBB → "#rrggbb" (for canvas / CSS). */
export function cssColor(color: number): string {
  return `#${color.toString(16).padStart(6, '0')}`;
}
