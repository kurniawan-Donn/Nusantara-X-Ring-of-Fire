import { describe, expect, it } from 'vitest';
import { SURVIVOR_HINT_MIN_MOVES } from '../config/survivors';
import { upgradeCost } from './buildings';
import { autoAssignPlan, nextHqGoal, resolveAutoPriority, scarcestForNextHq, scarcestResource } from './scarcity';
import { assignmentMoves, priorityHint, type WorkInstance } from './survivors';

const amounts = (food: number, obsidian: number, sulfur: number, geothermal: number) => ({ food, obsidian, sulfur, geothermal });

describe('scarcestResource', () => {
  it('picks the longest wait (shortfall ÷ production), not the largest shortfall', () => {
    const goal = amounts(1000, 1000, 0, 0);
    // Food misses 900 at 900/h (1 h), Obsidian misses 500 at 100/h (5 h).
    expect(scarcestResource(goal, amounts(100, 500, 0, 0), amounts(900, 100, 50, 50))).toEqual({ resource: 'obsidian', shortfall: 500, waitHours: 5 });
  });

  it('no production of a missing resource = infinite wait; nothing missing = null; ties keep Food first', () => {
    expect(scarcestResource(amounts(10, 10, 0, 10), amounts(0, 0, 0, 0), amounts(100, 100, 100, 0))?.resource).toBe('geothermal');
    expect(scarcestResource(amounts(10, 10, 10, 10), amounts(10, 20, 30, 40), amounts(1, 1, 1, 1))).toBeNull();
    expect(scarcestResource(amounts(10, 10, 0, 0), amounts(0, 0, 0, 0), amounts(10, 10, 1, 1))?.resource).toBe('food');
  });
});

describe('next HQ goal and the resolved priority', () => {
  const city = [{ key: 'hq' as const, level: 6 }];
  it('goal = cost of the next HQ level; none at HQ 10', () => {
    expect(nextHqGoal(city)).toEqual({ hqLevel: 7, cost: upgradeCost('hq', 7) });
    expect(nextHqGoal([{ key: 'hq', level: 10 }])).toBeNull();
  });

  it('"scarcest" resolves to the bottleneck, or Balanced when nothing is missing / no goal; others pass through', () => {
    const goal = upgradeCost('hq', 7);
    const rich = amounts(goal.food * 2, goal.obsidian * 2, goal.sulfur * 2, goal.geothermal * 2);
    expect(scarcestForNextHq(city, { ...rich, obsidian: 0 }, amounts(1, 1, 1, 1))).toMatchObject({ resource: 'obsidian', hqLevel: 7 });
    expect(resolveAutoPriority('scarcest', goal, { ...rich, food: 0 }, amounts(1, 1, 1, 1))).toBe('food');
    expect(resolveAutoPriority('scarcest', goal, rich, amounts(1, 1, 1, 1))).toBe('balanced');
    expect(resolveAutoPriority('scarcest', null, rich, amounts(1, 1, 1, 1))).toBe('balanced');
    expect(resolveAutoPriority('military', goal, rich, amounts(1, 1, 1, 1))).toBe('military');
  });
});

describe('autoAssignPlan and the Lodge panel hint', () => {
  const city: WorkInstance[] = [
    { id: 'hq', plotId: 'hq', key: 'hq', level: 6, workers: 0 },
    { id: 'f1', plotId: 'ash_farm_1', key: 'ash_farm', level: 5, workers: 0 },
    { id: 'f2', plotId: 'ash_farm_2', key: 'ash_farm', level: 4, workers: 0 },
    { id: 'o1', plotId: 'obsidian_mine_1', key: 'obsidian_mine', level: 5, workers: 2 },
    { id: 's1', plotId: 'sulfur_refinery_1', key: 'sulfur_refinery', level: 5, workers: 2 },
  ];
  const goal = upgradeCost('hq', 7);
  const foodShort = amounts(0, goal.obsidian, goal.sulfur, goal.geothermal);

  it('scarcest plans every worker on the bottleneck first (production without workers as weights)', () => {
    const { priority, plan } = autoAssignPlan(city, 4, 'scarcest', 0, foodShort);
    expect(priority).toBe('food');
    expect(plan.get('f1')).toBe(2);
    expect(plan.get('f2')).toBe(2);
    expect(plan.get('o1')).toBe(0);
    // Same input, same plan (the current assignment does not matter).
    expect(autoAssignPlan(city.map((b) => ({ ...b, workers: 0 })), 4, 'scarcest', 0, foodShort).plan).toEqual(plan);
  });

  it('hint: 4 workers elsewhere, none on Food → shown; moves counted once per worker', () => {
    const { plan } = autoAssignPlan(city, 4, 'scarcest', 0, foodShort);
    expect(assignmentMoves(city, plan)).toBe(4);
    expect(priorityHint(city, plan, 'food', SURVIVOR_HINT_MIN_MOVES)).toEqual({ show: true, moves: 4, onResource: 0, plannedOnResource: 4, elsewhere: 4 });
    // Idle survivors the plan would put to work count as well.
    const idle = city.map((b) => ({ ...b, workers: 0 }));
    expect(assignmentMoves(idle, plan)).toBe(4);
    const followed = city.map((b) => ({ ...b, workers: plan.get(b.id) ?? 0 }));
    expect(priorityHint(followed, plan, 'food', SURVIVOR_HINT_MIN_MOVES)).toMatchObject({ show: false, moves: 0, onResource: 4, elsewhere: 0 });
  });
});
