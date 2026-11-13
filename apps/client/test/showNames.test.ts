import { describe, expect, it } from 'vitest';
import { parseShowNames, readShowNames, showNamesKey, writeShowNames } from '../src/city/showNamesSetting';

const memory = () => {
  const data = new Map<string, string>();
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), data };
};

describe('"Show names" setting (Phase 11A-3 fix)', () => {
  it('is off by default and when storage is missing or broken', () => {
    expect(parseShowNames(null)).toBe(false);
    expect(readShowNames(memory(), 'p1')).toBe(false);
    expect(readShowNames(null, 'p1')).toBe(false);
    expect(readShowNames(memory(), null)).toBe(false);
    expect(
      readShowNames(
        {
          getItem: () => {
            throw new Error('blocked');
          },
        },
        'p1',
      ),
    ).toBe(false);
  });

  it('is remembered per player', () => {
    const s = memory();
    writeShowNames(s, 'p1', true);
    expect(readShowNames(s, 'p1')).toBe(true);
    expect(readShowNames(s, 'p2')).toBe(false);
    writeShowNames(s, 'p1', false);
    expect(readShowNames(s, 'p1')).toBe(false);
    expect(s.data.has(showNamesKey('p1'))).toBe(true);
    expect(showNamesKey('p1')).not.toBe(showNamesKey('p2'));
  });
});
