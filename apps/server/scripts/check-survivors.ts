/**
 * Phase 11C — checks the `survivors` migration and the survivor update on a COPY of a database:
 *
 *   npm run db:check-survivors -w @nusantarax/server -- --db <copy.db>
 *
 * The copy must be at a migration before `survivors`. The script reads queue rows (plain SQL),
 * runs `prisma migrate deploy` on the copy, runs syncSurvivors TWICE, then checks: every city has
 * the Lodge at level 1 (or the level it already had), 4 survivors, exactly one `update` ledger row,
 * the second run changed nothing, and running queues are unchanged. Refuses dev.db. Exit 1 on a problem.
 */
import { execSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import Database from 'better-sqlite3';
import { SURVIVORS } from '@nusantarax/shared';
import { createPrisma } from '../src/db';
import { syncSurvivors } from '../src/survivors/sync';

const arg = (name: string) => {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const dbArg = arg('--db');
if (!dbArg) throw new Error('--db <copy.db> is required');
const file = resolve(process.env.INIT_CWD ?? process.cwd(), dbArg);
if (!existsSync(file)) throw new Error(`no database at ${file}`);
if (basename(file) === 'dev.db') throw new Error('refusing dev.db: run this on a copy');

const queues = () => {
  const db = new Database(file, { readonly: true });
  const rows = db.prepare(`SELECT id, cityId, endsAt, toLevel FROM BuildingUpgrade ORDER BY id`).all();
  db.close();
  return JSON.stringify(rows);
};
const before = queues();
execSync('npx prisma migrate deploy', { cwd: resolve(import.meta.dirname, '..'), env: { ...process.env, DATABASE_URL: `file:${file}` }, stdio: 'inherit' });

const prisma = createPrisma(`file:${file}`);
const first = await syncSurvivors({ prisma, timeScale: 1 });
const second = await syncSurvivors({ prisma, timeScale: 1 });
console.log(`first run: ${first.granted} granted, ${first.skipped} skipped; second run: ${second.granted} granted, ${second.skipped} skipped`);

const problems: string[] = [];
if (second.granted !== 0) problems.push('second run granted again');
const cities = await prisma.city.findMany({ include: { player: { select: { username: true, isBot: true } }, buildings: { where: { key: 'survivor_lodge' } }, survivorLedger: true } });
for (const c of cities) {
  const lodge = c.buildings[0];
  const updates = c.survivorLedger.filter((l) => l.idempotencyKey === SURVIVORS.update.grantKey);
  console.log(`${c.player.isBot ? '[BOT] ' : ''}${c.player.username}: Lodge lv${lodge?.level ?? 0}, survivors ${c.survivors}, update rows ${updates.length}`);
  if (!lodge || lodge.level < 1) problems.push(`${c.player.username}: no Lodge`);
  if (updates.length !== 1) problems.push(`${c.player.username}: ${updates.length} update rows`);
  if (c.survivors < SURVIVORS.update.survivors) problems.push(`${c.player.username}: ${c.survivors} survivors`);
}
const after = queues();
const keep = (s: string) => JSON.parse(s) as { id: string; endsAt: number }[];
for (const row of keep(before)) {
  const now = keep(after).find((r) => r.id === row.id);
  if (!now || now.endsAt !== row.endsAt) problems.push(`queue ${row.id} changed`);
}
console.log(`cities ${cities.length}, running build rows ${keep(before).length}`);
await prisma.$disconnect();
if (problems.length > 0) {
  console.error(`${problems.length} problem(s):\n${problems.join('\n')}`);
  process.exit(1);
}
console.log('survivors migration + update: OK');
