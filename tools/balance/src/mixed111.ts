import { MARKET_PARAMS, maxMarches, RESOURCE_KEYS, STAMINA, SURVIVORS, UNITS, upgradeCost, upgradeDurationMs, type ResourceAmounts } from '@nusantarax/shared';
import { FINAL_HQS, finalOptions, finalRun, raidPerHour, raidStageOf, reachedAt } from './final11f';
import { hm, n2, table } from './format';
import { chapterGrants, items11b } from './rewards11e';
import { COMPOSITIONS } from './sim/battle';
import { gatherCycle, stageForHq, travelMs } from './sim/gather';
import { CAMP_DISTANCE_TILES, raidOption } from './sim/profiles';
import { simulateQueues, type QueueSimOptions, type QueueSimResult } from './sim/queues';
import { CONFIG_SURVIVORS } from './sim/survivors';

/**
 * v1.1.1 — the "mixed" player: gathers AND hunts camps, uses speedups and follows the quests, like
 * the 11F play session. The two incomes share the same marches and the same stamina, so nothing is
 * counted twice: a march out on a camp attack does not gather, and attacks stay within stamina.
 * What-if numbers are parameters here; nothing changes the config.
 */
const HOUR = 3_600_000;
/** Pace measured in the 11F play session (docs/LAPORAN_BERMAIN_11F.md), game ms. */
export const SESSION_11F: Readonly<Record<number, number>> = { 5: 1.7333 * HOUR, 6: 2.8 * HOUR };
/** Lower bound for Markas 6 (11E plan, §balancing). */
export const HQ6_FLOOR_MS = 3.5 * HOUR;

/** `regen` = only the stamina that refills; `bar` = the full bar of a new account is also spent before Markas 6. */
export type MixedStyle = 'regen' | 'bar';

export interface MixedPlan {
  attacksPerHour: number;
  /** Marches busy with attacks, and marches left for gathering (average). */
  raidMarches: number;
  gatherMarches: number;
}

/** How one HQ level splits its marches. `barHours` = hours over which the starting bar is spent (Infinity = never). */
export function mixedPlan(hq: number, barHours = Infinity): MixedPlan {
  const { best, stage } = raidStageOf(hq);
  const regen = STAMINA.regenPerHour + (hq < 6 ? STAMINA.max / barHours : 0);
  // Marches, training and healing limit an attacker as well.
  const attacksPerHour = Math.min(regen / best.stamina, raidOption(best.level, stage.zone, stage.hq, stage.composition).perHour);
  const speed = Math.min(...COMPOSITIONS.find((c) => c.key === stage.composition)!.parts.map((p) => UNITS[p.unitType].speed));
  const raidMarches = Math.min(maxMarches(hq), (attacksPerHour * 2 * travelMs(CAMP_DISTANCE_TILES, speed)) / HOUR);
  return { attacksPerHour, raidMarches, gatherMarches: maxMarches(hq) - raidMarches };
}

function options(barHours: number): QueueSimOptions {
  const base = finalOptions('gatherer', 'quests');
  const survivorsPerDay = (hq: number) => {
    const plan = mixedPlan(hq, barHours);
    const stage = stageForHq(hq);
    const cycle = gatherCycle(stage.troops, stage.pointLevel);
    const found = ((plan.gatherMarches * 24 * HOUR) / cycle.cycleMs) * Math.min(SURVIVORS.found.maxChance, cycle.load / CONFIG_SURVIVORS.found.loadForFull);
    return found + plan.attacksPerHour * 24 * (CONFIG_SURVIVORS.rescuePerWin[raidStageOf(hq).best.level - 1] ?? 0);
  };
  return {
    ...base,
    gatherMarches: (hq) => mixedPlan(hq, barHours).gatherMarches,
    items: { ...base.items!, grantsAtHq: chapterGrants('mixed').map((g) => ({ hq: g.hq, items: g.items })) },
    survivors: { ...base.survivors!, activity: survivorsPerDay },
    // raidPerHour is the income of the stage's sustained attack rate.
    extraIncome: (hq) => {
      const income = raidPerHour(hq);
      const share = mixedPlan(hq, barHours).attacksPerHour / raidStageOf(hq).best.perHour;
      return Object.fromEntries(RESOURCE_KEYS.map((r) => [r, income[r] * share])) as ResourceAmounts;
    },
  };
}

type Change = (o: QueueSimOptions) => QueueSimOptions;

