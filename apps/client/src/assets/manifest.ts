import {
  BUILDING_KEYS,
  DISTRICTS,
  FUTURE_BUILDING_KEYS,
  type BuildingKey,
  type District,
  type FutureBuildingKey,
  type ResourceKey,
  type TerrainKey,
} from '@nusantarax/shared';
import cityArtMeta from './city-art.meta.json';

/**
 * The ONLY place where visual assets are registered.
 * The world map still uses procedural placeholders (`placeholders`).
 *
 * City art (Phase 11A-2, `cityAssets` below) is file based: every sprite is a PNG in
 * public/assets/city following docs/ASSET_SPEC.md (2× files, 512×512 canvas, anchor at the centre
 * of the footprint diamond). Replacing art = replacing the file. The placeholders are made by
 * `npm run assets:placeholders -w @nusantarax/client` from these same entries.
 */

// ---------------------------------------------------------------------------------------------
// City art (Phase 11A-2). Geometry in docs/ASSET_SPEC.md; checked by test/cityAssets.test.ts.

/** A plot-sized sprite: PNG at 2×, shown at scale 1 / resolution. */
export interface SpriteAsset {
  /** Phaser texture key. */
  key: string;
  /** URL under the Vite public root. */
  url: string;
  /** Plot footprint in tiles (2×2 or 3×3). */
  footprint: 2 | 3;
  /** File size in px (power of two, so the texture gets mipmaps). */
  canvas: { w: number; h: number };
  /** File px of the centre of the footprint diamond (placed on the plot centre). */
  anchor: { x: number; y: number };
  /**
   * File px from the anchor up to the top of the visible art (±12 px, checked by the asset test).
   * The label sits just above it and clicks reach up to it.
   */
  height: number;
  /** File px per screen px at zoom 1. */
  resolution: 2;
}

/** Small status icon (labels and badges). */
export interface IconAsset {
  key: string;
  url: string;
  canvas: { w: number; h: number };
  anchor: { x: number; y: number };
  resolution: 2;
}

/** Building art for a range of levels (inclusive). */
export interface LevelVariant {
  minLevel: number;
  maxLevel: number;
  sprite: SpriteAsset;
}

