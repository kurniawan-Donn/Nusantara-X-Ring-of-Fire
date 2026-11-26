import { describe, expect, it } from 'vitest';
import { marketDailyQuota, marketReceive, type CityState } from '@nusantarax/shared';
import { maxTradable, msUntilQuotaReset, previewTrade } from '../src/market/marketView';

const city = (over: Partial<CityState['market']> = {}, capacity = 22_500) =>
  ({
    buildings: [{ id: 'm', plotId: 'ember_market', key: 'ember_market', level: 3, workers: 0 }],
    capacity,
    market: { level: 3, quotaValue: marketDailyQuota(3), usedValue: 0, gameDay: 1, resetsAt: new Date(60_000).toISOString(), recent: [], ...over },
  }) as unknown as CityState;
const stock = { food: 1_000, obsidian: 50_000, sulfur: 0, geothermal: 0 };

describe('Ember Market view (11D)', () => {
  it('the largest tradable amount respects the quota, the Warehouse room and the stock', () => {
    const byQuota = maxTradable(city(), stock, 'obsidian', 'food');
    expect(marketReceive('obsidian', 'food', byQuota, 3)).toBeLessThanOrEqual(marketDailyQuota(3));
    expect(marketReceive('obsidian', 'food', byQuota + 1, 3)).toBeGreaterThan(marketDailyQuota(3));
    const byRoom = maxTradable(city({ quotaValue: 1e9 }, 3_000), stock, 'obsidian', 'food');
    expect(marketReceive('obsidian', 'food', byRoom, 3)).toBeLessThanOrEqual(2_000);
    expect(maxTradable(city({ quotaValue: 1e9 }, 1e9), stock, 'sulfur', 'food')).toBe(0);
    expect(previewTrade(city(), stock, 'obsidian', 'food', byQuota).ok).toBe(true);
  });

  it('the reset countdown is real time from the server snapshot', () => {
    expect(msUntilQuotaReset(city(), 45_000)).toBe(15_000);
    expect(msUntilQuotaReset(city(), 90_000)).toBe(0);
  });
});