function run(style: MixedStyle, change: Change): QueueSimResult {
  if (style === 'regen') return simulateQueues(change(options(Infinity)));
  // The bar lasts until Markas 6, which itself depends on the bar: a few rounds settle it.
  let hours = 3;
  let result = simulateQueues(change(options(hours)));
  for (let i = 0; i < 4; i++) {
    hours = reachedAt(result, 6) / HOUR;
    result = simulateQueues(change(options(hours)));
  }
  return result;
}

const cache = new Map<MixedStyle, QueueSimResult>();
export function mixedRun(style: MixedStyle): QueueSimResult {
  let r = cache.get(style);
  if (!r) cache.set(style, (r = run(style, (o) => o)));
  return r;
}

const times = (map: ResourceAmounts, factor: number) => Object.fromEntries(RESOURCE_KEYS.map((r) => [r, map[r] * factor])) as ResourceAmounts;
/** What-if levers for the pace to Markas 6. Proposals only: none of them is in the config. */
export const PACE_LEVERS: readonly { key: string; label: string; change: Change }[] = [
  { key: 'T7', label: 'T7: paket awal baru diberikan di Markas 6', change: (o) => ({ ...o, items: { ...o.items!, startAtHq: 6 } }) },
  { key: 'cost', label: 'Biaya Markas lv5 dan lv6 ×1,5', change: (o) => ({ ...o, cost: (k, l) => (k === 'hq' && (l === 5 || l === 6) ? times(upgradeCost(k, l), 1.5) : upgradeCost(k, l)) }) },
  { key: 'cost2', label: 'Biaya Markas lv5 dan lv6 ×1,75', change: (o) => ({ ...o, cost: (k, l) => (k === 'hq' && (l === 5 || l === 6) ? times(upgradeCost(k, l), 1.75) : upgradeCost(k, l)) }) },
  { key: 'time', label: 'Durasi Markas lv5 dan lv6 ×2', change: (o) => ({ ...o, durationMs: (k, l) => upgradeDurationMs(k, l, null, 1) * (k === 'hq' && (l === 5 || l === 6) ? 2 : 1) }) },
];
export const leverRun = (key: string, style: MixedStyle) => run(style, PACE_LEVERS.find((l) => l.key === key)!.change);

const HQ10_TARGET_MS = [2.5 * 24 * HOUR, 4 * 24 * HOUR] as const;
/** What the run looks like without one source of progress ("leave one out"). */
export const SPEED_SOURCES: readonly { key: string; label: string; without: Change }[] = [
  { key: 'camps', label: 'Kamp (sumber daya)', without: (o) => ({ ...o, extraIncome: undefined }) },
  { key: 'gather', label: 'Pengumpulan (sumber daya)', without: (o) => ({ ...o, withGather: false }) },
  { key: 'items', label: 'Item percepatan (paket awal, kamp, Material)', without: (o) => ({ ...o, items: { ...o.items!, start: [], perDay: minusItems(o.items!.perDay, items11b().perDay) } }) },
  { key: 'quests', label: 'Hadiah misi (Bab dan harian)', without: (o) => ({ ...o, items: { ...o.items!, grantsAtHq: [], perDay: items11b().perDay } }) },
  { key: 'survivors', label: 'Penyintas (bonus produksi dan bangun)', without: (o) => ({ ...o, survivors: { ...o.survivors!, params: { ...CONFIG_SURVIVORS, productionBonusPerWorker: 0, idleBuildSpeedPerSurvivor: 0 } } }) },
  { key: 'market', label: 'Pasar Bara (tanpa tukar)', without: (o) => ({ ...o, market: { ...o.market!, params: { ...MARKET_PARAMS, dailyQuotaByLevel: MARKET_PARAMS.dailyQuotaByLevel.map(() => 0) } } }) },
];
type PerDay = NonNullable<QueueSimOptions['items']>['perDay'];
const minusItems = (a: PerDay, b: PerDay): PerDay => Object.fromEntries(Object.entries(a).map(([id, n]) => [id, Math.max(0, (n ?? 0) - (b[id as keyof PerDay] ?? 0))]));

const outside =
  (camp: (hq: number) => number, gather: (hq: number) => number): Change =>
  (o) => ({
    ...o,
    ...(o.extraIncome ? { extraIncome: (hq: number) => times(o.extraIncome!(hq), camp(hq)) } : {}),
    ...(o.withGather ? { gatherMarches: (hq: number) => o.gatherMarches!(hq) * gather(hq) } : {}),
  });
