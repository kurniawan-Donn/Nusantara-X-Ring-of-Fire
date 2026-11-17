import { ITEMS, QUEUES, upgradeDurationMs, type ItemStack, type LootTable } from '@nusantarax/shared';
import { hm, n2, pct, table } from './format';
import { simulateQueues, type QueueSimOptions, type QueueSimResult } from './sim/queues';
import {
  BUILD_BUDGET_SHARE,
  budgetRows,
  chestFlow,
  BEFORE_11B2_SOURCES,
  FORTRESS_LOSS_EVERY_DAYS,
  MATERIAL_CHESTS_PER_DAY,
  CURRENT_SOURCES,
  scenarioCItems,
  SOURCE_SHARES,
  SOURCES_11B_SHARE,
  stageTimes,
  STARTER_DAYS,
  starterFlow,
  TRAIN_HEAL_BUDGET_SHARE,
  type SourceVariant,
} from './sim/speedupBudget';

/**
 * "Fase 11B-2: antrean kedua, percepatan, anggaran": progression with the real queue rules
 * (scenarios a/b/c), the speedup budget (decision P2/P3), the chest proposal for checkpoint 2, and
 * the Markas 6 levers. Nothing here changes the config.
 */

const FREE = QUEUES.freeFinishSeconds * 1000;

/** Reference numbers of the 11B-1b study (P5, docs/STUDI_DURASI_11B-1b.md), game time. */
const H = 3_600_000;
const M = 60_000;
export const P5_STUDY = {
  a: { city: { hq5: 4 * H + 50 * M, hq6: 8 * H + 42 * M, hq10: 120 * H + 7 * M }, gather: { hq5: 2 * H + 4 * M, hq6: 4 * H + 34 * M, hq10: 90 * H + 46 * M } },
  b: { city: { hq5: 4 * H + 42 * M, hq6: 8 * H + 31 * M, hq10: 96 * H + 14 * M }, gather: { hq5: 1 * H + 52 * M, hq6: 4 * H + 19 * M, hq10: 68 * H + 44 * M } },
  c: { city: { hq5: 4 * H + 42 * M, hq6: 8 * H + 6 * M, hq10: 92 * H + 12 * M }, gather: { hq5: 1 * H + 52 * M, hq6: 3 * H + 55 * M, hq10: 62 * H + 26 * M } },
  hq10Upgrade: 14 * H + 10 * M,
};
/** Markas 6 felt right at about 5 h (single queue, no speedup); below about 4 h the levers are measured. */
export const HQ6_FLOOR_MS = 4 * H;

const at = (r: QueueSimResult, hq: number) => r.milestones.find((m) => m.hq === hq)?.reachedAtMs ?? NaN;
const dev = (value: number, ref: number) => {
  const d = value / ref - 1;
  return `${d >= 0 ? '+' : '−'}${pct(Math.abs(d))}`;
};

export interface Scenario11b2 {
  name: 'a' | 'b' | 'c' | 'c_now';
  withGather: boolean;
  result: QueueSimResult;
}

let cached: { buildPerDayS: number; scenarios: Scenario11b2[] } | null = null;

/** Scenarios a / b / c (c with the config chests, c_now with the chests before 11B-2), both variants. */
export function scenarios11b2(): { buildPerDayS: number; scenarios: Scenario11b2[] } {
  if (cached) return cached;
  const bCity = simulateQueues({ queues: 2, withGather: false, freeFinishMs: FREE });
  const buildPerDayS = bCity.buildMsPerDay / 1000;
  const list: Scenario11b2[] = [];
  for (const withGather of [false, true]) {
    list.push({ name: 'a', withGather, result: simulateQueues({ queues: 1, withGather }) });
    list.push({ name: 'b', withGather, result: withGather ? simulateQueues({ queues: 2, withGather, freeFinishMs: FREE }) : bCity });
    list.push({ name: 'c', withGather, result: simulateQueues({ queues: 2, withGather, freeFinishMs: FREE, items: scenarioCItems(CURRENT_SOURCES, buildPerDayS) }) });
    list.push({ name: 'c_now', withGather, result: simulateQueues({ queues: 2, withGather, freeFinishMs: FREE, items: scenarioCItems(BEFORE_11B2_SOURCES, buildPerDayS) }) });
  }
  cached = { buildPerDayS, scenarios: list };
  return cached;
}

