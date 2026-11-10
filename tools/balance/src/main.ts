/**
 * npm run balance — runs every simulation over the shared formulas and config (no server) and
 * writes docs/BALANCING_REPORT.md. Section h reads tools/balance/data/botrun.json when present
 * (made by npm run balance:botrun). Changes no game number.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { analyse } from './analysis';
import type { BotRunData } from './botrunData';
import { buildReport } from './report';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const BOTRUN = join(ROOT, 'tools', 'balance', 'data', 'botrun.json');
const OUT = join(ROOT, 'docs', 'BALANCING_REPORT.md');

const botrun = existsSync(BOTRUN) ? (JSON.parse(readFileSync(BOTRUN, 'utf8')) as BotRunData) : null;
const started = performance.now();
const report = buildReport(analyse(botrun), new Date());
writeFileSync(OUT, report);
console.log(`[balance] ${OUT} (${Math.round(performance.now() - started)} ms${botrun ? '' : ', without bot run data'})`);