const from = (hq: number, factor: number) => (level: number) => (level >= hq ? factor : 1);
/** HQ lv9 and lv10: longer builds paid for by a lower cost. */
const lateHq =
  (duration: number, cost: number): Change =>
  (o) => ({
    ...o,
    durationMs: (k, l) => upgradeDurationMs(k, l, null, 1) * (k === 'hq' && l >= 9 ? duration : 1),
    cost: (k, l) => {
      const c = upgradeCost(k, l);
      return k === 'hq' && l >= 9 ? (Object.fromEntries(RESOURCE_KEYS.map((r) => [r, Math.round(c[r] * cost)])) as ResourceAmounts) : c;
    },
  });
/** What-if levers for the pace to Markas 10. Proposals only: none of them is in the config. */
export const HQ10_LEVERS: readonly { key: string; label: string; change: Change }[] = [
  { key: 'now', label: 'Config sekarang', change: (o) => o },
  { key: 'outside50', label: 'Sumber daya kamp dan kumpul ×0,5 sejak Markas 8', change: outside(from(8, 0.5), from(8, 0.5)) },
  { key: 'outside10', label: 'Sumber daya kamp dan kumpul ×0,1 sejak Markas 8', change: outside(from(8, 0.1), from(8, 0.1)) },
  { key: 'time2', label: 'Durasi Markas lv9 dan lv10 ×2', change: lateHq(2, 1) },
  { key: 'time15cost06', label: 'Durasi Markas lv9 dan lv10 ×1,5, biayanya ×0,6', change: lateHq(1.5, 0.6) },
  { key: 'time2cost03', label: 'Durasi Markas lv9 dan lv10 ×2, biayanya ×0,3', change: lateHq(2, 0.3) },
];

const signedPct = (v: number) => `${v < 0 ? '−' : '+'}${Math.abs(v * 100).toFixed(1).replace('.', ',')}%`;

export function hq10Section(): string {
  const mixed = mixedRun('regen');
  const at = (r: QueueSimResult, hq: number) => hm(reachedAt(r, hq));
  const base = reachedAt(mixed, 10);
  const builder = finalRun('builder', 'quests');
  const days = (ms: number) => `${(ms / (24 * HOUR)).toFixed(2).replace('.', ',')} hari`;
  const none = simulateQueues(SPEED_SOURCES.reduce((o, s) => s.without(o), options(Infinity)));
  const reach = (o: QueueSimOptions) => reachedAt(simulateQueues(o), 10);
  const diligent = (o: QueueSimOptions): QueueSimOptions => ({ ...o, picker: 'diligent' });
  const builderNow = reach(finalOptions('builder', 'diligent'));
  const queueShare = (r: QueueSimResult, hq: number) => `${Math.round((r.milestones.find((m) => m.hq === hq)?.queueShare ?? 0) * 100)}%`;
  return [
    '### Studi sebelum angka v1.2 dikunci: Markas 10 terlalu cepat',
    '',
    `Campuran mencapai Markas 10 dalam ${hm(base)} (${days(base)}). Sasaran lama ${days(HQ10_TARGET_MS[0])}–${days(HQ10_TARGET_MS[1])}. Builder: ${hm(reachedAt(builder, 10))} (${days(reachedAt(builder, 10))}).`,
    '',
    `Setiap baris mematikan satu sumber dan membiarkan sisanya. Tambahan waktunya tidak boleh dijumlahkan, karena sumber saling menggantikan. Tanpa keenamnya: ${hm(reachedAt(none, 10))} (${days(reachedAt(none, 10))}); antrean kedua dan selesai gratis tetap menyala.`,
    '',
    table(
      ['Tanpa sumber ini', 'Markas 6', 'Markas 8', 'Markas 10', 'Tambahan waktu ke Markas 10'],
      SPEED_SOURCES.map((s) => {
        const r = simulateQueues(s.without(options(Infinity)));
        return [s.label, at(r, 6), at(r, 8), at(r, 10), signedPct(reachedAt(r, 10) / base - 1)];
      }),
    ),
    '',
    'Penyintas dan Pasar tetap dibangun di barisnya (misi membutuhkannya), hanya manfaatnya yang dimatikan. Baris kamp dan kumpul hanya mematikan sumber dayanya; item dan Penyintas dari keduanya tetap dihitung.',
    '',
    `Penghambatnya berubah di tengah jalan. Campuran menunggu antrean (bukan sumber daya) ${queueShare(mixed, 8)} dari waktu Markas 7→8, ${queueShare(mixed, 9)} dari 8→9, dan ${queueShare(mixed, 10)} dari 9→10; builder ${queueShare(builder, 8)}, ${queueShare(builder, 9)}, dan ${queueShare(builder, 10)}. Jadi sejak Markas 8 sumber daya campuran berlebih, dan memotong hadiah kamp atau laju kumpul hanya sedikit memperlambatnya.`,
    '',
    '#### Tuas untuk Markas 10 (usulan, belum diterapkan)',
    '',
    'Semua baris memakai pemain rajin, karena kartu saran selalu membaca biaya dari config. Angka "Config sekarang" karena itu sedikit berbeda dari tabel di atas.',
    '',
    table(
      ['Tuas', 'Campuran Markas 10', 'Dalam hari', 'Gatherer', 'Raider', 'Builder', 'Builder vs sekarang'],
      HQ10_LEVERS.map((l) => {
        const mixedMs = reachedAt(run('regen', (o) => diligent(l.change(o))), 10);
        const builderMs = reach(l.change(finalOptions('builder', 'diligent')));
        return [l.label, hm(mixedMs), days(mixedMs), hm(reach(l.change(finalOptions('gatherer', 'diligent')))), hm(reach(l.change(finalOptions('raider', 'diligent')))), hm(builderMs), signedPct(builderMs / builderNow - 1)];
      }),
    ),
    '',
    'Durasi lebih lama menahan pemain yang kaya sumber daya, dan biaya lebih murah mengembalikan waktu builder yang menabung. Yang belum diuji: `checkUpgrade`, kartu saran, dan syarat Gudang dengan biaya baru, serta rasanya antrean Markas yang sangat panjang.',
  ].join('\n');
}

