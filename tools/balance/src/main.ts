/**
 * npm run balance — runs every simulation over the shared formulas and config (no server) and
 * writes docs/BALANCING_REPORT.md. Section h reads tools/balance/data/botrun.json when present
 * (made by npm run balance:botrun); the "Perubahan 10B-2" section compares against
 * tools/balance/data/baseline-10b1.json. Changes no game number.
 *
 *   npm run balance -- --write-baseline tools/balance/data/baseline-10b1.json "label"
 *     saves the key numbers of the current config instead of writing the report.
 *   npm run balance -- --duration-study [--out file.md]
 *     (Phase 11B-1b) what-if tables of the build duration proposal; changes no game number.
 *   npm run balance -- --production-tables
 *     (Phase 11A-1) solves the per-instance tables of the production buildings and rewrites
 *     packages/shared/src/config/productionTables.ts (the only mode that writes game numbers).
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { analyse } from './analysis';
import type { BotRunData } from './botrunData';
import { buildReport } from './report';
import { checkProductionTables } from '@nusantarax/shared';
import { productionTablesSource, solveProductionTables } from './sim/cityTables';
import { snapshot, type Snapshot } from './snapshot';
import { durationStudy } from './durationStudy';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const DATA = join(ROOT, 'tools', 'balance', 'data');
const BOTRUN = join(DATA, 'botrun.json');
/** Phase 11B-1b: "before" of the report = the 11B-1 config (the 10B-2 comparison lives in BALANCING_REPORT_11B1.md). */
const BASELINE = join(DATA, 'baseline-11b1a.json');
const BOTRUN_PREV = join(DATA, 'botrun-10b1.json');
const OUT = join(ROOT, 'docs', 'BALANCING_REPORT.md');

const readJson = <T>(file: string): T | null => (existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as T) : null);

const TABLES = join(ROOT, 'packages', 'shared', 'src', 'config', 'productionTables.ts');
const baselineArg = process.argv.indexOf('--write-baseline');
if (process.argv.includes('--duration-study')) {
  // Phase 11B-1b: what-if tables of the duration proposal (prints only; changes no game number).
  // P5 is applied to the config since 2026-11-13, so the proposals would now apply their curves twice:
  // docs/STUDI_DURASI_11B-1b.md is the historical output, generated with the 11B-1 config.
  if (!process.argv.includes('--force')) {
    console.error('[balance] the duration study is historical (P5 is in the config): see docs/STUDI_DURASI_11B-1b.md; --force runs it anyway (curves applied twice).');
    process.exit(1);
  }
  const text = durationStudy();
  const outArg = process.argv.indexOf('--out');
  if (outArg >= 0) writeFileSync(resolve(process.env.INIT_CWD ?? process.cwd(), process.argv[outArg + 1] ?? 'duration-study.md'), text);
  else console.log(text);
} else if (process.argv.includes('--production-tables')) {
  const tables = solveProductionTables();
  const errors = checkProductionTables(tables);
  if (errors.length > 0) {
    console.error('[balance] tables break the 11A-1 conditions:', errors);
    process.exitCode = 1;
  } else {
    writeFileSync(TABLES, productionTablesSource(tables));
    console.log(`[balance] production tables → ${TABLES}`);
  }
} else if (baselineArg >= 0) {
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
