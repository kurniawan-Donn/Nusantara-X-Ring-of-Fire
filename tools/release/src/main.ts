/**
 * npm run release -- <patch|minor|major>
 *
 * 1. refuses unless on the main branch with a clean working tree;
 * 2. runs typecheck, lint and test;
 * 3. raises the version of the root and every workspace together (package-lock.json too);
 * 4. moves [Unreleased] of CHANGELOG.md into the new version with today's date (refuses when empty);
 * 5. commits "chore(release): vX.Y.Z" and creates the annotated tag vX.Y.Z;
 * 6. never pushes: prints the push commands instead.
 *
 * --skip-checks skips step 2 (only for re-running after the checks just passed); --dry-run stops
 * after the checks and prints what would change.
 */
import { spawnSync, type StdioOptions } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { bumpVersion, isBumpKind, isoDate, releaseChangelog, tagFor, unreleasedNotes } from './changelog';
import { nestedNpmEnv } from './env';
import { MAIN_BRANCH, ROOT } from './paths';

const argv = process.argv.slice(2);
const kind = argv.find((a) => !a.startsWith('--'));
const dryRun = argv.includes('--dry-run');
const skipChecks = argv.includes('--skip-checks');

function fail(message: string): never {
  console.error(`[release] ${message}`);
  process.exit(1);
}

function run(command: string, args: string[], options: { capture?: boolean } = {}): string {
  // npm is npm.cmd on Windows and needs a shell there; its arguments here are fixed tokens. Everything
  // else (git, with messages containing spaces) runs without a shell so arguments stay intact.
  const shell = process.platform === 'win32' && command === 'npm';
  const stdio: StdioOptions = options.capture ? ['ignore', 'pipe', 'pipe'] : 'inherit';
  const env = command === 'npm' ? nestedNpmEnv(process.env) : process.env;
  const result = shell
    ? spawnSync([command, ...args].join(' '), { cwd: ROOT, encoding: 'utf8', shell: true, stdio, env })
    : spawnSync(command, args, { cwd: ROOT, encoding: 'utf8', stdio, env });
  if (result.status !== 0) fail(`${command} ${args.join(' ')} failed${options.capture ? `: ${result.stderr.trim()}` : ''}`);
  return options.capture ? result.stdout.trim() : '';
}

if (!isBumpKind(kind)) fail('usage: npm run release -- <patch|minor|major> [--dry-run]');

const branch = run('git', ['branch', '--show-current'], { capture: true });
if (branch !== MAIN_BRANCH) fail(`releases are made from "${MAIN_BRANCH}" (current branch: "${branch || 'detached HEAD'}")`);
const dirty = run('git', ['status', '--porcelain'], { capture: true });
if (dirty) fail(`the working tree is not clean; commit or stash first:\n${dirty}`);

const changelogFile = join(ROOT, 'CHANGELOG.md');
const changelog = readFileSync(changelogFile, 'utf8');
if (!unreleasedNotes(changelog)) fail('the [Unreleased] section of CHANGELOG.md is empty: add the changes of this release first');

const current = (JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as { version: string }).version;
const next = bumpVersion(current, kind);
const tag = tagFor(next);
if (run('git', ['tag', '--list', tag], { capture: true })) fail(`tag ${tag} already exists`);

if (!skipChecks) {
  for (const script of ['typecheck', 'lint', 'test']) {
    console.log(`[release] npm run ${script}`);
    run('npm', ['run', script]);
  }
}

const date = isoDate(new Date());
const nextChangelog = releaseChangelog(changelog, next, date);
if (dryRun) {
  console.log(`[release] dry run: ${current} → ${next} (${tag}, ${date}). Nothing changed.`);
  process.exit(0);
}

console.log(`[release] ${current} → ${next}`);
run('npm', ['version', next, '--workspaces', '--include-workspace-root', '--no-git-tag-version', '--workspaces-update=false']);
// Refresh package-lock.json for the new workspace versions without touching node_modules.
run('npm', ['install', '--package-lock-only', '--ignore-scripts', '--no-audit', '--no-fund']);
writeFileSync(changelogFile, nextChangelog);

run('git', ['add', '--update']);
run('git', ['commit', '--quiet', '-m', `chore(release): ${tag}`]);
run('git', ['tag', '--annotate', tag, '-m', `Nusantara X: Ring of Fire ${tag}`]);

console.log(`[release] committed and tagged ${tag}. Nothing was pushed. To publish:

  git push origin ${MAIN_BRANCH}
  git push origin ${tag}

Pushing the tag starts the release workflow (.github/workflows/release.yml). See docs/RELEASE.md.`);
