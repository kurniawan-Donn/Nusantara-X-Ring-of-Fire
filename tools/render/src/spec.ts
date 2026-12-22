import { createHash } from 'node:crypto';
import { CITY_LAYOUT, CITY_PLOTS, cityGroundAt, DISTRICTS, type GroundKind } from '@nusantarax/shared';
import { groundProps, type GroundProp } from './props';

/**
 * Render specification (Phase 11A-3): the numbers of docs/ASSET_SPEC.md §1, §5 and §6 as data.
 * `buildRenderSpec` turns them, with the city layout and ground from @nusantarax/shared, into the
 * JSON the Blender script reads (build/render/render-spec.json). Nothing in Python repeats these.
 */

export const BLENDER_VERSION = '5.3.0';

/** 2× file px per Blender unit along the screen (a tile diagonal of √2 BU = 128 px). */
export const PX_PER_BU = 128 / Math.SQRT2;

export const RENDER = {
  camera: {
    /** Blender rotation (degrees): X 60 = 30° elevation, which gives the 2:1 diamond. */
    rotation: [60, 0, 45] as const,
    /** Sprite canvas 512 px → 512 / PX_PER_BU ≈ 5.657 BU; shift_y 0.25 puts the anchor at (256, 384). */
    sprite: { size: 512, orthoScale: 512 / PX_PER_BU, shiftY: 0.25 },
    /** Whole background 4096×2048, rendered at once, then cut into 2048×1024 pieces. */
    background: { width: 4096, height: 2048, orthoScale: 4096 / PX_PER_BU },
  },
  sun: {
    /**
     * Elevation of the key light (degrees). Shadow length = height / tan(elevation).
     * 55° (decided 2026-11-12, Phase 11A-3): every footprint keeps its shadow inside a 512 canvas
     * within the height limits of ASSET_SPEC.md §5 (stepped HQ).
     */
    elevation: 55,
    /** Light from tile −x (upper left of the screen); shadows fall to tile +x (lower right). */
    fromTile: [-1, 0] as const,
    strength: 4,
    /** Angular diameter (degrees): soft shadow edge. */
    angle: 3,
  },
  /** Fill light from tile +y (south, the left face on screen) without shadows: left faces medium, right faces dark. */
  fill: { fromTile: [0, 1] as const, elevation: 35, strength: 1.2 },
  world: { color: [0.62, 0.58, 0.54] as const, strength: 0.35 },
  cycles: { device: 'CPU', samples: 128, seed: 11, threads: 8, denoise: true, backgroundSamples: 64 },
  /** Palette (sRGB hex). Materials of source models are mapped onto these by recipes. */
  palette: {
    ash_soil: '#6f6253',
    ash_soil_dark: '#4f453b',
    ash_soil_light: '#8a7c69',
    ember: '#e0702a',
    ember_dark: '#a8481c',
    obsidian: '#5a4a7a',
    obsidian_dark: '#3a2f52',
    moss: '#6f8a4a',
    moss_dark: '#4f6636',
    wood: '#6b5038',
    wood_dark: '#4a3626',
    stone: '#8a8378',
    stone_dark: '#5f5950',
    roof: '#7a3f2a',
    metal: '#6e6f73',
    wall: '#2f2b26',
    road: '#58503f',
    avenue: '#635a48',
    outside: '#2a2520',
    // Fase Aset-0 (docs/ART_GUIDE.md §2): thatch, sulfur, steam, volcanic glass, healing leaf, glow.
    ijuk: '#3b3028',
    ijuk_light: '#5a4a3a',
    cloth: '#b8ab92',
    cloth_dark: '#8c7f68',
    sulfur: '#c9b23a',
    sulfur_dark: '#8f7d24',
    steam: '#c9c4bb',
    obsidian_glass: '#2c2638',
    basalt: '#4a4540',
    tuff: '#8f826e',
    tuff_dark: '#6c604f',
    basalt_dark: '#34302c',
    leaf_med: '#5f9a4e',
    glow_ember: '#ff8a2e',
    glow_hot: '#ffc46b',
    // Fase Aset-1: faint violet glow inside obsidian crystals (lv7–10 only, never on the silhouette edge).
    glow_crystal: '#a98be0',
    // Ground of the districts: muted, darker than the building palette (the ground is lit at full).
    ground_center: '#4a4238',
    ground_north: '#3d3744',
    ground_east: '#4d362b',
    ground_south: '#3f472c',
    ground_west: '#43413b',
  },
  /** Ground colour per district (background and ground pads). */
  districtColor: { center: 'ground_center', north: 'ground_north', east: 'ground_east', south: 'ground_south', west: 'ground_west' } as const,
} as const;

export interface RenderSpec {
  blenderVersion: string;
  pxPerBu: number;
  camera: typeof RENDER.camera;
  sun: { elevation: number; fromTile: readonly number[]; strength: number; angle: number };
  fill: typeof RENDER.fill;
  world: typeof RENDER.world;
  cycles: typeof RENDER.cycles;
  palette: Record<string, string>;
  districtColor: Record<string, string>;
  layout: {
    size: number;
    hash: string;
    plots: { id: string; type: string | null; x: number; y: number; size: number; district: string; hidden: boolean }[];
    /** Ground kind of every tile in [-margin, size + margin), row by row (y), then x. */
    ground: { margin: number; tiles: GroundKind[][] };
    districts: readonly string[];
    /** Small props along the roads, baked into the background (Fase Aset-3, props.ts). */
    props: GroundProp[];
  };
}

/** Tiles of ground drawn outside the 24×24 grid (the background reaches past it). */
const GROUND_MARGIN = 14;

/** Hash of everything in the layout, ground and props that the background depends on. */
export function layoutHash(): string {
  const tiles: string[] = [];
  for (let y = 0; y < CITY_LAYOUT.size; y++) for (let x = 0; x < CITY_LAYOUT.size; x++) tiles.push(cityGroundAt(x, y));
  const plots = CITY_PLOTS.map((p) => `${p.id}:${p.tileX},${p.tileY},${p.size},${p.district},${p.hidden ? 1 : 0}`);
  return createHash('sha256').update(JSON.stringify({ size: CITY_LAYOUT.size, tiles, plots, props: groundProps() })).digest('hex').slice(0, 16);
}

export function buildRenderSpec(options: { sunElevation?: number } = {}): RenderSpec {
  const size = CITY_LAYOUT.size;
  const tiles: GroundKind[][] = [];
  for (let y = -GROUND_MARGIN; y < size + GROUND_MARGIN; y++) {
    const row: GroundKind[] = [];
    for (let x = -GROUND_MARGIN; x < size + GROUND_MARGIN; x++) row.push(cityGroundAt(x, y));
    tiles.push(row);
  }
  return {
    blenderVersion: BLENDER_VERSION,
    pxPerBu: PX_PER_BU,
    camera: RENDER.camera,
    sun: { ...RENDER.sun, elevation: options.sunElevation ?? RENDER.sun.elevation },
    fill: RENDER.fill,
    world: RENDER.world,
    cycles: RENDER.cycles,
    palette: RENDER.palette,
    districtColor: RENDER.districtColor,
    layout: {
      size,
      hash: layoutHash(),
      plots: CITY_PLOTS.map((p) => ({ id: p.id, type: p.buildingType, x: p.tileX, y: p.tileY, size: p.size, district: p.district, hidden: p.hidden === true })),
      ground: { margin: GROUND_MARGIN, tiles },
      districts: DISTRICTS,
      props: groundProps(),
    },
  };
}
