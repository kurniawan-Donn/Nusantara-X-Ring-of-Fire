import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { cityAssets, hudAssets, itemAssets } from '../../../apps/client/src/assets/manifest';
import { blender, BUILD, fail, loadEnv, ROOT, TOOL } from './blender';
import { addOutline, artHalfSide, artRadius, resizeArea, stackLayers } from './icon';
import { iconSheet, type Rgb } from './iconContact';
import { resolveIcon, type IconRecipe, type ResolvedIcon, type SharedLayer } from './iconRecipe';
import { buildIconSpec, ICON, iconGroup, type IconGroup } from './iconSpec';
import type { Rgba } from './image';
import { decodePng, encodePng } from './png';
import { BLENDER_VERSION } from './spec';
import { rasterizeSvg } from './svgIcon';

/**
 * npm run render:icons -- [names…] [--tag name] [--install | --install-only | --contact-only] [--preview]
 *
 * Renders the icon sources, Blender recipes (tools/render/recipes/icons/*.json) and flat SVG files
 * (tools/render/icons/*.svg), to build/render/out/<tag>/icons/<name>.png (64×64), and writes a
 * contact sheet at the real display sizes to build/render/contact/icons-<tag>.png.
 *
 * A source is named after its manifest key (`stamina`, `locked`). A name with a suffix
 * (`locked_blender`) is a variant for the contact sheet and is never installed. `--install` copies
 * the icons into the client and records their source in city-art.meta.json (`icons`).
 * `--preview` renders at 256 px with few samples (seconds instead of a minute), to look at only.
 */
const RECIPES = join(TOOL, 'recipes', 'icons');
const SVGS = join(TOOL, 'icons');
const PUBLIC = join(ROOT, 'apps', 'client', 'public');
const META_FILE = join(ROOT, 'apps', 'client', 'src', 'assets', 'city-art.meta.json');

const readJson = <T>(file: string): T => JSON.parse(readFileSync(file, 'utf8')) as T;
const hexRgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as unknown as Rgb;

const ASSETS = [...Object.values(itemAssets.icons), ...Object.values(hudAssets.icons), ...Object.values(cityAssets.icons)];
const shortName = (key: string) => key.split('.').at(-1) as string;
/** Longest manifest name that the source name starts with (`chest_ash` before `chest`). */
const assetFor = (name: string) => ASSETS.filter((a) => name === shortName(a.key) || name.startsWith(`${shortName(a.key)}_`)).sort((a, b) => b.key.length - a.key.length)[0];

function sources(): string[] {
  const files = (dir: string, ext: string) => readdirSync(dir).filter((f) => f.endsWith(ext) && !f.startsWith('_')).map((f) => basename(f, ext));
  const names = [...files(RECIPES, '.json'), ...files(SVGS, '.svg')];
  // Manifest order; variants right after their icon.
  const order = (n: string) => ASSETS.findIndex((a) => a === assetFor(n));
  return names.sort((a, b) => order(a) - order(b) || a.localeCompare(b));
}

