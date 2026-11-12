/**
 * Release notes for the GitHub release workflow:
 *
 *   npm run release:notes -- v1.2.3 --out notes.md
 *
 * Fails when the tag does not match the version in the root package.json or when CHANGELOG.md has
 * no (or an empty) section for that version. On GitHub Actions it also appends
 * `prerelease=true|false` to $GITHUB_OUTPUT (tags such as v1.2.0-beta.1 are pre-releases).
 */
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { isPrerelease, tagFor, versionNotes } from './changelog';
import { ROOT } from './paths';

const argv = process.argv.slice(2);
const tag = argv.find((a) => !a.startsWith('--'));
const outIndex = argv.indexOf('--out');
const out = outIndex >= 0 ? argv[outIndex + 1] : undefined;

try {
  if (!tag) throw new Error('usage: npm run release:notes -- <tag> [--out FILE]');
  const version = (JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as { version: string }).version;
  if (tag !== tagFor(version)) throw new Error(`tag ${tag} does not match package.json version ${version} (expected ${tagFor(version)})`);
  const notes = versionNotes(readFileSync(join(ROOT, 'CHANGELOG.md'), 'utf8'), version);
  if (out) writeFileSync(resolve(process.env.INIT_CWD ?? process.cwd(), out), `${notes}\n`);
  else console.log(notes);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `prerelease=${isPrerelease(tag)}
`);
  console.error(`[release:notes] ${tag}: ${isPrerelease(tag) ? 'pre-release' : 'release'}${out ? ` → ${out}` : ''}`);
} catch (error) {
  console.error(`[release:notes] ${(error as Error).message}`);
  process.exit(1);
}
