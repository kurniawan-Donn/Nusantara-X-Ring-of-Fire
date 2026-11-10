/**
 * Section h — bot run without --boost-refill (Phase 10B-1). Usage, with `npm run dev` running at
 * TIME_SCALE=10:   npm run balance:botrun -- --minutes 30
 *
 * 1. Checks the server's TIME_SCALE (must match --scale, default 10).
 * 2. Makes every fortress neutral through the dev endpoint (a throwaway account with a random
 *    password that is never stored), so the run starts like Phase 8.
 * 3. Runs 20 brand-new bots (own credentials file, own alliance names), --boost only.
 * 4. Meanwhile reads apps/server/dev.db READ-ONLY every 5 s (fortress owners) — no write lock, the
 *    server is not disturbed — and at the end the HQ levels of this run's bots.
 * 5. Writes tools/balance/data/botrun.json for `npm run balance`.
 *
 * Do not edit project files while it runs: `node --watch` would restart the server.
 */
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { createWriteStream, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import { ERUPTION, FORTRESS_ZONES, withinEruptionRadius } from '@nusantarax/shared';
import { summarizeOwnership, type BotRunData, type OwnerSample } from './botrunData';

function arg(name: string, fallback: string): string {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? (process.argv[i + 1] as string) : fallback;
}

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const DATA_DIR = join(ROOT, 'tools', 'balance', 'data');
// --db FILE: another server's database (e.g. a reset copy served on another port with --server).
const DB_FILE = resolve(process.env.INIT_CWD ?? process.cwd(), arg('db', join(ROOT, 'apps', 'server', 'dev.db')));
// Brand-new bots and alliances per run: pass new values for each phase (defaults = Phase 10B-1).
const CREDENTIALS = arg('credentials', 'tools/balance/data/bots-10b.local.json');
const ALLIANCES = arg('alliances', 'Uji Barat,Uji Timur');
const OUT = arg('out', 'botrun.json');


const minutes = Number(arg('minutes', '30'));
const expectScale = Number(arg('scale', '10'));
const server = arg('server', 'http://127.0.0.1:3000');
const POLL_MS = 5000;

async function call(path: string, cookie: string, body?: unknown): Promise<Response> {
  return fetch(`${server}${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { ...(cookie ? { cookie } : {}), ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function resetFortresses(): Promise<void> {
  const username = `ukur_${randomBytes(3).toString('hex')}`;
  const password = randomBytes(18).toString('hex');
  const reg = await call('/api/auth/register', '', { username, password });
  if (reg.status !== 201) throw new Error(`register failed: ${reg.status}`);
  const cookie = (reg.headers.get('set-cookie') ?? '').split(';')[0] ?? '';
  for (const zone of FORTRESS_ZONES) {
    const r = await call('/api/dev/fortress', cookie, { zone, allianceTag: null });
    if (!r.ok) throw new Error(`reset ${zone} failed: ${r.status} (is NODE_ENV=development?)`);
  }
}

function openReadOnly(): Database.Database {
  // readonly: no write lock is ever taken; in WAL mode readers never block the server's writer.
  return new Database(DB_FILE, { readonly: true, fileMustExist: true });
}

async function main(): Promise<void> {
  const health = (await (await fetch(`${server}/health`)).json()) as { timeScale?: number };
  if (health.timeScale !== expectScale) {
    console.error(`Server TIME_SCALE is ${health.timeScale}, expected ${expectScale}. Set TIME_SCALE=${expectScale} in apps/server/.env and restart npm run dev.`);
    process.exit(1);
  }
  await resetFortresses();
  console.log(`[botrun] fortresses neutral; starting 20 bots for ${minutes} min (TIME_SCALE ${expectScale})`);

  const db = openReadOnly();
  const ownerQuery = db.prepare('SELECT f.zone AS zone, a.tag AS tag FROM Fortress f LEFT JOIN Alliance a ON a.id = f.ownerAllianceId');
  const samples: OwnerSample[] = [];
  const startedAt = Date.now();
  const poll = () => {
    const rows = ownerQuery.all() as { zone: string; tag: string | null }[];
    samples.push({ atMs: Date.now() - startedAt, owners: Object.fromEntries(rows.map((r) => [r.zone, r.tag])) });
  };
  poll();
  const timer = setInterval(poll, POLL_MS);

  const log = createWriteStream(join(DATA_DIR, 'botrun.local.log'));
  const args = ['--count', '20', '--mix', 'builder:6,gatherer:8,raider:6', '--alliances', ALLIANCES, '--boost', '--duration', `${minutes}m`, '--seed', arg('seed', 'balance-10b'), '--credentials', CREDENTIALS, '--server', server];
  // The bots' own entry point, run directly (no shell, so arguments with spaces stay intact).
  const child = spawn(process.execPath, ['--import', 'tsx', 'src/main.ts', ...args], { cwd: join(ROOT, 'tools', 'bots'), env: { ...process.env, INIT_CWD: ROOT } });
  child.stdout.pipe(log);
  child.stderr.pipe(log);
  const exitCode: number = await new Promise((done) => child.on('exit', (code) => done(code ?? 0)));
  clearInterval(timer);
  poll();
  const durationMs = Date.now() - startedAt;

  // HQ levels of this run's bots (usernames from their credentials file).
  const saved = existsSync(join(ROOT, CREDENTIALS)) ? (JSON.parse(readFileSync(join(ROOT, CREDENTIALS), 'utf8')) as Record<string, { username: string }>) : {};
  const usernames = Object.values(saved).map((b) => b.username);
  const hqRows = usernames.length
    ? (db
        .prepare(`SELECT p.username AS username, b.level AS level FROM Player p JOIN City c ON c.playerId = p.id JOIN Building b ON b.cityId = c.id AND b.key = 'hq' WHERE p.username IN (${usernames.map(() => '?').join(',')})`)
        .all(...usernames) as { username: string; level: number }[])
    : [];
  // Battles at Eruption Material points during the run: attacker reports on a gathering march inside the eruption radius.
  // Stored as '2026-11-10T07:44:57.534+00:00': compare without the zone suffix.
  const runStart = new Date(startedAt).toISOString().replace('Z', '');
  const reports = db
    .prepare("SELECT kind, data FROM Report WHERE createdAt >= ? AND kind IN ('battle', 'gather')")
    .all(runStart) as { kind: string; data: string }[];
  let materialBattles = 0;
  let materialAttackerWins = 0;
  let materialGathers = 0;
  let materialExpired = 0;
  const fortressAttacks: Record<string, { attacks: number; captures: number }> = Object.fromEntries(FORTRESS_ZONES.map((z) => [z, { attacks: 0, captures: 0 }]));
  for (const r of reports) {
    const d = JSON.parse(r.data) as { role?: string; targetKind?: string; winner?: string; target?: { x: number; y: number }; pointExpired?: boolean; level?: number; fortress?: { zone: string; captured: boolean } };
    if (r.kind === 'battle' && d.role === 'attacker' && d.fortress) {
      const f = (fortressAttacks[d.fortress.zone] ??= { attacks: 0, captures: 0 });
      f.attacks++;
      if (d.fortress.captured) f.captures++;
    }
    if (!d.target || !withinEruptionRadius(d.target.x, d.target.y)) continue;
    if (r.kind === 'battle' && d.role === 'attacker' && d.targetKind === 'gather') {
      materialBattles++;
      if (d.winner === 'attacker') materialAttackerWins++;
    }
    if (r.kind === 'gather' && d.level === ERUPTION.material.level) {
      materialGathers++;
      if (d.pointExpired) materialExpired++;
    }
  }
  db.close();

  const bySummary = readFileSync(join(DATA_DIR, 'botrun.local.log'), 'utf8')
    .split('\n')
    .filter((l) => l.includes('ringkasan akhir') || l.includes('aksi ') || l.includes('kejadian ') || l.includes('benteng direbut'))
    .slice(-5)
    .map((l) => l.replace(/^\[bots [^\]]*\]\s*/, '').trim());

  const data: BotRunData = {
    ranAt: new Date().toISOString(),
    command: `npm run bots -- ${args.map((a) => (a.includes(' ') ? `"${a}"` : a)).join(' ')}`,
    timeScale: expectScale,
    realDurationMs: durationMs,
    exitCode,
    ownership: summarizeOwnership(samples, durationMs, expectScale),
    hq: { bots: hqRows.length, average: hqRows.length ? hqRows.reduce((s, r) => s + r.level, 0) / hqRows.length : 0, levels: hqRows.map((r) => r.level).sort((a, b) => a - b) },
    botSummary: bySummary,
    fortressAttacks,
    material: { battles: materialBattles, attackerWins: materialAttackerWins, gathers: materialGathers, expired: materialExpired },
    ...(arg('note', '') ? { note: arg('note', '') } : {}),
  };
  writeFileSync(join(DATA_DIR, OUT), `${JSON.stringify(data, null, 2)}\n`);
  console.log(`[botrun] done: ${data.ownership.changes} owner changes, HQ average ${data.hq.average.toFixed(2)} → tools/balance/data/botrun.json`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
