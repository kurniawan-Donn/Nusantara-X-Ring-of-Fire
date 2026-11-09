import type { ResourceAmounts, ResourceKey } from './resources';

/**
 * City buildings (GDD §5). Names/descriptions are i18n keys `buildings.<key>.*`.
 * Slots are fixed positions on the CITY_GRID_SIZE × CITY_GRID_SIZE city grid (top corner tile, size in tiles).
 */
export const BUILDING_KEYS = [
  'hq',
  'ash_farm',
  'obsidian_mine',
  'sulfur_refinery',
  'geothermal_well',
  'warehouse',
  'barracks',
  'field_hospital',
] as const;
export type BuildingKey = (typeof BUILDING_KEYS)[number];
export type BuildingLevels = Record<BuildingKey, number>;

export interface BuildingSlot {
  col: number;
  row: number;
  /** Footprint in tiles (square). */
  size: 1 | 2;
}

export interface BuildingConfig {
  key: BuildingKey;
  /** Cost of level 1. Geothermal is added by the high-level rule (ECONOMY.geothermalRequirement). */
  baseCost: ResourceAmounts;
  /** Seconds for level 1. */
  baseDurationSec: number;
  /** Hourly output at level 1, if the building produces a resource. */
  production?: { resource: ResourceKey; basePerHour: number };
  /** Minimum HQ level before the building can be built at all. */
  requiredHqLevel: number;
  /** Level a brand-new city starts with (0 = not built yet). */
  startingLevel: number;
  slot: BuildingSlot;
  /** Phase 3 effects, shown as information only for now. */
  effects?: { trainingBatchPerLevel?: number; woundedCapacityPerLevel?: number };
}

const cost = (food: number, obsidian: number, sulfur: number): ResourceAmounts => ({ food, obsidian, sulfur, geothermal: 0 });

export const BUILDINGS: Readonly<Record<BuildingKey, BuildingConfig>> = {
  hq: {
    key: 'hq',
    baseCost: cost(300, 300, 0),
    baseDurationSec: 60,
    requiredHqLevel: 0,
    startingLevel: 1,
    slot: { col: 5, row: 5, size: 2 },
  },
  ash_farm: {
    key: 'ash_farm',
    baseCost: cost(50, 80, 0),
    baseDurationSec: 20,
    production: { resource: 'food', basePerHour: 600 },
    requiredHqLevel: 1,
    startingLevel: 1,
    slot: { col: 2, row: 3, size: 1 },
  },
  obsidian_mine: {
    key: 'obsidian_mine',
    baseCost: cost(80, 50, 0),
    baseDurationSec: 20,
    production: { resource: 'obsidian', basePerHour: 500 },
    requiredHqLevel: 1,
    startingLevel: 1,
    slot: { col: 3, row: 8, size: 1 },
  },
  sulfur_refinery: {
    key: 'sulfur_refinery',
    baseCost: cost(100, 100, 0),
    baseDurationSec: 30,
    production: { resource: 'sulfur', basePerHour: 250 },
    requiredHqLevel: 2,
    startingLevel: 0,
    slot: { col: 8, row: 2, size: 1 },
  },
  geothermal_well: {
    key: 'geothermal_well',
    baseCost: cost(200, 200, 100),
    baseDurationSec: 45,
    production: { resource: 'geothermal', basePerHour: 100 },
    requiredHqLevel: 4,
    startingLevel: 0,
    slot: { col: 9, row: 8, size: 1 },
  },
  warehouse: {
    key: 'warehouse',
    baseCost: cost(100, 100, 0),
    baseDurationSec: 25,
    requiredHqLevel: 1,
    startingLevel: 1,
    slot: { col: 5, row: 2, size: 1 },
  },
  barracks: {
    key: 'barracks',
    baseCost: cost(150, 120, 0),
    baseDurationSec: 30,
    requiredHqLevel: 1,
    startingLevel: 0,
    slot: { col: 2, row: 6, size: 1 },
    effects: { trainingBatchPerLevel: 50 },
  },
  field_hospital: {
    key: 'field_hospital',
    baseCost: cost(120, 100, 0),
    baseDurationSec: 30,
    requiredHqLevel: 1,
    startingLevel: 0,
    slot: { col: 9, row: 5, size: 1 },
    effects: { woundedCapacityPerLevel: 200 },
  },
};

/** Building levels of a brand-new city. */
export function startingBuildingLevels(): BuildingLevels {
  const levels = {} as BuildingLevels;
  for (const key of BUILDING_KEYS) levels[key] = BUILDINGS[key].startingLevel;
  return levels;
}
