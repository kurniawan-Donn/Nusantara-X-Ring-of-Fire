import { describe, expect, it } from 'vitest';
import type { BuildingKey } from '../config/buildings';
import { plotsOfType } from '../config/cityLayout';
import { MARKET } from '../config/market';
import { RECOMMEND } from '../config/recommend';
import { marketDailyQuota } from './market';
import type { ResourceAmounts } from '../config/resources';
import { upgradeCost, warehouseLevelFor } from './buildings';
import { cardAllowed, pickSuggestion, recommendUpgrades, type Recommendation, type RecommendInput, type RecommendInstance } from './recommend';

const amounts = (food: number, obsidian: number, sulfur: number, geothermal: number): ResourceAmounts => ({ food, obsidian, sulfur, geothermal });
const RICH = amounts(1e7, 1e7, 1e7, 1e7);
const EVEN = amounts(1000, 1000, 1000, 1000);

function city(levels: [BuildingKey, number, number?][]): RecommendInstance[] {
  return levels.map(([key, level, index = 1]) => ({ id: `${key}-${index}`, plotId: plotsOfType(key)[index - 1]!.id, key, level, workers: 0 }));
}

const base = (buildings: RecommendInstance[], over: Partial<RecommendInput> = {}): RecommendInput => ({
  buildings,
  busyBuildingIds: [],
  amounts: RICH,
  perHour: EVEN,
  survivors: { total: 2, idle: 0, naturalCap: 5, capacity: 10, reserveIdle: 0 },
  limit: Infinity,
  ...over,
});

describe('recommendUpgrades (11C-UI; order balanced in the report "Saran upgrade")', () => {
  const town = city([
    ['hq', 5],
    ['warehouse', 5],
    ['survivor_lodge', 3],
    ['ash_farm', 5],
    ['ash_farm', 3, 2],
    ['obsidian_mine', 5],
    ['sulfur_refinery', 5],
    ['geothermal_well', 5],
    ['barracks', 5],
  ]);

  it('the diligent order: new production plots, instances behind the HQ, then the HQ; at most 3, deterministic', () => {
    const r = recommendUpgrades(base(town));
    const firstOf = (reason: string) => r.findIndex((x) => x.reason === reason);
    expect(firstOf('new_plot')).toBe(0);
    expect(firstOf('new_plot')).toBeLessThan(firstOf('keep_up'));
    expect(firstOf('keep_up')).toBeLessThan(firstOf('hq_next'));
    expect(r.find((x) => x.reason === 'keep_up')).toMatchObject({ key: 'ash_farm', toLevel: 4 });
    expect(r.find((x) => x.key === 'hq')).toMatchObject({ reason: 'hq_next', toLevel: 6, affordable: true, params: { level: 6 } });
    const short = recommendUpgrades({ ...base(town), limit: undefined });
    expect(short.length).toBe(RECOMMEND.maxSuggestions);
    expect(recommendUpgrades({ ...base(town), limit: undefined })).toEqual(short);
  });

  it('the Warehouse the next HQ needs ranks right above the HQ', () => {
    const hq = 8;
    const needed = warehouseLevelFor(upgradeCost('hq', hq + 1))!;
    const small = city([['hq', hq], ['warehouse', needed - 1], ['ash_farm', hq]]);
    const r = recommendUpgrades(base(small, { amounts: amounts(0, 0, 0, 0) }));
    const wh = r.find((x) => x.reason === 'warehouse_for_hq');
    expect(wh).toMatchObject({ key: 'warehouse', params: { hqLevel: hq + 1 } });
    expect(r.every((x) => x.reason !== 'hq_next')).toBe(true); // the HQ cannot be listed yet
    expect(wh!.score).toBe(RECOMMEND.scores.warehouse_for_hq); // never penalised: it is the goal
  });

  it('an open empty production plot is suggested; instances in a queue never are', () => {
    const r = recommendUpgrades(base(town, { busyBuildingIds: ['hq-1'] }));
    expect(r.some((x) => x.key === 'hq')).toBe(false);
    expect(r.some((x) => x.action === 'build' && x.reason === 'new_plot')).toBe(true);
  });

  it('scarcest resource of the next HQ: its lowest instance, with the shortfall listed', () => {
    const goal = upgradeCost('hq', 6);
    const town4 = town.map((b) => (b.id === 'ash_farm-2' ? { ...b, level: 4 } : b));
    const poorFood = amounts(0, goal.obsidian * 10, goal.sulfur * 10, goal.geothermal * 10);
    const r = recommendUpgrades(base(town4, { amounts: poorFood }));
    const scarce = r.find((x) => x.reason === 'scarce_resource');
    expect(scarce).toMatchObject({ key: 'ash_farm', plotId: plotsOfType('ash_farm')[1]!.id, toLevel: 5, params: { resource: 'food', hqLevel: 6 } });
    const hq = r.find((x) => x.key === 'hq');
    expect(hq?.affordable).toBe(false);
    expect(hq?.missing?.food).toBe(goal.food);
    expect(hq?.score).toBe(RECOMMEND.scores.hq_next); // no slow-shortfall penalty for the goal
  });

  it('a training goal names the resource the batch waits on', () => {
    const lowMine = city([['hq', 5], ['warehouse', 5], ['obsidian_mine', 4], ['ash_farm', 4]]);
    const r = recommendUpgrades(base(lowMine, { amounts: amounts(10_000, 0, 10_000, 10_000), goal: { kind: 'training', cost: amounts(100, 5_000, 0, 0) } }));
    expect(r.find((x) => x.reason === 'scarce_for_training')).toMatchObject({ key: 'obsidian_mine', params: { resource: 'obsidian' } });
  });

  it('a new work slot while survivors are idle beyond the reserve; the Lodge at the natural limit while below HQ − 1', () => {
    const small = city([['hq', 4], ['warehouse', 4], ['survivor_lodge', 2], ['ash_farm', 3]]);
    const idle = recommendUpgrades(base(small, { busyBuildingIds: ['hq-1'], survivors: { total: 3, idle: 3, naturalCap: 3, capacity: 6, reserveIdle: 1 } }));
    expect(idle.find((x) => x.key === 'ash_farm' && x.action === 'upgrade')).toMatchObject({ reason: 'worker_slots', toLevel: 4, params: { idle: 2 } });
    expect(idle.find((x) => x.key === 'survivor_lodge')).toMatchObject({ reason: 'lodge_room' });
    const kept = recommendUpgrades(base(small, { busyBuildingIds: ['hq-1'], survivors: { total: 2, idle: 1, naturalCap: 3, capacity: 6, reserveIdle: 1 } }));
    expect(kept.some((x) => x.reason === 'worker_slots' || x.reason === 'lodge_room')).toBe(false);
    const highLodge = city([['hq', 4], ['warehouse', 4], ['survivor_lodge', 3], ['ash_farm', 3]]);
    expect(recommendUpgrades(base(highLodge, { busyBuildingIds: ['hq-1'], survivors: { total: 4, idle: 0, naturalCap: 4, capacity: 8, reserveIdle: 0 } })).some((x) => x.reason === 'lodge_room')).toBe(false);
  });

  it('a slow shortfall (more than 2 h of production) costs a side card 20 points, never the HQ', () => {
    const goal = upgradeCost('hq', 6);
    const r = recommendUpgrades(base(town, { amounts: amounts(goal.food - 4_000, 1e6, 1e6, 1e6), perHour: amounts(100, 1000, 1000, 1000) }));
    expect(r.find((x) => x.key === 'hq')?.score).toBe(RECOMMEND.scores.hq_next);
    expect(r[0]!.affordable).toBe(true);
  });
});