const SCENARIO_LABEL = { a: 'a (1 antrean)', b: 'b (2 antrean + selesai gratis)', c: 'c (b + anggaran final, isi peti 11B-2)', c_now: 'c (b + anggaran, isi peti sebelum 11B-2)' } as const;

function progressRows(): string[][] {
  const { scenarios } = scenarios11b2();
  return scenarios.map((s) => {
    const ref = P5_STUDY[s.name === 'c_now' ? 'c' : s.name][s.withGather ? 'gather' : 'city'];
    const r = s.result;
    return [
      s.withGather ? 'kota + kumpul' : 'kota saja',
      SCENARIO_LABEL[s.name],
      hm(at(r, 5)),
      hm(at(r, 6)),
      `${hm(at(r, 10))} (${n2(at(r, 10) / (24 * H))} h)`,
      `${hm(ref.hq10)} (${dev(at(r, 10), ref.hq10)})`,
      pct(r.queueMs / r.totalMs),
      r.speedupUsedMs > 0 ? hm(r.speedupUsedMs) : '—',
      String(r.freeFinishes),
    ];
  });
}

/** One line per source: build side and train/heal side per day, current vs proposal. */
function budgetTable(v: SourceVariant, buildPerDayS: number, side: 'build' | 'trainHeal'): string[][] {
  const stages = stageTimes();
  return budgetRows(v, buildPerDayS).map((r) => {
    const st = stages.find((s) => s.stage.key === r.stage.key)!;
    const cap = side === 'build' ? BUILD_BUDGET_SHARE * buildPerDayS : TRAIN_HEAL_BUDGET_SHARE * st.trainHealPerDay;
    const part = SOURCES_11B_SHARE * cap;
    const x = r[side];
    const share = (value: number, key: keyof typeof SOURCE_SHARES) => `${hm(value * 1000)} (${pct(value / (part * SOURCE_SHARES[key]))})`;
    return [
      `${r.stage.label}, ${r.refill === 1 ? 'semua isi ulang' : '2/3 isi ulang'}`,
      side === 'build' ? pct(r.anyToBuild) : pct(1 - r.anyToBuild),
      share(x.starter, 'starter'),
      share(x.camps, 'camps'),
      share(x.material, 'material'),
      `${hm(x.total * 1000)} (${pct(x.total / part)})`,
      hm(part * 1000),
    ];
  });
}

const tableRows = (t: LootTable) =>
  `${t.rolls} tarikan${t.guaranteeRarity ? `, minimal 1 ${t.guaranteeRarity}` : ''}: ${t.entries.map((e) => `${e.itemId} ${e.weight}`).join(', ')}`;
const flowText = (v: SourceVariant, chest: 'chest_ash' | 'chest_ember') => {
  const f = chestFlow(v, chest);
  return `bangun ${hm(f.build * 1000)}, umum ${hm(f.any * 1000)}, latih/rawat ${hm(f.trainHeal * 1000)}`;
};

interface Lever {
  key: string;
  label: string;
  options: (withGather: boolean, buildPerDayS: number) => QueueSimOptions;
}

const NO_1H: readonly ItemStack[] = CURRENT_SOURCES.starter.filter((s) => s.itemId !== 'speed_any_1h');
const HALF: readonly ItemStack[] = CURRENT_SOURCES.starter.map((s) => {
  const e = ITEMS[s.itemId].effect;
  return e.kind === 'speedup' && (e.target === 'any' || e.target === 'build') ? { ...s, count: Math.floor(s.count / 2) } : s;
}).filter((s) => s.count > 0);

