/**
 * v1.1.1 — checks syncOpenChapters (new Hospital quest, lowered targets) on a COPY of a database:
 *
 *   npm run db:check-chapters -w @nusantarax/server -- --db <copy.db>
 *
 * Runs `prisma migrate deploy` on the copy, then syncOpenChapters TWICE and checks that nobody moved
 * back (completed chapters and quests, claims and activation times unchanged), that nothing was
 * granted, that completed chapters got no new quest, that every open chapter now has all its quests,
 * and that the second run changes nothing. Refuses dev.db. Exit 1 on a problem.
 */
import { execSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { chapterById } from '@nusantarax/shared';
import { createPrisma } from '../src/db';
import { syncOpenChapters } from '../src/quests/engine';

const i = process.argv.indexOf('--db');
const dbArg = i >= 0 ? process.argv[i + 1] : undefined;
if (!dbArg) throw new Error('--db <copy.db> is required');
const file = resolve(process.env.INIT_CWD ?? process.cwd(), dbArg);
if (!existsSync(file)) throw new Error(`no database at ${file}`);
if (basename(file) === 'dev.db') throw new Error('refusing dev.db: run this on a copy');

execSync('npx prisma migrate deploy', { cwd: resolve(import.meta.dirname, '..'), env: { ...process.env, DATABASE_URL: `file:${file}` }, stdio: 'inherit' });
const prisma = createPrisma(`file:${file}`);
const read = async () => ({
  chapters: await prisma.chapterState.findMany({ orderBy: { id: 'asc' } }),
  quests: await prisma.questState.findMany({ orderBy: { id: 'asc' } }),
  operations: await prisma.itemOperation.count(),
  survivors: await prisma.survivorLedger.count(),
});

const before = await read();
const at = new Date();
const first = await prisma.$transaction((tx) => syncOpenChapters(tx, at), { timeout: 120_000 });
const after = await read();
const second = await prisma.$transaction((tx) => syncOpenChapters(tx, at), { timeout: 120_000 });

const problems: string[] = [];
const same = (a: Date | null, b: Date | null) => a?.getTime() === b?.getTime();
for (const c of before.chapters) {
  const now = after.chapters.find((x) => x.id === c.id);
  if (!now || !same(now.openedAt, c.openedAt) || !same(now.claimedAt, c.claimedAt) || (c.completedAt && !same(now.completedAt, c.completedAt))) problems.push(`chapter ${c.chapterId} of ${c.playerId} changed`);
}
for (const q of before.quests) {
  const now = after.quests.find((x) => x.id === q.id);
  if (!now || !same(now.activatedAt, q.activatedAt) || !same(now.claimedAt, q.claimedAt) || now.migrated !== q.migrated || (q.completedAt && !same(now.completedAt, q.completedAt))) problems.push(`quest ${q.questId} of ${q.playerId} changed`);
}
const had = new Set(before.quests.map((q) => q.id));
const closed = new Set(before.chapters.filter((c) => c.completedAt).map((c) => `${c.playerId}:${c.chapterId}`));
for (const q of after.quests) if (!had.has(q.id) && closed.has(`${q.playerId}:${q.chapterId}`)) problems.push(`completed chapter ${q.chapterId} of ${q.playerId} got ${q.questId}`);
for (const c of after.chapters.filter((x) => !x.completedAt)) {
  for (const quest of chapterById(c.chapterId)?.quests ?? []) if (!after.quests.some((q) => q.playerId === c.playerId && q.questId === quest.id)) problems.push(`${c.playerId} misses ${quest.id}`);
}
if (after.operations !== before.operations || after.survivors !== before.survivors) problems.push('something was granted');
if (second.added !== 0 || second.done.length !== 0) problems.push('the second run changed something');

const players = await prisma.player.findMany({ where: { chapterStates: { some: {} } }, select: { id: true, username: true, isBot: true } });
for (const p of players) {
  const chapter = (rows: typeof before) => rows.chapters.filter((c) => c.playerId === p.id).sort((a, b) => a.chapterId.localeCompare(b.chapterId)).at(-1)?.chapterId;
  const old = new Map(before.quests.filter((q) => q.playerId === p.id).map((q) => [q.questId, q]));
  const now = after.quests.filter((q) => q.playerId === p.id);
  const added = now.filter((q) => !old.has(q.questId)).map((q) => q.questId);
  const done = now.filter((q) => q.completedAt && !old.get(q.questId)?.completedAt).map((q) => q.questId);
  console.log(`${p.isBot ? '[BOT] ' : ''}${p.username}: ${chapter(before)} → ${chapter(after)}; new: ${added.join(', ') || '-'}; done now: ${done.join(', ') || '-'}`);
}
console.log(`added ${first.added}, done ${first.done.length}; second run: ${second.added}, ${second.done.length}`);
await prisma.$disconnect();
if (problems.length > 0) {
  console.error(`${problems.length} problem(s):\n${problems.join('\n')}`);
  process.exit(1);
}
console.log('open chapters: OK');
