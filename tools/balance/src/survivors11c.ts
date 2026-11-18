import { BUILDINGS, QUEUES, STAMINA, upgradeCost, upgradeDurationMs, type BuildingKey, type ResourceAmounts } from '@nusantarax/shared';
import { hm, n0, n2, pct, table } from './format';
import { simulateQueues, type QueueSimOptions, type QueueSimResult, type SurvivorSim } from './sim/queues';
import { scenarioCItems, CURRENT_SOURCES } from './sim/speedupBudget';
import {
  activityPerDay,
  capacityOf,
  DRAFT_LODGE_BASE,
  DRAFT_SURVIVORS,
  FIRST_BALANCE_LODGE_BASE,
  FIRST_BALANCE_LODGE_RULE,
  FIRST_BALANCE_SURVIVORS,
  LODGE_RULE,
  naturalCapOf,
  PROPOSED_SURVIVORS,
  raiderCampLevel,
  type LodgeRule,
  type SurvivorParams,
  type SurvivorProfile,
} from './sim/survivors';
import { scenarios11b2 } from './speedup11b2';

/**
 * "Fase 11C: Penyintas": the city simulation of 11B-2 scenario c (real queue rules, speedup items)
 * with survivors, per profile and assignment strategy, the source rates per stage, the first balance
 * (2026-11-17) against candidate C (2026-11-18), and the step-by-step causes. Nothing here changes the config.
 */

const FREE = QUEUES.freeFinishSeconds * 1000;
const DAY = 24 * 3_600_000;
const PROFILES: readonly { profile: SurvivorProfile; withGather: boolean; label: string }[] = [
  { profile: 'builder', withGather: false, label: 'builder (kota saja)' },
  { profile: 'gatherer', withGather: true, label: 'gatherer (kota + kumpul)' },
  { profile: 'raider', withGather: false, label: 'raider (kota saja, hadiah kamp tidak dihitung)' },
];

export interface Strategy {
  id: 'a' | 'b';
  reserve: number;
  reserveShare?: number;
  label: string;
}
const STRATEGY_A: Strategy = { id: 'a', reserve: 0, label: 'a (semua ditugaskan)' };
/** Candidate C strategies: (b) keeps a third of the survivors idle as builders. */
const STRATEGIES: readonly Strategy[] = [STRATEGY_A, { id: 'b', reserve: 0, reserveShare: 1 / 3, label: 'b (sisakan 1/3 sebagai tukang)' }];
/** First balance strategies: (b) kept 5 idle. */
const FIRST_BALANCE_STRATEGIES: readonly Strategy[] = [STRATEGY_A, { id: 'b', reserve: 5, label: 'b (sisakan 5 tukang)' }];

const at = (r: QueueSimResult, hq: number) => r.milestones.find((m) => m.hq === hq)?.reachedAtMs ?? NaN;
type LodgeBase = { food: number; obsidian: number };
/** Lodge cost: the config (null), or the Barracks curve scaled to another base (draft, first balance). */
const lodgeCost = (base: LodgeBase | null) => (k: BuildingKey, l: number): ResourceAmounts => {
  if (k !== 'survivor_lodge' || base === null) return upgradeCost(k, l);
  const c = upgradeCost('barracks', l);
  const barracks = BUILDINGS.barracks.baseCost!;
  const r10 = (v: number) => Math.round(v / 10) * 10;
  return { food: r10((c.food * base.food) / barracks.food), obsidian: r10((c.obsidian * base.obsidian) / barracks.obsidian), sulfur: 0, geothermal: r10((c.geothermal * base.obsidian) / barracks.obsidian) };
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
  strategy: Strategy;
  result: QueueSimResult;
  base: QueueSimResult;
}

export interface RunOptions {
  rule?: LodgeRule;
  priority?: SurvivorSim['priority'];
  reassign?: SurvivorSim['reassign'];
  strategies?: readonly Strategy[];
}

