import { describe, expect, it } from 'vitest';
import type { CityState } from '@nusantarax/shared';
import { bedWarning, winSentence } from '../src/world/attackAdvice';

const city = (level: number | null, capacity = 0, used = 0, woundedHome = 0) =>
  ({
    buildings: level === null ? [] : [{ id: 'h', plotId: 'field_hospital', key: 'field_hospital', level }],
    hospital: { capacity, used },
    marches: woundedHome > 0 ? [{ wounded: [{ unitType: 'infantry', tier: 1, count: woundedHome }] }] : [],
  }) as unknown as CityState;

describe('bed warning (v1.1.1)', () => {
  it('no Hospital: says so, also for an enemy nobody scouted; not when no wounded are expected', () => {
    expect(bedWarning(city(null), 6)).toEqual({ kind: 'none', free: 0, wounded: 6 });
    expect(bedWarning(city(null), null)?.kind).toBe('none');
    expect(bedWarning(city(null), 0)).toBeNull();
    expect(bedWarning(city(0), 6)?.kind).toBe('building');
  });

  it('with a Hospital: only when the beds are really too few', () => {
    expect(bedWarning(city(1, 200), 200)).toBeNull();
    expect(bedWarning(city(1, 200), 201)).toEqual({ kind: 'short', free: 200, wounded: 201 });
    expect(bedWarning(city(1, 200, 150), 60)).toEqual({ kind: 'short', free: 50, wounded: 60 });
    expect(bedWarning(city(1, 200, 150), null)).toBeNull();
    // Wounded already on their way home take their beds first.
    expect(bedWarning(city(1, 200, 100, 60), 50)).toEqual({ kind: 'short', free: 40, wounded: 50 });
  });
});

describe('win sentence (v1.1.1)', () => {
  it('certain only against a camp; a scouted enemy may have changed', () => {
    expect(winSentence({ known: false })).toBeNull();
    expect(winSentence({ known: true, basis: 'config', winShare: 1, lossShare: [0.6, 0.6] })).toMatchObject({ key: 'win', loss: 0.6 });
    expect(winSentence({ known: true, basis: 'config', winShare: 1, lossShare: [0, 0] })?.key).toBe('winNoLoss');
    expect(winSentence({ known: true, basis: 'scout', winShare: 1, lossShare: [0.1, 0.3] })).toMatchObject({ key: 'winScouted', loss: 0.3 });
    expect(winSentence({ known: true, basis: 'scout', winShare: 0.6, lossShare: [0.5, 1] })?.key).toBe('maybe');
    expect(winSentence({ known: true, basis: 'config', winShare: 0, lossShare: [1, 1] })?.key).toBe('lose');
  });
});
