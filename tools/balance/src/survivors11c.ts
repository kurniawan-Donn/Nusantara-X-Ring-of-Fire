import { QUEUES, STAMINA, upgradeCost, upgradeDurationMs, type BuildingKey, type ResourceAmounts } from '@nusantarax/shared';
import { hm, n0, n2, pct, table } from './format';
import { simulateQueues, type QueueSimOptions, type QueueSimResult } from './sim/queues';
import { scenarioCItems, CURRENT_SOURCES } from './sim/speedupBudget';
import {
  activityPerDay,
  capacityOf,
  CONFIG_SURVIVORS,
  LODGE_RULE,
  naturalCapOf,
  PROPOSED_LODGE_COST,
  PROPOSED_SURVIVORS,
  raiderCampLevel,
  type SurvivorParams,
  type SurvivorProfile,
} from './sim/survivors';
import { scenarios11b2 } from './speedup11b2';

/**
 * "Fase 11C: Penyintas": the city simulation of 11B-2 scenario c (real queue rules, speedup items)
 * with survivors, per profile and assignment strategy, the source rates per stage, the lever grid,
 * and the proposal for the `balance:` commit. Nothing here changes the config.
 */

const FREE = QUEUES.freeFinishSeconds * 1000;
const DAY = 24 * 3_600_000;
const PROFILES: readonly { profile: SurvivorProfile; withGather: boolean; label: string }[] = [
  { profile: 'builder', withGather: false, label: 'builder (kota saja)' },
  { profile: 'gatherer', withGather: true, label: 'gatherer (kota + kumpul)' },
  { profile: 'raider', withGather: false, label: 'raider (kota saja, hadiah kamp tidak dihitung)' },
];
const STRATEGIES = [
  { reserve: 0, label: 'a (semua ditugaskan)' },
  { reserve: 5, label: 'b (sisakan 5 tukang)' },
];

const at = (r: QueueSimResult, hq: number) => r.milestones.find((m) => m.hq === hq)?.reachedAtMs ?? NaN;
const lodgeCost = (factor: number) => (k: BuildingKey, l: number): ResourceAmounts => {
  const c = upgradeCost(k, l);
  if (k !== 'survivor_lodge' || factor === 1) return c;
  return { food: Math.round((c.food * factor) / 10) * 10, obsidian: Math.round((c.obsidian * factor) / 10) * 10, sulfur: Math.round((c.sulfur * factor) / 10) * 10, geothermal: Math.round((c.geothermal * factor) / 10) * 10 };
};

let baseCache: Map<boolean, QueueSimResult> | null = null;
function baseline(withGather: boolean): QueueSimResult {
  baseCache ??= new Map();
  if (!baseCache.has(withGather)) baseCache.set(withGather, simulateQueues(baseOptions(withGather)));
  return baseCache.get(withGather)!;
}
function baseOptions(withGather: boolean): QueueSimOptions {
  return { queues: 2, withGather, freeFinishMs: FREE, items: scenarioCItems(CURRENT_SOURCES, scenarios11b2().buildPerDayS) };
}

export interface SurvivorRun {
  profile: SurvivorProfile;
  withGather: boolean;
  reserve: number;
  result: QueueSimResult;
  base: QueueSimResult;
}

export function survivorRuns(params: SurvivorParams, lodgeFactor: number, rule: { lodgeWhenFree: number; lodgeTrigger: 'full' | 'natural'; lodgeBelowHq: number } = LODGE_RULE, strategies = STRATEGIES): SurvivorRun[] {
  const out: SurvivorRun[] = [];
  for (const p of PROFILES) {
    for (const s of strategies) {
      const result = simulateQueues({ ...baseOptions(p.withGather), cost: lodgeCost(lodgeFactor), survivors: { params, profile: p.profile, reserveIdle: s.reserve, ...rule } });
      out.push({ profile: p.profile, withGather: p.withGather, reserve: s.reserve, result, base: baseline(p.withGather) });
    }
  }
  return out;
}

