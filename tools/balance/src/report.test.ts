import { describe, expect, it } from 'vitest';
import { analyse } from './analysis';
import { proposals } from './proposals';
import { buildReport } from './report';

describe('balancing report', () => {
  const analysis = analyse(null);
  const report = buildReport(analysis, new Date('2026-11-10T00:00:00Z'));

  it('has the summary, sections a–h and the proposals', () => {
    for (const heading of [
      '## Ringkasan temuan',
      '## a. Progres ekonomi',
      '## b. Pasukan',
      '## c. Pertempuran',
      '## d. Kamp Ash Walker',
      '## e. Pengumpulan',
      '## f. Benteng',
      '## g. Material Letusan',
      '## h. Uji bot tanpa --boost-refill',
      '## Usulan',
    ]) {
      expect(report, heading).toContain(heading);
    }
  });

  it('states HQ 5 and HQ 6 for both variants in the summary, in hours and minutes', () => {
    const summary = report.slice(report.indexOf('## Ringkasan temuan'), report.indexOf('## a.'));
    expect(summary).toMatch(/lv5 dicapai dalam \*\*(\d+ j )?\d+ m\*\*/);
    expect(summary).toMatch(/lv6 dalam \*\*(\d+ j )?\d+ m\*\*/);
    expect(summary).toContain('kota + satu march kumpul');
  });

  it('uses the faction names of the GDD', () => {
    expect(report).toContain('Orde Obsidian');
    expect(report).not.toMatch(/Ordo Obsidian/);
  });

  it('every proposal names its config, the current and proposed value, a reason and the impact', () => {
    const list = proposals(analysis);
    expect(list.length).toBeGreaterThanOrEqual(5);
    for (const p of list) {
      expect(p.where).toMatch(/^config\//);
      for (const field of [p.current, p.proposed, p.reason, p.impact]) expect(field.length).toBeGreaterThan(3);
      expect(p.current).not.toBe(p.proposed);
    }
  });

  it('section h explains how to run the bot test when there is no data', () => {
    expect(report).toContain('npm run balance:botrun');
  });
});
