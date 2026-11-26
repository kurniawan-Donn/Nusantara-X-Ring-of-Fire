import type { ResourceAmounts, ResourceKey } from './resources';

/**
 * City buildings (GDD §5). Names/descriptions are i18n keys `buildings.<key>.*`.
 * Barracks/hospital numbers live in config/military.ts.
 * Positions are plots in config/cityLayout.ts. Production buildings (several instances per city)
 * take their per-level numbers from config/productionTables.ts; the others use the formulas of
 * config/economy.ts with baseCost/baseDurationSec below.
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
  /** Phase 11C: Survivor Lodge (capacity in config/survivors.ts). */
  'survivor_lodge',
  /** Phase 11D: Ember Market (trades in config/market.ts). */
  'ember_market',
] as const;
export type BuildingKey = (typeof BUILDING_KEYS)[number];

export interface BuildingConfig {
  key: BuildingKey;
  /** Cost of level 1 (formula buildings only). Geothermal is added by the high-level rule (ECONOMY.geothermalRequirement). */
  baseCost?: ResourceAmounts;
  /** Seconds for level 1 (formula buildings only). */
  baseDurationSec?: number;
  /** Production buildings: the resource; per-level numbers come from PRODUCTION_TABLES. */
  production?: { resource: ResourceKey };
}

const cost = (food: number, obsidian: number, sulfur: number): ResourceAmounts => ({ food, obsidian, sulfur, geothermal: 0 });

export const BUILDINGS: Readonly<Record<BuildingKey, BuildingConfig>> = {
  hq: {
    key: 'hq',
    baseCost: cost(300, 300, 0),
    baseDurationSec: 60,
  },
  ash_farm: {
    key: 'ash_farm',
    production: { resource: 'food' },
  },
  obsidian_mine: {
    key: 'obsidian_mine',
    production: { resource: 'obsidian' },
  },
  sulfur_refinery: {
    key: 'sulfur_refinery',
    production: { resource: 'sulfur' },
  },
  geothermal_well: {
    key: 'geothermal_well',
    production: { resource: 'geothermal' },
  },
  warehouse: {
    key: 'warehouse',
    baseCost: cost(100, 100, 0),
    baseDurationSec: 25,
  },
  barracks: {
    key: 'barracks',
    baseCost: cost(150, 120, 0),
    baseDurationSec: 30,
  },
  field_hospital: {
    key: 'field_hospital',
    baseCost: cost(120, 100, 0),
    baseDurationSec: 30,
  },
  // Phase 11C (decision K1): non-production class with the P5 curves, Barracks-like base; the 11C
  // balance (2026-11-18, candidate C) set it to about a quarter of the Barracks base: the Lodge
  // competes with the HQ for resources and a build queue, and must not turn survivors into a tax.
  survivor_lodge: {
    key: 'survivor_lodge',
    baseCost: cost(40, 30, 0),
    baseDurationSec: 30,
  },
  // Phase 11D: non-production class with the P5 curves, Warehouse-like base (one instance, no work slots).
  ember_market: {
    key: 'ember_market',
    baseCost: cost(100, 100, 0),
    baseDurationSec: 30,
  },
};

export const PRODUCTION_BUILDING_KEYS = ['ash_farm', 'obsidian_mine', 'sulfur_refinery', 'geothermal_well'] as const satisfies readonly BuildingKey[];
export type ProductionBuildingKey = (typeof PRODUCTION_BUILDING_KEYS)[number];

export function isProductionBuilding(key: BuildingKey): key is ProductionBuildingKey {
  return (PRODUCTION_BUILDING_KEYS as readonly string[]).includes(key);
}
