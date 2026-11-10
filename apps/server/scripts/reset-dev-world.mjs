#!/usr/bin/env node
/**
 * Resets the local dev world to a clean state while keeping chosen accounts (Phase 10B-2).
 *
 *   npm run db:reset-world -w @nusantarax/server -- --keep dony            # dry run: shows what would go
 *   npm run db:reset-world -w @nusantarax/server -- --keep dony --yes      # do it, dony keeps progress
 *   npm run db:reset-world -w @nusantarax/server -- --keep dony --fresh --yes
 *       dony keeps login + password but starts over (faction pick, new city, no fog/reports)
 *
 * Options: --keep a,b (usernames, case-insensitive; default "dony"), --db FILE (default from
 * DATABASE_URL in apps/server/.env), --fresh, --yes, --keep-bot-files.
 *
 * What it does (one transaction):
 *   - deletes every player that is not kept (city, troops, marches, fog, reports cascade);
 *   - deletes all alliances (members, requests, chat cascade);
 *   - makes every fortress neutral with a full NPC garrison;
 *   - deletes resource points, Ash Walker camps, respawn timers and eruption cycles, so the
 *     server re-seeds them on its next start (syncWorld, ensureEruptionSchedule);
 *   - kept players: every march ends at once (troops and carried wounded go home, the load is
 *     dropped) and their reports are cleared; --fresh also removes city and fog;
 *   - unless --keep-bot-files: deletes the bot credential files (tools/bots/.bots.local.json,
 *     tools/balance/data/bots-*.local.json) since those accounts no longer exist.
 *
 * Refuses to run while the server answers on SERVER_PORT (stop `npm run dev` first) and makes a
 * backup copy of the database next to it (dev.db.bak-<time>) before changing anything.
 */
import Database from 'better-sqlite3';
import { copyFileSync, existsSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const SERVER_DIR = join(dirname(fileURLToPath(import.meta.url)), '..');
const ROOT = join(SERVER_DIR, '..', '..');

const argv = process.argv.slice(2);
const flag = (name) => argv.includes(`--${name}`);
const arg = (name, fallback) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : fallback;
};

function readEnv() {
  const file = join(SERVER_DIR, '.env');
  if (!existsSync(file)) return {};
  return Object.fromEntries(
    readFileSync(file, 'utf8')
      .split(/\r?\n/)
      .map((l) => l.match(/^\s*([A-Z_]+)\s*=\s*"?([^"]*)"?\s*$/))
      .filter(Boolean)
      .map((m) => [m[1], m[2]]),
  );
}

const env = { ...readEnv(), ...process.env };
const dbArg = arg('db', null);
const dbFile = dbArg
  ? resolve(process.env.INIT_CWD ?? process.cwd(), dbArg)
  : resolve(SERVER_DIR, (env.DATABASE_URL ?? 'file:./dev.db').replace(/^file:/, ''));
const keep = arg('keep', 'dony').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
const fresh = flag('fresh');
const apply = flag('yes');

if (!existsSync(dbFile)) {
  console.error(`[reset] database not found: ${dbFile}`);
  process.exit(1);
}

if (!dbArg) {
  const port = env.SERVER_PORT ?? '3000';
  const running = await fetch(`http://127.0.0.1:${port}/health`, { signal: AbortSignal.timeout(1500) }).then(() => true, () => false);
  if (running) {
    console.error(`[reset] the server is running on port ${port}. Stop npm run dev first.`);
    process.exit(1);
  }
}

const db = new Database(dbFile, { fileMustExist: true });
db.pragma('busy_timeout = 5000');
const count = (sql, ...p) => db.prepare(sql).get(...p).n;

const keptRows = db.prepare(`SELECT id, username FROM Player WHERE usernameKey IN (${keep.map(() => '?').join(',') || "''"})`).all(...keep);
const missing = keep.filter((k) => !keptRows.some((r) => r.username.toLowerCase() === k));
const keptIds = keptRows.map((r) => r.id);
const notKept = keptIds.length ? `id NOT IN (${keptIds.map(() => '?').join(',')})` : '1=1';