let proposalCache: SurvivorRun[] | null = null;
export const proposalRuns = () => (proposalCache ??= survivorRuns(PROPOSED_SURVIVORS, PROPOSED_LODGE_COST));

const faster = (r: SurvivorRun, hq: number) => 1 - at(r.result, hq) / at(r.base, hq);
const signed = (v: number) => `${v >= 0 ? '+' : '−'}${pct(Math.abs(v))}`;
const rejectedShare = (r: SurvivorRun) => {
  const sv = r.result.survivors!;
  return sv.offered > 0 ? sv.rejected / sv.offered : 0;
};

/** Upper half of the capacity (natural limit → capacity) of the Lodge level an HQ usually has (HQ − 1). */
export function stageRows(p: SurvivorParams) {
  return [5, 7, 9].map((hq) => {
    const lodge = hq - 1;
    const upper = capacityOf(p, lodge) - naturalCapOf(p, lodge);
    const raider = activityPerDay(p, 'raider', hq);
    const gatherer = activityPerDay(p, 'gatherer', hq);
    return { hq, lodge, upper, raider, gatherer, raiderDays: upper / raider, gathererDays: upper / gatherer, ratio: raider / gatherer, naturalHours: (naturalCapOf(p, lodge) * p.naturalIntervalSeconds) / 3600 };
  });
}

