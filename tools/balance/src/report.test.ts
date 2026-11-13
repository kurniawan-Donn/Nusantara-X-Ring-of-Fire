import { describe, expect, it } from 'vitest';
import { analyse } from './analysis';
import { proposals, STATUS_10B1 } from './proposals';
import { buildReport, summaryFacts } from './report';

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

  it('summary numbers match the tables of section a (computed, not hand-written)', () => {
    const summary = report.slice(report.indexOf('## Ringkasan temuan'), report.indexOf('## a.'));
    const sectionA = report.slice(report.indexOf('## a.'), report.indexOf('## b.'));
    // "Tunggu" of HQ 10 in the milestone table.
    const hq10 = sectionA.split('\n').find((l) => l.startsWith('| **Markas lv10**'))!;
    const wait10 = hq10.split('|')[3]!.trim();
    expect(summary).toContain(`lv10 ${wait10}`);
    // Obsidian Order vs no faction at HQ 10 in the faction table.
    const time = (row: string) => sectionA.split('\n').find((l) => l.startsWith(`| ${row} |`))!.split('|')[4]!.trim();
    expect(summary).toContain(`(${time('Orde Obsidian')} vs ${time('Tanpa faksi')} tanpa faksi)`);
    const facts = summaryFacts(analysis);
    expect(summary).toContain(`${Math.round(facts.obsidianFaster * 100)}% lebih cepat`);
    // No fixed claims that the data may contradict.
    expect(summary).not.toContain('Lebih dari 90%');
  });

  it('uses the faction names of the GDD', () => {
    expect(report).toContain('Orde Obsidian');
    expect(report).not.toMatch(/Ordo Obsidian/);
  });

  it('every proposal names its config, the current and proposed value, a reason and the impact', () => {
    // Further proposals appear only while their problem is still in the data (may be none).
    const list = proposals(analysis);
    for (const p of list) {
      expect(p.where).toMatch(/^config\//);
      for (const field of [p.current, p.proposed, p.reason, p.impact]) expect(field.length).toBeGreaterThan(3);
      expect(p.current).not.toBe(p.proposed);
    }
  });

  it('lists the status of all nine 10B-1 proposals', () => {
    expect(STATUS_10B1.map((s) => s.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(report).toContain('### Status usulan Fase 10B-1');
  });

  it('section h explains how to run the bot test when there is no data', () => {
    expect(report).toContain('npm run balance:botrun');
  });
});
