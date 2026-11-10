import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { meResponseSchema } from '@nusantarax/shared';
import { createTestContext, registerPlayer, sessionCookieFrom, type TestContext } from '../test/context';
import { createPasswordHasher, TEST_PASSWORD_HASH_OPTIONS } from '../auth/password';

let ctx: TestContext;
beforeEach(async () => {
  ctx = await createTestContext();
});
afterEach(async () => {
  await ctx.close();
});

const me = (cookie?: string) =>
  ctx.app.inject({ method: 'GET', url: '/api/me', headers: cookie ? { cookie } : {} });

describe('POST /api/auth/register', () => {
  it('creates a player without faction, sets an httpOnly session cookie and stores the language', async () => {
    const { response } = await registerPlayer(ctx.app, 'Bara_01', 'rahasia123', 'en');
    const body = meResponseSchema.parse(response.json());
    expect(body.player).toMatchObject({ username: 'Bara_01', faction: null, language: 'en', isBot: false, canChangeFaction: false });
    expect(body.city).toBeNull();
    expect(response.body).not.toContain('passwordHash');

    const cookie = response.cookies.find((c) => c.name === 'nx_session');
    expect(cookie).toMatchObject({ httpOnly: true, sameSite: 'Lax', path: '/' });

    const stored = await ctx.prisma.player.findFirstOrThrow();
    expect(stored.passwordHash).not.toContain('rahasia123');
    expect(stored.passwordHash.startsWith('$argon2id$')).toBe(true);
  });

  it('defaults the language to Indonesian', async () => {
    const { response } = await registerPlayer(ctx.app, 'bara');
    expect(response.json().player.language).toBe('id');
  });

  it('rejects a username that is taken, ignoring case', async () => {
    await registerPlayer(ctx.app, 'Bara_01');
    const response = await ctx.app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: { username: 'bara_01', password: 'lainnya123' },
    });
    expect(response.statusCode).toBe(409);
    expect(response.json()).toEqual({ error: 'username_taken' });
  });

  it('returns i18n validation keys for invalid input', async () => {
    const response = await ctx.app.inject({
      method: 'POST',
      url: '/api/auth/register',
      payload: { username: 'a b', password: 'short' },
    });
    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({
      error: 'validation_failed',
      issues: [
        { path: 'username', message: 'validation.username.invalidChars' },
        { path: 'password', message: 'validation.password.tooShort' },
      ],
    });
  });

  it('rejects malformed JSON as a validation failure', async () => {
    const response = await ctx.app.inject({
      method: 'POST',
      url: '/api/auth/register',
      headers: { 'content-type': 'application/json' },
      payload: '{not json',
    });
    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({ error: 'validation_failed' });
  });
});

describe('POST /api/auth/login', () => {
  beforeEach(async () => {
    await registerPlayer(ctx.app, 'Bara_01', 'rahasia123', 'en');
  });

  it('logs in case-insensitively and returns the saved language', async () => {
    const response = await ctx.app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { username: 'BARA_01', password: 'rahasia123' },
    });
    expect(response.statusCode).toBe(200);
    expect(response.json().player).toMatchObject({ username: 'Bara_01', language: 'en' });
    expect((await me(sessionCookieFrom(response))).statusCode).toBe(200);
  });

  it('gives the same error for a wrong password and an unknown user', async () => {
    const wrongPassword = await ctx.app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { username: 'Bara_01', password: 'salah12345' },
    });
    const unknownUser = await ctx.app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { username: 'tidak_ada', password: 'rahasia123' },
    });
    for (const response of [wrongPassword, unknownUser]) {
      expect(response.statusCode).toBe(401);
      expect(response.json()).toEqual({ error: 'invalid_credentials' });
      expect(response.cookies.find((c) => c.name === 'nx_session')).toBeUndefined();
    }
  });

  it('validates input', async () => {
    const response = await ctx.app.inject({ method: 'POST', url: '/api/auth/login', payload: { username: '' } });
    expect(response.statusCode).toBe(400);
    expect(response.json().error).toBe('validation_failed');
  });
});

