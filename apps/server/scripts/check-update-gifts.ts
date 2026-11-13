/**
 * Phase 11B-1 — gives the v1.1 update pack on a COPY of a database, twice, and prints what each
 * account received (the second run must give nothing).
 *
 *   npm run db:check-items -w @nusantarax/server -- --db <copy.db>
 *
 * The copy must already have the `items` schema migration applied (`prisma migrate deploy` with
 * DATABASE_URL pointing at it). Refuses dev.db: the real grant happens when the server starts.
 */
import { existsSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { GRANT_KEYS } from '@nusantarax/shared';
import { createPrisma } from '../src/db';
import { syncUpdateGifts } from '../src/items/sync';

const arg = (name: string) => {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const dbArg = arg('--db');
if (!dbArg) throw new Error('--db <copy.db> is required');
const file = resolve(process.env.INIT_CWD ?? process.cwd(), dbArg);
if (!existsSync(file)) throw new Error(`no database at ${file}`);
if (basename(file) === 'dev.db') throw new Error('refusing dev.db: run this on a copy');

const prisma = createPrisma(`file:${file}`);
const first = await syncUpdateGifts({ prisma });
const second = await syncUpdateGifts({ prisma });
console.log(`first run: ${first.granted} granted, ${first.skipped} skipped`);
console.log(`second run: ${second.granted} granted, ${second.skipped} skipped`);

const players = await prisma.player.findMany({
  where: { city: { isNot: null } },
  select: { id: true, username: true, isBot: true, inventory: { select: { itemId: true, quantity: true } }, itemOperations: { select: { idempotencyKey: true } } },
  orderBy: [{ isBot: 'asc' }, { username: 'asc' }],
});
for (const p of players) {
  const keys = p.itemOperations.map((o) => o.idempotencyKey).filter(Boolean);
  const updates = keys.filter((k) => k === GRANT_KEYS.updateV1_1).length;
  const total = p.inventory.reduce((s, i) => s + i.quantity, 0);
  console.log(`${p.isBot ? '[BOT] ' : ''}${p.username}: update_v1_1 ×${updates}, starter_pack ×${keys.filter((k) => k === GRANT_KEYS.starterPack).length}, ${total} items`);
}
const doubled = players.filter((p) => p.itemOperations.filter((o) => o.idempotencyKey === GRANT_KEYS.updateV1_1).length > 1);
console.log(`accounts with the pack twice: ${doubled.length}`);
await prisma.$disconnect();
if (second.granted !== 0 || doubled.length > 0) process.exit(1);
