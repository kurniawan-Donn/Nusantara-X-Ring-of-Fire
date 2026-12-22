import { copyFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { inject } from 'vitest';
import type { FastifyInstance, LightMyRequestResponse } from 'fastify';
import { buildApp, type AppDeps } from '../app';
import { createPrisma } from '../db';
import type { PrismaClient } from '../generated/prisma/client';
import { SESSION_COOKIE } from '../auth/session';
import { TEST_PASSWORD_HASH_OPTIONS } from '../auth/password';
import { generateWorld } from '@nusantarax/shared';

export const TEST_JWT_SECRET = 'test-secret-that-is-long-enough-0123456789';

export interface TestContext {
  app: FastifyInstance;
  prisma: PrismaClient;
  close: () => Promise<void>;
}

/** Throw-away databases: no waiting for the disk (every commit would sync otherwise). Phase 11F. */
export async function skipDiskSync(prisma: PrismaClient): Promise<void> {
  await prisma.$queryRawUnsafe('PRAGMA journal_mode=MEMORY');
  await prisma.$queryRawUnsafe('PRAGMA synchronous=OFF');
}

/** Template databases from the global setup (built once per run). */
const templates = () => inject('nxTemplates');

/**
 * Fresh SQLite file with all migrations applied (a copy of a template built once per run; with
 * `seededWorld`, the default world is already synced), plus an app on top. Passwords use cheap argon2 parameters unless a test overrides
 * `passwordHashOptions` (pass `undefined` to get the production defaults).
 */
export async function createTestContext(overrides: Partial<AppDeps> = {}, options: { seededWorld?: boolean } = {}): Promise<TestContext> {
  const dir = mkdtempSync(join(tmpdir(), 'nx-test-'));
  const file = join(dir, 'test.db');
  if (options.seededWorld && overrides.world && overrides.world !== generateWorld()) throw new Error('seededWorld only works with the default world');
  copyFileSync(options.seededWorld ? templates().seeded : templates().migrated, file);

  const prisma = createPrisma(`file:${file}`);
  await skipDiskSync(prisma);
  const app = await buildApp({ prisma, timeScale: 1, jwtSecret: TEST_JWT_SECRET, passwordHashOptions: TEST_PASSWORD_HASH_OPTIONS, ...overrides });

  return {
    app,
    prisma,
    close: async () => {
      await app.close();
      await prisma.$disconnect();
      try {
        rmSync(dir, { recursive: true, force: true });
      } catch {
        // Windows may still hold the file briefly; the OS temp dir is cleaned eventually.
      }
    },
  };
}

/** "nx_session=<token>" from a response's Set-Cookie, ready for a Cookie header. */
export function sessionCookieFrom(response: LightMyRequestResponse): string {
  const cookie = response.cookies.find((c) => c.name === SESSION_COOKIE);
  if (!cookie?.value) throw new Error('no session cookie in response');
  return `${SESSION_COOKIE}=${cookie.value}`;
}

export async function registerPlayer(
  app: FastifyInstance,
  username = 'pemain_satu',
  password = 'rahasia123',
  language?: 'id' | 'en',
): Promise<{ cookie: string; response: LightMyRequestResponse }> {
  const response = await app.inject({
    method: 'POST',
    url: '/api/auth/register',
    payload: language ? { username, password, language } : { username, password },
  });
  if (response.statusCode !== 201) throw new Error(`register failed: ${response.statusCode} ${response.body}`);
  return { cookie: sessionCookieFrom(response), response };
}
