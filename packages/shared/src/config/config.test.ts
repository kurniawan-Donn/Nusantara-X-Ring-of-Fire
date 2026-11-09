import { describe, expect, it } from 'vitest';
import { FACTION_KEYS, FACTIONS } from './factions';
import { RESOURCE_KEYS, STARTING_RESOURCES } from './resources';
import { STARTING_ZONE, ZONE_KEYS } from './zones';

describe('factions config', () => {
  it('defines exactly the three GDD factions, keyed consistently', () => {
    expect([...FACTION_KEYS]).toEqual(['obsidian_order', 'ember_clan', 'krakatau_league']);
    for (const key of FACTION_KEYS) expect(FACTIONS[key].key).toBe(key);
  });

  it('matches the GDD §3 bonuses', () => {
    expect(FACTIONS.obsidian_order.bonuses).toMatchObject({ buildingUpgradeTimeMultiplier: 0.9, vehicleAttackMultiplier: 1.05 });
    expect(FACTIONS.ember_clan.bonuses).toMatchObject({ foodProductionMultiplier: 1.1, infantryIgnoresVolcanicPenalty: true });
    expect(FACTIONS.krakatau_league.bonuses).toMatchObject({ seaSpeedMultiplier: 1.2, carryCapacityMultiplier: 1.1 });
  });
});

describe('starting resources', () => {
  it('matches GDD §4', () => {
    expect(STARTING_RESOURCES).toEqual({ food: 2000, obsidian: 2000, sulfur: 500, geothermal: 0 });
    expect(Object.keys(STARTING_RESOURCES).sort()).toEqual([...RESOURCE_KEYS].sort());
  });
});

describe('zones', () => {
  it('starts new cities in a Lombok zone', () => {
    expect(ZONE_KEYS).toContain(STARTING_ZONE);
    expect(STARTING_ZONE.startsWith('lombok')).toBe(true);
  });
});
