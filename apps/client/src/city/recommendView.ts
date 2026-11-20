import { RECOMMEND, recommendUpgrades, trainingCost, type CityState, type Recommendation, type ResourceAmounts } from '@nusantarax/shared';

/**
 * Upgrade suggestions of the HUD (Phase 11C-UI, decision K6), pure: computed from the city state with
 * the shared recommendUpgrades (no endpoint; a suggestion is not an action). While the Barracks
 * trains, the goal is the running batch; otherwise the next HQ level.
 */
export function cityRecommendations(city: CityState, amounts: ResourceAmounts): Recommendation[] {
  const t = city.trainingQueue;
  return recommendUpgrades({
    buildings: city.buildings,
    busyBuildingIds: city.queues.map((q) => q.buildingId),
    amounts,
    perHour: city.productionPerHour,
    survivors: { ...city.survivors, reserveIdle: city.survivors.auto.reserveIdle },
    goal: t ? { kind: 'training', cost: trainingCost(t.unitType, t.tier, t.count) } : { kind: 'hq' },
  });
}

/** Cards per empty build slot: the first slot gets the best ones (RECOMMEND.cardsPerSlot each). */
export function cardsForSlots(suggestions: readonly Recommendation[], emptySlots: readonly number[]): Map<number, Recommendation[]> {
  const out = new Map<number, Recommendation[]>();
  emptySlots.forEach((slot, i) => out.set(slot, suggestions.slice(i * RECOMMEND.cardsPerSlot, (i + 1) * RECOMMEND.cardsPerSlot)));
  return out;
}

/**
 * "Hide suggestions" (11C-UI), remembered per player in this browser like "Show names"
 * (showNamesSetting.ts). Shown by default; "1" = hidden.
 */
export const hideSuggestionsKey = (playerId: string) => `nx.city.hideSuggestions.${playerId}`;

export function readHideSuggestions(storage: Pick<Storage, 'getItem'> | null, playerId: string | null): boolean {
  if (!storage || !playerId) return false;
  try {
    return storage.getItem(hideSuggestionsKey(playerId)) === '1';
  } catch {
    return false;
  }
}

export function writeHideSuggestions(storage: Pick<Storage, 'setItem'> | null, playerId: string | null, hidden: boolean): void {
  if (!storage || !playerId) return;
  try {
    storage.setItem(hideSuggestionsKey(playerId), hidden ? '1' : '0');
  } catch {
    // Storage unavailable: the choice lasts for this session only.
  }
}