export function survivorSection11c(): string {
  const runs = proposalRuns();
  const stages = stageRows(PROPOSED_SURVIVORS);
  const draftStages = stageRows(CONFIG_SURVIVORS);
  const grid: { label: string; runs: SurvivorRun[]; params: SurvivorParams }[] = [];
  const scale = (p: SurvivorParams, s: number): SurvivorParams => ({ ...p, rescuePerWin: CONFIG_SURVIVORS.rescuePerWin.map((x) => x * s), found: { ...p.found, loadForFull: Math.round(CONFIG_SURVIVORS.found.loadForFull / s) } });
  for (const cost of [1, 0.5]) for (const src of [1, 0.75]) grid.push({ label: `Pondok ×${n2(cost)}, sumber ×${n2(src)}`, runs: survivorRuns(scale(CONFIG_SURVIVORS, src), cost, LODGE_RULE, [STRATEGIES[0]!]), params: scale(CONFIG_SURVIVORS, src) });

  const progressRows = runs.map((r) => {
    const sv = r.result.survivors!;
    const hq6 = sv.atHq.find((x) => x.hq === 6);
    const hq10 = sv.atHq.find((x) => x.hq === 10);
    return [
      PROFILES.find((p) => p.profile === r.profile)!.label,
      STRATEGIES.find((s) => s.reserve === r.reserve)!.label,
      `${hm(at(r.result, 5))} (${signed(faster(r, 5))})`,
      `${hm(at(r.result, 6))} (${signed(faster(r, 6))})`,
      `${hm(at(r.result, 10))} (${signed(faster(r, 10))})`,
      signed(sv.productionUplift),
      `${sv.natural} / ${sv.activity}`,
      `${sv.rejected} dari ${sv.offered} (${pct(rejectedShare(r))})`,
      hq6 ? `lv${hq6.lodge}, ${hq6.total} (${hq6.workers} kerja)` : '—',
      hq10 ? `lv${hq10.lodge}, ${hq10.total} (${hq10.workers} kerja)` : '—',
      `${pct(r.base.queueMs / r.base.totalMs)} → ${pct(r.result.queueMs / r.result.totalMs)}`,
    ];
  });
  const stageTable = (rows: ReturnType<typeof stageRows>) =>
    rows.map((s) => [
      `Markas ${s.hq} (Pondok lv${s.lodge}, separuh atas ${s.upper})`,
      `${n2(s.raider)}/hari → ${n2(s.raiderDays)} hari (kamp lv${raiderCampLevel(s.hq)})`,
      `${n2(s.gatherer)}/hari → ${n2(s.gathererDays)} hari`,
      n2(s.ratio),
      `${n0(s.naturalHours)} j`,
    ]);
  const perStamina = PROPOSED_SURVIVORS.rescuePerWin.map((e, i) => `${n2(e)} (${n2((e / (STAMINA.campAttackCost[i] ?? 1)) * 100)})`);
  const lodgeLevels = [1, 5, 6, 8, 10];
  const lodgeCostText = (factor: number) =>
    lodgeLevels
      .map((l) => {
        const c = lodgeCost(factor)('survivor_lodge', l);
        return `lv${l} ${n0(c.food + c.obsidian + c.sulfur + c.geothermal)}`;
      })
      .join(' / ');

  return [
    '## Fase 11C: Penyintas',
    '',
    `Simulasi kota skenario c 11B-2 (aturan antrean nyata, item percepatan) ditambah Penyintas (\`tools/balance/src/sim/survivors.ts\`, rumus sama dengan \`formulas/survivors.ts\`). Profil: builder (kedatangan alami saja), gatherer (alami + temuan saat kumpul, semua march sepanjang hari), raider (alami + penyelamatan, semua isi ulang stamina di kamp tahapnya). Penugasan memakai \`planAutoAssign\` (Seimbang) setiap jam waktu game. Strategi a: semua ditugaskan; b: sisakan 5 sebagai tukang (+1% kecepatan bangun per orang). Aturan pemain: Pondok dinaikkan (sebelum pilihan lain) begitu kedatangan alami berhenti, paling tinggi sampai level Markas. Bonus waktu dikunci saat antrean mulai. Pembanding = skenario c 11B-2 tanpa Penyintas. Tanda + = lebih cepat, − = lebih lambat.`,
    '',
    '### Angka final usulan (BELUM di config; menunggu persetujuan sebelum commit `balance:`)',
    '',
    table(['Angka', 'Draf rencana (config sekarang)', 'Usulan'], [
      ['Kapasitas Pondok lv1–10', CONFIG_SURVIVORS.lodgeCapacity.join(' / '), PROPOSED_SURVIVORS.lodgeCapacity.join(' / ')],
      ['Batas kedatangan alami', `${pct(CONFIG_SURVIVORS.naturalShare)} kapasitas`, `${pct(PROPOSED_SURVIVORS.naturalShare)} kapasitas`],
      ['Kedatangan alami', `1 tiap ${hm(CONFIG_SURVIVORS.naturalIntervalSeconds * 1000)}`, `1 tiap ${hm(PROPOSED_SURVIVORS.naturalIntervalSeconds * 1000)}`],
      ['Bonus produksi per pekerja', pct(CONFIG_SURVIVORS.productionBonusPerWorker), pct(PROPOSED_SURVIVORS.productionBonusPerWorker)],
      ['Penyelamatan per kemenangan kamp lv1–8 (per 100 stamina)', CONFIG_SURVIVORS.rescuePerWin.map((e) => n2(e)).join(' / '), perStamina.join(' / ')],
      ['Temuan saat kumpul', `min(${n2(CONFIG_SURVIVORS.found.maxChance)}, muatan ÷ ${n0(CONFIG_SURVIVORS.found.loadForFull)})`, `min(${n2(PROPOSED_SURVIVORS.found.maxChance)}, muatan ÷ ${n0(PROPOSED_SURVIVORS.found.loadForFull)})`],
      ['Biaya Pondok (total 4 sumber daya)', `basis Barak ×1: ${lodgeCostText(1)}`, `×${n2(PROPOSED_LODGE_COST)}: ${lodgeCostText(PROPOSED_LODGE_COST)}`],
      ['Waktu Pondok', `lv1 ${hm(upgradeDurationMs('survivor_lodge', 1, null, 1))}, lv6 ${hm(upgradeDurationMs('survivor_lodge', 6, null, 1))}, lv10 ${hm(upgradeDurationMs('survivor_lodge', 10, null, 1))}`, 'tetap'],
      ['Latih / rawat per pekerja Barak / RS', '−5% / −5%', 'tetap'],
      ['Tukang menganggur', '+1% kecepatan bangun per orang, maks +10%', 'tetap'],
    ]),
    '',
    '### Sumber per tahap (laju di bawah kapasitas)',
    '',
    'Sasaran: separuh atas kapasitas (di atas batas alami) terisi dalam ±1–2 hari bermain aktif, raider ÷ gatherer 0,8–1,2. Pondok tiap tahap diasumsikan Markas − 1.',
    '',
    table(['Tahap', 'Raider', 'Gatherer', 'Raider ÷ gatherer', 'Alami mengisi separuh bawah'], stageTable(stages)),
    '',
    'Draf rencana (config sekarang) untuk pembanding:',
    '',
    table(['Tahap', 'Raider', 'Gatherer', 'Raider ÷ gatherer', 'Alami mengisi separuh bawah'], stageTable(draftStages)),
    '',
    '### Progres, produksi, dan penolakan (usulan)',
    '',
    table(['Profil', 'Strategi', 'Markas 5', 'Markas 6', 'Markas 10', 'Produksi (rata-rata waktu)', 'Masuk: alami / kegiatan', 'Ditolak (Pondok penuh)', 'Pondok, Penyintas di Markas 6', 'di Markas 10', 'Tunggu antrean: 11B-2 → 11C'], progressRows),
    '',
    `Acuan 11B-2 skenario c: Markas 6 ${hm(at(baseline(true), 6))} kota + kumpul; Markas 10 ${n2(at(baseline(false), 10) / DAY)} hari kota saja dan ${n2(at(baseline(true), 10) / DAY)} hari kota + kumpul.`,
    '',
    '### Grid tuas (strategi a)',
    '',
    table(
      ['Varian', 'Builder Markas 6 / 10', 'Gatherer Markas 6 / 10', 'Raider Markas 6 / 10', 'Produksi b / g / r', 'Ditolak g / r', 'Separuh atas Markas 7: raider / gatherer'],
      grid.map((g) => {
        const by = (p: SurvivorProfile) => g.runs.find((r) => r.profile === p)!;
        const s7 = stageRows(g.params)[1]!;
        return [
          g.label,
          `${signed(faster(by('builder'), 6))} / ${signed(faster(by('builder'), 10))}`,
          `${signed(faster(by('gatherer'), 6))} / ${signed(faster(by('gatherer'), 10))}`,
          `${signed(faster(by('raider'), 6))} / ${signed(faster(by('raider'), 10))}`,
          (['builder', 'gatherer', 'raider'] as const).map((p) => signed(by(p).result.survivors!.productionUplift)).join(' / '),
          `${pct(rejectedShare(by('gatherer')))} / ${pct(rejectedShare(by('raider')))}`,
          `${n2(s7.raiderDays)} / ${n2(s7.gathererDays)} hari`,
        ];
      }),
    ),
    '',
    '### Temuan',
    '',
    '- Bonus produksi Penyintas (+5–11% rata-rata waktu) terpakai untuk membayar Pondok, yang juga memakan slot antrean. Waktu ke Markas 6 dan Markas 10 tidak pernah turun lebih dari 10% di varian mana pun. Dengan Pondok berbiaya penuh, progres malah lebih lambat sampai ±15%, karena pemain di simulasi selalu menaikkan Pondok begitu kedatangan alami berhenti.',
    '- Pondok ×0,5 dan sumber ×0,75 membuat perlambatannya kecil (0–6%), penolakan hampir hilang, dan separuh atas kapasitas terisi dalam ±1,4–2 hari untuk kedua profil.',
    '- Kedatangan alami tiap 3 jam mengisi separuh bawah kapasitas dalam setengah sampai dua hari, tergantung level Pondok. Builder hanya mendapat Penyintas dari sini, jadi bonusnya paling kecil.',
    '- Raider di simulasi ini tidak menghitung hadiah sumber daya kamp (hanya Penyintas), jadi waktu Markas raider = kota saja. Rasio pendapatan raider ÷ gatherer (laporan 11B-1c) tidak berubah karena bonus produksi sama untuk keduanya. Pengurangan waktu latih/rawat (−5% per pekerja) tidak menambah laju serangan, karena serangan dibatasi stamina.',
  ].join('\n');
}
