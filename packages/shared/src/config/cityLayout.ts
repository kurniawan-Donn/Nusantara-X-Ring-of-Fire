import { MARKET } from './market';
import type { BuildingKey } from './buildings';

/**
 * City layout (GDD §5, Phase 11A-1): a 24×24 logical grid of 64×32 tiles with fixed typed plots.
 * HQ is 3×3 in the centre, every other plot 2×2. North = upper right on screen = smaller tileY
 * (toward Tambora); south = larger tileY; west = smaller tileX; east = larger tileX.
 * The outer ring of `wallRing` tiles stays empty for the Wall (v1.3), and so does the road ring
 * inside it: plots live in [wallRing + 1, size − wallRing − 2].
 */

/** Buildings planned for later versions; their plots show as ruins until then. */
export const FUTURE_BUILDING_KEYS = [
  'spear_barracks',
  'cavalry_stable',
  'archery_range',
  'scout_tower',
  'research_center',
  'embassy',
  'hero_hall',
] as const;
export type FutureBuildingKey = (typeof FUTURE_BUILDING_KEYS)[number];
/** Everything a plot can be typed as (null = hidden reserve plot). */
export type PlotType = BuildingKey | FutureBuildingKey;

export const DISTRICTS = ['center', 'north', 'east', 'south', 'west'] as const;
export type District = (typeof DISTRICTS)[number];

/** Active from an HQ level, or a ruin until a future version. */
export type PlotUnlock = { hqLevel: number } | { version: string };

export interface PlotConfig {
  id: string;
  /** null = hidden reserve plot without a type. */
  buildingType: PlotType | null;
  /** Top corner tile (column = x, row = y). */
  tileX: number;
  tileY: number;
  size: 2 | 3;
  district: District;
  unlock: PlotUnlock;
  /** 1-based order among plots of the same type (#1, #2, …). */
  instanceIndex: number;
  /** Level a brand-new city starts with on this plot (absent = empty). */
  startingLevel?: number;
  /** Hidden plots are not shown at all (reserve). */
  hidden?: boolean;
  /**
   * The building on this plot is replaced in a later version. Phase 11A-1 proposal (roadmap 11C-UI: v1.3): in v1.3 the
   * v1.1 Barracks on the Spear Barracks plot is renamed to `spear_barracks` (level and training
   * queue kept) by a data migration; the other two barracks plots unlock from level 0.
   */
  convertsTo?: { version: string; type: FutureBuildingKey };
}

const plot = (
  id: string,
  buildingType: PlotType | null,
  tileX: number,
  tileY: number,
  district: District,
  unlock: PlotUnlock,
  instanceIndex = 1,
  extra: Partial<PlotConfig> = {},
): PlotConfig => ({ id, buildingType, tileX, tileY, size: 2, district, unlock, instanceIndex, ...extra });

const hq = (level: number): PlotUnlock => ({ hqLevel: level });
const ruin = (version: string): PlotUnlock => ({ version });

