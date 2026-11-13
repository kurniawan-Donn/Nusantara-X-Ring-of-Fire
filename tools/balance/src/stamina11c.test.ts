import { describe, expect, it } from 'vitest';
import { STAMINA } from '@nusantarax/shared';
import { evaluateVariant, STAMINA_TARGET } from './sim/profiles';
import { BEFORE, VARIANT_A, VARIANT_B } from './stamina11c';

describe('stamina and camp rewards (Phase 11B-1c)', () => {
  const chosen = evaluateVariant(VARIANT_B);

  it('the config (variant B) keeps the raider at 1–1.5× the gatherer in every stage', () => {
    for (const s of chosen.stages) {
      expect(s.ratio, s.stage.key).toBeGreaterThanOrEqual(STAMINA_TARGET[0]);
      expect(s.ratio, s.stage.key).toBeLessThanOrEqual(STAMINA_TARGET[1]);
    }
  });

  it('every (level, zone) stays at least 2× its casualty cost and within its zone cap', () => {
    for (const l of chosen.levels) {
      expect(l.floorOk, `lv${l.level} ${l.zone}`).toBe(true);
      expect(l.capOk, `lv${l.level} ${l.zone}`).toBe(true);
    }
    expect(chosen.ok).toBe(true);
  });

  it('costs never decrease with the level and stay within 5× of the cheapest', () => {
    STAMINA.campAttackCost.forEach((c, i) => i > 0 && expect(c).toBeGreaterThanOrEqual(STAMINA.campAttackCost[i - 1] as number));
    expect(Math.max(...STAMINA.campAttackCost) / Math.min(...STAMINA.campAttackCost)).toBeLessThanOrEqual(5);
  });

  it('a full bar pays for several attacks everywhere and spending it at once is bounded', () => {
    for (const s of chosen.stages) {
      expect(s.fullBarAttacks, s.stage.key).toBeGreaterThanOrEqual(6);
      expect(s.burst.hours, s.stage.key).toBeGreaterThan(0);
      expect(Number.isFinite(s.burst.income)).toBe(true);
    }
  });

  it('without stamina the raider is far above the gatherer; variant A also meets the targets', () => {
    for (const s of evaluateVariant(BEFORE).stages) expect(s.ratio).toBeGreaterThan(STAMINA_TARGET[1]);
    expect(evaluateVariant(VARIANT_A).ok).toBe(true);
  });
});
