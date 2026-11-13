import {
  BUILD_CURVES,
  buildCurveMultiplier,
  CAMPS,
  healingDurationMs,
  MILITARY,
  RESOURCE_KEYS,
  trainingDurationMs,
  upgradeCost,
  upgradeDurationMs,
  warehouseLevelFor,
  type BuildingKey,
  type ResourceAmounts,
} from '@nusantarax/shared';
import type { Analysis } from './analysis';
import { hm, n0, n1, n2, table } from './format';
import { snapshot, type Snapshot } from './snapshot';

/**
 * "Perubahan 11B-1b" (P5): changed numbers, then before (tools/balance/data/baseline-11b1a.json,
 * taken with the 11B-1 config) vs after (current config). "Before" costs and durations of levels 6+
 * are the current ones divided by the curve (exact up to the rounding to 10).
 */
const total = (c: ResourceAmounts) => RESOURCE_KEYS.reduce((s, r) => s + c[r], 0);
const largest = (c: ResourceAmounts) => Math.max(...RESOURCE_KEYS.map((r) => c[r]));
const costMult = (level: number) => buildCurveMultiplier(BUILD_CURVES.cost, level);
const durationMult = (key: BuildingKey, level: number) =>
  buildCurveMultiplier(BUILD_CURVES.duration, level) * (['ash_farm', 'obsidian_mine', 'sulfur_refinery', 'geothermal_well'].includes(key) ? BUILD_CURVES.productionDurationFactor : 1);
const scaled = (c: ResourceAmounts, m: number): ResourceAmounts => ({ food: c.food / m, obsidian: c.obsidian / m, sulfur: c.sulfur / m, geothermal: c.geothermal / m });
const beforeCost = (key: BuildingKey, level: number) => scaled(upgradeCost(key, level), costMult(level));
const ms = (key: BuildingKey, level: number) => upgradeDurationMs(key, level, null, 1);
const wh = (c: ResourceAmounts) => `lv${warehouseLevelFor(c) ?? '>10'}`;

/** Before 11B-1b, the camp rewards of levels 4–8 (total of the four resources). */
const REWARD_BEFORE = [1_600, 3_300, 6_000, 17_900, 27_800, 42_500, 62_500, 88_000];
/** Camp level → HQ level of the player who attacks it (Lombok lv1–3: HQ 4–5; Sumbawa lv3–6: HQ 6–8; Tambora lv5–8: HQ 8–10). */
const CAMP_VS_HQ: [number, number][] = [
  [1, 4],
  [2, 5],
  [3, 5],
  [3, 6],
  [4, 7],
  [5, 8],
  [6, 8],
  [7, 9],
  [8, 10],
];