describe('pickSuggestion: what a follower (and the builder bot) acts on', () => {
  const card = (key: BuildingKey, reason: Recommendation['reason'], score: number, affordable: boolean, missing?: ResourceAmounts): Recommendation => ({
    action: 'upgrade',
    plotId: key,
    buildingId: key,
    key,
    toLevel: 5,
    reason,
    params: {},
    affordable,
    cost: amounts(100, 100, 0, 0),
    ...(missing ? { missing } : {}),
    score,
  });
  const perHour = amounts(100, 100, 100, 100);

  it('cards below the HQ wait while the HQ is not queued; the first allowed affordable card goes', () => {
    const list = [card('ash_farm', 'new_plot', 95, false, amounts(1000, 0, 0, 0)), card('hq', 'hq_next', 90, true), card('obsidian_mine', 'scarce_resource', 70, true)];
    expect(cardAllowed(list, 2, false)).toBe(false);
    // The new plot is 10 h short: skipped; the HQ is affordable.
    expect(pickSuggestion(list, false, perHour)).toEqual({ index: 1, wait: false });
  });

  it('an allowed card short by less than 2 h of production is waited for', () => {
    const list = [card('ash_farm', 'keep_up', 92, false, amounts(150, 0, 0, 0)), card('hq', 'hq_next', 90, true)];
    expect(pickSuggestion(list, false, perHour)).toEqual({ index: 0, wait: true });
  });

  it('while the HQ builds: cards scored like the HQ go; lower cards only when they end before the HQ', () => {
    const list = [card('obsidian_mine', 'scarce_resource', 70, true), card('ash_farm', 'worker_slots', 50, true)];
    expect(pickSuggestion(list, true, perHour)).toBeNull();
    const during = (hqRemainingMs: number) => ({ hqRemainingMs, durationMs: (r: Recommendation) => (r.key === 'obsidian_mine' ? 60_000 : 30_000) });
    expect(pickSuggestion(list, true, perHour, during(45_000))).toEqual({ index: 1, wait: false });
    expect(pickSuggestion(list, true, perHour, during(90_000))).toEqual({ index: 0, wait: false });
    expect(pickSuggestion([card('ash_farm', 'keep_up', 92, true)], true, perHour)).toEqual({ index: 0, wait: false });
  });
});

describe('Ember Market cards (11D)', () => {
  it('build it once the plot opens; raise it when today\'s quota is used up', () => {
    const at = (hq: number, extra: [BuildingKey, number][] = []) => city([['hq', hq], ['warehouse', hq], ...extra]);
    const open = MARKET.unlockHqLevel;
    expect(recommendUpgrades(base(at(open - 1))).some((r) => r.key === 'ember_market')).toBe(false);
    expect(recommendUpgrades(base(at(open))).find((r) => r.key === 'ember_market')).toMatchObject({ action: 'build', reason: 'market_open' });
    // Kept within marketBelowHq of the HQ (the diligent player's rule): a Market left behind is offered first.
    const behind = at(open, [['ember_market', 1]]);
    expect(recommendUpgrades(base(behind)).find((r) => r.key === 'ember_market')).toMatchObject({ reason: 'market_behind', toLevel: 2 });
    const level = open - RECOMMEND.marketBelowHq;
    const built = at(open, [['ember_market', level]]);
    expect(recommendUpgrades(base(built, { market: { usedValue: 0 } })).some((r) => r.key === 'ember_market' && (r.reason === 'market_quota' || r.reason === 'market_behind'))).toBe(false);
    const used = marketDailyQuota(level) * RECOMMEND.marketQuotaUsedShare;
    expect(recommendUpgrades(base(built, { market: { usedValue: used } })).find((r) => r.key === 'ember_market')).toMatchObject({ reason: 'market_quota', toLevel: level + 1 });
  });
});
