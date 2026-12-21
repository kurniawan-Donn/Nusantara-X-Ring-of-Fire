/**
 * npm run render:contact -- [--out file.png] [entries…]
 *
 * Contact sheet of city sprites (docs/ART_GUIDE.md §8). An entry is a PNG path, or a sprite key /
 * file name fragment of an installed sprite (e.g. `hq`, `ash_farm_lv1-3`). Without entries: every
 * building sprite in the manifest. Writes the sheet and a .txt with the column order (the image has
 * no text).
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { citySprites } from '../../../apps/client/src/assets/manifest';
import { contactSheet } from './contact';
import { decodePng, encodePng } from './png';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
// npm runs workspace scripts inside tools/render; relative paths are meant from where npm was started.
const BASE = process.env.INIT_CWD ?? process.cwd();
const PUBLIC = join(ROOT, 'apps', 'client', 'public');

function main(): void {
  const argv = process.argv.slice(2);
  const outIdx = argv.indexOf('--out');
  const out = resolve(BASE, outIdx >= 0 ? (argv[outIdx + 1] as string) : join(ROOT, 'build', 'render', 'contact', 'contact.png'));
  const entries = argv.filter((a, i) => !a.startsWith('--') && (outIdx < 0 || i !== outIdx + 1));
  const sprites = citySprites();
  const files: string[] = [];
  const wanted = entries.length ? entries : sprites.filter((s) => s.key.startsWith('cityart.b.')).map((s) => s.url);
  for (const e of wanted) {
    const asPath = resolve(BASE, e);
    if (e.endsWith('.png') && existsSync(asPath)) {
      files.push(asPath);
      continue;
    }
    const hits = sprites.filter((s) => s.key === e || s.url.includes(e));
    if (!hits.length) throw new Error(`no sprite or file matches ${e}`);
    for (const s of hits) files.push(join(PUBLIC, s.url));
  }
  const unique = [...new Set(files)];
  const sheet = contactSheet(unique.map((f) => decodePng(readFileSync(f))));
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, encodePng(sheet));
  writeFileSync(out.replace(/\.png$/, '.txt'), unique.map((f, i) => `${i + 1}. ${f}`).join('\n') + '\n');
  console.log(`[contact] ${unique.length} sprites → ${out}`);
}

main();