export const CITY_LAYOUT = {
  /** Bump when plots of existing cities must be re-planned (server syncCityLayout migrates). */
  version: 1,
  size: 24,
  wallRing: 1,
  /** Minimum empty tiles between two plots (roads). */
  plotGap: 1,
  plots: [
    plot('hq', 'hq', 10, 10, 'center', hq(0), 1, { size: 3, startingLevel: 1 }),
    // Centre
    plot('warehouse', 'warehouse', 7, 8, 'center', hq(1), 1, { startingLevel: 1 }),
    // Phase 11C: open from the start (new cities get it at level 1; older cities via syncSurvivors).
    plot('survivor_lodge', 'survivor_lodge', 7, 13, 'center', hq(1), 1, { startingLevel: 1 }),
    // Phase 11D: opens at MARKET.unlockHqLevel (older cities see the empty plot; no free Market).
    plot('ember_market', 'ember_market', 14, 13, 'center', hq(MARKET.unlockHqLevel)),
    // DESIGN-TODO: districts of the Research Center, Embassy and Hero Hall are not in the GDD (placed per the 11A-1 map).
    plot('research_center', 'research_center', 14, 8, 'center', ruin('1.4')),
    // North (slopes): mines and refineries. Numbered from the HQ outward.
    plot('obsidian_mine_1', 'obsidian_mine', 8, 5, 'north', hq(1), 1, { startingLevel: 1 }),
    plot('obsidian_mine_2', 'obsidian_mine', 5, 5, 'north', hq(1), 2),
    plot('obsidian_mine_3', 'obsidian_mine', 8, 2, 'north', hq(5), 3),
    plot('obsidian_mine_4', 'obsidian_mine', 5, 2, 'north', hq(8), 4),
    plot('sulfur_refinery_1', 'sulfur_refinery', 14, 5, 'north', hq(2), 1),
    plot('sulfur_refinery_2', 'sulfur_refinery', 17, 5, 'north', hq(2), 2),
    plot('sulfur_refinery_3', 'sulfur_refinery', 14, 2, 'north', hq(6), 3),
    plot('sulfur_refinery_4', 'sulfur_refinery', 17, 2, 'north', hq(8), 4),
    // Phase 11A-3: moved off the north avenue (it stood in front of the HQ at 11,6); still a ruin, no data.
    plot('embassy', 'embassy', 20, 5, 'north', ruin('1.5')),
    // East (steam vents)
    plot('geothermal_well_1', 'geothermal_well', 17, 10, 'east', hq(4), 1),
    plot('geothermal_well_2', 'geothermal_well', 17, 13, 'east', hq(4), 2),
    plot('geothermal_well_3', 'geothermal_well', 20, 10, 'east', hq(9), 3),
    // South (fertile ash, water)
    plot('ash_farm_1', 'ash_farm', 8, 17, 'south', hq(1), 1, { startingLevel: 1 }),
    plot('ash_farm_2', 'ash_farm', 14, 17, 'south', hq(1), 2),
    plot('ash_farm_3', 'ash_farm', 8, 20, 'south', hq(3), 3),
    plot('ash_farm_4', 'ash_farm', 14, 20, 'south', hq(5), 4),
    plot('ash_farm_5', 'ash_farm', 17, 17, 'south', hq(7), 5),
    // West (gate road on rows 10–12)
    plot('spear_barracks', 'barracks', 2, 8, 'west', hq(1), 1, { convertsTo: { version: '1.3', type: 'spear_barracks' } }),
    plot('cavalry_stable', 'cavalry_stable', 2, 5, 'west', ruin('1.3')),
    plot('field_hospital', 'field_hospital', 2, 13, 'west', hq(1)),
    plot('archery_range', 'archery_range', 2, 16, 'west', ruin('1.3')),
    plot('scout_tower', 'scout_tower', 2, 19, 'west', ruin('1.3')),
    plot('hero_hall', 'hero_hall', 2, 2, 'west', ruin('1.6')),
    // Reserve
    plot('reserve_1', null, 20, 2, 'east', ruin('later'), 1, { hidden: true }),
    plot('reserve_2', null, 5, 20, 'south', ruin('later'), 2, { hidden: true }),
  ] satisfies PlotConfig[],
} as const;

/** Inclusive tile rectangle. */
export interface TileRect {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}
/** What the ground of a city tile shows (visual only: the background art and its placeholder). */
export type GroundKind = 'outside' | 'wall' | 'ring_road' | 'avenue' | District;

/**
 * Ground of the city (Phase 11A-3): the one source for the background art (Blender render in
 * tools/render and the placeholder script), so roads and districts can never drift from the plots.
 * Order of precedence: outside the grid → wall ring → ring road → avenues → districts (first match)
 * → `defaultDistrict`. Plots sit on their district's ground; no game logic reads this.
 */
