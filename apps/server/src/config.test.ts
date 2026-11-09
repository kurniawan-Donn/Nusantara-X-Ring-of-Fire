import { describe, expect, it } from 'vitest';
import { loadConfig, parseTimeScale } from './config';

describe('parseTimeScale', () => {
  it('defaults to 1 when missing or empty', () => {
    expect(parseTimeScale(undefined)).toBe(1);
    expect(parseTimeScale('')).toBe(1);
    expect(parseTimeScale('  ')).toBe(1);
  });

  it('parses positive numbers', () => {
    expect(parseTimeScale('10')).toBe(10);
    expect(parseTimeScale('60')).toBe(60);
    expect(parseTimeScale('0.5')).toBe(0.5);
  });

  it('returns null for invalid values', () => {
    expect(parseTimeScale('0')).toBeNull();
    expect(parseTimeScale('-3')).toBeNull();
    expect(parseTimeScale('fast')).toBeNull();
    expect(parseTimeScale('Infinity')).toBeNull();
  });
});

describe('loadConfig', () => {
  it('applies defaults', () => {
    const config = loadConfig({ DATABASE_URL: 'file:./test.db' });
    expect(config).toEqual({
      databaseUrl: 'file:./test.db',
      port: 3000,
      nodeEnv: 'development',
      timeScale: 1,
    });
  });

  it('falls back to the default time scale with a warning when invalid', () => {
    const config = loadConfig({ DATABASE_URL: 'file:./test.db', TIME_SCALE: 'abc' });
    expect(config.timeScale).toBe(1);
    expect(config.timeScaleWarning).toContain('abc');
  });

  it('requires DATABASE_URL', () => {
    expect(() => loadConfig({})).toThrow();
  });
});