export function mixedSection(): string {
  const row = (label: string, r: QueueSimResult) => [label, ...FINAL_HQS.map((h) => hm(reachedAt(r, h)))];
  const regen = mixedRun('regen');
  const bar = mixedRun('bar');
  const floor = (r: QueueSimResult) => (reachedAt(r, 6) >= HQ6_FLOOR_MS ? 'di atas' : `${hm(HQ6_FLOOR_MS - reachedAt(r, 6))} di bawah`);
  const plan = mixedPlan(5);
  return [
    '## v1.1.1: pemain campuran',
    '',
    `Mengumpulkan, berburu kamp, memakai percepatan, dan mengikuti misi sekaligus. March dan stamina dibagi, jadi pendapatan tidak dihitung dua kali: di Markas 5, ${n2(plan.attacksPerHour)} serangan per jam memakai rata-rata ${n2(plan.raidMarches)} march, dan ${n2(plan.gatherMarches)} march sisanya mengumpulkan.`,
    '',
    table(
      ['Pemain', ...FINAL_HQS.map((h) => `Markas ${h}`)],
      [
        row('Campuran (stamina isi ulang saja)', regen),
        row('Campuran + bilah stamina awal habis sebelum Markas 6', bar),
        row('Gatherer, pengikut misi', finalRun('gatherer', 'quests')),
        row('Raider, pengikut misi', finalRun('raider', 'quests')),
        ['Sesi bermain 11F', hm(SESSION_11F[5]!), hm(SESSION_11F[6]!), '–', '–'],
      ],
    ),
    '',
    `Batas bawah Markas 6 adalah ${hm(HQ6_FLOOR_MS)} (rencana 11E). Campuran ${floor(regen)} batas; dengan bilah stamina awal ${floor(bar)} batas. Angka ini adalah batas tercepat: simulasi tidak pernah menganggur, dan sejak awal sudah menyerang kamp lv3 dengan pasukan yang cukup. Pemain sungguhan lebih lambat, seperti terlihat di sesi 11F.`,
    '',
    '### Usulan kalau tempo awal mau diperlambat (belum diterapkan)',
    '',
    table(
      ['Usulan', ...FINAL_HQS.map((h) => `Markas ${h}`), 'Markas 6 dengan bilah stamina awal', 'Markas 6 builder (pengikut misi)'],
      PACE_LEVERS.map((l) => [...row(l.label, leverRun(l.key, 'regen')), hm(reachedAt(leverRun(l.key, 'bar'), 6)), hm(reachedAt(simulateQueues(l.change(finalOptions('builder', 'quests'))), 6))]),
    ),
    '',
    `Builder sekarang mencapai Markas 6 dalam ${hm(reachedAt(finalRun('builder', 'quests'), 6))}.`,
    '',
    hq10Section(),
  ].join('\n');
}