export const CITY_GROUND = {
  /** Road ring just inside the wall ring (tiles). */
  ringRoad: 1,
  avenues: [
    // North–south avenue through the centre (interrupted by the HQ).
    { x0: 10, x1: 13, y0: 0, y1: 9 },
    { x0: 10, x1: 13, y0: 13, y1: 23 },
    // West gate road to the HQ.
    { x0: 0, x1: 9, y0: 10, y1: 12 },
  ] satisfies TileRect[],
  districts: [
    { district: 'west', rect: { x0: 0, x1: 4, y0: 0, y1: 23 } },
    { district: 'east', rect: { x0: 16, x1: 23, y0: 9, y1: 15 } },
    { district: 'north', rect: { x0: 0, x1: 23, y0: 0, y1: 7 } },
    { district: 'south', rect: { x0: 0, x1: 23, y0: 15, y1: 23 } },
  ] satisfies { district: District; rect: TileRect }[],
  defaultDistrict: 'center' as District,
} as const;

const inRect = (r: TileRect, x: number, y: number) => x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1;

/** Ground of a tile (any integer coordinates; outside the grid = 'outside'). */
export function cityGroundAt(x: number, y: number, size: number = CITY_LAYOUT.size, wallRing: number = CITY_LAYOUT.wallRing): GroundKind {
  if (x < 0 || y < 0 || x >= size || y >= size) return 'outside';
  const edge = Math.min(x, y, size - 1 - x, size - 1 - y);
  if (edge < wallRing) return 'wall';
  if (edge < wallRing + CITY_GROUND.ringRoad) return 'ring_road';
  if (CITY_GROUND.avenues.some((r) => inRect(r, x, y))) return 'avenue';
  return CITY_GROUND.districts.find((d) => inRect(d.rect, x, y))?.district ?? CITY_GROUND.defaultDistrict;
}

/** Problems with the ground (empty = valid): every tile of a visible plot is its own district's ground (never a road, the wall ring or outside). */
export function validateCityGround(plots: readonly PlotConfig[] = CITY_PLOTS): string[] {
  const errors: string[] = [];
  for (const p of plots) {
    if (p.hidden) continue; // reserve plots are not drawn
    for (let dy = 0; dy < p.size; dy++)
      for (let dx = 0; dx < p.size; dx++) {
        const g = cityGroundAt(p.tileX + dx, p.tileY + dy);
        if (g !== p.district) errors.push(`${p.id}: tile (${p.tileX + dx},${p.tileY + dy}) is ${g}, plot district ${p.district}`);
      }
  }
  return errors;
}

/** Expected plots per type (Phase 11A-1 brief, paired unlocks approved 2026-11-12). */
export const PLOT_COUNTS: Readonly<Partial<Record<PlotType, number>>> = {
  hq: 1,
  ash_farm: 5,
  obsidian_mine: 4,
  sulfur_refinery: 4,
  geothermal_well: 3,
  warehouse: 1,
  field_hospital: 1,
  barracks: 1,
  survivor_lodge: 1,
  ember_market: 1,
  cavalry_stable: 1,
  archery_range: 1,
  scout_tower: 1,
  research_center: 1,
  embassy: 1,
  hero_hall: 1,
};
export const RESERVE_PLOT_COUNT = 2;

export const CITY_PLOTS: readonly PlotConfig[] = CITY_LAYOUT.plots;
const BY_ID = new Map(CITY_PLOTS.map((p) => [p.id, p]));

export function plotById(id: string): PlotConfig | undefined {
  return BY_ID.get(id);
}

/** Plot unlocked by HQ level (false for ruins and reserve plots). */
export function isPlotOpen(p: PlotConfig, hqLevel: number): boolean {
  return 'hqLevel' in p.unlock && hqLevel >= p.unlock.hqLevel;
}

/** HQ level that opens the plot, or null for ruins / reserve. */
export function plotHqLevel(p: PlotConfig): number | null {
  return 'hqLevel' in p.unlock ? p.unlock.hqLevel : null;
}

/** Plots of a building type, in instance order. */
export function plotsOfType(type: PlotType): PlotConfig[] {
  return CITY_PLOTS.filter((p) => p.buildingType === type).sort((a, b) => a.instanceIndex - b.instanceIndex);
}

/** How many plots of `type` are open at this HQ level. */
export function openPlotCount(type: PlotType, hqLevel: number): number {
  return plotsOfType(type).filter((p) => isPlotOpen(p, hqLevel)).length;
}

