/**
 * Factions (GDD §3). Chosen after registering; can be changed once for free.
 * Names, lore and bonus descriptions are i18n keys `factions.<key>.*` — never hardcoded here.
 * Bonuses are recorded as data now; game systems apply them in later phases.
 */

export const FACTION_KEYS = ['obsidian_order', 'ember_clan', 'krakatau_league'] as const;
export type FactionKey = (typeof FACTION_KEYS)[number];

export interface FactionBonuses {
  /** Multiplier on building upgrade time (0.9 = 10% faster). */
  buildingUpgradeTimeMultiplier: number;
  /** Multiplier on vehicle attack. */
  vehicleAttackMultiplier: number;
  /** Multiplier on food production. */
  foodProductionMultiplier: number;
  /** Infantry ignores the volcanic terrain speed penalty. */
  infantryIgnoresVolcanicPenalty: boolean;
  /** Multiplier on speed across sea / crossings. */
  seaSpeedMultiplier: number;
  /** Multiplier on march carry capacity. */
  carryCapacityMultiplier: number;
}

export interface FactionConfig {
  key: FactionKey;
  /** Placeholder accent colour (CSS hex). */
  color: string;
  bonuses: FactionBonuses;
}

const NO_BONUS: FactionBonuses = {
  buildingUpgradeTimeMultiplier: 1,
  vehicleAttackMultiplier: 1,
  foodProductionMultiplier: 1,
  infantryIgnoresVolcanicPenalty: false,
  seaSpeedMultiplier: 1,
  carryCapacityMultiplier: 1,
};

export const FACTIONS: Readonly<Record<FactionKey, FactionConfig>> = {
  obsidian_order: {
    key: 'obsidian_order',
    color: '#5b3a8c',
    bonuses: { ...NO_BONUS, buildingUpgradeTimeMultiplier: 0.9, vehicleAttackMultiplier: 1.05 },
  },
  ember_clan: {
    key: 'ember_clan',
    color: '#e0702a',
    bonuses: { ...NO_BONUS, foodProductionMultiplier: 1.1, infantryIgnoresVolcanicPenalty: true },
  },
  krakatau_league: {
    key: 'krakatau_league',
    color: '#1fa3a3',
    bonuses: { ...NO_BONUS, seaSpeedMultiplier: 1.2, carryCapacityMultiplier: 1.1 },
  },
};
