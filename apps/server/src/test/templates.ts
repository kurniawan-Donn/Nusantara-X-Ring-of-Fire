import { copyFileSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import { createRng, generateWorld } from '@nusantarax/shared';
import { createPrisma } from '../db';
import { syncWorld } from '../world/sync';

const MIGRATIONS_DIR = fileURLToPath(new URL('../../prisma/migrations', import.meta.url));

/** Template databases every test copies instead of building its own. */
export interface TestTemplates {
  /** Every migration applied, no data. */
  migrated: string;
  /** Migrated, plus the default world synced exactly as `syncWorld({ world: generateWorld(), rng: createRng(1) })` leaves it. */
  seeded: string;
}

/**
 * Builds both templates (once for the whole run, in Vitest's global setup). Migrations are run as
 * plain SQL (no Prisma CLI); seeding the world takes about a second, which tests no longer repeat.
 */
export async function buildTestTemplates(): Promise<TestTemplates> {
  const dir = mkdtempSync(join(tmpdir(), 'nx-template-'));
  const migrated = join(dir, 'migrated.db');
  const db = new Database(migrated);
  for (const migration of readdirSync(MIGRATIONS_DIR, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name).sort()) {
    db.exec(readFileSync(join(MIGRATIONS_DIR, migration, 'migration.sql'), 'utf8'));
  }
  db.close();

  const seeded = join(dir, 'seeded.db');
  copyFileSync(migrated, seeded);
  const prisma = createPrisma(`file:${seeded}`);
  await syncWorld({ prisma, world: generateWorld(), rng: createRng(1) });
  await prisma.$disconnect();
  return { migrated, seeded };
}
