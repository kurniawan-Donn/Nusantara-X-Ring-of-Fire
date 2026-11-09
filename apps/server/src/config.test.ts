import { describe, expect, it } from 'vitest';
import { loadConfig, parseTimeScale } from './config';

const SECRET = 'x'.repeat(32);
const BASE = { DATABASE_URL: 'file:./test.db', JWT_SECRET: SECRET };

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
    expect(loadConfig(BASE)).toEqual({
      databaseUrl: 'file:./test.db',
      port: 3000,
      nodeEnv: 'development',
      timeScale: 1,
      jwtSecret: SECRET,
    });
  });

  it('reads SERVER_PORT and ignores a generic PORT', () => {
    expect(loadConfig({ ...BASE, SERVER_PORT: '4100', PORT: '5173' }).port).toBe(4100);
    expect(loadConfig({ ...BASE, PORT: '5173' }).port).toBe(3000);
  });

  it('falls back to the default time scale with a warning when invalid', () => {
    const config = loadConfig({ ...BASE, TIME_SCALE: 'abc' });
    expect(config.timeScale).toBe(1);
    expect(config.timeScaleWarning).toContain('abc');
  });

  it('requires DATABASE_URL and a long enough JWT_SECRET', () => {
    expect(() => loadConfig({ JWT_SECRET: SECRET })).toThrow();
    expect(() => loadConfig({ DATABASE_URL: 'file:./test.db' })).toThrow();
    expect(() => loadConfig({ ...BASE, JWT_SECRET: 'short' })).toThrow();
  });
});
