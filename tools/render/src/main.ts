import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cityAssets, citySprites } from '../../../apps/client/src/assets/manifest';
import { backgroundPlotBox, boxError, calibrationColors, colorBox, spriteBox, spriteDiamondBox } from './calibrate';
import { diffImages } from './compare';
import { applyEdgeFog, seamStep } from './fog';
import { crop, cutAlpha } from './image';
import { decodePng, encodePng } from './png';
import { measureSprite } from './measure';
import { validateRecipe } from './recipe';
import { BLENDER_VERSION, buildRenderSpec, layoutHash } from './spec';

/**
 * npm run render:assets -- [jobs…] [--sun-elevation 45] [--install] [--tag name]
 *
 * jobs: `calibrate`, `inspect:<recipe>`, or recipe names from tools/render/recipes (default: all
 * recipes). Raw Blender output goes to build/render/raw/<tag>/<job>, normalized files to
 * build/render/out/<tag>/; `--install` also copies sprites into apps/client/public/assets/city and
 * writes their metadata to apps/client/src/assets/city-art.meta.json.
 *
 * Env (process or tools/render/.env.local): BLENDER_PATH (blender.exe), NX_ASSETS_SRC (models).
 */

const HERE = dirname(fileURLToPath(import.meta.url));
const TOOL = resolve(HERE, '..');
const ROOT = resolve(TOOL, '..', '..');
const BUILD = join(ROOT, 'build', 'render');
const PUBLIC = join(ROOT, 'apps', 'client', 'public');
const META_FILE = join(ROOT, 'apps', 'client', 'src', 'assets', 'city-art.meta.json');
const RECIPES = join(TOOL, 'recipes');
/** Alpha at or below which a rendered sprite pixel is catcher noise. */
const SHADOW_NOISE_ALPHA = 8;

function loadEnv(): void {
  const file = join(TOOL, '.env.local');
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = /^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/.exec(line);
    if (m && process.env[m[1] as string] === undefined) process.env[m[1] as string] = (m[2] as string).replace(/^"(.*)"$/, '$1');
  }
}

function fail(message: string): never {
  console.error(`[render] ${message}`);
  process.exit(1);
}

interface Recipe {
  name: string;
  /** Sprite key in the manifest (cityart.…). */
  key: string;
  /** Other sprite keys that get the same file (same canvas and anchor). */
  also?: string[];
  items: unknown[];
}

function recipeNames(): string[] {
  return readdirSync(RECIPES)
    .filter((f) => f.endsWith('.json'))
    .map((f) => f.replace(/\.json$/, ''))
    .sort();
}

