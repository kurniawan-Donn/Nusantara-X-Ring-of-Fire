import { MARKET, MARKET_PARAMS, QUEUES, RECOMMEND } from '@nusantarax/shared';
import { hm, table } from './format';
import { simulateQueues, type QueueSimOptions, type QueueSimResult } from './sim/queues';
import { scenarioCItems, CURRENT_SOURCES } from './sim/speedupBudget';
import { CONFIG_SURVIVORS, LODGE_RULE } from './sim/survivors';
import { scenarios11b2 } from './speedup11b2';

/**
 * "Saran upgrade" (Phase 11C-UI fix): a player who follows the HUD suggestion cards (the shared
 * recommendUpgrades + pickSuggestion, exactly as the builder bot) against the diligent player of this
 * tool, HQ 6 / 8 / 10, city only and city + gathering, with and without survivors. Nothing here
 * changes the config.
 */

export const HQS = [6, 8, 10] as const;
/** Tie order (same-level instances with the same wait) differs between the two players; below this share the follower counts as "as fast". */
export const TIE_TOLERANCE = 0.0025;
/**
 * Phase 11D (decision 2026-11-26): with the Ember Market the follower may lag the diligent player a
 * little, because the trade card keeps the goal AND the step after it while the diligent rule keeps
 * the pick and the next HQ only (worst: city + gathering + survivors, HQ 6 ≈ +5%). Accepted limits.
 */
export const MARKET_TOLERANCE = { hq10: 0.01, other: 0.06 } as const;
export const toleranceFor = (hq: number) => (hq === 10 ? MARKET_TOLERANCE.hq10 : MARKET_TOLERANCE.other);

export interface FollowerCase {
  label: string;
  withGather: boolean;
  survivors: boolean;
  /** Phase 11D: the Ember Market of the config (diligent: Market at HQ − 2 + bottleneck trades; follower: cards + suggestTrade). */
  market?: boolean;
}
export const CASES: readonly FollowerCase[] = [
  // Phase 11D: the Market is part of every city (its cards are in the suggestions), so every case has it
  // (diligent: Market at HQ − 2 + bottleneck trades; follower: cards + suggestTrade).
  { label: 'kota saja', withGather: false, survivors: false, market: true },
  { label: 'kota saja + Penyintas', withGather: false, survivors: true, market: true },
  { label: 'kota + kumpul', withGather: true, survivors: false, market: true },
  { label: 'kota + kumpul + Penyintas', withGather: true, survivors: true, market: true },
];

function options(c: FollowerCase): QueueSimOptions {
  return {
    queues: 2,
    withGather: c.withGather,
    freeFinishMs: QUEUES.freeFinishSeconds * 1000,
    items: scenarioCItems(CURRENT_SOURCES, scenarios11b2().buildPerDayS),
    ...(c.market ? { market: { params: MARKET_PARAMS, unlockHqLevel: MARKET.unlockHqLevel } } : {}),
    ...(c.survivors ? { survivors: { params: CONFIG_SURVIVORS, profile: c.withGather ? ('gatherer' as const) : ('builder' as const), reserveIdle: 0, priority: 'scarcest' as const, ...LODGE_RULE } } : {}),
  };
}

export const reachedAt = (r: QueueSimResult, hq: number) => r.milestones.find((m) => m.hq === hq)?.reachedAtMs ?? NaN;

export interface FollowerRow {
  c: FollowerCase;
  diligent: QueueSimResult;
  follower: QueueSimResult;
}

const cache = new Map<FollowerCase, FollowerRow>();
export function followerRow(c: FollowerCase): FollowerRow {
  let row = cache.get(c);
  if (!row) {
    const o = options(c);
    cache.set(c, (row = { c, diligent: simulateQueues(o), follower: simulateQueues({ ...o, picker: 'suggestions' }) }));
  }
  return row;
}
export const followerRows = (): FollowerRow[] => CASES.map(followerRow);

const faster = (base: QueueSimResult, r: QueueSimResult, hq: number) => 1 - reachedAt(r, hq) / reachedAt(base, hq);
const signed = (v: number) => `${v >= 0 ? '+' : '−'}${(Math.abs(v) * 100).toFixed(1).replace('.', ',')}%`;

