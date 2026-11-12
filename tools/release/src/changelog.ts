/**
 * Pure helpers for versions and CHANGELOG.md ("Keep a Changelog" layout: `## [Unreleased]`, then
 * `## [x.y.z] - YYYY-MM-DD` sections, newest first). Used by the release script and by the GitHub
 * release workflow (notes.ts), and unit tested.
 */

export type BumpKind = 'patch' | 'minor' | 'major';

const SEMVER = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/;

export function parseVersion(version: string): { major: number; minor: number; patch: number; pre: string | null } {
  const m = SEMVER.exec(version);
  if (!m) throw new Error(`not a semantic version: "${version}"`);
  return { major: Number(m[1]), minor: Number(m[2]), patch: Number(m[3]), pre: m[4] ?? null };
}

export function bumpVersion(version: string, kind: BumpKind): string {
  const v = parseVersion(version);
  if (kind === 'major') return `${v.major + 1}.0.0`;
  if (kind === 'minor') return `${v.major}.${v.minor + 1}.0`;
  // A pre-release (1.1.0-beta.1) is completed by a patch release of the same number.
  return v.pre ? `${v.major}.${v.minor}.${v.patch}` : `${v.major}.${v.minor}.${v.patch + 1}`;
}

export function isBumpKind(value: string | undefined): value is BumpKind {
  return value === 'patch' || value === 'minor' || value === 'major';
}

/** `v1.2.3-beta.1` → true: anything after the version number marks a pre-release. */
export function isPrerelease(tagOrVersion: string): boolean {
  return parseVersion(tagOrVersion.replace(/^v/, '')).pre !== null;
}

/** The tag for a version: `1.2.3` → `v1.2.3`. */
export const tagFor = (version: string): string => `v${version}`;

interface Section {
  /** "Unreleased" or a version. */
  name: string;
  /** Index of the `## [` heading line. */
  start: number;
  /** Index after the section (next `## [` heading or end of text). */
  end: number;
  /** Text after the heading line. */
  body: string;
}

const HEADING = /^## \[([^\]]+)\][^\n]*$/gm;

function sections(text: string): Section[] {
  const heads = [...text.matchAll(HEADING)];
  return heads.map((h, i) => {
    const start = h.index;
    const end = heads[i + 1]?.index ?? text.length;
    const bodyStart = start + h[0].length;
    return { name: h[1] as string, start, end, body: text.slice(bodyStart, end) };
  });
}

/** Drops leading blank lines and trailing whitespace. */
const tidy = (body: string): string => body.replace(/^\s*\n/, '').replace(/\s+$/, '');

/** The entries under `## [Unreleased]` ('' when empty). Throws when the section is missing. */
export function unreleasedNotes(text: string): string {
  const s = sections(text).find((x) => x.name.toLowerCase() === 'unreleased');
  if (!s) throw new Error('CHANGELOG.md has no "## [Unreleased]" section');
  return tidy(s.body);
}

/** The entries of one released version, for the GitHub release body. Throws when missing or empty. */
export function versionNotes(text: string, version: string): string {
  const s = sections(text).find((x) => x.name === version);
  if (!s) throw new Error(`CHANGELOG.md has no "## [${version}]" section`);
  const notes = tidy(s.body);
  if (!notes) throw new Error(`CHANGELOG.md section [${version}] is empty`);
  return notes;
}

/**
 * Moves everything under `## [Unreleased]` into a new `## [version] - date` section right below it,
 * leaving `## [Unreleased]` empty. Throws when [Unreleased] is empty or the version already exists.
 */
export function releaseChangelog(text: string, version: string, date: string): string {
  const all = sections(text);
  const unreleased = all.find((x) => x.name.toLowerCase() === 'unreleased');
  if (!unreleased) throw new Error('CHANGELOG.md has no "## [Unreleased]" section');
  if (all.some((x) => x.name === version)) throw new Error(`CHANGELOG.md already has a [${version}] section`);
  const notes = tidy(unreleased.body);
  if (!notes) throw new Error('the [Unreleased] section of CHANGELOG.md is empty: add the changes of this release first');
  const replacement = `## [Unreleased]\n\n## [${version}] - ${date}\n\n${notes}\n\n`;
  return text.slice(0, unreleased.start) + replacement + text.slice(unreleased.end);
}

/** Local calendar date as YYYY-MM-DD. */
export function isoDate(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