function blender(job: string, out: string, specFile: string, extra: string[] = []): void {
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

function calibrate(rawDir: string, specFile: string): boolean {
  blender('calibrate-sprite', join(rawDir, 'calibrate'), specFile);
  let ok = true;
  for (const n of [2, 3]) {
    const img = decodePng(readFileSync(join(rawDir, 'calibrate', `diamond_${n}.png`)));
    const err = boxError(spriteBox(img), spriteDiamondBox(n));
    console.log(`[calibrate] sprite ${n}×${n} diamond: corner error ${err} px`);
    if (err > 1) ok = false;
  }
  blender('calibrate-background', join(rawDir, 'calibrate-bg'), specFile);
  const bg = decodePng(readFileSync(join(rawDir, 'calibrate-bg', 'background.png')));
  const spec = buildRenderSpec();
  const colors = calibrationColors(spec.layout.plots.length);
  let worst = 0;
  spec.layout.plots.forEach((p, i) => {
    const err = boxError(colorBox(bg, colors[i] as number[]), backgroundPlotBox(p, cityAssets.background.origin));
    worst = Math.max(worst, err);
    if (err > 1) console.log(`[calibrate] plot ${p.id}: corner error ${err} px`);
  });
  console.log(`[calibrate] background: ${spec.layout.plots.length} plots, worst corner error ${worst} px`);
  return ok && worst <= 1;
}

function readMeta(): { sprites: Record<string, unknown>; background?: unknown } & Record<string, unknown> {
  return JSON.parse(readFileSync(META_FILE, 'utf8'));
}

function checkRecipe(name: string, recipe: Recipe): void {
  const errors = validateRecipe(recipe, buildRenderSpec().palette);
  if (errors.length) fail(`${name}: invalid recipe\n  ${errors.join('\n  ')}`);
}

function renderRecipe(name: string, rawRoot: string, outRoot: string, specFile: string, install: boolean): void {
  const recipeFile = join(RECIPES, `${name}.json`);
  if (!existsSync(recipeFile)) fail(`no recipe ${name}`);
  const recipe = JSON.parse(readFileSync(recipeFile, 'utf8')) as Recipe;
  checkRecipe(name, recipe);
  const asset = citySprites().find((s) => s.key === recipe.key);
  if (!asset) fail(`${name}: no sprite ${recipe.key} in the manifest`);
  const src = process.env.NX_ASSETS_SRC;
  if (!src || !existsSync(src)) fail('NX_ASSETS_SRC is not set or does not exist.');
  const raw = join(rawRoot, name);
  blender('sprite', raw, specFile, ['--recipe', recipeFile, '--src', src]);
  const color = decodePng(readFileSync(join(raw, 'color.png')));
  const shadow = decodePng(readFileSync(join(raw, 'shadow.png')));
  // Shadow catcher noise floor (ASSET_SPEC.md §5): alpha ≤ 8 (3%) becomes transparent.
  cutAlpha(color, SHADOW_NOISE_ALPHA);
  cutAlpha(shadow, SHADOW_NOISE_ALPHA);
  const info = JSON.parse(readFileSync(join(raw, 'info.json'), 'utf8')) as { blender: string; sunElevation: number };
  const meta = { ...measureSprite(color, asset.anchor, shadow), source: `${name} (Blender ${info.blender}, sun ${info.sunElevation}°)` };
  const png = encodePng(color);
  const rel = asset.url.replace(/^\/assets\/city\//, '');
  const out = join(outRoot, rel);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, png);
  writeFileSync(join(outRoot, `${rel}.meta.json`), `${JSON.stringify(meta, null, 2)}\n`);
  console.log(
    `[render] ${name}: ${(png.length / 1024).toFixed(0)} KB, height ${meta.height}, border alpha ${meta.borderAlpha}, halo ${meta.halo}` +
      (meta.shadow ? `, shadow centroid (${meta.shadow.dx}, ${meta.shadow.dy}) box ${JSON.stringify(meta.shadow.box)}` : ''),
  );
  if (meta.borderAlpha > 0) console.warn(`[render] WARNING ${name}: art or shadow touches the canvas edge (clipped).`);
  if (install) installRecipe(name, outRoot);
}

/** Copies a normalized render from build/render/out/<tag> into the client and records its metadata. */
function installRecipe(name: string, outRoot: string): void {
  const recipe = JSON.parse(readFileSync(join(RECIPES, `${name}.json`), 'utf8')) as Recipe;
  const asset = citySprites().find((s) => s.key === recipe.key);
  if (!asset) fail(`${name}: no sprite ${recipe.key} in the manifest`);
  const out = join(outRoot, asset.url.replace(/^\/assets\/city\//, ''));
  if (!existsSync(out)) fail(`${name}: nothing rendered in ${outRoot}`);
  const meta = JSON.parse(readFileSync(`${out}.meta.json`, 'utf8'));
  const all = readMeta();
  // The same art may serve several sprites (`also`: e.g. one ruin for every future building).
  for (const key of [recipe.key, ...(recipe.also ?? [])]) {
    const target = citySprites().find((s) => s.key === key);
    if (!target) fail(`${name}: no sprite ${key} in the manifest`);
    copyFileSync(out, join(PUBLIC, target.url));
    all.sprites[key] = meta;
    console.log(`[render] installed ${target.url} from ${outRoot}`);
  }
  all.sprites = Object.fromEntries(Object.entries(all.sprites).sort(([a], [b]) => a.localeCompare(b)));
  writeFileSync(META_FILE, `${JSON.stringify(all, null, 2)}\n`);
}

/** WebP quality of the background pieces (Blender encoder; 100 would be lossless). */
const BACKGROUND_WEBP_QUALITY = 90;

function writeMeta(update: (meta: ReturnType<typeof readMeta>) => void): void {
  const all = readMeta();
  update(all);
  all.sprites = Object.fromEntries(Object.entries(all.sprites).sort(([a], [b]) => a.localeCompare(b)));
  writeFileSync(META_FILE, `${JSON.stringify(all, null, 2)}\n`);
}

/** Ground pad sprites (ground/<district>_<n>x<n>): the background's pads alone. */
function renderPads(rawRoot: string, outRoot: string, specFile: string, install: boolean): void {
  const raw = join(rawRoot, 'pads');
  blender('pads', raw, specFile);
  const info = JSON.parse(readFileSync(join(raw, 'info.json'), 'utf8')) as { blender: string };
  for (const asset of citySprites().filter((s) => s.key.startsWith('cityart.ground.'))) {
    const [, , district, n] = asset.key.split('.');
    const img = decodePng(readFileSync(join(raw, `${district}_${n}x${n}.png`)));
    cutAlpha(img, SHADOW_NOISE_ALPHA);
    const meta = { ...measureSprite(img, asset.anchor), source: `pads (Blender ${info.blender})` };
    const rel = asset.url.replace(/^\/assets\/city\//, '');
    const out = join(outRoot, rel);
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, encodePng(img));
    writeFileSync(`${out}.meta.json`, `${JSON.stringify(meta, null, 2)}\n`);
    if (install) {
      copyFileSync(out, join(PUBLIC, asset.url));
      writeMeta((all) => (all.sprites[asset.key] = meta));
    }
  }
  console.log(`[render] pads: ${citySprites().filter((s) => s.key.startsWith('cityart.ground.')).length} ground sprites${install ? ' installed' : ''}`);
}

/**
 * Background: one render of the whole 4096×2048, edge fog, cut into the manifest's pieces (PNG,
 * normalized), then WebP pieces made from those PNGs. Reports sizes of PNG / WebP lossy / WebP
 * lossless and the seam steps before and after the lossy encoding.
 */
function renderBackground(rawRoot: string, outRoot: string, specFile: string, install: boolean): void {
  const src = process.env.NX_ASSETS_SRC;
  if (!src || !existsSync(src)) fail('NX_ASSETS_SRC is not set or does not exist.');
  const raw = join(rawRoot, 'background');
  blender('background', raw, specFile, ['--src', src]);
  const info = JSON.parse(readFileSync(join(raw, 'info.json'), 'utf8')) as { blender: string };
  const whole = decodePng(readFileSync(join(raw, 'background.png')));
  const { size } = cityAssets.background;
  if (whole.width !== size.w || whole.height !== size.h) fail(`background render is ${whole.width}×${whole.height}, expected ${size.w}×${size.h}`);
  applyEdgeFog(whole);
  const dir = join(outRoot, 'background');
  mkdirSync(join(dir, 'png'), { recursive: true });
  writeFileSync(join(dir, 'whole@2x.png'), encodePng(whole));
  const pngs: string[] = [];
  const pieces = cityAssets.background.pieces.map((p) => {
    const img = crop(whole, p.x, p.y, p.w, p.h);
    const name = basename(p.url).replace(/\.(png|webp)$/, '');
    const file = join(dir, 'png', `${name}.png`);
    writeFileSync(file, encodePng(img));
    pngs.push(file);
    return { piece: p, name, img };
  });
  blender('webp', join(dir, 'webp'), specFile, ['--inputs', pngs.join(';'), '--quality', String(BACKGROUND_WEBP_QUALITY)]);
  blender('webp', join(dir, 'webp-lossless'), specFile, ['--inputs', pngs.join(';'), '--quality', '100']);
  const webps = pieces.map((p) => join(dir, 'webp', `${p.name}.webp`));
  blender('decode', join(dir, 'decoded'), specFile, ['--inputs', webps.join(';')]);
  const bytes = (f: string) => readFileSync(f).length;
  const kb = (n: number) => `${(n / 1024).toFixed(0)} KB`;
  const total = (files: string[]) => files.reduce((s, f) => s + bytes(f), 0);
  const report = {
    png: total(pngs),
    webp: total(webps),
    webpLossless: total(pieces.map((p) => join(dir, 'webp-lossless', `${p.name}.webp`))),
    quality: BACKGROUND_WEBP_QUALITY,
    pieces: {} as Record<string, { png: number; webp: number; meanError: number; maxError: number }>,
    seams: {} as Record<string, { png: number; webp: number; around: number }>,
  };
  const decoded = new Map<string, ReturnType<typeof decodePng>>();
  for (const p of pieces) {
    const d = decodePng(readFileSync(join(dir, 'decoded', `${p.name}.webp.png`)));
    decoded.set(p.name, d);
    const diff = diffImages(p.img, d);
    report.pieces[p.name] = { png: bytes(join(dir, 'png', `${p.name}.png`)), webp: bytes(join(dir, 'webp', `${p.name}.webp`)), meanError: round2(diff.mean), maxError: diff.max };
  }
  const at = (c: number, r: number) => pieces.find((p) => p.piece.x === c * p.piece.w && p.piece.y === r * p.piece.h) as (typeof pieces)[number];
  for (const [label, a, b, axis] of [
    ['top vertical', at(0, 0), at(1, 0), 'x'],
    ['bottom vertical', at(0, 1), at(1, 1), 'x'],
    ['left horizontal', at(0, 0), at(0, 1), 'y'],
    ['right horizontal', at(1, 0), at(1, 1), 'y'],
  ] as const) {
    const before = seamStep(a.img, b.img, axis);
    const after = seamStep(decoded.get(a.name) as ReturnType<typeof decodePng>, decoded.get(b.name) as ReturnType<typeof decodePng>, axis);
    report.seams[label] = { png: round2(before.seam), webp: round2(after.seam), around: round2(after.around) };
  }
  writeFileSync(join(dir, 'report.json'), `${JSON.stringify(report, null, 2)}\n`);
  console.log(`[render] background: PNG ${kb(report.png)}, WebP q${report.quality} ${kb(report.webp)}, WebP lossless ${kb(report.webpLossless)}`);
  for (const [k, v] of Object.entries(report.pieces)) console.log(`  ${k}: PNG ${kb(v.png)}, WebP ${kb(v.webp)}, error mean ${v.meanError} max ${v.maxError}`);
  for (const [k, v] of Object.entries(report.seams)) console.log(`  seam ${k}: step PNG ${v.png}, WebP ${v.webp} (next to it ${v.around})`);
  if (install) {
    for (const p of pieces) {
      const target = join(PUBLIC, cityAssets.background.pieces.find((q) => q === p.piece)!.url.replace(/\.(png|webp)$/, '.webp'));
      copyFileSync(join(dir, 'webp', `${p.name}.webp`), target);
      const oldPng = target.replace(/\.webp$/, '.png');
      if (existsSync(oldPng)) rmSync(oldPng);
    }
    writeMeta((all) => {
      all.background = { format: 'webp', quality: BACKGROUND_WEBP_QUALITY, layoutHash: layoutHash(), source: `background (Blender ${info.blender})`, bytes: report.webp };
    });
    console.log('[render] background installed (WebP)');
  }
}

const round2 = (n: number) => Math.round(n * 100) / 100;

function main(): void {
  loadEnv();
  const argv = process.argv.slice(2);
  const flag = (name: string) => {
    const i = argv.indexOf(name);
    if (i < 0) return undefined;
    const v = argv[i + 1];
    argv.splice(i, 2);
    return v;
  };
  const sun = flag('--sun-elevation');
  const tag = flag('--tag') ?? (sun ? `sun${sun}` : 'default');
  const install = argv.includes('--install');
  const installOnly = argv.includes('--install-only');
  const jobs = argv.filter((a) => !a.startsWith('--'));
  const spec = buildRenderSpec({ sunElevation: sun ? Number(sun) : undefined });
  console.log(`[render] Blender pipeline version ${BLENDER_VERSION}, sun elevation ${spec.sun.elevation}°, tag ${tag}`);
  mkdirSync(BUILD, { recursive: true });
  const specFile = join(BUILD, `render-spec.${tag}.json`);
  writeFileSync(specFile, JSON.stringify(spec));
  const rawRoot = join(BUILD, 'raw', tag);
  const outRoot = join(BUILD, 'out', tag);
  const todo = jobs.length ? jobs : [...recipeNames(), 'pads', 'background'];
  let ok = true;
  for (const job of todo) {
    if (job === 'calibrate') ok = calibrate(rawRoot, specFile) && ok;
    else if (job === 'background') renderBackground(rawRoot, outRoot, specFile, install);
    else if (job === 'pads') renderPads(rawRoot, outRoot, specFile, install);
    else if (job.startsWith('inspect:')) {
      const name = job.slice('inspect:'.length);
      checkRecipe(name, JSON.parse(readFileSync(join(RECIPES, `${name}.json`), 'utf8')) as Recipe);
      blender('inspect', join(rawRoot, `inspect-${name}`), specFile, ['--recipe', join(RECIPES, `${name}.json`), '--src', process.env.NX_ASSETS_SRC ?? '']);
    } else if (installOnly) installRecipe(job, outRoot);
    else renderRecipe(job, rawRoot, outRoot, specFile, install);
  }
  if (!ok) fail('calibration failed');
}

main();