export function changesSection11b(a: Analysis, before: Snapshot): string {
  const after = snapshot(a, 'sesudah');
  const curve = (pick: (l: number) => number) => [6, 7, 8, 9, 10].map((l) => `×${n2(pick(l))}`).join(' / ');
  const hqRows = (['5', '6', '10'] as const).flatMap((hq) => [
    [`Markas lv${hq}, kota saja`, hm(before.hq.city[hq]), hm(after.hq.city[hq])],
    [`Markas lv${hq}, kota + kumpul`, hm(before.hq.gather[hq]), hm(after.hq.gather[hq])],
  ]);
  const durationRows = (['hq', 'warehouse', 'barracks', 'ash_farm', 'geothermal_well'] as const).map((key) => [
    key === 'hq' ? 'Markas' : key === 'warehouse' ? 'Gudang' : key === 'barracks' ? 'Barak / Rumah Sakit' : key === 'ash_farm' ? 'Ladang Abu' : 'Sumur Geotermal',
    [1, 5, 6, 8, 10].map((l) => hm(ms(key, l) / durationMult(key, l))).join(' / '),
    [1, 5, 6, 8, 10].map((l) => hm(ms(key, l))).join(' / '),
  ]);
  const costRows = [6, 7, 8, 9, 10].map((l) => [`Markas lv${l}`, n0(total(beforeCost('hq', l))), n0(total(upgradeCost('hq', l)))]);
  const warehouseRows = [];
  for (let hq = 1; hq < 10; hq++) {
    const next = upgradeCost('hq', hq + 1);
    const prev = beforeCost('hq', hq + 1);
    warehouseRows.push([`Markas lv${hq} → lv${hq + 1}`, `${n0(largest(prev))} (${wh(prev)})`, `${n0(largest(next))} (${wh(next)})`]);
  }
  const campRows = after.camps.map((c, i) => {
    const b = before.camps[i];
    return [`Kamp lv${c.level}`, b ? `${n0(b.reward)} → ${n1(b.ratio)}×` : '—', `${n0(c.reward)} → ${n1(c.ratio)}×`];
  });
  const campHqRows = CAMP_VS_HQ.map(([camp, hq]) => {
    const now = total(CAMPS.reward[camp - 1] as ResourceAmounts);
    return [`Kamp lv${camp} ÷ Markas lv${hq}`, n2((REWARD_BEFORE[camp - 1] as number) / total(beforeCost('hq', hq))), n2(now / total(upgradeCost('hq', hq)))];
  });
  const inf = (count: number) => [{ unitType: 'infantry' as const, tier: 1 as const, count }];
  const militaryRows = [
    ['Latih 100 Infanteri T1', hm(trainingDurationMs('infantry', 1, 100, 1) / MILITARY.trainingTimeMultiplier), hm(trainingDurationMs('infantry', 1, 100, 1))],
    ['Latih 100 Infanteri T2', hm(trainingDurationMs('infantry', 2, 100, 1) / MILITARY.trainingTimeMultiplier), hm(trainingDurationMs('infantry', 2, 100, 1))],
    ['Rawat 200 Infanteri T1', hm(healingDurationMs(inf(200), 1) / MILITARY.healingTimeMultiplier), hm(healingDurationMs(inf(200), 1))],
  ];

  return [
    '## Perubahan 11B-1b',
    '',
    `Angka yang diubah di Fase 11B-1b (varian P5 dari \`docs/STUDI_DURASI_11B-1b.md\`, rencana di \`docs/RENCANA_FASE_11B-1b.txt\`). Kolom "sebelum" berasal dari \`tools/balance/data/baseline-11b1a.json\`, diambil dengan config Fase 11B-1 (${before.takenAt.slice(0, 10)}). Kolom "sesudah" dihitung dari config saat ini, jadi sudah termasuk perubahan 11B-1c (hadiah kamp lv6–8, lihat bagian "Stamina dan hadiah kamp"). Laporan sebelum perubahan ada di \`docs/BALANCING_REPORT_11B1.md\`.`,
    '',
    table(['Angka', 'Sebelum', 'Sesudah'], [
      ['Biaya upgrade lv1–5 (semua bangunan)', 'tetap', 'tetap'],
      ['Pengali biaya lv6 / 7 / 8 / 9 / 10 (`BUILD_CURVES.cost`)', '×1', curve(costMult)],
      ['Pengali durasi lv6 / 7 / 8 / 9 / 10 (`BUILD_CURVES.duration`)', '×1', curve((l) => buildCurveMultiplier(BUILD_CURVES.duration, l))],
      ['Durasi bangunan produksi, semua level', '×1', `×${BUILD_CURVES.productionDurationFactor} (di atas kurva)`],
      ['Produksi per jam', 'tetap', 'tetap'],
      ['Waktu latih (`MILITARY.trainingTimeMultiplier`)', '×1', `×${MILITARY.trainingTimeMultiplier}`],
      ['Waktu rawat (`MILITARY.healingTimeMultiplier`)', '×1', `×${MILITARY.healingTimeMultiplier}`],
      ['Hadiah kamp lv4 / 5 / 6 / 7 / 8 (total)', REWARD_BEFORE.slice(3).map(n0).join(' / '), [4, 5, 6, 7, 8].map((l) => n0(total(CAMPS.reward[l - 1] as ResourceAmounts))).join(' / ')],
    ]),
    '',
    '**Waktu Markas** (simulasi ekonomi bagian b, TIME_SCALE=1: satu antrean tanpa percepatan, sama dengan skenario a studi. Dengan antrean kedua dan percepatan 11B-2, skenario c studi: 92 j 12 m kota saja, 62 j 26 m kota + kumpul):',
    '',
    table(['', 'Sebelum', 'Sesudah'], hqRows),
    '',
    '**Durasi satu upgrade** (lv1 / lv5 / lv6 / lv8 / lv10, tanpa bonus faksi):',
    '',
    table(['Bangunan', 'Sebelum', 'Sesudah'], durationRows),
    '',
    '**Biaya satu upgrade Markas** (total 4 sumber daya; "sebelum" lv6+ dihitung balik dari kurva, ±10):',
    '',
    table(['', 'Sebelum', 'Sesudah'], costRows),
    '',
    '**Gudang minimum untuk upgrade Markas berikutnya** (sumber daya terbesar dari biaya, lalu level Gudang yang kapasitasnya memuat biaya itu). Upgrade yang tidak terjangkau dan tidak muat ditolak dengan `warehouse_too_small`:',
    '',
    table(['Upgrade', 'Sebelum', 'Sesudah'], warehouseRows),
    '',
    '**Hadiah kamp ÷ biaya korban** (campuran rata T1, pasukan minimum; format: hadiah → rasio). Sasaran 10B-2: 2–4×.',
    '',
    table(['', 'Sebelum', 'Sesudah'], campRows),
    '',
    '**Hadiah kamp ÷ biaya satu upgrade Markas** pada tahap pemain yang menyerang kamp itu:',
    '',
    table(['', 'Sebelum', 'Sesudah'], campHqRows),
    '',
    'Hadiah kamp lv4–7 hanya bisa naik ×1,02–×1,12 sebelum rasio hadiah ÷ korban komposisi terbaik melewati 4× (lv8 sudah 4,2×). Karena itu rasio terhadap biaya Markas di tahap lanjut tetap turun: kedua sasaran tidak bisa dipenuhi bersamaan tanpa mengubah biaya latih atau garnisun kamp (catatan di `docs/TODO.md`).',
    '',
    '**Latih dan rawat** (waktu game):',
    '',
    table(['', 'Sebelum', 'Sesudah'], militaryRows),
  ].join('\n');
}
