import { describe, expect, it } from 'vitest';
import { bumpVersion, isoDate, isPrerelease, releaseChangelog, tagFor, unreleasedNotes, versionNotes } from './changelog';

const CHANGELOG = `# Changelog

Semua perubahan penting dicatat di sini.

## [Unreleased]

### Ditambahkan
- Riset teknologi.

### Diperbaiki
- Banner serangan masuk.

## [1.0.0] - 2026-11-12

### Kota & ekonomi
- Lima bangunan.
`;

describe('bumpVersion', () => {
  it('raises patch, minor and major', () => {
    expect(bumpVersion('1.0.0', 'patch')).toBe('1.0.1');
    expect(bumpVersion('1.0.9', 'minor')).toBe('1.1.0');
    expect(bumpVersion('1.4.2', 'major')).toBe('2.0.0');
  });

  it('completes a pre-release with a patch release of the same number', () => {
    expect(bumpVersion('1.1.0-beta.1', 'patch')).toBe('1.1.0');
    expect(bumpVersion('1.1.0-beta.1', 'minor')).toBe('1.2.0');
  });

  it('rejects anything that is not a semantic version', () => {
    expect(() => bumpVersion('1.0', 'patch')).toThrow(/semantic version/);
  });
});

describe('tags', () => {
  it('marks tags with a suffix as pre-releases', () => {
    expect(isPrerelease('v1.0.0')).toBe(false);
    expect(isPrerelease('v1.1.0-alpha')).toBe(true);
    expect(isPrerelease('v2.0.0-beta.3')).toBe(true);
    expect(tagFor('1.2.3')).toBe('v1.2.3');
  });
});

describe('CHANGELOG', () => {
  it('reads the unreleased entries', () => {
    expect(unreleasedNotes(CHANGELOG)).toBe('### Ditambahkan\n- Riset teknologi.\n\n### Diperbaiki\n- Banner serangan masuk.');
  });

  it('moves [Unreleased] into the new version below it and leaves [Unreleased] empty', () => {
    const next = releaseChangelog(CHANGELOG, '1.1.0', '2026-12-01');
    expect(unreleasedNotes(next)).toBe('');
    expect(versionNotes(next, '1.1.0')).toBe(unreleasedNotes(CHANGELOG));
    expect(versionNotes(next, '1.0.0')).toBe('### Kota & ekonomi\n- Lima bangunan.');
    expect(next).toContain('## [Unreleased]\n\n## [1.1.0] - 2026-12-01\n\n### Ditambahkan');
    expect(next.indexOf('## [1.1.0]')).toBeLessThan(next.indexOf('## [1.0.0]'));
    expect(next.startsWith('# Changelog\n\nSemua perubahan penting dicatat di sini.\n\n## [Unreleased]')).toBe(true);
  });

  it('refuses to release an empty [Unreleased]', () => {
    const empty = releaseChangelog(CHANGELOG, '1.1.0', '2026-12-01');
    expect(() => releaseChangelog(empty, '1.2.0', '2026-12-02')).toThrow(/empty/);
  });

  it('refuses a version that is already in the changelog', () => {
    expect(() => releaseChangelog(CHANGELOG, '1.0.0', '2026-12-01')).toThrow(/already/);
  });

  it('requires an [Unreleased] section and a non-empty version section for notes', () => {
    expect(() => unreleasedNotes('# Changelog\n')).toThrow(/Unreleased/);
    expect(() => versionNotes(CHANGELOG, '0.9.0')).toThrow(/no "## \[0.9.0\]"/);
    expect(() => versionNotes('## [Unreleased]\n\n## [1.0.0] - 2026-11-12\n\n', '1.0.0')).toThrow(/empty/);
  });

  it('formats the local date as YYYY-MM-DD', () => {
    expect(isoDate(new Date(2026, 0, 5))).toBe('2026-01-05');
  });
});
