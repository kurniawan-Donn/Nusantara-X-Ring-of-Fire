/**
 * Refuses to go on when a Prisma migration file has CRLF line endings (Phase 11B-2).
 *
 * Prisma stores a sha256 of `migration.sql` when it applies a migration. The repository keeps
 * migrations in LF (.gitattributes), so a file written with CRLF in the working tree (e.g. by a
 * Windows tool) would be applied to dev.db with a checksum that no checkout or CI ever reproduces,
 * and `prisma migrate dev` would later ask to reset the database. Run before `prisma migrate deploy`
 * (predev) and by the server tests. Fix with: convert the file to LF before applying it.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = join(dirname(fileURLToPath(import.meta.url)), '..', 'prisma', 'migrations');

/** Migration files (relative paths) that contain a carriage return. */
export function migrationsWithCrlf(root = dir) {
  const bad = [];
  for (const entry of readdirSync(root, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const file = join(root, entry.name, 'migration.sql');
    let text;
    try {
      text = readFileSync(file, 'utf8');
    } catch {
      continue;
    }
    if (text.includes('\r')) bad.push(`${entry.name}/migration.sql`);
  }
  return bad;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const bad = migrationsWithCrlf();
  if (bad.length > 0) {
    console.error(`Migration files with CRLF line endings (convert to LF before applying):\n  ${bad.join('\n  ')}`);
    process.exit(1);
  }
}
