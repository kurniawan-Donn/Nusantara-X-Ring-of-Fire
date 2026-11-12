/**
 * Phase 11A-1 — runs the city layout migration on a COPY of a database and prints, per city,
 * the hourly production before / after and any compensation.
 *
 *   npm run db:check-layout -w @nusantarax/server -- --db <copy.db> [--json out.json] [--time-scale 10]
 *
 * The database must already have the `city_plots` schema migration applied (`prisma migrate
 * deploy` with DATABASE_URL pointing at the copy). Refuses the database configured in .env
 * (dev.db): the real migration happens when the server starts.
 */
import { existsSync, writeFileSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { RESOURCE_KEYS, type ResourceAmounts } from '@nusantarax/shared';
import { syncCityLayout } from '../src/city/layout';
import { createPrisma } from '../src/db';

const arg = (name: string) => {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const dbArg = arg('--db');
if (!dbArg) throw new Error('--db <copy.db> is required');
const file = resolve(process.env.INIT_CWD ?? process.cwd(), dbArg);
if (!existsSync(file)) throw new Error(`no database at ${file}`);
if (basename(file) === 'dev.db') throw new Error('refusing dev.db: run this on a copy');
const timeScale = Number(arg('--time-scale') ?? 10);

const prisma = createPrisma(`file:${file}`);
const results = await syncCityLayout({ prisma, timeScale });
await prisma.$disconnect();

const fmt = (a: ResourceAmounts) => RESOURCE_KEYS.map((r) => Math.round(a[r])).join('/');
const ratio = (before: ResourceAmounts, after: ResourceAmounts) =>
  RESOURCE_KEYS.map((r) => (before[r] > 0 ? (after[r] / before[r]).toFixed(3) : '-')).join('/');
console.log(`migrated ${results.length} cities (production per game hour: food/obsidian/sulfur/geothermal)`);
for (const r of [...results].sort((a, b) => Number(a.isBot) - Number(b.isBot) || a.username.localeCompare(b.username))) {
  const paid = RESOURCE_KEYS.some((k) => r.compensation[k] > 0) ? `  compensation ${fmt(r.compensation)}` : '';
  console.log(`${r.isBot ? '[BOT] ' : ''}${r.username}: before ${fmt(r.before)}  after ${fmt(r.after)}  ×${ratio(r.before, r.after)}${paid}`);
}
const below = results.filter((r) => RESOURCE_KEYS.some((k) => r.before[k] > 0 && r.after[k] < 0.99 * r.before[k]));
const above = results.filter((r) => RESOURCE_KEYS.some((k) => r.before[k] > 0 && r.after[k] > 1.1 * r.before[k] + 1e-6));
console.log(`below 0.99× (compensated): ${below.length}; above 1.10×: ${above.length}`);
const out = arg('--json');
if (out) writeFileSync(resolve(process.env.INIT_CWD ?? process.cwd(), out), `${JSON.stringify(results, null, 2)}\n`);