export function recommendSection(): string {
  const rows = followerRows();
  const S = RECOMMEND.scores;
  return [
    '## Fase 11C-UI: Saran upgrade (pengikut saran vs pemain rajin)',
    '',
    'Pengikut saran memakai `recommendUpgrades` dan `pickSuggestion` dari shared, persis seperti kartu di HUD dan bot builder: dari atas ke bawah, hanya kartu yang skornya setara atau di atas Markas berikutnya (kartu di bawahnya baru boleh saat Markas sedang dibangun dan selesai sebelum Markas). Kartu yang belum terjangkau ditunggu kalau kekurangannya tertutup produksi (dan kumpul) dalam 2 jam; kalau lebih lama, kartu berikutnya didahulukan. Pemain rajin = urutan simulasi ini (plot produksi baru, instans yang tertinggal, lalu Markas; Pondok lebih dulu begitu kedatangan alami berhenti). Skenario c 11B-2 (dua antrean, item percepatan), dengan Pasar Bara (11D). Tanda + = pengikut lebih cepat.',
    '',
    table(
      ['Kasus', 'Pemain rajin Markas 6 / 8 / 10', 'Pengikut saran', 'Selisih'],
      rows.map((r) => [
        r.c.label,
        HQS.map((h) => hm(reachedAt(r.diligent, h))).join(' / '),
        HQS.map((h) => hm(reachedAt(r.follower, h))).join(' / '),
        HQS.map((h) => signed(faster(r.diligent, r.follower, h))).join(' / '),
      ]),
    ),
    '',
    `Skor baru (\`config/recommend.ts\`): Pondok ${S.lodge_room}, plot baru ${S.new_plot}, tertinggal ${S.keep_up}, Gudang untuk Markas ${S.warehouse_for_hq}, Markas ${S.hq_next}, sumber daya paling kurang ${S.scarce_resource}, slot kerja ${S.worker_slots}. Skor lama: Gudang 100, Markas 90, plot baru 70, paling kurang 60, slot kerja 40, Pondok 35, tertinggal 20.`,
    '',
    'Sebelum perbaikan (skor lama dan aturan bot lama: kartu terjangkau pertama, selain Markas dibayar dari sisa setelah biaya Markas; diukur 2026-11-20 saat penelusuran): kota + kumpul Markas 6 / 8 / 10 = 7 j 18 m / 21 j 12 m / 144 j 42 m (pemain rajin 3 j 59 m / 14 j 23 m / 61 j 12 m), kota + kumpul + Penyintas 5 j 48 m / 22 j 6 m / 120 j 36 m, kota saja macet di Markas 7, kota saja + Penyintas Markas 6 di 14 j 36 m (pemain rajin 8 j 1 m) lalu macet. Uji bot TIME_SCALE 60: builder berhenti di Markas 7 (urutan lama bot: Markas 8).',
    '',
    '### Penyebab yang ditemukan',
    '',
    '- **Markas mendahului produksi.** Dengan skor lama, kartu Markas (90) di atas plot baru (70) dan instans tertinggal (20). Pengikut menaikkan Markas lebih dulu, sehingga produksinya tertinggal dan waktu tunggu sumber daya membengkak (bot 11C-UI: Markas 7, bukan 8). Pemain rajin membangun plot produksi baru dan menyusul instans tertinggal lebih dulu.',
    '- **Kartu Markas yang belum terjangkau kena penalti.** Kekurangan lebih dari 2 jam produksi mengurangi skor 20 poin, jadi Markas (90 → 70) turun di bawah kartu produksi yang terjangkau. Kartu itu lalu memakai slot bangun (berjam-jam) yang ditunggu Markas. Sekarang Markas dan Gudang untuk Markas tidak pernah kena penalti.',
    '- **Kartu di bawah Markas memakai slot dan percepatan.** Aturan tabungan lama (bayar kartu bawah dari sisa setelah biaya Markas) tetap mengisi slot dengan upgrade berjam-jam. Sekarang kartu di bawah Markas menunggu sampai Markas masuk antrean, dan saat Markas dibangun hanya kartu yang selesai lebih dulu yang boleh mulai.',
    '- **Gudang terlalu awal.** Gudang untuk Markas (100) didahulukan jauh sebelum Markas terjangkau, sehingga sumber daya terpakai sebelum produksi menyusul. Sekarang tepat di atas Markas (91).',
    `- Sisa selisih di bawah ${(TIE_TOLERANCE * 100).toString().replace('.', ',')}% (paling lama beberapa menit waktu game) berasal dari urutan seri: instans setingkat dengan waktu tunggu sama disusun pemain rajin menurut urutan daftarnya, kartu menurut urutan plot. Arah selisihnya berganti-ganti kalau urutan seri diubah.`,
    '',
    '### Dengan Pasar Bara (Fase 11D)',
    '',
    `Sejak 11D semua kasus di tabel memakai Pasar config. Pemain rajin membangun Pasar begitu plotnya terbuka, menjaganya di Markas − 2, dan menukar untuk sumber daya penghambat pilihannya (menyisakan biaya pilihan itu dan Markas berikutnya). Pengikut memakai kartu Pasar (bangun ${S.market_open}, tertinggal lebih dari ${RECOMMEND.marketBelowHq} level dari Markas ${S.market_behind}, kuota habis ${S.market_quota}) dan kartu tukar \`suggestTrade\` (menyisakan biaya tujuan DAN langkah sesudahnya). Karena itu pengikut menemukan lebih sedikit yang boleh dijual dan bisa sedikit tertinggal. Batas yang diterima (keputusan 2026-11-26): Markas 10 paling lambat ${(MARKET_TOLERANCE.hq10 * 100).toFixed(0)}%, Markas 6 dan 8 paling lambat ${(MARKET_TOLERANCE.other * 100).toFixed(0)}% dibanding pemain rajin. Tukar sebagian (sebanyak yang muat) membuat pengikut menyusul, tetapi mendorong kandidat Sedang melewati sasaran 11D, jadi tidak dipakai.`,
  ].join('\n');
}
