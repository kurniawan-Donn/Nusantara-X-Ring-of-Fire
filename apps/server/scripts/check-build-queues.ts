/**
 * Phase 11B-2 — checks the `build_queues` migration on a COPY of a database:
 *
 *   npm run db:check-queues -w @nusantarax/server -- --db <copy.db>
 *
 * The copy must be at the migration BEFORE build_queues. The script reads every queue row and the
 * HQ levels (plain SQL, schema-agnostic), runs `prisma migrate deploy` on the copy, reads again and
 * compares: same rows, endsAt and paid* unchanged, build rows in slot 1 with speedupMs 0, and
 * secondQueueUnlocked exactly for cities with HQ ≥ 4. Refuses dev.db. Exit code 1 on any mismatch.
 */
import { execSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import Database from 'better-sqlite3';
import { QUEUES } from '@nusantarax/shared';

const arg = (name: string) => {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const dbArg = arg('--db');
if (!dbArg) throw new Error('--db <copy.db> is required');
const file = resolve(process.env.INIT_CWD ?? process.cwd(), dbArg);
if (!existsSync(file)) throw new Error(`no database at ${file}`);
if (basename(file) === 'dev.db') throw new Error('refusing dev.db: run this on a copy');

type Row = Record<string, unknown>;
const QUEUE_COLUMNS = ['id', 'cityId', 'startsAt', 'endsAt', 'paidFood', 'paidObsidian', 'paidSulfur', 'paidGeothermal'];

function read() {
  const db = new Database(file, { readonly: true });
  const pick = (table: string, extra: string[] = []) => {
    const cols = (db.prepare(`PRAGMA table_info("${table}")`).all() as { name: string }[]).map((c) => c.name);
    const wanted = [...QUEUE_COLUMNS, ...extra].filter((c) => cols.includes(c));
    return db.prepare(`SELECT ${wanted.map((c) => `"${c}"`).join(', ')} FROM "${table}" ORDER BY id`).all() as Row[];
  };
  const out = {
    build: pick('BuildingUpgrade', ['buildingId', 'toLevel', 'slot', 'speedupMs']),
    train: pick('TrainingQueue', ['count', 'speedupMs']),
    heal: pick('HealingQueue', ['speedupMs']),
    hq: new Map((db.prepare(`SELECT "cityId", "level" FROM "Building" WHERE "key" = 'hq'`).all() as { cityId: string; level: number }[]).map((r) => [r.cityId, r.level])),
    cities: db.prepare(`SELECT * FROM "City"`).all() as Row[],
    migrations: (db.prepare(`SELECT migration_name FROM _prisma_migrations WHERE finished_at IS NOT NULL`).all() as { migration_name: string }[]).map((m) => m.migration_name),
  };
  db.close();
  return out;
}

const before = read();
if (before.migrations.some((m) => m.endsWith('_build_queues'))) throw new Error('the copy already has build_queues: use a copy taken before the migration');
console.log(`before: ${before.build.length} build, ${before.train.length} training, ${before.heal.length} healing rows; ${before.cities.length} cities`);

execSync('npx prisma migrate deploy', { cwd: resolve(import.meta.dirname, '..'), env: { ...process.env, DATABASE_URL: `file:${file}` }, stdio: 'inherit' });

const after = read();
const problems: string[] = [];
const same = (label: string, a: Row[], b: Row[]) => {
  if (a.length !== b.length) problems.push(`${label}: ${a.length} rows before, ${b.length} after`);
  for (const row of a) {
    const next = b.find((r) => r.id === row.id);
    if (!next) {
      problems.push(`${label} ${row.id}: missing after migration`);
      continue;
    }
    for (const [k, v] of Object.entries(row)) if (next[k] !== v) problems.push(`${label} ${row.id}: ${k} ${String(v)} → ${String(next[k])}`);
  }
};
const without = (rows: Row[], keys: string[]) => rows.map((r) => Object.fromEntries(Object.entries(r).filter(([k]) => !keys.includes(k))));
same('build', before.build, without(after.build, ['slot', 'speedupMs']));
same('training', before.train, without(after.train, ['speedupMs']));
same('healing', before.heal, without(after.heal, ['speedupMs']));
for (const r of after.build) if (r.slot !== 1 || r.speedupMs !== 0) problems.push(`build ${r.id}: slot ${String(r.slot)}, speedupMs ${String(r.speedupMs)}`);
let unlocked = 0;
for (const city of after.cities) {
  const expected = (after.hq.get(city.id as string) ?? 0) >= QUEUES.secondBuildQueueHqLevel;
  const actual = Boolean(city.secondQueueUnlocked);
  if (actual) unlocked++;
  if (actual !== expected) problems.push(`city ${String(city.id)}: secondQueueUnlocked ${actual}, HQ ${after.hq.get(city.id as string)}`);
}
const running = new Set(after.build.map((r) => r.cityId));
console.log(`after: ${after.build.length} build rows (all slot 1), ${running.size} cities with a running build, ${unlocked}/${after.cities.length} cities with the second slot open`);
for (const r of after.build) console.log(`  city ${String(r.cityId)}: building ${String(r.buildingId)} → lv ${String(r.toLevel)}, ends ${new Date(r.endsAt as number).toISOString()}`);
if (problems.length > 0) {
  console.error(`${problems.length} problem(s):\n${problems.join('\n')}`);
  process.exit(1);
}
console.log('build_queues migration: OK');