console.log(`[reset] database: ${dbFile}`);
console.log(`[reset] kept: ${keptRows.map((r) => r.username).join(', ') || '(none)'}${missing.length ? `  — not found: ${missing.join(', ')}` : ''}`);
console.log(`[reset] kept accounts ${fresh ? 'start over (faction pick, new city)' : 'keep their city, buildings, resources and troops at home'}`);
console.log(`[reset] players deleted: ${count(`SELECT COUNT(*) n FROM Player WHERE ${notKept}`, ...keptIds)} (bots: ${count(`SELECT COUNT(*) n FROM Player WHERE isBot = 1 AND ${notKept}`, ...keptIds)})`);
console.log(`[reset] alliances deleted: ${count('SELECT COUNT(*) n FROM Alliance')}, fortresses made neutral: ${count('SELECT COUNT(*) n FROM Fortress')}`);
console.log(`[reset] marches deleted: ${count('SELECT COUNT(*) n FROM March')}, resource points/camps/eruptions re-seeded on next start`);

if (missing.length && apply) {
  console.error('[reset] a kept username was not found; check --keep. Nothing changed.');
  process.exit(1);
}
if (!apply) {
  console.log('[reset] dry run. Add --yes to apply.');
  process.exit(0);
}

db.pragma('wal_checkpoint(TRUNCATE)');
const backup = `${dbFile}.bak-${new Date().toISOString().replace(/[:.]/g, '-')}`;
copyFileSync(dbFile, backup);
console.log(`[reset] backup: ${backup}`);

db.pragma('foreign_keys = ON');
db.transaction(() => {
  db.prepare(`DELETE FROM Player WHERE ${notKept}`).run(...keptIds);
  db.prepare('DELETE FROM Alliance').run();
  // Marches of kept players end at once: troops (and wounded they carry) are back home, any load
  // is dropped — the points, camps and fortresses they were heading for are gone.
  const addTroops = db.prepare(
    `INSERT INTO Troops (id, cityId, unitType, tier, count, wounded) VALUES (lower(hex(randomblob(12))), ?, ?, ?, ?, ?)
     ON CONFLICT (cityId, unitType, tier) DO UPDATE SET count = count + excluded.count, wounded = wounded + excluded.wounded`,
  );
  for (const m of db.prepare('SELECT cityId, troops, wounded FROM March').all()) {
    for (const s of JSON.parse(m.troops)) addTroops.run(m.cityId, s.unitType, s.tier, s.count, 0);
    for (const s of m.wounded ? JSON.parse(m.wounded) : []) addTroops.run(m.cityId, s.unitType, s.tier, 0, s.count);
  }
  db.prepare('DELETE FROM March').run();
  db.prepare('UPDATE Fortress SET ownerAllianceId = NULL, npcGarrison = NULL, lastBattleAt = NULL, npcReturnsAt = NULL, capturedAt = NULL').run();
  for (const table of ['ResourceNode', 'AshCamp', 'NodeRespawn', 'Eruption']) db.prepare(`DELETE FROM ${table}`).run();
  if (keptIds.length) {
    const ids = keptIds.map(() => '?').join(',');
    db.prepare(`DELETE FROM Report WHERE playerId IN (${ids})`).run(...keptIds);
    if (fresh) {
      db.prepare(`DELETE FROM City WHERE playerId IN (${ids})`).run(...keptIds);
      db.prepare(`DELETE FROM PlayerFog WHERE playerId IN (${ids})`).run(...keptIds);
      db.prepare(`UPDATE Player SET faction = NULL, factionChangeUsed = 0, migrationUsed = 0 WHERE id IN (${ids})`).run(...keptIds);
    }
  }
})();
db.pragma('wal_checkpoint(TRUNCATE)');
db.close();

if (!flag('keep-bot-files')) {
  const files = [join(ROOT, 'tools', 'bots', '.bots.local.json')];
  const data = join(ROOT, 'tools', 'balance', 'data');
  if (existsSync(data)) files.push(...readdirSync(data).filter((f) => /^bots-.*\.local\.json$/.test(f)).map((f) => join(data, f)));
  for (const f of files.filter(existsSync)) {
    rmSync(f);
    console.log(`[reset] removed bot credentials: ${f}`);
  }
}
console.log('[reset] done. Start npm run dev: the world is re-seeded and a new eruption cycle is scheduled.');
