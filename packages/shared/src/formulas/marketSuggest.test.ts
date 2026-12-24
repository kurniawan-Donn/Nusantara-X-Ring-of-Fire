import { describe, expect, it } from 'vitest';
import { BUILDING_KEYS, type BuildingKey } from '../config/buildings';
import { CITY_PLOTS, isPlotOpen } from '../config/cityLayout';
import type { ResourceAmounts } from '../config/resources';
import { upgradeCost, warehouseCapacity } from './buildings';
import { marketDailyQuota, marketReceive } from './market';
import { suggestTrade, tradeAdvice, type TradeContext } from './marketSuggest';
import { recommendUpgrades, type RecommendInstance } from './recommend';

const amounts = (food: number, obsidian: number, sulfur: number, geothermal: number): ResourceAmounts => ({ food, obsidian, sulfur, geothermal });

/** HQ 5 with every open plot built at level 5 (Lodge and Market too): the top card is the next HQ. */
function fullCity(hq = 5): RecommendInstance[] {
  return CITY_PLOTS.filter((p) => isPlotOpen(p, hq) && p.buildingType && (BUILDING_KEYS as readonly string[]).includes(p.buildingType)).map((p) => ({
    id: p.id,
    plotId: p.id,
    key: p.buildingType as BuildingKey,
    level: hq,
    workers: 0,
  }));
}

const goal = upgradeCost('hq', 6);
const ctx = (over: Partial<TradeContext> = {}): TradeContext => ({
  buildings: fullCity(),
  busyBuildingIds: [],
  amounts: amounts(0, 60_000, 0, goal.geothermal),
  perHour: amounts(100, 1000, 1000, 1000),
  survivors: { total: 0, idle: 0, naturalCap: 100, capacity: 0, reserveIdle: 0 },
  capacity: warehouseCapacity(10),
  market: { level: 3, usedValue: 0 },
  ...over,
});

describe('suggestTrade (11D)', () => {
  it('v1.1.1: says why there is no suggestion', () => {
    expect(tradeAdvice(ctx()).trade).toEqual(suggestTrade(ctx()));
    expect(tradeAdvice(ctx()).trade).not.toBeNull();
    expect(tradeAdvice(ctx({ market: { level: 0, usedValue: 0 } }))).toEqual({ trade: null, reason: 'no_market' });
    expect(tradeAdvice(ctx({ amounts: goal }))).toEqual({ trade: null, reason: 'affordable' });
    expect(tradeAdvice(ctx({ amounts: amounts(0, 0, 0, 0) }))).toMatchObject({ trade: null, reason: 'no_surplus' });
    expect(tradeAdvice(ctx({ market: { level: 3, usedValue: marketDailyQuota(3) } }))).toEqual({ trade: null, reason: 'quota', resource: 'food' });
    expect(tradeAdvice(ctx({ capacity: 10 }))).toMatchObject({ trade: null, reason: 'warehouse' });
  });

  it('fixture: the next HQ is the goal and waits on Food only', () => {
    const top = recommendUpgrades({ ...ctx(), limit: Infinity })[0]!;
    expect(top).toMatchObject({ key: 'hq', toLevel: 6, affordable: false });
    expect(top.missing).toEqual(amounts(goal.food, 0, 0, 0));
  });

  it('blocked by one resource with a surplus elsewhere: the minimum amount that covers the shortfall', () => {
    const s = suggestTrade(ctx());
    expect(s).toMatchObject({ from: 'obsidian', to: 'food', goal: { key: 'hq', toLevel: 6 } });
    expect(s!.received).toBeGreaterThanOrEqual(goal.food);
    expect(marketReceive('obsidian', 'food', s!.amount - 1, 3)).toBeLessThan(goal.food);
  });

  it('never sells what the goal or the step after it needs (no trading back, no double fee)', () => {
    // The step after the HQ: the first card once HQ 6 is bought.
    const afterHq = fullCity().map((b) => (b.key === 'hq' ? { ...b, level: 6 } : b));
    const next = recommendUpgrades({ ...ctx(), buildings: afterHq, amounts: amounts(0, 0, 0, 0), limit: Infinity })[0]!;
    expect(next.cost.obsidian).toBeGreaterThan(0);
    const keep = goal.obsidian + next.cost.obsidian;
    const sell = suggestTrade(ctx())!.amount; // what covering the Food takes
    // Enough for the HQ and the trade, but not for the step after: no suggestion.
    expect(suggestTrade(ctx({ amounts: amounts(0, goal.obsidian + sell, 0, goal.geothermal) }))).toBeNull();
    expect(suggestTrade(ctx({ amounts: amounts(0, keep + sell - 1, 0, goal.geothermal) }))).toBeNull();
    // Both needs kept and enough left to sell: suggested, and the stock left still covers both.
    const s = suggestTrade(ctx({ amounts: amounts(0, keep + sell, 0, goal.geothermal) }));
    expect(s).toMatchObject({ from: 'obsidian', to: 'food', amount: sell });
    expect(keep + sell - s!.amount).toBeGreaterThanOrEqual(keep);
  });

  it('two missing resources: buys the bottleneck (longest wait at the current production), the other one is still waited for', () => {
    // Food waits goal.food / 100 h, Geothermal goal.geothermal / 1000 h: Food is the bottleneck.
    const food = suggestTrade(ctx({ amounts: amounts(0, 60_000, 0, 0) }));
    expect(food).toMatchObject({ from: 'obsidian', to: 'food' });
    expect(food!.received).toBeGreaterThanOrEqual(goal.food);
    // Food made fast: Geothermal becomes the bottleneck.
    const geo = suggestTrade(ctx({ amounts: amounts(0, 60_000, 0, 0), perHour: amounts(1_000_000, 1000, 1000, 1) }));
    expect(geo).toMatchObject({ from: 'obsidian', to: 'geothermal' });
    expect(geo!.received).toBeGreaterThanOrEqual(goal.geothermal);
  });

  it('no surplus, quota used up, or no Market: no suggestion', () => {
    expect(suggestTrade(ctx({ amounts: amounts(0, goal.obsidian, 0, goal.geothermal) }))).toBeNull();
    expect(suggestTrade(ctx({ market: { level: 3, usedValue: marketDailyQuota(3) } }))).toBeNull();
    expect(suggestTrade(ctx({ market: { level: 0, usedValue: 0 } }))).toBeNull();
  });

  it('respects the Warehouse capacity', () => {
    expect(suggestTrade(ctx({ capacity: goal.food - 1 }))).toBeNull();
  });
});