describe('session & logout', () => {
  it('rejects /api/me without a cookie or with a forged token', async () => {
    expect((await me()).statusCode).toBe(401);
    const forged = await me('nx_session=eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ4IiwidHYiOjB9.bad');
    expect(forged.statusCode).toBe(401);
    expect(forged.json()).toEqual({ error: 'unauthorized' });
  });

  it('rejects a token signed with another secret', async () => {
    const other = await createTestContext({ jwtSecret: 'another-secret-that-is-long-enough-987654' });
    try {
      const { cookie } = await registerPlayer(other.app, 'asing');
      expect((await me(cookie)).statusCode).toBe(401);
    } finally {
      await other.close();
    }
  });

  it('logout clears the cookie and revokes every previously issued token', async () => {
    const { cookie: first } = await registerPlayer(ctx.app, 'Bara_01');
    const login = await ctx.app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { username: 'Bara_01', password: 'rahasia123' },
    });
    const second = sessionCookieFrom(login);

    const logout = await ctx.app.inject({ method: 'POST', url: '/api/auth/logout', headers: { cookie: first } });
    expect(logout.statusCode).toBe(204);
    const cleared = logout.cookies.find((c) => c.name === 'nx_session');
    expect(cleared?.value).toBe('');

    expect((await me(first)).statusCode).toBe(401);
    expect((await me(second)).statusCode).toBe(401);
    expect((await ctx.prisma.player.findFirstOrThrow()).tokenVersion).toBe(1);

    const again = await ctx.app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { username: 'Bara_01', password: 'rahasia123' },
    });
    expect((await me(sessionCookieFrom(again))).statusCode).toBe(200);
  });

  it('logout without a session still succeeds', async () => {
    const response = await ctx.app.inject({ method: 'POST', url: '/api/auth/logout' });
    expect(response.statusCode).toBe(204);
  });
});

describe('password hashing parameters (Phase 10A)', () => {
  /** argon2id parameters recorded in a PHC hash string: $argon2id$v=19$m=…,t=…,p=…$… */
  const params = (hash: string) => /^\$argon2id\$v=19\$m=(\d+),t=(\d+),p=(\d+)\$/.exec(hash)?.slice(1).map(Number);

  it('uses the library defaults when no options are given (production path)', async () => {
    const hasher = createPasswordHasher();
    const hash = await hasher.hash('rahasia123');
    // @node-rs/argon2 defaults: 19 MiB memory, 2 iterations, 1 lane.
    expect(params(hash)).toEqual([19456, 2, 1]);
    expect(await hasher.verify(hash, 'rahasia123')).toBe(true);
    expect(await hasher.verify(hash, 'salah')).toBe(false);
  });

  it('an app built without passwordHashOptions stores default-cost hashes; the test option is cheaper', async () => {
    const prod = await createTestContext({ passwordHashOptions: undefined });
    try {
      await registerPlayer(prod.app, 'bawaan');
      const player = await prod.prisma.player.findFirstOrThrow({ where: { username: 'bawaan' } });
      expect(params(player.passwordHash)).toEqual([19456, 2, 1]);
    } finally {
      await prod.close();
    }
    // The test contexts (this file's beforeEach) use the cheap parameters, and login still works.
    const { cookie } = await registerPlayer(ctx.app, 'murah');
    expect(cookie).toBeTruthy();
    const cheap = await ctx.prisma.player.findFirstOrThrow({ where: { username: 'murah' } });
    expect(params(cheap.passwordHash)).toEqual([TEST_PASSWORD_HASH_OPTIONS.memoryCost, TEST_PASSWORD_HASH_OPTIONS.timeCost, TEST_PASSWORD_HASH_OPTIONS.parallelism]);
    const login = await ctx.app.inject({ method: 'POST', url: '/api/auth/login', payload: { username: 'murah', password: 'rahasia123' } });
    expect(login.statusCode).toBe(200);
  });
});
