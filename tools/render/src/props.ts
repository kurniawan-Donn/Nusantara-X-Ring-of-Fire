import { CITY_LAYOUT, CITY_PLOTS, cityGroundAt, createRng, type District } from '@nusantarax/shared';

/**
 * Small props along the city roads (Fase Aset-3): seeded, pure placement; Blender only draws the list.
 *
 * The props are baked into the background, so building sprites are always drawn over them. A prop
 * whose picture reached into a plot would look cut off by the building standing behind it, so the
 * whole picture (foot to top) must stay clear of every plot, hidden reserve plots included.
 */

export interface PropKind {
  /** Model path under NX_ASSETS_SRC/kenney. */
  model: string;
  /** Height range (tiles / BU). */
  height: readonly [number, number];
  /** Footprint radius at the largest height, turned any way (tiles). Checked against the model in Blender. */
  radius: number;
  /** Palette colours, one picked per prop. */
  colors: readonly string[];
  /** How many to place per district (a district may end up with fewer when it is full). */
  count: Partial<Record<District, number>>;
}

export interface GroundProp {
  kind: string;
  model: string;
  x: number;
  y: number;
  rot: number;
  height: number;
  radius: number;
  color: string;
}

export const PROP_RULES = {
  seed: 'ground-props-2',
  /** Higher props would look like something to click. */
  maxHeight: 0.7,
  /** Clear space between a prop's picture and a plot (tiles). */
  plotMargin: 0.08,
  /** Clear space between two props (tiles). */
  gap: 0.12,
  /** Props may stand on an avenue only this close to its edge (tiles, to the prop centre). */
  avenueEdge: 0.45,
  /** Off the road, most props stand at most this far from one (tiles). */
  roadside: 1.1,
  /** Share of props that may stand anywhere in the district. */
  anywhere: 0.35,
  attempts: 400,
} as const;

/** Screen px (2× file) per BU of height, over the 64 px a tile step moves the screen up: see ASSET_SPEC.md §1. */
const UP_TILES_PER_BU = ((128 / Math.SQRT2) * Math.cos(Math.PI / 6)) / 64;

const NATURE = 'Nature Kit/Models/GLTF format';
const SURVIVAL = 'kenney_survival-kit/Models/GLB format';
const TOWN = 'kenney_fantasy-town-kit_2.0/Models/GLB format';

/** Largest first: small stones fill what is left. Lanterns are unlit (the ember glow belongs to buildings of level 7–10). */
export const PROP_KINDS: Readonly<Record<string, PropKind>> = {
  cart: { model: `${TOWN}/cart.glb`, height: [0.3, 0.32], radius: 0.49, colors: ['wood'], count: { west: 1, south: 1, center: 1 } },
  log_stack: { model: `${NATURE}/log_stack.glb`, height: [0.2, 0.24], radius: 0.3, colors: ['wood_dark'], count: { west: 2, south: 1 } },
  planks: { model: `${SURVIVAL}/resource-planks.glb`, height: [0.08, 0.09], radius: 0.38, colors: ['wood'], count: { west: 1, center: 1 } },
  lantern: { model: `${TOWN}/lantern.glb`, height: [0.6, 0.65], radius: 0.08, colors: ['wood_dark'], count: { center: 2, west: 2, south: 2, north: 1, east: 1 } },
  signpost: { model: `${SURVIVAL}/signpost.glb`, height: [0.45, 0.5], radius: 0.13, colors: ['wood'], count: { west: 1, north: 1, south: 1 } },
  crate: { model: `${SURVIVAL}/box.glb`, height: [0.16, 0.2], radius: 0.15, colors: ['wood', 'wood_dark'], count: { center: 4, west: 3, north: 2, south: 1 } },
  barrel: { model: `${SURVIVAL}/barrel.glb`, height: [0.2, 0.24], radius: 0.13, colors: ['wood_dark', 'wood'], count: { center: 3, west: 2, north: 1, east: 1 } },
  stump: { model: `${NATURE}/stump_old.glb`, height: [0.12, 0.17], radius: 0.17, colors: ['wood_dark'], count: { south: 3, west: 2, east: 2 } },
  dry_bush: { model: `${NATURE}/plant_bush.glb`, height: [0.13, 0.2], radius: 0.24, colors: ['ijuk_light', 'moss_dark'], count: { south: 6, west: 4, center: 2 } },
  rock: { model: `${NATURE}/stone_smallD.glb`, height: [0.1, 0.18], radius: 0.23, colors: ['stone_dark', 'basalt'], count: { north: 3, east: 5, west: 2, south: 2 } },
  shard: { model: `${NATURE}/stone_smallA.glb`, height: [0.09, 0.16], radius: 0.22, colors: ['obsidian_dark'], count: { north: 6 } },
  grass: { model: `${NATURE}/grass_leafs.glb`, height: [0.08, 0.13], radius: 0.17, colors: ['moss_dark', 'ijuk_light'], count: { south: 8, west: 3 } },
  pebble: { model: `${NATURE}/stone_smallA.glb`, height: [0.04, 0.07], radius: 0.1, colors: ['stone_dark', 'tuff_dark'], count: { center: 3, west: 3, north: 2, east: 3, south: 2 } },
};

