import { describe, expect, it } from 'vitest';
import type { Recommendation } from '@nusantarax/shared';
import { cardsForSlots, hideSuggestionsKey, readHideSuggestions, writeHideSuggestions } from '../src/city/recommendView';

const rec = (plotId: string): Recommendation => ({ action: 'upgrade', plotId, key: 'ash_farm', toLevel: 2, reason: 'keep_up', params: {}, affordable: true, cost: { food: 1, obsidian: 1, sulfur: 0, geothermal: 0 }, score: 1 });

describe('suggestion view (11C-UI)', () => {
  it('the first empty slot gets the best two cards, the next slot the rest', () => {
    const list = [rec('a'), rec('b'), rec('c')];
    expect([...cardsForSlots(list, [1, 2]).entries()].map(([s, c]) => [s, c.map((x) => x.plotId)])).toEqual([
      [1, ['a', 'b']],
      [2, ['c']],
    ]);
    expect(cardsForSlots(list, [2]).get(2)?.map((x) => x.plotId)).toEqual(['a', 'b']);
  });

  it('"Hide suggestions" per player, shown by default, storage errors ignored', () => {
    const store = new Map<string, string>();
    const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
    expect(readHideSuggestions(storage, 'p1')).toBe(false);
    writeHideSuggestions(storage, 'p1', true);
    expect(store.get(hideSuggestionsKey('p1'))).toBe('1');
    expect(readHideSuggestions(storage, 'p1')).toBe(true);
    expect(readHideSuggestions(storage, 'p2')).toBe(false);
    const broken = { getItem: () => { throw new Error('x'); }, setItem: () => { throw new Error('x'); } };
    expect(readHideSuggestions(broken, 'p1')).toBe(false);
    expect(() => writeHideSuggestions(broken, 'p1', true)).not.toThrow();
  });
});
