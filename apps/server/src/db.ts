import { PrismaBetterSqlite3 } from '@prisma/adapter-better-sqlite3';
import { PrismaClient } from './generated/prisma/client';

export function createPrisma(databaseUrl: string): PrismaClient {
  const adapter = new PrismaBetterSqlite3({ url: databaseUrl });
  return new PrismaClient({ adapter });
}

/** Lightweight connectivity check used by GET /health. */
export async function pingDatabase(prisma: PrismaClient): Promise<boolean> {
  await prisma.$queryRaw`SELECT 1`;
  return true;
}

/**
 * SQLite tuning for the game server: WAL journal (readers never wait for the writer, cheaper
 * commits) and synchronous=NORMAL (no fsync on every commit; safe with WAL — a crash can lose the
 * last transactions, never corrupt the file). Added in Phase 8 for the 20-bot load test.
 */
export async function tuneSqlite(prisma: PrismaClient): Promise<void> {
  await prisma.$queryRawUnsafe('PRAGMA journal_mode=WAL');
  await prisma.$queryRawUnsafe('PRAGMA synchronous=NORMAL');
  await prisma.$queryRawUnsafe('PRAGMA busy_timeout=5000');
}