const SIZE = CITY_LAYOUT.size;

/** True when the picture of a prop (radius, height) at the tile point stays clear of every plot. */
export function clearOfPlots(x: number, y: number, radius: number, height: number): boolean {
  const reach = radius + PROP_RULES.plotMargin;
  const up = height * UP_TILES_PER_BU;
  return CITY_PLOTS.every((p) => {
    // The picture covers the foot swept up the screen, i.e. along tile (−1, −1): clip that segment against the grown plot.
    const lo = Math.max(0, x - (p.tileX + p.size + reach), y - (p.tileY + p.size + reach));
    const hi = Math.min(up, x - (p.tileX - reach), y - (p.tileY - reach));
    return lo > hi;
  });
}

const kindAt = (x: number, y: number) => cityGroundAt(Math.floor(x), Math.floor(y));
const DIRECTIONS = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;

/** On an avenue: distance to its edge, or Infinity when it is further than the allowed strip. */
function nearAvenueEdge(x: number, y: number): boolean {
  return DIRECTIONS.some(([dx, dy]) => {
    const k = kindAt(x + dx * PROP_RULES.avenueEdge, y + dy * PROP_RULES.avenueEdge);
    return k !== 'avenue' && k !== 'ring_road' && k !== 'wall' && k !== 'outside';
  });
}

function nearRoad(x: number, y: number): boolean {
  return DIRECTIONS.some(([dx, dy]) => {
    const k = kindAt(x + dx * PROP_RULES.roadside, y + dy * PROP_RULES.roadside);
    return k === 'avenue' || k === 'ring_road';
  });
}

/** District of a point; on an avenue the district just beside it. */
function districtAt(x: number, y: number): District | null {
  const k = kindAt(x, y);
  if (k === 'outside' || k === 'wall' || k === 'ring_road') return null;
  if (k !== 'avenue') return k;
  for (const [dx, dy] of DIRECTIONS) {
    const side = kindAt(x + dx * PROP_RULES.avenueEdge, y + dy * PROP_RULES.avenueEdge);
    if (side !== 'avenue' && side !== 'ring_road' && side !== 'wall' && side !== 'outside') return side;
  }
  return null;
}

const round = (n: number) => Math.round(n * 1000) / 1000;

function place(): GroundProp[] {
  const rng = createRng(PROP_RULES.seed);
  const props: GroundProp[] = [];
  for (const [kind, k] of Object.entries(PROP_KINDS)) {
    for (const [district, count] of Object.entries(k.count) as [District, number][]) {
      for (let n = 0; n < count; n++) {
        const anywhere = rng() < PROP_RULES.anywhere;
        for (let attempt = 0; attempt < PROP_RULES.attempts; attempt++) {
          const x = round(2 + rng() * (SIZE - 4));
          const y = round(2 + rng() * (SIZE - 4));
          const height = round(k.height[0] + rng() * (k.height[1] - k.height[0]));
          if (districtAt(x, y) !== district) continue;
          const road = kindAt(x, y) === 'avenue';
          if (road ? !nearAvenueEdge(x, y) : !anywhere && !nearRoad(x, y)) continue;
          if (!clearOfPlots(x, y, k.radius, height)) continue;
          if (props.some((p) => Math.hypot(p.x - x, p.y - y) < p.radius + k.radius + PROP_RULES.gap)) continue;
          props.push({ kind, model: k.model, x, y, rot: Math.floor(rng() * 360), height, radius: k.radius, color: k.colors[Math.floor(rng() * k.colors.length)] as string });
          break;
        }
      }
    }
  }
  return props;
}

let cached: GroundProp[] | null = null;
/** Every prop of the city background (the same list on every run). */
export function groundProps(): GroundProp[] {
  return (cached ??= place());
}
