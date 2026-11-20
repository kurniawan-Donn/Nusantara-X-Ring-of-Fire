import { describe, expect, it } from 'vitest';
import type { CityState } from '@nusantarax/shared';
import { isUrgent, recallableMarches, URGENT_MS } from '../src/city/incoming';

describe('incoming-attack banner (11C-UI)', () => {
  it('urgent under one real minute', () => {
    expect(isUrgent({ arrivesAt: new Date(URGENT_MS - 1).toISOString() }, 0)).toBe(true);
    expect(isUrgent({ arrivesAt: new Date(URGENT_MS).toISOString() }, 0)).toBe(false);
  });

  it('"Tarik pasukan" recalls marches going out or gathering, never returning ones or fortress garrisons (K5)', () => {
    const m = (id: string, status: string) => ({ id, status }) as unknown as CityState['marches'][number];
    const city = { marches: [m('a', 'outbound'), m('b', 'gathering'), m('c', 'returning'), m('d', 'garrison')] };
    expect(recallableMarches(city).map((x) => x.id)).toEqual(['a', 'b']);
  });
});
