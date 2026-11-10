/**
 * npm run balance — runs every simulation over the shared formulas and config (no server) and
 * writes docs/BALANCING_REPORT.md. Section h reads tools/balance/data/botrun.json when present
 * (made by npm run balance:botrun); the "Perubahan 10B-2" section compares against
 * tools/balance/data/baseline-10b1.json. Changes no game number.
 *
 *   npm run balance -- --write-baseline tools/balance/data/baseline-10b1.json "label"
 *     saves the key numbers of the current config instead of writing the report.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { analyse } from './analysis';
import type { BotRunData } from './botrunData';
import { buildReport } from './report';
import { snapshot, type Snapshot } from './snapshot';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const DATA = join(ROOT, 'tools', 'balance', 'data');
const BOTRUN = join(DATA, 'botrun.json');
const BASELINE = join(DATA, 'baseline-10b1.json');
const BOTRUN_PREV = join(DATA, 'botrun-10b1.json');
const OUT = join(ROOT, 'docs', 'BALANCING_REPORT.md');

const readJson = <T>(file: string): T | null => (existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as T) : null);

const baselineArg = process.argv.indexOf('--write-baseline');
if (baselineArg >= 0) {
  const file = resolve(process.env.INIT_CWD ?? process.cwd(), process.argv[baselineArg + 1] ?? BASELINE);
  const snap = snapshot(analyse(null), process.argv[baselineArg + 2] ?? 'baseline');
  writeFileSync(file, `${JSON.stringify(snap, null, 2)}\n`);
  console.log(`[balance] baseline → ${file}`);
} else {
  const botrun = readJson<BotRunData>(BOTRUN);
  const baseline = readJson<Snapshot>(BASELINE);
  const started = performance.now();
  writeFileSync(OUT, buildReport(analyse(botrun, readJson<BotRunData>(BOTRUN_PREV)), new Date(), baseline));
  console.log(`[balance] ${OUT} (${Math.round(performance.now() - started)} ms${botrun ? '' : ', without bot run data'}${baseline ? '' : ', without baseline'})`);
}
