import { carryCapacity, gatherDurationMs, MARCH, nodeAmount, UNITS, type ResourceKey, type UnitStack } from '@nusantarax/shared';

/** A typical gathering march for a stage of progress (assumption, see the report). */
export interface GatherStage {
  key: 'early' | 'mid' | 'late';
  label: string;
  /** HQ levels this stage covers (inclusive). */
  hqFrom: number;
  hqTo: number;
  troops: UnitStack[];
  /** Point level a player of this stage typically gathers at, and where. */
  pointLevel: number;
  zone: 'lombok' | 'sumbawa_west';
  /** Resources such points exist for in that zone (Geothermal only in Sumbawa). */
  resources: readonly ResourceKey[];
}

export const GATHER_STAGES: readonly GatherStage[] = [
  {
    key: 'early',
    label: 'Awal (Markas 1–3, Lombok)',
    hqFrom: 1,
    hqTo: 3,
    troops: [{ unitType: 'infantry', tier: 1, count: 100 }],
    pointLevel: 2,
    zone: 'lombok',
    resources: ['food', 'obsidian', 'sulfur'],
  },
  {
    key: 'mid',
    label: 'Menengah (Markas 4–5, Lombok)',
    hqFrom: 4,
    hqTo: 5,
    troops: [
      { unitType: 'infantry', tier: 1, count: 200 },
      { unitType: 'vehicle', tier: 1, count: 100 },
    ],
    pointLevel: 3,
    zone: 'lombok',
    resources: ['food', 'obsidian', 'sulfur'],
  },
  {
    key: 'late',
    label: 'Lanjut (Markas 6+, Sumbawa Barat)',
    hqFrom: 6,
    hqTo: 10,
    troops: [
      { unitType: 'infantry', tier: 2, count: 400 },
      { unitType: 'vehicle', tier: 2, count: 200 },
    ],
    pointLevel: 5,
    zone: 'sumbawa_west',
    resources: ['food', 'obsidian', 'sulfur', 'geothermal'],
  },
];

/** Typical one-way distance from the city to a free point (tiles; points sit inside the fog radius of 10). */
export const TYPICAL_DISTANCE_TILES = 8;

export const stageForHq = (hq: number): GatherStage => GATHER_STAGES.find((s) => hq >= s.hqFrom && hq <= s.hqTo) ?? (GATHER_STAGES[GATHER_STAGES.length - 1] as GatherStage);

/** One-way travel time (game ms, TIME_SCALE=1) over `tiles` of open ground for a march whose slowest unit has `speed`. */
export function travelMs(tiles: number, slowestSpeed: number, terrainMultiplier = 1): number {
  return (tiles / (MARCH.baseTilesPerMinute * slowestSpeed * terrainMultiplier)) * 60_000;
}

export interface GatherCycle {
  /** Units gathered per trip: min(carry, amount of a fresh point). */
  load: number;
  carry: number;
  /** Gathering only (game ms). */
  gatherMs: number;
  /** Travel both ways (game ms). */
  travelMs: number;
  /** Whole trip. */
  cycleMs: number;
  /** Average income per game hour over whole trips. */
  perHour: number;
}

/** A gathering trip at a point level with `troops` (no faction or territory bonus). */
/** `rateMultiplier` is a what-if on the gathering speed (1 = config as is). */
export function gatherCycle(troops: readonly UnitStack[], pointLevel: number, distanceTiles = TYPICAL_DISTANCE_TILES, rateMultiplier = 1): GatherCycle {
  const carry = carryCapacity(troops, null);
  const load = Math.min(carry, nodeAmount(pointLevel));
  const gatherMs = gatherDurationMs(load, pointLevel, 1, rateMultiplier);
  const slowest = Math.min(...troops.map((t) => UNITS[t.unitType].speed));
  const oneWay = travelMs(distanceTiles, slowest);
  const cycleMs = gatherMs + 2 * oneWay;
  return { load, carry, gatherMs, travelMs: 2 * oneWay, cycleMs, perHour: load / (cycleMs / 3_600_000) };
}
