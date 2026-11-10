import { describe, expect, it } from 'vitest';
import { resolveErrorKey } from '../src/ui/errorKey';

describe('resolveErrorKey', () => {
  const known = new Set(['marchBlocked.occupied', 'errors.march_blocked', 'errors.validation_failed', 'errors.internal']);
  const exists = (k: string) => known.has(k);

  it('keeps a translated key, falls back to the group message, then to internal', () => {
    expect(resolveErrorKey('marchBlocked.occupied', exists)).toBe('marchBlocked.occupied');
    expect(resolveErrorKey('marchBlocked.some_new_reason', exists)).toBe('errors.march_blocked');
    expect(resolveErrorKey('validation.unknown', exists)).toBe('errors.validation_failed');
    // A raw schema message (not a key) never shows up as text.
    expect(resolveErrorKey('Invalid input: expected object, received number', exists)).toBe('errors.internal');
  });
});
