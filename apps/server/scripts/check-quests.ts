/**
 * Phase 11E-1 — checks the `quests` migration and the quest sync of old cities on a COPY of a database:
 *
 *   npm run db:check-quests -w @nusantarax/server -- --db <copy.db> [--json out.json]
 *
 * Runs `prisma migrate deploy` on the copy, then syncQuests TWICE (the second run must change
 * nothing), and reports per city: the chapter reached, chapters skipped, quests marked done without a
 * reward, and the rewards NOT given compared with paying them (items, speedup minutes, survivors).
 * Also checks that no item or survivor was granted by the migration. Refuses dev.db. Exit 1 on a problem.
 */
import { execSync } from 'node:child_process';
import { existsSync, writeFileSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { ITEMS, type ItemStack } from '@nusantarax/shared';
import { createPrisma } from '../src/db';
import { syncQuests, type MigrationSummary } from '../src/quests/engine';

const arg = (name: string) => {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const dbArg = arg('--db');
if (!dbArg) throw new Error('--db <copy.db> is required');
const file = resolve(process.env.INIT_CWD ?? process.cwd(), dbArg);
if (!existsSync(file)) throw new Error(`no database at ${file}`);
if (basename(file) === 'dev.db') throw new Error('refusing dev.db: run this on a copy');

execSync('npx prisma migrate deploy', { cwd: resolve(import.meta.dirname, '..'), env: { ...process.env, DATABASE_URL: `file:${file}` }, stdio: 'inherit' });
const prisma = createPrisma(`file:${file}`);

const speedupMinutes = (items: readonly ItemStack[]) =>
  items.reduce((m, s) => {
    const e = ITEMS[s.itemId]?.effect;
    return m + (e && e.kind === 'speedup' ? (e.seconds / 60) * s.count : 0);
  }, 0);

const grantsBefore = await prisma.itemOperation.count({ where: { source: 'quest' } });
const survivorsBefore = await prisma.survivorLedger.count({ where: { source: 'quest' } });
const at = new Date();
const first: MigrationSummary[] = await prisma.$transaction((tx) => syncQuests(tx, at), { timeout: 120_000 });
const second: MigrationSummary[] = await prisma.$transaction((tx) => syncQuests(tx, at), { timeout: 120_000 });

const problems: string[] = [];
if (second.length !== 0) problems.push(`second run migrated ${second.length} player(s) again`);
if ((await prisma.itemOperation.count({ where: { source: 'quest' } })) !== grantsBefore) problems.push('the migration granted items');
if ((await prisma.survivorLedger.count({ where: { source: 'quest' } })) !== survivorsBefore) problems.push('the migration granted survivors');

const players = await prisma.player.findMany({ where: { id: { in: first.map((s) => s.playerId) } }, select: { id: true, username: true, isBot: true, city: { select: { buildings: { where: { key: 'hq' }, select: { level: true } } } } } });
const rows = first.map((s) => {
  const p = players.find((x) => x.id === s.playerId);
  return {
    player: `${p?.isBot ? '[BOT] ' : ''}${p?.username ?? s.playerId}`,
    hq: p?.city?.buildings[0]?.level ?? 0,
    chapter: s.chapter ?? 'all done',
    skippedChapters: s.skippedChapters.length,
    autoDone: s.autoDone.length,
    unrewardedItems: s.unrewarded.items.reduce((n, x) => n + x.count, 0),
    unrewardedSpeedupMinutes: Math.round(speedupMinutes(s.unrewarded.items)),
    unrewardedSurvivors: s.unrewarded.survivors,
  };
});
for (const r of rows) {
  console.log(
    `${r.player}: HQ ${r.hq}, now in ${r.chapter}, skipped ${r.skippedChapters} chapter(s), ${r.autoDone} quest(s) done without reward; not given: ${r.unrewardedItems} item(s), ${r.unrewardedSpeedupMinutes} min of speedups, ${r.unrewardedSurvivors} survivor(s)`,
  );
}
const json = arg('--json');
if (json) writeFileSync(resolve(process.env.INIT_CWD ?? process.cwd(), json), JSON.stringify(rows, null, 2) + '\n');
console.log(`players migrated: ${first.length}; second run: ${second.length}`);
await prisma.$disconnect();
if (problems.length > 0) {
  console.error(`${problems.length} problem(s):\n${problems.join('\n')}`);
  process.exit(1);
}
console.log('quests migration: OK');
