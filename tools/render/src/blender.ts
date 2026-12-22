import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Running Blender for the city art (main.ts) and the icons (iconsMain.ts): paths, env, one job per call. */

export const TOOL = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const ROOT = resolve(TOOL, '..', '..');
export const BUILD = join(ROOT, 'build', 'render');

/** Env from tools/render/.env.local (BLENDER_PATH, NX_ASSETS_SRC); the process env wins. */
export function loadEnv(): void {
  const file = join(TOOL, '.env.local');
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = /^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/.exec(line);
    if (m && process.env[m[1] as string] === undefined) process.env[m[1] as string] = (m[2] as string).replace(/^"(.*)"$/, '$1');
  }
}

export function fail(message: string): never {
  console.error(`[render] ${message}`);
  process.exit(1);
}

export function blender(job: string, out: string, specFile: string, extra: string[] = []): void {
  const exe = process.env.BLENDER_PATH;
  if (!exe || !existsSync(exe)) fail('BLENDER_PATH is not set or does not exist (docs/ASSET_PIPELINE.md).');
  rmSync(out, { recursive: true, force: true });
  const args = ['-b', '--factory-startup', '-noaudio', '-P', join(TOOL, 'blender', 'render.py'), '--', '--spec', specFile, '--job', job, '--out', out, ...extra];
  console.log(`[render] blender ${job} → ${out}`);
  const started = Date.now();
  const r = spawnSync(exe, args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const log = `${r.stdout ?? ''}\n${r.stderr ?? ''}`;
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, 'blender.log'), log);
  for (const line of log.split(/\r?\n/)) if (line.startsWith('[nx]') && !line.includes('wrote')) console.log(`  ${line}`);
  if (r.status !== 0 || /Traceback|Error:/.test(log.replace(/^.*\[nx\].*$/gm, ''))) {
    console.error(log.split(/\r?\n/).slice(-40).join('\n'));
    fail(`blender ${job} failed (log: ${join(out, 'blender.log')})`);
  }
  console.log(`[render] ${job} done in ${((Date.now() - started) / 1000).toFixed(1)} s`);
}