export const LEVERS: readonly Lever[] = [
  { key: 'T0', label: 'T0 c (antrean kedua Markas 4, paket awal penuh)', options: (g, d) => ({ queues: 2, withGather: g, freeFinishMs: FREE, items: scenarioCItems(CURRENT_SOURCES, d) }) },
  { key: 'T1', label: 'T1 antrean kedua dibuka di Markas 5', options: (g, d) => ({ queues: 2, withGather: g, freeFinishMs: FREE, secondQueueHq: 5, items: scenarioCItems(CURRENT_SOURCES, d) }) },
  { key: 'T2', label: 'T2 antrean kedua dibuka di Markas 6', options: (g, d) => ({ queues: 2, withGather: g, freeFinishMs: FREE, secondQueueHq: 6, items: scenarioCItems(CURRENT_SOURCES, d) }) },
  { key: 'T3', label: 'T3 paket awal: percepatan umum/bangun ½', options: (g, d) => ({ queues: 2, withGather: g, freeFinishMs: FREE, items: scenarioCItems(CURRENT_SOURCES, d, { starter: HALF }) }) },
  { key: 'T4', label: 'T4 paket awal tanpa Percepatan 1 jam', options: (g, d) => ({ queues: 2, withGather: g, freeFinishMs: FREE, items: scenarioCItems(CURRENT_SOURCES, d, { starter: NO_1H }) }) },
  { key: 'T5', label: 'T5 anggaran harian baru mulai di Markas 6', options: (g, d) => ({ queues: 2, withGather: g, freeFinishMs: FREE, items: scenarioCItems(CURRENT_SOURCES, d, { flowFromHq: 6 }) }) },
  { key: 'T6', label: 'T6 kombinasi T1 + T3 + T5', options: (g, d) => ({ queues: 2, withGather: g, freeFinishMs: FREE, secondQueueHq: 5, items: scenarioCItems(CURRENT_SOURCES, d, { starter: HALF, flowFromHq: 6 }) }) },
  { key: 'T7', label: 'T7 paket awal diberikan saat Markas 6 (bukan saat kota dibuat)', options: (g, d) => ({ queues: 2, withGather: g, freeFinishMs: FREE, items: scenarioCItems(CURRENT_SOURCES, d, { startAtHq: 6 }) }) },
];

export function leverRows(): { key: string; row: string[]; hq6Gather: number }[] {
  const { buildPerDayS } = scenarios11b2();
  return LEVERS.map((l) => {
    const city = simulateQueues(l.options(false, buildPerDayS));
    const gather = simulateQueues(l.options(true, buildPerDayS));
    return {
      key: l.key,
      hq6Gather: at(gather, 6),
      row: [l.label, hm(at(city, 5)), hm(at(city, 6)), hm(at(city, 10)), hm(at(gather, 5)), hm(at(gather, 6)), hm(at(gather, 10))],
    };
  });
}

