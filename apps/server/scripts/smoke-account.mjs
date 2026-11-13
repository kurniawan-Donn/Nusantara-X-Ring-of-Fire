#!/usr/bin/env node
// Smoke-test account for the dev server (Phase 11B-2, step 9a).
//
//   npm run dev                      (server must be running; writes to dev.db through the API)
//   node apps/server/scripts/smoke-account.mjs [--hq 9] [--warehouse 3] [--server http://127.0.0.1:3000]
//
// Registers a NEW account "uji_gudang_<random>" with a random password, picks a faction and sets
// building levels through the dev endpoints, so the "Warehouse too small" message can be checked
// in the browser. Never touches existing accounts. The account is NOT marked isBot, so the bot
// runner (which only logs into accounts from its own credentials file) and "Masuk sebagai" in the
// Dev Panel cannot take it over. Credentials go to apps/server/.smoke-account.local.json
// (git-ignored) and the terminal.
import { randomBytes } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
};
const server = arg('server', `http://127.0.0.1:${process.env.SERVER_PORT ?? 3000}`);
const hq = Number(arg('hq', 9));
const warehouse = Number(arg('warehouse', 3));

const username = `uji_gudang_${randomBytes(3).toString('hex')}`;
const password = randomBytes(12).toString('base64url');
let cookie = '';

async function call(method, path, body) {
  const res = await fetch(server + path, {
    method,
    headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(cookie ? { cookie } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const set = res.headers.get('set-cookie');
  if (set) cookie = set.split(';')[0];
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${path} → ${res.status} ${text}`);
  return text ? JSON.parse(text) : null;
}

await call('POST', '/api/auth/register', { username, password, language: 'id' });
await call('POST', '/api/me/faction', { faction: 'krakatau_league' });
await call('POST', '/api/dev/city/building', { plotId: 'hq', level: hq });
await call('POST', '/api/dev/city/building', { plotId: 'warehouse', level: warehouse });

const file = join(dirname(fileURLToPath(import.meta.url)), '..', '.smoke-account.local.json');
writeFileSync(file, `${JSON.stringify({ username, password, server, hq, warehouse, createdAt: new Date().toISOString() }, null, 2)}\n`);
console.log(`[smoke] account ${username} (Markas ${hq}, Gudang ${warehouse})`);
console.log(`[smoke] password: ${password}`);
console.log(`[smoke] saved to ${file} (git-ignored)`);