/** One piece of the city background, at its position inside the whole background (file px). */
export interface BackgroundPiece {
  key: string;
  url: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

const CITY_ROOT = '/assets/city';
const SPRITE_CANVAS = { w: 512, h: 512 } as const;
const SPRITE_ANCHOR = { x: 256, y: 384 } as const;
const ICON_CANVAS = { w: 64, h: 64 } as const;
/** Level ranges with their own building art. */
export const LEVEL_BANDS = [
  [1, 3],
  [4, 6],
  [7, 10],
] as const;
export const MARKER_KINDS = ['empty', 'locked', 'buildable', 'hover', 'selected', 'construction'] as const;
export type MarkerKind = (typeof MARKER_KINDS)[number];
export const ICON_KINDS = ['locked', 'construction', 'buildable', 'ruin'] as const;
export type IconKind = (typeof ICON_KINDS)[number];

/**
 * Measured data per sprite (Phase 11A-3), written by the render pipeline (tools/render) and the
 * placeholder script from the files themselves, never by hand. The asset test requires an entry
 * for every sprite and checks it against the file.
 */
export interface CityArtMetaEntry {
  /** File px from the anchor up to the top of the art. */
  height: number;
  box: { x0: number; y0: number; x1: number; y1: number };
  borderAlpha: number;
  halo: number;
  shadow?: { box: { x0: number; y0: number; x1: number; y1: number }; dx: number; dy: number };
  /** Who made the file: "placeholder" or the Blender recipe name. */
  source: string;
}
export const cityArtSprites: Readonly<Record<string, CityArtMetaEntry>> = cityArtMeta.sprites;

const sprite = (key: string, path: string, footprint: 2 | 3): SpriteAsset => ({
  key: `cityart.${key}`,
  url: `${CITY_ROOT}/${path}@2x.png`,
  footprint,
  canvas: SPRITE_CANVAS,
  anchor: SPRITE_ANCHOR,
  // The fallback only covers a file without metadata (the asset test fails on it).
  height: cityArtSprites[`cityart.${key}`]?.height ?? footprint * 32,
  resolution: 2,
});
const sizeName = (footprint: 2 | 3) => `${footprint}x${footprint}`;
const footprintOf = (key: BuildingKey): 2 | 3 => (key === 'hq' ? 3 : 2);
const BACKGROUND = { w: 4096, h: 2048, pieceW: 2048, pieceH: 1024 } as const;
/**
 * File format of the background pieces, from the metadata (Phase 11A-3): the rendered background
 * is opaque, so it ships as WebP; the placeholder is PNG.
 */
const BACKGROUND_FORMAT: 'png' | 'webp' = (cityArtMeta as { background?: { format?: string } }).background?.format === 'webp' ? 'webp' : 'png';

export const cityAssets = {
  /** 4096×2048 (2×) in four 2048×1024 pieces; the top corner of tile (0,0) is at `origin` (file px). */
  background: {
    resolution: 2 as const,
    size: { w: BACKGROUND.w, h: BACKGROUND.h },
    origin: { x: 2048, y: 256 },
    pieces: [0, 1].flatMap((row) =>
      [0, 1].map(
        (col): BackgroundPiece => ({
          key: `cityart.bg.${col}.${row}`,
          url: `${CITY_ROOT}/background/bg_${col}_${row}@2x.${BACKGROUND_FORMAT}`,
          x: col * BACKGROUND.pieceW,
          y: row * BACKGROUND.pieceH,
          w: BACKGROUND.pieceW,
          h: BACKGROUND.pieceH,
        }),
      ),
    ),
  },
  /** Ground pad under each plot, per district. */
  ground: Object.fromEntries(
    DISTRICTS.map((d) => [d, { 2: sprite(`ground.${d}.2`, `ground/${d}_2x2`, 2), 3: sprite(`ground.${d}.3`, `ground/${d}_3x3`, 3) }]),
  ) as Record<District, Record<2 | 3, SpriteAsset>>,
  buildings: Object.fromEntries(
    BUILDING_KEYS.map((k) => [
      k,
      LEVEL_BANDS.map(([min, max]) => ({
        minLevel: min,
        maxLevel: max,
        sprite: sprite(`b.${k}.${min}`, `buildings/${k}_lv${min}-${max}`, footprintOf(k)),
      })),
    ]),
  ) as Record<BuildingKey, LevelVariant[]>,
  ruins: Object.fromEntries(FUTURE_BUILDING_KEYS.map((k) => [k, sprite(`ruin.${k}`, `ruins/${k}`, 2)])) as Record<FutureBuildingKey, SpriteAsset>,
  markers: Object.fromEntries(
    MARKER_KINDS.map((m) => [
      m,
      {
        2: sprite(`marker.${m}.2`, `markers/${m}_${sizeName(2)}`, 2),
        3: sprite(`marker.${m}.3`, `markers/${m}_${sizeName(3)}`, 3),
      },
    ]),
  ) as Record<MarkerKind, Record<2 | 3, SpriteAsset>>,
  icons: Object.fromEntries(
    ICON_KINDS.map((i): [IconKind, IconAsset] => [
      i,
      { key: `cityart.icon.${i}`, url: `${CITY_ROOT}/icons/${i}@2x.png`, canvas: ICON_CANVAS, anchor: { x: 32, y: 32 }, resolution: 2 },
    ]),
  ) as Record<IconKind, IconAsset>,
  /** Labels: Phaser text at devicePixelRatio, constant screen size (scaled by 1 / zoom). */
  label: {
    fontFamily: 'system-ui, "Segoe UI", sans-serif',
    fontSize: 12,
    badgeFontSize: 11,
    /** Icon size in screen px next to labels and in badges. */
    iconSize: 14,
    color: '#f3ead8',
    mutedColor: '#b3a68f',
    stroke: '#15130f',
    strokeThickness: 3,
    /** Screen px between the label and the top of the sprite. */
    gap: 2,
  },
  camera: {
    minZoom: 0.6,
    maxZoom: 1.5,
    /** Default zoom = clamp(free canvas width / defaultZoomWidth, defaultMin, defaultMax). */
    defaultZoomWidth: 640,
    defaultMin: 0.8,
    defaultMax: 1,
    wheelFactor: 1.12,
    /** Pointer travel (screen px) before a press becomes a drag instead of a click. */
    dragThreshold: 6,
    /** Extra screen px around the view when culling plots. */
    cullMargin: 128,
    /** Camera pan to a plot (ms). */
    panMs: 350,
  },
  grid: { color: 0xd8cbb0, alpha: 0.2 },
  /** Construction progress bar above a plot (screen px). */
  progress: { width: 64, height: 6, fill: 0xe0702a, back: 0x15130f, border: 0xf3ead8 },
  /** Highlight after the city summary moved the camera to a plot (ms). */
  focusPulseMs: 900,
  /** Buildable plots pulse in build mode (alpha range, period ms). */
  buildablePulse: { min: 0.45, max: 1, periodMs: 1100 },
} as const;

/** Building art for a level (≥ 1); the last band covers anything above it. */
export function buildingSprite(key: BuildingKey, level: number): SpriteAsset {
  const variants = cityAssets.buildings[key];
  const match = variants.find((v) => level >= v.minLevel && level <= v.maxLevel) ?? variants[variants.length - 1];
  return (match as LevelVariant).sprite;
}

/** Every city plot sprite as a list (loading, tests, the placeholder script). */
export function citySprites(): SpriteAsset[] {
  return [
    ...Object.values(cityAssets.ground).flatMap((g) => [g[2], g[3]]),
    ...Object.values(cityAssets.buildings).flatMap((v) => v.map((x) => x.sprite)),
    ...Object.values(cityAssets.ruins),
    ...Object.values(cityAssets.markers).flatMap((m) => [m[2], m[3]]),
  ];
}

/** Every city texture to load (these, and only these, get mipmaps). */
export function cityImageAssets(): ImageAsset[] {
  return [
    ...cityAssets.background.pieces.map(({ key, url }) => ({ key, url })),
    ...citySprites().map(({ key, url }) => ({ key, url })),
    ...Object.values(cityAssets.icons).map(({ key, url }) => ({ key, url })),
  ];
}

export interface ImageAsset {
  /** Phaser texture key. */
  key: string;
  /** URL relative to the Vite public root or an imported asset URL. */
  url: string;
}

// ---------------------------------------------------------------------------------------------
// Item icons (Phase 11B-1): HTML images in the inventory and toasts, by `ItemDef.iconKey`.
// Placeholders from the same script as the city art (scripts/make-city-placeholders.ts).

export const ITEM_ICON_KEYS = [
  'speedup_any',
  'speedup_build',
  'speedup_train',
  'speedup_heal',
  'resource_food',
  'resource_obsidian',
  'resource_sulfur',
  'resource_geothermal',
  'stamina',
  'chest_ash',
  'chest_ember',
] as const;
export type ItemIconKey = (typeof ITEM_ICON_KEYS)[number];

export const itemAssets = {
  icons: Object.fromEntries(
    ITEM_ICON_KEYS.map((k): [ItemIconKey, IconAsset] => [k, { key: `itemart.${k}`, url: `/assets/items/${k}@2x.png`, canvas: ICON_CANVAS, anchor: { x: 32, y: 32 }, resolution: 2 }]),
  ) as Record<ItemIconKey, IconAsset>,
  /** Rarity frame colours (CSS). */
  rarity: { common: '#8a8378', uncommon: '#6f8a4a', rare: '#5a7ab0', epic: '#9a5ab8' },
} as const;

// HUD icons (Phase 11C-2): HTML images in the HUD and panels. Placeholders from the same script.
export const HUD_ICON_KEYS = ['survivor', 'market', 'quest'] as const;
export type HudIconKey = (typeof HUD_ICON_KEYS)[number];
export const hudAssets = {
  icons: Object.fromEntries(
    HUD_ICON_KEYS.map((k): [HudIconKey, IconAsset] => [k, { key: `hudart.${k}`, url: `/assets/hud/${k}@2x.png`, canvas: ICON_CANVAS, anchor: { x: 32, y: 32 }, resolution: 2 }]),
  ) as Record<HudIconKey, IconAsset>,
} as const;

/** Icon of an item's `iconKey` (unknown keys fall back to the general speedup icon). */
export function itemIcon(iconKey: string): IconAsset {
  return (itemAssets.icons as Record<string, IconAsset>)[iconKey] ?? itemAssets.icons.speedup_any;
}

export const assetManifest = {
  images: [] as readonly ImageAsset[],

  placeholders: {
    /** Canvas background (volcanic ash night). */
    backgroundColor: '#15130f',
    /** Colour of each building in the generated city placeholders (scripts/make-city-placeholders.ts). */
    buildings: {
      hq: 0xa0522d,
      ash_farm: 0x7d9b3a,
      obsidian_mine: 0x6a5a8c,
      sulfur_refinery: 0xc9a93a,
      geothermal_well: 0xc4562b,
      warehouse: 0x8a7a5c,
      barracks: 0x6b7480,
      field_hospital: 0xb8b2a6,
      survivor_lodge: 0x9c7a4f,
      ember_market: 0xd9822b,
    } satisfies Record<BuildingKey, number>,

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
      /**
       * Map markers through the Ash Fog (fortresses; ports later). `veiled` = the tile is still
       * fogged: a ghost outline of the block with a pennant, in the owner's colour when the zone
       * is held (ownership is public). Labels keep their on-screen size (scale 1 / zoom, limited).
       */
      marker: {
        fortress: {
          /** Placeholder icon drawn by the scene / minimap (key kept for a real sprite later). */
          iconKey: 'worldart.marker.fortress',
          veiled: { neutral: 0xd9cdb6, ally: 0x8fe39a, enemy: 0xf08a84, fillAlpha: 0.16, outlineAlpha: 0.95, outlineWidth: 2, height: 20 },
        },
        label: { veiledColor: '#d9cdb6', fontSize: 12, scale: { min: 1, max: 4 } },
        /** Minimap marker (px): a diamond, hollow while veiled. */
        minimap: { size: 4, neutral: 0xc0392b, veiled: 0xd9cdb6, outline: '#0d0b09' },
      },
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
