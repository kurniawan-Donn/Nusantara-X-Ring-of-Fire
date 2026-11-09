import { describe, expect, it } from 'vitest';
import {
  chooseFactionRequestSchema,
  loginRequestSchema,
  registerRequestSchema,
  updateLanguageRequestSchema,
  usernameKey,
} from './auth';

function messages(result: { success: boolean; error?: { issues: { message: string }[] } }): string[] {
  return result.error?.issues.map((issue) => issue.message) ?? [];
}

describe('registerRequestSchema', () => {
  it('accepts a valid request and trims the username', () => {
    const result = registerRequestSchema.safeParse({ username: '  Bara_01 ', password: 'rahasia123', language: 'en' });
    expect(result.success).toBe(true);
    expect(result.data).toEqual({ username: 'Bara_01', password: 'rahasia123', language: 'en' });
  });

  it('makes language optional', () => {
    expect(registerRequestSchema.safeParse({ username: 'abc', password: '12345678' }).success).toBe(true);
  });

  it.each([
    ['ab', 'validation.username.tooShort'],
    ['a'.repeat(21), 'validation.username.tooLong'],
    ['[BOT] x', 'validation.username.invalidChars'],
    ['nama spasi', 'validation.username.invalidChars'],
    ['élan', 'validation.username.invalidChars'],
  ])('rejects username %j with %s', (username, message) => {
    const result = registerRequestSchema.safeParse({ username, password: '12345678' });
    expect(result.success).toBe(false);
    expect(messages(result)).toContain(message);
  });

  it('rejects short and overly long passwords', () => {
    expect(messages(registerRequestSchema.safeParse({ username: 'abc', password: '1234567' }))).toContain(
      'validation.password.tooShort',
    );
    expect(messages(registerRequestSchema.safeParse({ username: 'abc', password: 'x'.repeat(129) }))).toContain(
      'validation.password.tooLong',
    );
  });

  it('rejects missing fields and unknown languages', () => {
    expect(messages(registerRequestSchema.safeParse({}))).toEqual(['validation.required', 'validation.required']);
    expect(messages(registerRequestSchema.safeParse({ username: 'abc', password: '12345678', language: 'fr' }))).toContain(
      'validation.language.invalid',
    );
  });
});

describe('loginRequestSchema', () => {
  it('only requires non-empty fields', () => {
    expect(loginRequestSchema.safeParse({ username: 'ab', password: 'x' }).success).toBe(true);
    expect(messages(loginRequestSchema.safeParse({ username: ' ', password: '' }))).toEqual([
      'validation.required',
      'validation.required',
    ]);
  });
});

describe('chooseFactionRequestSchema / updateLanguageRequestSchema', () => {
  it('accepts known keys only', () => {
    expect(chooseFactionRequestSchema.safeParse({ faction: 'ember_clan' }).success).toBe(true);
    expect(messages(chooseFactionRequestSchema.safeParse({ faction: 'pirates' }))).toEqual(['validation.faction.invalid']);
    expect(updateLanguageRequestSchema.safeParse({ language: 'id' }).success).toBe(true);
    expect(updateLanguageRequestSchema.safeParse({ language: 'jv' }).success).toBe(false);
  });
});

describe('usernameKey', () => {
  it('normalises case and whitespace', () => {
    expect(usernameKey('  Bara_01 ')).toBe('bara_01');
  });
});
