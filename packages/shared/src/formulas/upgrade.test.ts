import { describe, expect, it } from 'vitest';
import { startingBuildingLevels } from '../config/buildings';
import { checkUpgrade, type UpgradeCheckInput } from './upgrade';

const rich = { food: 1e6, obsidian: 1e6, sulfur: 1e6, geothermal: 1e6 };
const input = (overrides: Partial<UpgradeCheckInput> = {}): UpgradeCheckInput => ({
  levels: startingBuildingLevels(),
  queueBusy: false,
  amounts: { food: 2000, obsidian: 2000, sulfur: 500, geothermal: 0 },
  ...overrides,
});

describe('checkUpgrade', () => {
  it('allows the HQ and new level-1 buildings in a starting city', () => {
    expect(checkUpgrade(input(), 'hq')).toMatchObject({ ok: true, targetLevel: 2, cost: { food: 480, obsidian: 480 } });
    expect(checkUpgrade(input(), 'barracks')).toMatchObject({ ok: true, targetLevel: 1 });
  });

  it('never lets a building exceed the HQ level', () => {
    expect(checkUpgrade(input(), 'ash_farm')).toMatchObject({ ok: false, reason: 'exceeds_hq', targetLevel: 2, requiredHqLevel: 2 });
    const levels = { ...startingBuildingLevels(), hq: 2 };
    expect(checkUpgrade(input({ levels }), 'ash_farm')).toMatchObject({ ok: true, targetLevel: 2 });
  });

  it('keeps buildings locked until the HQ unlock level', () => {
    expect(checkUpgrade(input(), 'sulfur_refinery')).toMatchObject({ ok: false, reason: 'locked', requiredHqLevel: 2 });
    expect(checkUpgrade(input({ levels: { ...startingBuildingLevels(), hq: 2 } }), 'sulfur_refinery')).toMatchObject({ ok: true });
    expect(checkUpgrade(input({ levels: { ...startingBuildingLevels(), hq: 3 }, amounts: rich }), 'geothermal_well')).toMatchObject({
      ok: false,
      reason: 'locked',
      requiredHqLevel: 4,
    });
  });

  it('allows only one item in the build queue', () => {
    expect(checkUpgrade(input({ queueBusy: true }), 'hq')).toMatchObject({ ok: false, reason: 'queue_busy' });
  });

  it('reports the shortfall when resources are missing', () => {
    const result = checkUpgrade(input({ amounts: { food: 100, obsidian: 479.9, sulfur: 0, geothermal: 0 } }), 'hq');
    expect(result).toMatchObject({
      ok: false,
      reason: 'insufficient_resources',
      missing: { food: 380, obsidian: 1, sulfur: 0, geothermal: 0 },
    });
  });

  it('requires Geothermal for level 5+', () => {
    const levels = { ...startingBuildingLevels(), hq: 4 };
    const noGeo = { ...rich, geothermal: 0 };
    expect(checkUpgrade(input({ levels, amounts: noGeo }), 'hq')).toMatchObject({ reason: 'insufficient_resources', missing: { geothermal: 200 } });
  });

  it('stops at level 10', () => {
    const levels = { ...startingBuildingLevels(), hq: 10 };
    expect(checkUpgrade(input({ levels, amounts: rich }), 'hq')).toEqual({ ok: false, reason: 'max_level', targetLevel: 11 });
  });
});
