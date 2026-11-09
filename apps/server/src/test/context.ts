import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import type { FastifyInstance, LightMyRequestResponse } from 'fastify';
import { buildApp, type AppDeps } from '../app';
import { createPrisma } from '../db';
import type { PrismaClient } from '../generated/prisma/client';
import { SESSION_COOKIE } from '../auth/session';

const MIGRATIONS_DIR = fileURLToPath(new URL('../../prisma/migrations', import.meta.url));
export const TEST_JWT_SECRET = 'test-secret-that-is-long-enough-0123456789';

export interface TestContext {
  app: FastifyInstance;
  prisma: PrismaClient;
  close: () => Promise<void>;
}

/** Fresh SQLite file with all migrations applied (no Prisma CLI needed), plus an app on top. */
export async function createTestContext(overrides: Partial<AppDeps> = {}): Promise<TestContext> {
  const dir = mkdtempSync(join(tmpdir(), 'nx-test-'));
  const file = join(dir, 'test.db');

  const db = new Database(file);
  for (const migration of readdirSync(MIGRATIONS_DIR, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name).sort()) {
    db.exec(readFileSync(join(MIGRATIONS_DIR, migration, 'migration.sql'), 'utf8'));
  }
  db.close();

  const prisma = createPrisma(`file:${file}`);
  const app = await buildApp({ prisma, timeScale: 1, jwtSecret: TEST_JWT_SECRET, ...overrides });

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