export function speedupSection11b2(): string {
  const { buildPerDayS, scenarios } = scenarios11b2();
  const get = (name: Scenario11b2['name'], g: boolean) => scenarios.find((s) => s.name === name && s.withGather === g)!.result;
  const hq6 = { bCity: at(get('b', false), 6), bGather: at(get('b', true), 6), cCity: at(get('c', false), 6), cGather: at(get('c', true), 6) };
  const below = Math.min(hq6.bGather, hq6.cGather) < HQ6_FLOOR_MS - 5 * M;
  const levers = leverRows();
  const stages = stageTimes();
  const total = BUILD_BUDGET_SHARE * buildPerDayS;
  const part = SOURCES_11B_SHARE * total;
  const starterNow = starterFlow(CURRENT_SOURCES);
  const effective = levers.filter((l) => Math.abs(l.hq6Gather - (levers[0]?.hq6Gather ?? 0)) >= 5 * M).map((l) => l.key);
  const budgetHead = ['Pemain aktif', 'Bagian "umum"', `Paket awal ÷ ${STARTER_DAYS} hari (sasaran ${pct(SOURCE_SHARES.starter)})`, `Kamp (sasaran ${pct(SOURCE_SHARES.camps)})`, `Material (sasaran ${pct(SOURCE_SHARES.material)})`, 'Total sumber 11B', 'Porsi 11B'];

  return [
    '## Fase 11B-2: antrean kedua, percepatan, anggaran',
    '',
    `Simulasi kota (\`tools/balance/src/sim/queues.ts\`) kini memakai aturan game yang sebenarnya: \`checkBuild\`/\`checkUpgrade\` dengan dua slot (instans yang sama tidak boleh di dua antrean, batas level = Markas saat ini), antrean kedua terbuka saat upgrade Markas mencapai lv${QUEUES.secondBuildQueueHqLevel} (\`unlocksSecondQueue\`), selesai gratis lewat \`canFreeFinish\` (≤ ${hm(FREE)}), dan percepatan berupa ITEM utuh yang dipilih \`planSpeedup(…, 'no_waste')\` pada slot yang selesai paling akhir, sampai ambang selesai gratis. Pemain diasumsikan selalu aktif (selesai gratis langsung ditekan). Waktu game, TIME_SCALE=1.`,
    '',
    '### Progres: skenario a, b, c',
    '',
    `Skenario c: paket awal pada menit 0 (peti dibuka pada isi harapannya), lalu setiap hari peti kamp raider aktif di Lombok (semua isi ulang), ${MATERIAL_CHESTS_PER_DAY} Peti Bara, dan cadangan quest/misi 11E (${pct(1 - SOURCES_11B_SHARE)} anggaran total) sebagai Percepatan Bangun. Item "umum" dihitung sebesar bagian bangun di Lombok (lihat anggaran); item latih/rawat tidak dipakai di kota. Kolom "studi P5" dari \`docs/STUDI_DURASI_11B-1b.md\` (toleransi ±10%).`,
    '',
    table(['Varian', 'Skenario', 'Markas lv5', 'Markas lv6', 'Markas lv10', 'Markas lv10 studi P5 (selisih)', 'Tunggu antrean', 'Percepatan terpakai', 'Selesai gratis'], progressRows()),
    '',
    `Satu upgrade Markas lv10: **${hm(upgradeDurationMs('hq', 10, null, 1))}** (studi P5: ${hm(P5_STUDY.hq10Upgrade)}).`,
    '',
    'Selisih dengan studi P5 semuanya di dalam ±10%. Skenario a dan b sama persis: aturan slot nyata memberi urutan bangun yang sama dengan model studi. Skenario c sedikit lebih cepat, karena paket awal kini diberikan di menit 0. Di studi, paket itu dihitung sebagai aliran harian.',
    '',
    `**Waktu ke Markas 6:** b ${hm(hq6.bCity)} (kota saja) / ${hm(hq6.bGather)} (kota + kumpul); c ${hm(hq6.cCity)} / ${hm(hq6.cGather)}. Studi P5 c kota + kumpul: ${hm(P5_STUDY.c.gather.hq6)}. Sebelum Markas 6 waktu hampir seluruhnya menunggu sumber daya. Percepatan hanya memotong upgrade Markas 5 → 6 (${hm(upgradeDurationMs('hq', 6, null, 1))}), jadi c ±20 m lebih cepat dari b.`,
    '',
    '### Anggaran percepatan (keputusan P2, P3)',
    '',
    `Waktu bangun harian pemain aktif (skenario b, kota saja, rata-rata Markas 1 → 10): **${hm(buildPerDayS * 1000)}/hari**. Anggaran utama = percepatan *umum + bangun* ≤ ${pct(BUILD_BUDGET_SHARE)} dari itu (rentang 15–25%) = **${hm(total * 1000)}/hari**. Sumber 11B mendapat ${pct(SOURCES_11B_SHARE)} = **${hm(part * 1000)}/hari**: paket awal ${hm(part * SOURCE_SHARES.starter * 1000)}, kamp ${hm(part * SOURCE_SHARES.camps * 1000)}, Material ${hm(part * SOURCE_SHARES.material * 1000)}. Sisanya ${hm((total - part) * 1000)}/hari disisihkan untuk quest dan misi harian 11E.`,
    '',
    `Percepatan *latih + rawat* dibandingkan dengan waktu latih + rawat harian raider aktif: latih ulang dan rawat korban serangan kamp (laju serangan dibatasi stamina, varian B), ditambah satu kekalahan benteng (600 T2 campuran, 360 gugur, 240 luka) setiap ${FORTRESS_LOSS_EVERY_DAYS} hari. Hasilnya ${stages.map((s) => `${s.stage.label} ${hm(s.trainHealPerDay * 1000)}`).join(', ')} per hari. Batas usulan **${pct(TRAIN_HEAL_BUDGET_SHARE)}** (rentang 20–30%). Batas ini lebih longgar dari bangun karena serangan kamp dibatasi stamina, sehingga percepatan latih/rawat terutama memendekkan pemulihan setelah perang, bukan menambah pendapatan. Sumber 11B tetap ${pct(SOURCES_11B_SHARE)} dari batas itu.`,
    '',
    `**Pembagian item "umum":** item umum bisa dipakai di antrean mana pun, jadi dibagi sebanding dengan waktu tunggu tiap sisi. Bagian bangun = waktu bangun harian ÷ (waktu bangun harian + waktu latih/rawat harian), yaitu ${stages.map((s) => `${s.stage.label} ${pct(buildPerDayS / (buildPerDayS + s.trainHealPerDay))}`).join(', ')}. Sisanya dihitung di sisi latih/rawat.`,
    '',
    `Asumsi sumber: kamp = raider yang memakai semua isi ulang stamina (atau 2/3), di level kamp terbaiknya (laporan 11B-1c); Material = ${MATERIAL_CHESTS_PER_DAY} Peti Bara per hari; paket awal dibagi ${STARTER_DAYS} hari (isinya ${hm((starterNow.build + starterNow.any) * 1000)} umum + bangun, ${hm(starterNow.trainHeal * 1000)} latih/rawat, ditambah 1 Peti Ash Walker).`,
    '',
    '#### Sisi bangun: sebelum 11B-2',
    '',
    table(budgetHead, budgetTable(BEFORE_11B2_SOURCES, buildPerDayS, 'build')),
    '',
    '#### Sisi bangun: sesudah 11B-2 (config)',
    '',
    table(budgetHead, budgetTable(CURRENT_SOURCES, buildPerDayS, 'build')),
    '',
    '#### Sisi latih + rawat: sebelum 11B-2',
    '',
    table(budgetHead, budgetTable(BEFORE_11B2_SOURCES, buildPerDayS, 'trainHeal')),
    '',
    '#### Sisi latih + rawat: sesudah 11B-2 (config)',
    '',
    table(budgetHead, budgetTable(CURRENT_SOURCES, buildPerDayS, 'trainHeal')),
    '',
    'Di sisi latih + rawat, Lombok tetap di atas porsinya. Waktu latih harian di sana paling kecil, dan Peti Ash Walker berisi banyak percepatan latih/rawat. Isi peti tidak diubah lebih jauh karena: (1) serangan kamp dibatasi stamina, jadi percepatan latih tidak menambah pendapatan raider; (2) di Sumbawa dan Tambora, tempat perang benteng terjadi, angkanya sudah di sekitar porsi.',
    '',
    '### Isi peti (diputuskan 2026-11-17 di titik persetujuan kedua, sudah di config)',
    '',
    'Syarat: peluang peti tetap naik per level kamp (15% → 80%, ditambah peti kedua 10% mulai lv6). Penyesuaian dilakukan lewat isi dan ukuran peti, bukan dengan meratakan peluang.',
    '',
    table(
      ['Peti', 'Sebelum 11B-2', 'Sesudah 11B-2', 'Nilai harapan sebelum', 'Nilai harapan sesudah'],
      [
        ['Peti Ash Walker', tableRows(BEFORE_11B2_SOURCES.ash), tableRows(CURRENT_SOURCES.ash), flowText(BEFORE_11B2_SOURCES, 'chest_ash'), flowText(CURRENT_SOURCES, 'chest_ash')],
        ['Peti Bara Letusan', tableRows(BEFORE_11B2_SOURCES.ember), tableRows(CURRENT_SOURCES.ember), flowText(BEFORE_11B2_SOURCES, 'chest_ember'), flowText(CURRENT_SOURCES, 'chest_ember')],
      ],
    ),
    '',
    '- Peti Ash Walker: 1 tarikan, bobot sama. Hasilnya separuh isi, sementara peluang per level tidak berubah.',
    '- Peti Bara Letusan: 2 tarikan dengan minimal 1 item uncommon. Percepatan 3 jam dan 8 jam dihapus, dan Percepatan 1 jam dibuat jarang. Jumlah harapan paket sumber daya per peti tetap 0,96, jadi nilai sumber daya Material tidak turun.',
    '- Percepatan 3 jam dan 8 jam kini tidak punya sumber. Keduanya dicadangkan sebagai calon hadiah 11E.',
    `- Lombok dengan semua isi ulang masih sedikit di atas porsi kamp, karena pemain di sana menyerang kamp termurah paling sering. Kelebihan ini dibiarkan (keputusan 2026-11-17). Total sumber 11B di semua baris ${pct(Math.min(...budgetRows(CURRENT_SOURCES, buildPerDayS).map((r) => r.build.total / part)))}–${pct(Math.max(...budgetRows(CURRENT_SOURCES, buildPerDayS).map((r) => r.build.total / part)))} dari porsinya.`,
    '',
    '### Tuas waktu ke Markas 6',
    '',
    below
      ? `Markas 6 di skenario b atau c di bawah ±4 jam, jadi setiap tuas diukur (skenario c dengan isi peti 11B-2; waktu game):`
      : `Markas 6 di skenario b dan c sekitar 4 jam atau lebih. Tuas tetap diukur sebagai pembanding (skenario c dengan isi peti 11B-2; waktu game):`,
    '',
    table(['Tuas', 'Kota saja Markas 5', 'Kota saja Markas 6', 'Kota saja Markas 10', 'Kota + kumpul Markas 5', 'Kota + kumpul Markas 6', 'Kota + kumpul Markas 10'], levers.map((l) => l.row)),
    '',
    `Tuas yang menggeser Markas 6 kota + kumpul ≥ 5 menit: ${effective.length > 0 ? effective.join(', ') : 'tidak ada'}. Sampai Markas 6, antrean kedua tidak pernah menjadi pembatas, karena waktu habis untuk menunggu sumber daya. Karena itu membuka antrean kedua lebih lambat (T1, T2) tidak berpengaruh. Paket awal yang lebih kecil (T3, T4) juga tidak berpengaruh, karena isinya tetap cukup untuk upgrade Markas 5 → 6. Anggaran harian di hari pertama terlalu kecil untuk membentuk item utuh, jadi T5 pun tidak berpengaruh. Satu-satunya tuas yang berpengaruh adalah T7: paket awal diberikan saat Markas 6 tercapai. Markas 6 kembali sama dengan skenario b, dan Markas 10 tidak berubah.`,
    '',
    `**Keputusan (2026-11-17):** tanpa tuas. Markas 6 kota + kumpul di skenario c ${hm(hq6.cGather)}, praktis sama dengan batas ±4 jam, dan ±${pct(1 - hq6.cGather / at(get('a', true), 6))} lebih cepat dari skenario a (${hm(at(get('a', true), 6))}). T7 (paket awal saat Markas 6) dicatat di \`docs/TODO.md\` sebagai cadangan kalau sesi bermain terasa terlalu cepat.`,
  ].join('\n');
}
