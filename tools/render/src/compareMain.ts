import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { diffImages, VISUAL_MATCH } from './compare';
import { decodePng } from './png';

/**
 * npm run render:compare -- <dirA> <dirB>
 *
 * Visual reproducibility check (Phase 11A-3): compares every PNG under dirA with the same path under
 * dirB, typically two raw render folders (build/render/raw/<tag>), i.e. Blender's output before
 * normalizing and before the lossy WebP step. Exit code 1 when any pair is not visually identical
 * (VISUAL_MATCH in compare.ts) or missing.
 */

function pngs(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return pngs(path);
    return name.endsWith('.png') ? [path] : [];
  });
}

function main(): void {
  // Relative paths are relative to where npm was started (npm runs workspace scripts in their own folder).
  const base = process.env.INIT_CWD ?? process.cwd();
  const [a, b] = process.argv.slice(2).map((p) => resolve(base, p));
  if (!a || !b) {
    console.error('usage: npm run render:compare -- <dirA> <dirB>');
    process.exit(2);
  }
  let ok = true;
  let count = 0;
  console.log(`[compare] ${a} ↔ ${b} (match: ≥ ${VISUAL_MATCH.minShareWithin * 100}% of values within ${VISUAL_MATCH.tolerance}/255, mean ≤ ${VISUAL_MATCH.maxMean}/255)`);
  for (const fileA of pngs(a)) {
    const rel = relative(a, fileA);
    let other: Buffer;
    try {
      other = readFileSync(join(b, rel));
    } catch {
      console.log(`  MISSING ${rel}`);
      ok = false;
      continue;
    }
    const d = diffImages(decodePng(readFileSync(fileA)), decodePng(other));
    count++;
    console.log(`  ${d.match ? 'ok  ' : 'DIFF'} ${rel}: within ${(d.shareWithin * 100).toFixed(3)}%, mean ${d.mean.toFixed(3)}, max ${d.max}`);
    if (!d.match) ok = false;
  }
  console.log(`[compare] ${count} files, ${ok ? 'visually identical' : 'DIFFERENT'}`);
  if (!ok) process.exit(1);
}

main();
