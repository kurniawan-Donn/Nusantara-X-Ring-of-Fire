import { CAMPS, LEGACY_V1_PRODUCTION, ERUPTION, FORTRESS, MARCH, TIER_RULES, UNITS } from '@nusantarax/shared';
import type { Analysis } from './analysis';
import { hm, n0, n1, n2, pct, table, ZONE_NAME } from './format';
import { COMPOSITIONS } from './sim/battle';
import { median } from './sim/material';
import { snapshot, type Snapshot } from './snapshot';

const label = (key: string) => COMPOSITIONS.find((c) => c.key === key)?.label ?? key;
const dom = (keys: string[]) => (keys.length ? keys.map(label).join(', ') : 'tidak ada');
const attacks = (n: number) => (Number.isFinite(n) ? String(n) : 'tidak tembus');
const STAGE = { early: 'Awal', mid: 'Menengah', late: 'Lanjut' } as Record<string, string>;
const sumReward = (i: number) => {
  const r = CAMPS.reward[i];
  return r ? r.food + r.obsidian + r.sulfur + r.geothermal : 0;
};

/** "Perubahan 10B-2": the numbers changed, then before (baseline snapshot) vs after (current config). */
export function changesSection(a: Analysis, before: Snapshot): string {
  const after = snapshot(a, 'sesudah');
  const hqRows = (['5', '6', '10'] as const).flatMap((hq) => [
    [`Markas lv${hq}, kota saja`, hm(before.hq.city[hq]), hm(after.hq.city[hq])],
    [`Markas lv${hq}, kota + kumpul`, hm(before.hq.gather[hq]), hm(after.hq.gather[hq])],
  ]);
  const campRows = after.camps.map((c, i) => {
    const b = before.camps[i];
    return [`Kamp lv${c.level}`, b ? `${n0(b.reward)} → ${n1(b.ratio)}×` : '—', `${n0(c.reward)} → ${n1(c.ratio)}×`];
  });
  const gatherRows = after.gather.map((g, i) => {
    const b = before.gather[i];
    return [STAGE[g.stage] ?? g.stage, b ? `${n0(b.perHour)}/jam ÷ ${n0(b.cityPerHour)}/jam = ${n1(b.perHour / b.cityPerHour)}×` : '—', `${n0(g.perHour)}/jam ÷ ${n0(g.cityPerHour)}/jam = ${n1(g.perHour / g.cityPerHour)}×`];
  });
  const fortRows = after.fortress.map((f, i) => {
    const b = before.fortress[i];
    return [ZONE_NAME[f.zone as keyof typeof ZONE_NAME] ?? f.zone, b ? `${attacks(b.attacks562)} / ${attacks(b.attacks1127)}` : '—', `${attacks(f.attacks562)} / ${attacks(f.attacks1127)}`];
  });
  const mat = (s: Snapshot) =>
    `bot pengumpul ${hm(s.material.gathererMs[0] ?? NaN)}, march lanjut ${hm(s.material.gathererMs[1] ?? NaN)}; raider Sumbawa Barat ${hm(s.material.raiderWestMs)}, Sumbawa Timur ${hm(s.material.raiderEastMs)}; jendela ${hm(s.material.windowMs)}`;

  return [
    '## Perubahan 10B-2',
    '',
    `Angka yang diubah di Fase 10B-2. Kolom "sebelum" berasal dari \`tools/balance/data/baseline-10b1.json\`, yang diambil dengan config Fase 10B-1 (${before.takenAt.slice(0, 10)}). Kolom "sesudah" dihitung dari config saat ini. Laporan lengkap sebelum perubahan ada di \`docs/BALANCING_REPORT_10B1.md\`.`,
    '',
    table(['Angka', 'Sebelum', 'Sesudah'], [
      ['Laju kumpul dasar (`MARCH.gather.baseRatePerHour`)', '6.000/jam', `${n0(MARCH.gather.baseRatePerHour)}/jam`],
      ['Tambang Obsidian lv1', '500/jam', `${n0(LEGACY_V1_PRODUCTION.buildings.obsidian_mine.basePerHour)}/jam`],
      ['Pengali biaya T2 / T3', '×1,80 / ×3,00', `×${n2(TIER_RULES[2].costMultiplier)} / ×${n2(TIER_RULES[3].costMultiplier)}`],
      ['Biaya Rover Abu T1 (P / O / S)', '20 / 30 / 10', `${UNITS.vehicle.cost.food} / ${UNITS.vehicle.cost.obsidian} / ${UNITS.vehicle.cost.sulfur}`],
      ['Garnisun NPC Sumbawa Barat / Timur / Tambora (unit)', '310 / 350 / 520', (['sumbawa_west', 'sumbawa_east', 'tambora'] as const).map((z) => n0(FORTRESS.npcGarrison[z].reduce((s, g) => s + g.count, 0))).join(' / ')],
      ['Hadiah kamp lv1 / lv2 / lv3 (total)', '4.000 / 6.500 / 11.200', `${n0(sumReward(0))} / ${n0(sumReward(1))} / ${n0(sumReward(2))} (lv4–8 tetap)`],
      ['Jendela Material Letusan', '20 menit', `${ERUPTION.materialMs / 60_000} menit`],
      ['Level Material Letusan', '8', `${ERUPTION.material.level} (tetap; lihat Usulan)`],
    ]),
    '',
    '**Waktu Markas** (waktu rilis, TIME_SCALE=1):',
    '',
    table(['', 'Sebelum', 'Sesudah'], hqRows),
    '',
    '**Komposisi dominan** (bagian c):',
    '',
    table(['', 'Sebelum', 'Sesudah'], [
      ['Biaya setara', dom(before.dominant.budget), dom(after.dominant.budget)],
      ['Power setara', dom(before.dominant.power), dom(after.dominant.power)],
      ['Power per sumber daya T2 / T3 dibanding T1', `${pct(before.tierValue.t2)} / ${pct(before.tierValue.t3)}`, `${pct(after.tierValue.t2)} / ${pct(after.tierValue.t3)}`],
    ]),
    '',
    '**Hadiah kamp ÷ biaya korban** (campuran rata T1, pasukan minimum; format: hadiah → rasio):',
    '',
    table(['', 'Sebelum', 'Sesudah'], campRows),
    '',
    '**Kumpul dibanding produksi kota** (march khas di titik khas tahapnya, bagian e):',
    '',
    table(['Tahap', 'Sebelum', 'Sesudah'], gatherRows),
    '',
    '**Serangan sampai benteng NPC jatuh** (campuran rata T2, serangan 562 unit / 1.127 unit; bagian f):',
    '',
    table(['Benteng', 'Sebelum', 'Sesudah'], fortRows),
    '',
    '**Material Letusan** (waktu mengisi muatan dibanding waktu tempuh raider, median; bagian g):',
    '',
    table(['', 'Ringkas'], [
      ['Sebelum', mat(before)],
      ['Sesudah', mat(after)],
    ]),
    '',
    after.material.gathererMs[0] !== undefined && after.material.gathererMs[0] > after.material.raiderWestMs && after.material.gathererMs[0] <= after.material.windowMs
      ? `Sekarang bot pengumpul butuh lebih lama dari perjalanan raider dari kedua zona, dan muatannya masih penuh sebelum Material hilang. Perebutan menjadi mungkin.`
      : `Perebutan Material belum terjamin; lihat bagian g.`,
    '',
    `Median waktu tempuh raider tidak berubah (${hm(median(a.material.travel.sumbawa_west))} dari Sumbawa Barat): peta dan kecepatan march tidak diubah.`,
  ].join('\n');
}
