import {
  BUILD_CURVES,
  checkProductionTables,
  LEGACY_V1_PRODUCTION,
  openPlotCount,
  paybackTable,
  PRODUCTION_BUILDING_KEYS,
  PRODUCTION_TABLES,
  ratio,
  RESOURCE_KEYS,
  standardPath,
  TABLE_CONDITIONS,
} from '@nusantarax/shared';
import { BUILDING_NAME, hm, n0, n1, n2, RESOURCE_NAME, table } from './format';

/**
 * Phase 11A-1 — "Kota v1.1" section: per-instance tables of the production buildings against
 * v1.0 (one building per type), on the standard path (every open production plot at the HQ level).
 */

const r2 = (v: number | null) => (v === null ? '—' : Number.isNaN(v) ? '!' : `×${n2(v)}`);
const mark = (v: number | null, [lo, hi]: readonly [number, number]) => (v === null || (v >= lo - 1e-9 && v <= hi + 1e-9) ? '' : ' ⚠');

export function citySection(): string {
  const errors = checkProductionTables();
  const rows = standardPath();

  const countRows = PRODUCTION_BUILDING_KEYS.map((key) => [BUILDING_NAME[key], ...rows.map((r) => String(openPlotCount(key, r.hq)))]);

  const productionRows = rows.map((row) => [
    String(row.hq),
    ...RESOURCE_KEYS.map((r) => {
      const v = ratio(row.v11.production[r], row.v10.production[r]);
      return row.v10.production[r] === 0 ? '—' : `${n0(row.v10.production[r])} → ${n0(row.v11.production[r])} (${r2(v)}${mark(v, TABLE_CONDITIONS.production)})`;
    }),
  ]);

  const investRows = rows.map((row) => {
    const band = row.hq <= BUILD_CURVES.cost.keepUpTo ? TABLE_CONDITIONS.investment : TABLE_CONDITIONS.curvedInvestment;
    const t = ratio(row.v11.seconds, row.v10.seconds);
    return [
      String(row.hq),
      ...RESOURCE_KEYS.map((r) => {
        const v = ratio(row.v11.cost[r], row.v10.cost[r]);
        return row.v10.cost[r] === 0 ? '—' : `${n0(row.v10.cost[r])} → ${n0(row.v11.cost[r])} (${r2(v)}${mark(v, band)})`;
      }),
      `${hm(row.v10.seconds * 1000)} → ${hm(row.v11.seconds * 1000)} (${r2(t)}${mark(t, band)})`,
    ];
  });

  const tableRows = (key: (typeof PRODUCTION_BUILDING_KEYS)[number]) =>
    PRODUCTION_TABLES[key].map((row, i) => [
      String(i + 1),
      n0(row.perHour),
      RESOURCE_KEYS.filter((r) => row.cost[r] > 0)
        .map((r) => `${RESOURCE_NAME[r]} ${n0(row.cost[r])}`)
        .join(', '),
      hm(row.durationSec * 1000),
    ]);

  const payback = paybackTable();
  const flagged = payback.filter((p) => p.flagged);
  const paybackRows = PRODUCTION_BUILDING_KEYS.map((key) => [
    BUILDING_NAME[key],
    ...payback.filter((p) => p.key === key).map((p) => `${n1(p.v11Hours)} j (×${n2(p.ratio)}${p.flagged ? ' ⚠' : ''})`),
  ]);

  return [
    '## Kota v1.1: bangunan produksi ganda (Fase 11A-1)',
    '',
    'Sejak v1.1 setiap jenis bangunan produksi punya beberapa plot. Angka per level per instans ada di `packages/shared/src/config/productionTables.ts`, dibuat oleh `npm run balance -- --production-tables`. Acuannya adalah v1.0 (satu bangunan per jenis, `LEGACY_V1_PRODUCTION`). ' +
      `Sejak Fase 11B-1b biaya dan waktu acuan v1.0 diberi kurva yang sama dengan tabel (\`BUILD_CURVES\`: biaya lv6+, waktu semua level ×${BUILD_CURVES.productionDurationFactor} ditambah kurva lv6+), jadi perbandingan investasi tetap setara.`,
    '',
    '**Jalur standar:** pada Markas level L, semua plot produksi yang terbuka dibangun sampai level L. Investasi dihitung dari level 1, termasuk bangunan awal yang gratis, baik di v1.0 maupun v1.1.',
    '',
    '**Syarat:**',
    `1. Total produksi per sumber daya ${n2(TABLE_CONDITIONS.production[0])}–${n2(TABLE_CONDITIONS.production[1])}× v1.0.`,
    `2. Biaya kumulatif per sumber daya dan total waktu bangun ${n2(TABLE_CONDITIONS.investment[0])}–${n2(TABLE_CONDITIONS.investment[1])}× v1.0 sampai Markas ${BUILD_CURVES.cost.keepUpTo}; mulai Markas ${BUILD_CURVES.cost.keepUpTo + 1} syarat ini dilepas (11B-1b) dan diganti ${n2(TABLE_CONDITIONS.curvedInvestment[0])}–${n2(TABLE_CONDITIONS.curvedInvestment[1])}× acuan berkurva.`,
    '3. Produksi, biaya, dan waktu per level naik monoton.',
    '4. Instans #2 dan seterusnya memakai tabel yang sama dengan #1.',
    '',
    `Hasil pemeriksaan (\`checkProductionTables\`): ${errors.length === 0 ? '**semua syarat terpenuhi.**' : `**${errors.length} pelanggaran:** ${errors.join('; ')}`}`,
    '',
    '**Plot terbuka per level Markas** (jadwal berpasangan; lompatan 1 → 2 instans di antara dua level Markas berturut-turut tidak bisa memenuhi syarat 1 dan 3 sekaligus):',
    '',
    table(['Bangunan', ...rows.map((r) => `M${r.hq}`)], countRows),
    '',
    '### Produksi per jam, v1.0 → v1.1 (jalur standar)',
    '',
    table(['Markas', ...RESOURCE_KEYS.map((r) => RESOURCE_NAME[r])], productionRows),
    '',
    'Penurunan di bawah 1,0 hanya muncul di level tepat sebelum plot ketiga terbuka (lompatan 2 → 3 instans), supaya produksi per instans tetap naik.',
    '',
    '### Investasi kumulatif bangunan produksi, v1.0 → v1.1',
    '',
    table(['Markas', ...RESOURCE_KEYS.map((r) => RESOURCE_NAME[r]), 'Waktu bangun'], investRows),
    '',
    'Waktu bangun adalah jumlah durasi semua upgrade bangunan produksi (tanpa bonus faksi). Dengan satu antrean, jumlah upgrade yang harus diklik lebih banyak walaupun totalnya hampir sama; antrean kedua menyusul di Fase 11B.',
    '',
    '### Tabel per instans',
    '',
    ...PRODUCTION_BUILDING_KEYS.flatMap((key) => [
      `**${BUILDING_NAME[key]}** (v1.0 lv1: ${n0(LEGACY_V1_PRODUCTION.buildings[key].basePerHour)}/jam)`,
      '',
      table(['Level', 'Produksi/jam', 'Biaya', 'Waktu'], tableRows(key)),
      '',
    ]),
    '### Waktu balik modal per instans',
    '',
    `Biaya satu level (semua sumber daya) ÷ produksi per jam instans di level itu, dalam jam waktu game. Di kurung: rasio terhadap v1.0. Tanda ⚠ = di luar ${n2(TABLE_CONDITIONS.paybackFlag[0])}–${n2(TABLE_CONDITIONS.paybackFlag[1])}× (${flagged.length} dari ${payback.length}). Hanya ditandai, tidak diratakan (keputusan 2026-11-12).`,
    '',
    table(['Bangunan', ...Array.from({ length: 10 }, (_, i) => `lv${i + 1}`)], paybackRows),
    '',
    flagged.length > 0
      ? `Yang menyimpang jauh: ${flagged.map((p) => `${BUILDING_NAME[p.key]} lv${p.level} (×${n2(p.ratio)})`).join(', ')}. Semuanya level di sekitar penambahan plot: investasi kumulatif di sana dibagi ke lebih banyak plot, sehingga satu level instans murah dibanding produksinya. Upgrade itu terasa sangat menguntungkan; amati saat bermain.`
      : 'Tidak ada yang menyimpang jauh.',
  ].join('\n');
}