/** Candidate C defaults: Lodge ≤ HQ − 1, priority "scarcest for the next HQ", re-planned every hour. */
export function survivorRuns(params: SurvivorParams, lodgeBase: LodgeBase | null, opts: RunOptions = {}): SurvivorRun[] {
  const { rule = LODGE_RULE, priority = 'scarcest', reassign = 'hourly', strategies = STRATEGIES } = opts;
  const out: SurvivorRun[] = [];
  for (const p of PROFILES) {
    for (const s of strategies) {
      const result = simulateQueues({
        ...baseOptions(p.withGather),
        cost: lodgeCost(lodgeBase),
        survivors: { params, profile: p.profile, reserveIdle: s.reserve, ...(s.reserveShare !== undefined ? { reserveShare: s.reserveShare } : {}), priority, reassign, ...rule },
      });
      out.push({ profile: p.profile, withGather: p.withGather, strategy: s, result, base: baseline(p.withGather) });
    }
  }
  return out;
}

let proposalCache: SurvivorRun[] | null = null;
export const proposalRuns = () => (proposalCache ??= survivorRuns(PROPOSED_SURVIVORS, null));
let firstCache: SurvivorRun[] | null = null;
/** The first balance (2026-11-17, commit replaced): Balanced, Lodge up to the HQ, 75/60, +10%, (b) 5 idle. */
export const firstBalanceRuns = () =>
  (firstCache ??= survivorRuns(FIRST_BALANCE_SURVIVORS, FIRST_BALANCE_LODGE_BASE, { rule: FIRST_BALANCE_LODGE_RULE, priority: 'balanced', strategies: FIRST_BALANCE_STRATEGIES }));
let eventsCache: SurvivorRun[] | null = null;
/** Candidate C with the game's "Atur ulang otomatis" (re-plan on events only). */
export const reassignOnEventsRuns = () => (eventsCache ??= survivorRuns(PROPOSED_SURVIVORS, null, { reassign: 'events' }));

export const faster = (r: SurvivorRun, hq: number) => 1 - at(r.result, hq) / at(r.base, hq);
const signed = (v: number) => `${v >= 0 ? '+' : '−'}${pct(Math.abs(v))}`;
const rejectedShare = (r: SurvivorRun) => {
  const sv = r.result.survivors!;
  return sv.offered > 0 ? sv.rejected / sv.offered : 0;
};
const find = (runs: readonly SurvivorRun[], profile: SurvivorProfile, id: Strategy['id']) => runs.find((r) => r.profile === profile && r.strategy.id === id)!;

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

/** Step-by-step from the first balance to candidate C (strategy a), to show where the "tax" came from. */
function causeSteps() {
  const a = { strategies: [STRATEGY_A] };
  return [
    { label: 'Balance pertama: Seimbang, Pondok ≤ Markas, Pondok 75/60, bonus 10%', runs: survivorRuns(FIRST_BALANCE_SURVIVORS, FIRST_BALANCE_LODGE_BASE, { ...a, rule: FIRST_BALANCE_LODGE_RULE, priority: 'balanced' }) },
    { label: '+ Pondok ≤ Markas − 1', runs: survivorRuns(FIRST_BALANCE_SURVIVORS, FIRST_BALANCE_LODGE_BASE, { ...a, priority: 'balanced' }) },
    { label: '+ prioritas "Paling kurang untuk Markas berikutnya"', runs: survivorRuns(FIRST_BALANCE_SURVIVORS, FIRST_BALANCE_LODGE_BASE, a) },
    { label: '+ Pondok 40/30 (±¼ Barak)', runs: survivorRuns(FIRST_BALANCE_SURVIVORS, null, a) },
    { label: '+ bonus 9% = kandidat C', runs: survivorRuns(PROPOSED_SURVIVORS, null, a) },
    { label: 'Kandidat C, tetapi penugasan Seimbang', runs: survivorRuns(PROPOSED_SURVIVORS, null, { ...a, priority: 'balanced' }) },
  ];
}

