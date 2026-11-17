import { describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
// @ts-expect-error plain .mjs script without types
import { migrationsWithCrlf } from '../../scripts/check-migrations-eol.mjs';

describe('migration files (Phase 11B-2)', () => {
  it('are LF only, so the checksum Prisma stores matches every checkout and CI', () => {
    expect(migrationsWithCrlf()).toEqual([]);
  });

  it('the check finds a CRLF file', () => {
    const root = mkdtempSync(join(tmpdir(), 'nx-eol-'));
    mkdirSync(join(root, '1_ok'));
    mkdirSync(join(root, '2_bad'));
    writeFileSync(join(root, '1_ok', 'migration.sql'), 'SELECT 1;\n');
    writeFileSync(join(root, '2_bad', 'migration.sql'), 'SELECT 1;\r\n');
    expect(migrationsWithCrlf(root)).toEqual(['2_bad/migration.sql']);
  });
});