function main(): void {
  loadEnv();
  const argv = process.argv.slice(2);
  const t = argv.indexOf('--tag');
  const tag = t >= 0 ? (argv.splice(t, 2)[1] as string) : 'icons';
  const has = (f: string) => argv.includes(f);
  const names = argv.filter((a) => !a.startsWith('--'));
  const all = sources();
  for (const n of names) if (!all.includes(n)) fail(`no icon source ${n}`);
  const todo = names.length ? names : all;
  const preview = has('--preview');
  if (preview && (has('--install') || has('--install-only'))) fail('a preview can not be installed');
  const spec = buildIconSpec(preview);
  const outDir = join(BUILD, 'out', tag, 'icons');
  mkdirSync(outDir, { recursive: true });
  const specFile = join(BUILD, `icon-spec.${tag}.json`);
  writeFileSync(specFile, JSON.stringify(spec));
  const shared = (name: string) => (existsSync(join(RECIPES, `${name}.json`)) ? readJson<SharedLayer>(join(RECIPES, `${name}.json`)) : null);

  const finish = (name: string, group: IconGroup, layers: Rgba[], raw: string) => {
    const style = ICON.groups[group];
    const big = stackLayers(layers.map((l) => addOutline(l, style.outline * (layers[0] as Rgba).width, ICON.outlineColor)));
    writeFileSync(join(raw, 'stacked.png'), encodePng(big));
    const fill = ((group === 'item' ? artRadius(big) : artHalfSide(big)) * 2) / big.width;
    console.log(`[icons] ${name}: ${group === 'item' ? 'circle' : 'square'} ${(fill * 100).toFixed(1)}% of the canvas (limit ${style.fill * 100}%)`);
    if (fill > style.fill) console.warn(`[icons] WARNING ${name}: too large, widen its frame`);
    writeFileSync(join(outDir, `${name}.png`), encodePng(resizeArea(big, ICON.fileSize, ICON.fileSize)));
  };

  if (!has('--contact-only') && !has('--install-only'))
    for (const name of todo) {
      const raw = join(BUILD, 'raw', tag, `icon-${name}`);
      const asset = assetFor(name);
      if (!asset) fail(`${name}: no icon of that name in the manifest`);
      const svg = join(SVGS, `${name}.svg`);
      let source: string;
      if (existsSync(svg)) {
        mkdirSync(raw, { recursive: true });
        finish(name, iconGroup(asset.key) as IconGroup, rasterizeSvg(readFileSync(svg, 'utf8'), spec.camera.icon.size), raw);
        source = `tools/render/icons/${name}.svg`;
      } else {
        const src = process.env.NX_ASSETS_SRC;
        if (!src || !existsSync(src)) fail('NX_ASSETS_SRC is not set or does not exist.');
        const icon: ResolvedIcon = resolveIcon(readJson<IconRecipe>(join(RECIPES, `${name}.json`)), shared, spec.palette);
        if (icon.key !== asset.key) fail(`${name}: recipe key ${icon.key} does not match its name`);
        const resolved = join(BUILD, `icon-recipe.${tag}.${name}.json`);
        writeFileSync(resolved, JSON.stringify(icon));
        blender('icon', raw, specFile, ['--recipe', resolved, '--src', src]);
        finish(name, iconGroup(icon.key) as IconGroup, icon.layers.map((_, n) => decodePng(readFileSync(join(raw, `layer_${n}.png`)))), raw);
        const have = readJson<{ blender: string }>(join(raw, 'info.json')).blender;
        if (have !== BLENDER_VERSION) console.warn(`[icons] WARNING: Blender ${have}, expected ${BLENDER_VERSION}`);
        source = `${name} (Blender ${have}, camera ${icon.frame.elevation}°)`;
      }
      writeFileSync(join(outDir, `${name}.source.txt`), source);
    }

  if (has('--install') || has('--install-only')) {
    const meta = readJson<{ icons?: Record<string, { source: string }> }>(META_FILE);
    const icons = { ...meta.icons };
    for (const name of todo) {
      const asset = ASSETS.find((a) => shortName(a.key) === name);
      if (!asset) continue; // a variant
      copyFileSync(join(outDir, `${name}.png`), join(PUBLIC, asset.url));
      icons[asset.key] = { source: readFileSync(join(outDir, `${name}.source.txt`), 'utf8') };
      console.log(`[icons] installed ${asset.url}`);
    }
    meta.icons = Object.fromEntries(Object.entries(icons).sort(([a], [b]) => a.localeCompare(b)));
    writeFileSync(META_FILE, `${JSON.stringify(meta, null, 2)}\n`);
  }

  if (names.length && !has('--contact-only')) return;
  const shown = todo.filter((n) => existsSync(join(outDir, `${n}.png`)));
  const p = spec.palette;
  const grounds = [p.ground_center, p.ground_north, p.ground_east, p.ground_south, p.ground_west, p.ijuk].map(hexRgb);
  const sheet = iconSheet(
    shown.map((n) => ({ group: iconGroup((assetFor(n) as { key: string }).key) as IconGroup, icon: decodePng(readFileSync(join(outDir, `${n}.png`))) })),
    { border: hexRgb(itemAssets.rarity.common), grounds },
  );
  const contact = join(BUILD, 'contact', `icons-${tag}.png`);
  mkdirSync(join(BUILD, 'contact'), { recursive: true });
  writeFileSync(contact, encodePng(sheet));
  writeFileSync(contact.replace(/\.png$/, '.txt'), `${shown.map((n, i) => `${i + 1}. ${n}`).join('\n')}\n`);
  console.log(`[icons] contact sheet: ${contact} (${shown.length} icons)`);
}

main();