/** Buildings a brand-new city starts with. */
export function startingBuildings(): { plotId: string; key: BuildingKey; level: number }[] {
  return CITY_PLOTS.filter((p) => p.startingLevel && p.buildingType && 'hqLevel' in p.unlock).map((p) => ({
    plotId: p.id,
    key: p.buildingType as BuildingKey,
    level: p.startingLevel ?? 0,
  }));
}

/**
 * Every problem with a layout (empty = valid): plots inside the grid and off the wall ring,
 * no overlap, at least `plotGap` empty tiles between plots, counts per type, unique ids and
 * consecutive instance numbers. Run by the shared tests and at server start.
 */
export function validateCityLayout(layout: {
  size: number;
  wallRing: number;
  plotGap: number;
  plots: readonly PlotConfig[];
}): string[] {
  const errors: string[] = [];
  const min = layout.wallRing + 1;
  const max = layout.size - layout.wallRing - 1; // exclusive end
  const ids = new Set<string>();
  for (const p of layout.plots) {
    if (ids.has(p.id)) errors.push(`duplicate id ${p.id}`);
    ids.add(p.id);
    if (p.tileX < min || p.tileY < min || p.tileX + p.size > max || p.tileY + p.size > max) {
      errors.push(`${p.id} is outside the area or on the wall ring`);
    }
    if ((p.buildingType === 'hq') !== (p.size === 3)) errors.push(`${p.id} has the wrong size`);
  }
  for (let i = 0; i < layout.plots.length; i++) {
    for (let j = i + 1; j < layout.plots.length; j++) {
      const a = layout.plots[i] as PlotConfig;
      const b = layout.plots[j] as PlotConfig;
      const gapX = Math.max(b.tileX - (a.tileX + a.size), a.tileX - (b.tileX + b.size));
      const gapY = Math.max(b.tileY - (a.tileY + a.size), a.tileY - (b.tileY + b.size));
      const gap = Math.max(gapX, gapY);
      if (gap < 0) errors.push(`${a.id} overlaps ${b.id}`);
      else if (gap < layout.plotGap) errors.push(`${a.id} touches ${b.id}`);
    }
  }
  const counts = new Map<PlotType | null, PlotConfig[]>();
  for (const p of layout.plots) counts.set(p.buildingType, [...(counts.get(p.buildingType) ?? []), p]);
  for (const [type, expected] of Object.entries(PLOT_COUNTS)) {
    const got = counts.get(type as PlotType)?.length ?? 0;
    if (got !== expected) errors.push(`${type}: ${got} plots, expected ${expected}`);
  }
  if ((counts.get(null)?.length ?? 0) !== RESERVE_PLOT_COUNT) errors.push('wrong number of reserve plots');
  for (const [type, plots] of counts) {
    if (type === null) continue;
    const indexes = plots.map((p) => p.instanceIndex).sort((a, b) => a - b);
    if (indexes.some((n, i) => n !== i + 1)) errors.push(`${type}: instance numbers are not 1..n`);
    // A later instance never opens before an earlier one.
    const levels = [...plots].sort((a, b) => a.instanceIndex - b.instanceIndex).map((p) => plotHqLevel(p) ?? Infinity);
    if (levels.some((l, i) => i > 0 && l < (levels[i - 1] as number))) errors.push(`${type}: unlock levels are not ascending`);
  }
  return errors;
}

/** Text map of the layout (dev tooling and docs): `#` wall ring, `.` free, letters = plots. */
export function cityLayoutAscii(plots: readonly PlotConfig[] = CITY_PLOTS, size = CITY_LAYOUT.size): string[] {
  const grid = Array.from({ length: size }, (_, y) =>
    Array.from({ length: size }, (_, x) => (x === 0 || y === 0 || x === size - 1 || y === size - 1 ? '#' : '.')),
  );
  for (const p of plots) {
    const mark = p.buildingType === null ? '?' : (p.buildingType[0] ?? '?');
    for (let dy = 0; dy < p.size; dy++) for (let dx = 0; dx < p.size; dx++) (grid[p.tileY + dy] as string[])[p.tileX + dx] = mark;
  }
  return grid.map((row) => row.join(' '));
}
