import { describe, expect, it } from 'vitest';
import { checkHealing, checkTraining, type TrainingCheckInput } from './training';

const plenty = { food: 1e6, obsidian: 1e6, sulfur: 1e6, geothermal: 1e6 };
const input = (overrides: Partial<TrainingCheckInput> = {}): TrainingCheckInput => ({
  barracksLevel: 1,
  queueBusy: false,
  amounts: plenty,
  ...overrides,
});

describe('checkTraining', () => {
  it('needs a Barracks', () => {
    expect(checkTraining(input({ barracksLevel: 0 }), { unitType: 'infantry', tier: 1, count: 1 })).toMatchObject({
      ok: false,
      reason: 'barracks_required',
    });
  });

  it('trains every T1 unit at Barracks level 1', () => {
    for (const unitType of ['infantry', 'vehicle', 'artillery', 'scout'] as const) {
      expect(checkTraining(input(), { unitType, tier: 1, count: 10 })).toMatchObject({ ok: true, batchLimit: 50 });
    }
  });

  it('unlocks T2 at Barracks 4 and T3 at Barracks 7', () => {
    expect(checkTraining(input({ barracksLevel: 3 }), { unitType: 'infantry', tier: 2, count: 1 })).toMatchObject({
      reason: 'tier_locked',
      requiredBarracksLevel: 4,
    });
    expect(checkTraining(input({ barracksLevel: 4 }), { unitType: 'infantry', tier: 2, count: 1 })).toMatchObject({ ok: true });
    expect(checkTraining(input({ barracksLevel: 6 }), { unitType: 'vehicle', tier: 3, count: 1 })).toMatchObject({
      reason: 'tier_locked',
      requiredBarracksLevel: 7,
    });
    expect(checkTraining(input({ barracksLevel: 7 }), { unitType: 'vehicle', tier: 3, count: 1 })).toMatchObject({ ok: true });
  });

  it('keeps scouts at T1', () => {
    expect(checkTraining(input({ barracksLevel: 10 }), { unitType: 'scout', tier: 2, count: 1 })).toMatchObject({ reason: 'scout_tier' });
  });

  it('limits the batch to 50 × Barracks level and rejects bad counts', () => {
    expect(checkTraining(input({ barracksLevel: 2 }), { unitType: 'infantry', tier: 1, count: 100 })).toMatchObject({ ok: true });
    expect(checkTraining(input({ barracksLevel: 2 }), { unitType: 'infantry', tier: 1, count: 101 })).toMatchObject({
      reason: 'batch_limit',
      batchLimit: 100,
    });
    expect(checkTraining(input(), { unitType: 'infantry', tier: 1, count: 0 })).toMatchObject({ reason: 'invalid_count' });
    expect(checkTraining(input(), { unitType: 'infantry', tier: 1, count: 1.5 })).toMatchObject({ reason: 'invalid_count' });
  });

  it('has one training queue and checks the cost', () => {
    expect(checkTraining(input({ queueBusy: true }), { unitType: 'infantry', tier: 1, count: 1 })).toMatchObject({ reason: 'queue_busy' });
    expect(
      checkTraining(input({ amounts: { food: 100, obsidian: 100, sulfur: 0, geothermal: 0 } }), { unitType: 'infantry', tier: 1, count: 5 }),
    ).toMatchObject({ reason: 'insufficient_resources', missing: { food: 50, obsidian: 0 } });
  });
});

describe('checkHealing', () => {
  const wounded = [
    { unitType: 'infantry' as const, tier: 1 as const, count: 10 },
    { unitType: 'vehicle' as const, tier: 1 as const, count: 4 },
  ];
  const healing = (overrides = {}) => ({ wounded, queueBusy: false, amounts: plenty, ...overrides });

  it('heals part or all of the wounded', () => {
    expect(checkHealing(healing(), [{ unitType: 'infantry', tier: 1, count: 3 }])).toMatchObject({
      ok: true,
      cost: { food: 45, obsidian: 30 },
    });
    expect(
      checkHealing(healing(), [
        { unitType: 'infantry', tier: 1, count: 10 },
        { unitType: 'vehicle', tier: 1, count: 4 },
      ]),
    ).toMatchObject({ ok: true });
  });

  it('cannot heal more than are wounded (duplicates are summed)', () => {
    expect(checkHealing(healing(), [{ unitType: 'infantry', tier: 1, count: 11 }])).toMatchObject({ reason: 'exceeds_wounded' });
    expect(
      checkHealing(healing(), [
        { unitType: 'infantry', tier: 1, count: 6 },
        { unitType: 'infantry', tier: 1, count: 6 },
      ]),
    ).toMatchObject({ reason: 'exceeds_wounded' });
    expect(checkHealing(healing(), [{ unitType: 'artillery', tier: 1, count: 1 }])).toMatchObject({ reason: 'exceeds_wounded' });
  });

  it('needs a selection, valid counts, a free queue and resources', () => {
    expect(checkHealing(healing(), [])).toMatchObject({ reason: 'nothing_selected' });
    expect(checkHealing(healing(), [{ unitType: 'infantry', tier: 1, count: 0 }])).toMatchObject({ reason: 'nothing_selected' });
    expect(checkHealing(healing(), [{ unitType: 'infantry', tier: 1, count: -1 }])).toMatchObject({ reason: 'invalid_count' });
    expect(checkHealing(healing({ queueBusy: true }), [{ unitType: 'infantry', tier: 1, count: 1 }])).toMatchObject({ reason: 'queue_busy' });
    expect(
      checkHealing(healing({ amounts: { food: 0, obsidian: 0, sulfur: 0, geothermal: 0 } }), [{ unitType: 'infantry', tier: 1, count: 1 }]),
    ).toMatchObject({ reason: 'insufficient_resources' });
  });
});