export function survivorSection11c(): string {
  const runs = proposalRuns();
  const first = firstBalanceRuns();
  const events = reassignOnEventsRuns();
  const stages = stageRows(PROPOSED_SURVIVORS);
  const draftStages = stageRows(DRAFT_SURVIVORS);
  const steps = causeSteps();

  const progressRows = runs.map((r) => {
    const sv = r.result.survivors!;
    const hq6 = sv.atHq.find((x) => x.hq === 6);
    const hq10 = sv.atHq.find((x) => x.hq === 10);
    return [
      PROFILES.find((p) => p.profile === r.profile)!.label,
      r.strategy.label,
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
  const beforeAfterRows = PROFILES.flatMap((p) =>
    (['a', 'b'] as const).map((id) => {
      const before = find(first, p.profile, id);
      const after = find(runs, p.profile, id);
      return [p.label, `${id}`, `${signed(faster(before, 6))} / ${signed(faster(before, 10))}`, `${signed(faster(after, 6))} / ${signed(faster(after, 10))}`, `${signed(before.result.survivors!.productionUplift)} → ${signed(after.result.survivors!.productionUplift)}`];
    }),
  );
  const eventsRows = PROFILES.flatMap((p) =>
    (['a', 'b'] as const).map((id) => {
      const hourly = find(runs, p.profile, id);
      const ev = find(events, p.profile, id);
      return [p.label, id, `${signed(faster(hourly, 6))} / ${signed(faster(hourly, 10))}`, `${signed(faster(ev, 6))} / ${signed(faster(ev, 10))}`];
    }),
  );
  const eventsMaxDiff = Math.max(
    ...events.flatMap((ev) => {
      const h = find(runs, ev.profile, ev.strategy.id);
      return [6, 10].map((hq) => Math.abs(faster(ev, hq) - faster(h, hq)));
    }),
  );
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
  const lodgeCostText = (base: LodgeBase | null) =>
    lodgeLevels
      .map((l) => {
        const c = lodgeCost(base)('survivor_lodge', l);
        return `lv${l} ${n0(c.food + c.obsidian + c.sulfur + c.geothermal)}`;
      })
      .join(' / ');
  const cfgLodge = BUILDINGS.survivor_lodge.baseCost!;

  return [
    '## Fase 11C: Penyintas',
    '',
    `Simulasi kota skenario c 11B-2 (aturan antrean nyata, item percepatan) ditambah Penyintas (\`tools/balance/src/sim/survivors.ts\`, rumus sama dengan \`formulas/survivors.ts\`). Profil: builder (kedatangan alami saja), gatherer (alami + temuan saat kumpul, semua march sepanjang hari), raider (alami + penyelamatan, semua isi ulang stamina di kamp tahapnya). Penugasan memakai \`planAutoAssign\` dengan prioritas "Paling kurang untuk Markas berikutnya" (sumber daya dengan waktu tunggu terlama untuk biaya Markas berikutnya), dihitung ulang setiap jam waktu game. Strategi a: semua ditugaskan; b: sisakan sepertiga sebagai tukang (+1% kecepatan bangun per orang, maks +10%). Aturan pemain: Pondok dinaikkan (sebelum pilihan lain) begitu kedatangan alami berhenti, paling tinggi Markas − 1. Bonus waktu dikunci saat antrean mulai. Pembanding = skenario c 11B-2 tanpa Penyintas. Tanda + = lebih cepat, − = lebih lambat.`,
    '',
    '### Angka final (kandidat C, diputuskan 2026-11-18, sudah di config)',
    '',
    'Kandidat C menggantikan balance pertama (2026-11-17), yang membuat Penyintas terasa seperti pajak: progres ke Markas 6 dan 10 bisa lebih lambat daripada tanpa Penyintas.',
    '',
    table(['Angka', 'Draf rencana', 'Balance pertama (2026-11-17)', 'Final C (config)'], [
      ['Kapasitas Pondok lv1–10', DRAFT_SURVIVORS.lodgeCapacity.join(' / '), FIRST_BALANCE_SURVIVORS.lodgeCapacity.join(' / '), PROPOSED_SURVIVORS.lodgeCapacity.join(' / ')],
      ['Batas kedatangan alami', `${pct(DRAFT_SURVIVORS.naturalShare)} kapasitas`, 'sama', `${pct(PROPOSED_SURVIVORS.naturalShare)} kapasitas`],
      ['Kedatangan alami', `1 tiap ${hm(DRAFT_SURVIVORS.naturalIntervalSeconds * 1000)}`, 'sama', `1 tiap ${hm(PROPOSED_SURVIVORS.naturalIntervalSeconds * 1000)}`],
      ['Bonus produksi per pekerja', pct(DRAFT_SURVIVORS.productionBonusPerWorker), pct(FIRST_BALANCE_SURVIVORS.productionBonusPerWorker), pct(PROPOSED_SURVIVORS.productionBonusPerWorker)],
      ['Penyelamatan per kemenangan kamp lv1–8 (per 100 stamina)', DRAFT_SURVIVORS.rescuePerWin.map((e) => n2(e)).join(' / '), 'sama dengan final', perStamina.join(' / ')],
      ['Temuan saat kumpul', `min(${n2(DRAFT_SURVIVORS.found.maxChance)}, muatan ÷ ${n0(DRAFT_SURVIVORS.found.loadForFull)})`, 'sama dengan final', `min(${n2(PROPOSED_SURVIVORS.found.maxChance)}, muatan ÷ ${n0(PROPOSED_SURVIVORS.found.loadForFull)})`],
      [
        'Biaya Pondok (basis Pangan / Obsidian; total 4 sumber daya)',
        `${DRAFT_LODGE_BASE.food} / ${DRAFT_LODGE_BASE.obsidian} (= Barak): ${lodgeCostText(DRAFT_LODGE_BASE)}`,
        `${FIRST_BALANCE_LODGE_BASE.food} / ${FIRST_BALANCE_LODGE_BASE.obsidian}: ${lodgeCostText(FIRST_BALANCE_LODGE_BASE)}`,
        `${cfgLodge.food} / ${cfgLodge.obsidian} (±¼ Barak): ${lodgeCostText(null)}`,
      ],
      ['Waktu Pondok', `lv1 ${hm(upgradeDurationMs('survivor_lodge', 1, null, 1))}, lv6 ${hm(upgradeDurationMs('survivor_lodge', 6, null, 1))}, lv10 ${hm(upgradeDurationMs('survivor_lodge', 10, null, 1))}`, 'tetap', 'tetap'],
      ['Latih / rawat per pekerja Barak / RS', '−5% / −5%', 'tetap', 'tetap'],
      ['Tukang menganggur', '+1% kecepatan bangun per orang, maks +10%', 'tetap', 'tetap'],
      ['Asumsi simulasi', '—', 'Seimbang, Pondok ≤ Markas, b = sisakan 5', 'Paling kurang untuk Markas berikutnya, Pondok ≤ Markas − 1, b = sisakan 1/3'],
    ]),
    '',
    '### Sebelum dan sesudah (lebih cepat ke Markas 6 / Markas 10)',
    '',
    'Sasaran C: strategi a 2–8% lebih cepat ke Markas 10 untuk ketiga profil dan tidak pernah lebih lambat ke Markas 6; strategi b tidak lebih buruk dari tanpa Penyintas. Gatherer ±0% diterima: progresnya dibatasi antrean bangun (±65% waktu), bukan sumber daya, jadi produksi tambahan tidak mempercepatnya.',
    '',
    table(['Profil', 'Strategi', 'Balance pertama', 'Kandidat C', 'Produksi (rata-rata waktu)'], beforeAfterRows),
    '',
    '### Penyebab, langkah demi langkah (strategi a)',
    '',
    table(
      ['Langkah', 'Builder Markas 6 / 10', 'Gatherer Markas 6 / 10', 'Raider Markas 6 / 10', 'Produksi b / g / r'],
      steps.map((s) => {
        const by = (p: SurvivorProfile) => s.runs.find((r) => r.profile === p)!;
        return [
          s.label,
          `${signed(faster(by('builder'), 6))} / ${signed(faster(by('builder'), 10))}`,
          `${signed(faster(by('gatherer'), 6))} / ${signed(faster(by('gatherer'), 10))}`,
          `${signed(faster(by('raider'), 6))} / ${signed(faster(by('raider'), 10))}`,
          (['builder', 'gatherer', 'raider'] as const).map((p) => signed(by(p).result.survivors!.productionUplift)).join(' / '),
        ];
      }),
    ),
    '',
    '### Sumber per tahap (laju di bawah kapasitas)',
    '',
    'Sasaran: separuh atas kapasitas (di atas batas alami) terisi dalam ±1–2 hari bermain aktif, raider ÷ gatherer 0,8–1,2. Pondok tiap tahap diasumsikan Markas − 1.',
    '',
    table(['Tahap', 'Raider', 'Gatherer', 'Raider ÷ gatherer', 'Alami mengisi separuh bawah'], stageTable(stages)),
    '',
    'Draf rencana untuk pembanding:',
    '',
    table(['Tahap', 'Raider', 'Gatherer', 'Raider ÷ gatherer', 'Alami mengisi separuh bawah'], stageTable(draftStages)),
    '',
    '### Progres, produksi, dan penolakan (kandidat C)',
    '',
    table(['Profil', 'Strategi', 'Markas 5', 'Markas 6', 'Markas 10', 'Produksi (rata-rata waktu)', 'Masuk: alami / kegiatan', 'Ditolak (Pondok penuh)', 'Pondok, Penyintas di Markas 6', 'di Markas 10', 'Tunggu antrean: 11B-2 → 11C'], progressRows),
    '',
    `Acuan 11B-2 skenario c: Markas 6 ${hm(at(baseline(true), 6))} kota + kumpul; Markas 10 ${n2(at(baseline(false), 10) / DAY)} hari kota saja dan ${n2(at(baseline(true), 10) / DAY)} hari kota + kumpul.`,
    '',
    '### "Atur ulang otomatis" (11C-2)',
    '',
    'Asumsi C menghitung ulang penugasan setiap jam. Opsi game "Atur ulang otomatis" menghitung ulang hanya saat Penyintas bertambah, Markas naik level, atau bangunan dengan slot kerja selesai di-upgrade. Simulasi yang sama dengan pemicu itu:',
    '',
    table(['Profil', 'Strategi', 'Tiap jam (asumsi C)', 'Saat kejadian (opsi game)'], eventsRows),
    '',
    `Selisih terbesar ${n2(eventsMaxDiff * 100)} poin persen: hasil opsi ini sama dengan asumsi C, jadi tidak perlu simulasi baru.`,
    '',
    '### Temuan',
    '',
    '- **Penyebab utama "pajak": penugasan Seimbang menyebar pekerja ke sumber daya yang bukan penghambat.** Seimbang membagi pekerja menurut produksi, padahal waktu tunggu Markas berikutnya hampir selalu ditentukan satu sumber daya (sebagian besar Pangan). Bonus di sumber daya lain hanya menumpuk di gudang. Prioritas "Paling kurang untuk Markas berikutnya" menaruh pekerja di sumber daya penghambat, dan itu yang membuat builder dan raider menjadi lebih cepat.',
    '- Aturan Pondok yang agresif (selalu dinaikkan sampai level Markas) dan biaya Pondok ikut memperlambat, karena Pondok bersaing dengan Markas untuk sumber daya dan slot antrean. Pondok ≤ Markas − 1 dan biaya ±¼ Barak menghilangkan sebagian besar beban itu.',
    '- Gatherer tetap ±0%: progresnya dibatasi antrean bangun, bukan sumber daya. Keputusan: diterima (peran gatherer sengaja berbeda).',
    '- Bonus 9% (bukan 10%) menjaga Markas 10 di bawah +10% untuk semua profil. Penolakan karena Pondok penuh tetap 0% di simulasi.',
    '- Raider di simulasi ini tidak menghitung hadiah sumber daya kamp (hanya Penyintas), jadi waktu Markas raider = kota saja. Pengurangan waktu latih/rawat (−5% per pekerja) tidak menambah laju serangan, karena serangan dibatasi stamina.',
  ].join('\n');
}
