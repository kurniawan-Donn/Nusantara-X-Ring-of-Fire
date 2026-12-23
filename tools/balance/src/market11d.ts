import { MARKET, QUEUES, RESOURCE_KEYS, STAMINA, campReward, type MarketParams, type ResourceAmounts, type ZoneKey } from '@nusantarax/shared';
import { n0, n1, n2, pct, RESOURCE_NAME, table } from './format';
import { gatherCycle, stageForHq } from './sim/gather';
import { evaluateVariant } from './sim/profiles';
import { VARIANT_B } from './stamina11c';
import { simulateQueues, type QueueSimOptions, type QueueSimResult } from './sim/queues';
import { scenarioCItems, CURRENT_SOURCES } from './sim/speedupBudget';
import { CONFIG_SURVIVORS, LODGE_RULE, raiderCampLevel, type SurvivorProfile } from './sim/survivors';
import { scenarios11b2 } from './speedup11b2';

/**
 * "Fase 11D: Pasar Bara": three Market candidates in the city simulation of 11B-2 scenario c with
 * survivors (candidate C), per profile; the trade rule of the approved plan ("only when the goal
 * waits on ONE resource") against the what-if "bottleneck" rule; the targets of the brief.
 * Nothing here changes the config.
 */

const DAY = 24 * 3_600_000;
export const valueOf = (amounts: ResourceAmounts, values: ResourceAmounts) => RESOURCE_KEYS.reduce((a, k) => a + amounts[k] * values[k], 0);
const HOUR = 3_600_000;
const FREE = QUEUES.freeFinishSeconds * 1000;
export type MarketRule = 'single' | 'bottleneck';

export interface MarketCandidate {
  id: 'K' | 'S' | 'L';
  label: string;
  unlockHqLevel: number;
  valuesLabel: string;
  params: MarketParams;
}

/** Fee table: linear from lv1 to lv10, 3 decimals. */
export const linearFees = (lv1: number, lv10: number) => Array.from({ length: 10 }, (_, i) => +(lv1 + ((lv10 - lv1) * i) / 9).toFixed(3));
/** Quota table: geometric from lv1 to lv10, rounded to 10. */
export const geometricQuotas = (lv1: number, lv10: number) => Array.from({ length: 10 }, (_, i) => Math.round((lv1 * (lv10 / lv1) ** (i / 9)) / 10) * 10);

/** Base values (plan 0.3): (A) production price, (C) geometric mean of A and B, (D) geometric mean of A and C. */
export const VALUES = {
  A: { food: 1, obsidian: 0.7, sulfur: 3.18, geothermal: 22.55 },
  C: { food: 1, obsidian: 0.78, sulfur: 0.71, geothermal: 3.07 },
  D: { food: 1, obsidian: 0.74, sulfur: 1.5, geothermal: 8.3 },
} as const satisfies Record<string, ResourceAmounts>;

export const CANDIDATES: readonly MarketCandidate[] = [
  { id: 'K', label: 'Konservatif', unlockHqLevel: 5, valuesLabel: '(C) geometris A·B', params: { values: VALUES.C, feeByLevel: linearFees(0.4, 0.25), dailyQuotaByLevel: geometricQuotas(2500, 50000) } },
  { id: 'S', label: 'Sedang', unlockHqLevel: 5, valuesLabel: '(D) geometris A·C', params: { values: VALUES.D, feeByLevel: linearFees(0.3, 0.15), dailyQuotaByLevel: geometricQuotas(4000, 80000) } },
  { id: 'L', label: 'Longgar', unlockHqLevel: 4, valuesLabel: '(A) harga produksi', params: { values: VALUES.A, feeByLevel: linearFees(0.25, 0.1), dailyQuotaByLevel: geometricQuotas(6000, 140000) } },
];

const PROFILES: readonly { profile: SurvivorProfile; label: string }[] = [
  { profile: 'builder', label: 'builder (kota saja)' },
  { profile: 'gatherer', label: 'gatherer (kota + kumpul)' },
  { profile: 'raider', label: 'raider (kota + hadiah kamp)' },
];

const zoneOf = (hq: number): ZoneKey => (hq >= 9 ? 'tambora' : hq >= 6 ? 'sumbawa_west' : 'lombok_west');
/** Raider camp rewards per game hour: stamina regen ÷ attack cost × reward (profile of 11B-1c/11C). */
export function raidIncomePerHour(hq: number): ResourceAmounts {
  const level = raiderCampLevel(hq);
  const attacks = STAMINA.regenPerHour / (STAMINA.campAttackCost[level - 1] ?? Infinity);
  const reward = campReward(level, zoneOf(hq));
  return Object.fromEntries(RESOURCE_KEYS.map((k) => [k, reward[k] * attacks])) as ResourceAmounts;
}

function options(profile: SurvivorProfile, survivors: boolean): QueueSimOptions {
  return {
    queues: 2,
    withGather: profile === 'gatherer',
    freeFinishMs: FREE,
    items: scenarioCItems(CURRENT_SOURCES, scenarios11b2().buildPerDayS),
    ...(profile === 'raider' ? { extraIncome: raidIncomePerHour } : {}),
    ...(survivors ? { survivors: { params: CONFIG_SURVIVORS, profile, reserveIdle: 0, priority: 'scarcest' as const, ...LODGE_RULE } } : {}),
  };
}

const cache = new Map<string, QueueSimResult>();
/** One run: a profile, with or without survivors, with a candidate and rule or without the Market. */
export function marketRun(profile: SurvivorProfile, survivors: boolean, candidate: MarketCandidate | null, rule: MarketRule = 'bottleneck'): QueueSimResult {
  const key = `${profile}|${survivors}|${candidate?.id ?? '-'}|${candidate ? rule : '-'}`;
  let r = cache.get(key);
  if (!r) {
    const base = options(profile, survivors);
    r = simulateQueues(candidate ? { ...base, market: { params: candidate.params, unlockHqLevel: candidate.unlockHqLevel, rule } } : base);
    cache.set(key, r);
  }
  return r;
}

export const reachedAt = (r: QueueSimResult, hq: number) => r.milestones.find((m) => m.hq === hq)?.reachedAtMs ?? NaN;
/** How much sooner HQ `hq` comes than in `ref` (positive = faster). */
export const fasterThan = (r: QueueSimResult, ref: QueueSimResult, hq: number) => 1 - reachedAt(r, hq) / reachedAt(ref, hq);
const income = (r: QueueSimResult) => r.produced + r.gathered + r.extraIncome + r.market.received;
export const marketShare = (r: QueueSimResult) => r.market.received / income(r);
export function waitShares(r: QueueSimResult): ResourceAmounts {
  const total = RESOURCE_KEYS.reduce((a, k) => a + r.waitByResource[k], 0);
  return Object.fromEntries(RESOURCE_KEYS.map((k) => [k, total > 0 ? r.waitByResource[k] / total : 0])) as ResourceAmounts;
}
const days = (r: QueueSimResult) => reachedAt(r, 10) / DAY;
export const incomePerDay = (r: QueueSimResult) => income(r) / days(r);
export const survivorsPerDay = (r: QueueSimResult) => ((r.survivors?.natural ?? 0) + (r.survivors?.activity ?? 0)) / days(r);
/** Survivor benefit: time-weighted production with workers ÷ without − 1 (the 11C measure), same Market. */
export const survivorBenefit = (profile: SurvivorProfile, c: MarketCandidate | null, rule: MarketRule = 'bottleneck') =>
  marketRun(profile, true, c, rule).survivors?.productionUplift ?? 0;
/** HQ 10 sooner with survivors than without, same Market (information next to the benefit). */
export const survivorHq10Gain = (profile: SurvivorProfile, c: MarketCandidate | null, rule: MarketRule = 'bottleneck') =>
  fasterThan(marketRun(profile, true, c, rule), marketRun(profile, false, c, rule), 10);

/**
 * Raider ÷ gatherer income from outside the city per stage (11B-1c variant B = the config: net camp
 * income after losses within stamina, every march gathering), in units and valued with a candidate's values (camp rewards at
 * their mix, gathering split evenly over the stage's resources).
 */
export function incomeRatioRows(values: ResourceAmounts | null) {
  return evaluateVariant(VARIANT_B).stages.map((row) => {
    if (!values) return { hq: row.stage.hq, label: row.stage.label, ratio: row.ratio };
    const reward = campReward(row.best.level, row.stage.zone);
    const rewardUnits = RESOURCE_KEYS.reduce((a, k) => a + reward[k], 0);
    const campPerUnit = valueOf(reward, values) / rewardUnits;
    const stage = stageForHq(row.stage.hq);
    const gatherPerUnit = stage.resources.reduce((a, r) => a + values[r], 0) / stage.resources.length;
    return { hq: row.stage.hq, label: row.stage.label, ratio: (row.ratio * campPerUnit) / gatherPerUnit };
  });
}

const signed = (v: number) => `${v >= 0 ? '+' : '−'}${(Math.abs(v) * 100).toFixed(1).replace('.', ',')}%`;
const hrs = (ms: number) => `${n1(ms / HOUR)} j`;

/** Gathering and camp hunting per game hour by stage, in units and valued with a candidate's values. */
export function outsideValueRows(values: ResourceAmounts) {
  return [4, 6, 8, 10].map((hq) => {
    const stage = stageForHq(hq);
    const g = gatherCycle(stage.troops, stage.pointLevel).perHour;
    const gatherValue = (g * stage.resources.reduce((a, r) => a + values[r], 0)) / stage.resources.length;
    const camp = raidIncomePerHour(hq);
    return { hq, gatherUnits: g, gatherValue, campUnits: RESOURCE_KEYS.reduce((a, k) => a + camp[k], 0), campValue: valueOf(camp, values) };
  });
}

export interface TargetCheck {
  candidate: MarketCandidate;
  rule: MarketRule;
  hq10Max: number;
  foodMin: number;
  foodMax: number;
  /** Food share of the wait per profile (the raider left the 50–65% band with the 11F camp mix). */
  food: Record<SurvivorProfile, number>;
  shareMax: number;
  incomeRatio: [number, number];
  survivorRatio: number;
  benefitKept: number;
}

/** The brief's targets for one candidate and rule, over the three profiles. */
export function targetCheck(c: MarketCandidate, rule: MarketRule): TargetCheck {
  const runs = PROFILES.map((p) => ({ p: p.profile, r: marketRun(p.profile, true, c, rule), ref: marketRun(p.profile, true, null) }));
  const food = runs.map((x) => waitShares(x.r).food);
  const raider = runs.find((x) => x.p === 'raider')!.r;
  const gatherer = runs.find((x) => x.p === 'gatherer')!.r;
  const benefit = PROFILES.map((p) => survivorBenefit(p.profile, c, rule) / survivorBenefit(p.profile, null));
  return {
    candidate: c,
    rule,
    hq10Max: Math.max(...runs.map((x) => fasterThan(x.r, x.ref, 10))),
    foodMin: Math.min(...food),
    foodMax: Math.max(...food),
    food: Object.fromEntries(runs.map((x) => [x.p, waitShares(x.r).food])) as Record<SurvivorProfile, number>,
    shareMax: Math.max(...runs.map((x) => marketShare(x.r))),
    incomeRatio: [Math.min(...incomeRatioRows(c.params.values).map((x) => x.ratio)), Math.max(...incomeRatioRows(c.params.values).map((x) => x.ratio))],
    survivorRatio: survivorsPerDay(raider) / survivorsPerDay(gatherer),
    benefitKept: Math.min(...benefit),
  };
}

export const TARGETS = { hq10Max: 0.1, foodMin: 0.5, foodMax: 0.65, shareMax: 0.15, ratioMin: 0.8, ratioMax: 1.2, benefitKept: 0.7 } as const;
export function meetsTargets(t: TargetCheck) {
  return {
    hq10: t.hq10Max <= TARGETS.hq10Max,
    food: t.foodMin >= TARGETS.foodMin && t.foodMax <= TARGETS.foodMax,
    share: t.shareMax <= TARGETS.shareMax,
    survivorRatio: t.survivorRatio >= TARGETS.ratioMin && t.survivorRatio <= TARGETS.ratioMax,
    incomeRatio: t.incomeRatio[0] >= TARGETS.ratioMin && t.incomeRatio[1] <= TARGETS.ratioMax,
    benefit: t.benefitKept >= TARGETS.benefitKept,
  };
}

const ok = (b: boolean) => (b ? '✓' : '✗');

export function marketSection11d(): string {
  const out: string[] = [];
  out.push(
    '## Fase 11D: Pasar Bara',
    '',
    'Simulasi kota skenario c 11B-2 (aturan antrean nyata, item percepatan) dengan Penyintas kandidat C, pemain rajin per profil. Pasar dibangun begitu plotnya terbuka lalu dijaga di Markas − 2. Saat pilihan berikutnya menunggu sumber daya, pemain menukar jumlah minimum dari kelebihan terbesar (nilai), menyisakan biaya pilihan itu dan Markas berikutnya, dalam kuota hari game dan kapasitas Gudang (rumus `checkTrade` shared). Raider mendapat hadiah kamp per jam (isi ulang stamina ÷ biaya serang × hadiah kamp level profil 11C), sehingga acuan 11C di bagian ini untuk raider sudah memuat hadiah kamp. Acuan 11B-2 = tanpa Penyintas, tanpa Pasar.',
    '',
    '### Kandidat',
    '',
    table(
      ['', 'Markas pembuka', 'Nilai dasar (Pangan / Obsidian / Sulfur / Geotermal)', 'Biaya lv1 → lv10', 'Kuota/hari game lv1 → lv10 (nilai)'],
      CANDIDATES.map((c) => [
        `**${c.label}**`,
        String(c.unlockHqLevel),
        `${c.valuesLabel}: ${RESOURCE_KEYS.map((k) => n2(c.params.values[k])).join(' / ')}`,
        `${pct(c.params.feeByLevel[0]!)} → ${pct(c.params.feeByLevel[9]!)}`,
        `${n0(c.params.dailyQuotaByLevel[0]!)} → ${n0(c.params.dailyQuotaByLevel[9]!)}`,
      ]),
    ),
    '',
    `Config sekarang (= Sedang): Markas pembuka ${MARKET.unlockHqLevel}, nilai ${RESOURCE_KEYS.map((k) => n2(MARKET.values[k])).join(' / ')}, biaya ${pct(MARKET.feeByLevel[0]!)} → ${pct(MARKET.feeByLevel[9]!)}, kuota ${n0(MARKET.dailyQuotaByLevel[0]!)} → ${n0(MARKET.dailyQuotaByLevel[9]!)}.`,
    '',
    '### Temuan utama: aturan tukar',
    '',
    'Rencana yang disetujui (bagian 4) hanya menyarankan tukar kalau tujuan menunggu **satu** sumber daya. Di jalur pemain rajin, Markas dan bangunan produksi hampir selalu kekurangan Pangan **dan** Obsidian sekaligus, jadi aturan itu jarang terpakai di kandidat mana pun. Pembanding "penghambat" (what-if) menukar untuk sumber daya dengan tunggu terlama walaupun sumber daya lain juga kurang (sisanya tetap ditunggu).',
    '',
  );
  const ruleRows: string[][] = [];
  for (const c of CANDIDATES) {
    for (const rule of ['single', 'bottleneck'] as const) {
      const cells = PROFILES.map((p) => {
        const r = marketRun(p.profile, true, c, rule);
        const ref = marketRun(p.profile, true, null);
        return `${signed(fasterThan(r, ref, 10))} · Pasar ${pct(marketShare(r))} · Pangan ${pct(waitShares(r).food)}`;
      });
      ruleRows.push([`${c.label}`, rule === 'single' ? 'satu sumber daya (rencana)' : 'penghambat (dipilih)', ...cells]);
    }
  }
  out.push(table(['Kandidat', 'Aturan', ...PROFILES.map((p) => `${p.label}: Markas 10 vs 11C · porsi Pasar · tunggu Pangan`)], ruleRows), '');
  out.push(
    'Akibatnya: dengan aturan satu sumber daya, sasaran "Pangan 50–65% waktu tunggu" tidak tercapai oleh kandidat mana pun, karena Pasar hampir tidak dipakai. Tabel di bawah memakai aturan **penghambat**, yang dipilih 2026-11-26. `suggestTrade` (shared, dipakai kartu, panel, bot, dan simulasi pengikut) sudah diubah: tujuan boleh kurang lebih dari satu sumber daya, tukar menutup penuh kekurangan sumber daya penghambat (tunggu terlama menurut produksi per jam, `scarcestResource`), dan tetap tidak menjual biaya tujuan dan tujuan sesudahnya.',
    '',
  );

  // Main table: HQ 6 / 10 per profile.
  out.push('### Markas 6 dan 10 per profil (aturan penghambat)', '');
  const mainRows: string[][] = [];
  for (const p of PROFILES) {
    const ref11b = marketRun(p.profile, false, null);
    const ref11c = marketRun(p.profile, true, null);
    mainRows.push([p.label, 'acuan 11B-2', hrs(reachedAt(ref11b, 6)), hrs(reachedAt(ref11b, 10)), '—', '—', '—', '—']);
    mainRows.push([p.label, 'acuan 11C', hrs(reachedAt(ref11c, 6)), hrs(reachedAt(ref11c, 10)), signed(fasterThan(ref11c, ref11b, 10)), '—', '—', '—']);
    for (const c of CANDIDATES) {
      const r = marketRun(p.profile, true, c);
      mainRows.push([
        p.label,
        c.label,
        hrs(reachedAt(r, 6)),
        hrs(reachedAt(r, 10)),
        signed(fasterThan(r, ref11b, 10)),
        signed(fasterThan(r, ref11c, 10)),
        n0(r.market.trades),
        pct(marketShare(r)),
      ]);
    }
  }
  out.push(table(['Profil', 'Varian', 'Markas 6', 'Markas 10', 'Markas 10 vs 11B-2', 'Markas 10 vs 11C', 'Tukar', 'Porsi pendapatan lewat Pasar'], mainRows), '');

  out.push('### Porsi waktu tunggu per sumber daya', '', 'Sumber daya penghambat = yang paling lama ditunggu untuk pilihan yang sedang ditunggu.', '');
  const waitRows: string[][] = [];
  for (const p of PROFILES) {
    for (const [label, r] of [['acuan 11C', marketRun(p.profile, true, null)] as const, ...CANDIDATES.map((c) => [c.label, marketRun(p.profile, true, c)] as const)]) {
      const w = waitShares(r);
      waitRows.push([p.label, label, ...RESOURCE_KEYS.map((k) => pct(w[k]))]);
    }
  }
  out.push(table(['Profil', 'Varian', ...RESOURCE_KEYS.map((k) => RESOURCE_NAME[k])], waitRows), '');

  out.push(
    '### Raider : gatherer',
    '',
    'Pendapatan dari luar kota per jam game (profil 11B-1c varian B = config sekarang: hadiah kamp bersih setelah korban dalam batas stamina, semua march mengumpulkan; sasaran 11B-1c 1–1,5×), dalam unit dan dinilai dengan nilai dasar kandidat (hadiah kamp menurut campurannya, kumpul dibagi rata ke sumber daya tahapnya). Pasar tidak menambah pendapatan dari luar; ia mengubah nilainya karena unit bisa ditukar. Penyintas per hari dari simulasi kota sampai Markas 10 (kedatangan alami + dari aktivitas).',
    '',
  );
  const units = incomeRatioRows(null);
  const valued = CANDIDATES.map((c) => incomeRatioRows(c.params.values));
  out.push(
    table(
      ['Tahap', 'Pendapatan luar: rasio unit (tanpa Pasar)', ...CANDIDATES.map((c) => `Rasio nilai ${c.label}`)],
      units.map((u, i) => [u.label, n2(u.ratio), ...valued.map((v) => n2(v[i]!.ratio))]),
    ),
    '',
  );
  const ratioRows = [null, ...CANDIDATES].map((c) => {
    const raider = marketRun('raider', true, c);
    const gatherer = marketRun('gatherer', true, c);
    return [c ? c.label : 'acuan 11C', n1(survivorsPerDay(gatherer)), n1(survivorsPerDay(raider)), n2(survivorsPerDay(raider) / survivorsPerDay(gatherer))];
  });
  out.push(table(['Varian', 'Penyintas gatherer/hari', 'Penyintas raider/hari', 'Rasio'], ratioRows), '');

  out.push(
    '### Manfaat Penyintas dengan dan tanpa Pasar',
    '',
    'Manfaat = produksi dengan pekerja ÷ tanpa pekerja − 1, rata-rata menurut waktu sampai Markas 10 (ukuran 11C). "Tersisa" = manfaat dengan Pasar ÷ tanpa Pasar. Di bawahnya: Markas 10 lebih cepat dengan Penyintas dibanding tanpa Penyintas (Pasar sama).',
    '',
  );
  const benefitRows = PROFILES.map((p) => {
    const without = survivorBenefit(p.profile, null);
    return [
      p.label,
      `${signed(without)} · Markas 10 ${signed(survivorHq10Gain(p.profile, null))}`,
      ...CANDIDATES.map((c) => `${signed(survivorBenefit(p.profile, c))} (tersisa ${pct(survivorBenefit(p.profile, c) / without)}) · Markas 10 ${signed(survivorHq10Gain(p.profile, c))}`),
    ];
  });
  out.push(table(['Profil', 'Tanpa Pasar', ...CANDIDATES.map((c) => c.label)], benefitRows), '');

  out.push('### Nilai kumpul dan berburu kamp per jam', '', 'Unit per jam game dan nilainya dengan nilai dasar tiap kandidat (satuan nilai Pangan). Pasar tidak mengubah jumlahnya; yang berubah adalah berapa Pangan yang bisa didapat darinya.', '');
  const outRows: string[][] = [];
  for (const row of outsideValueRows(VALUES.A)) {
    const perCand = CANDIDATES.map((c) => outsideValueRows(c.params.values).find((x) => x.hq === row.hq)!);
    outRows.push([
      `Markas ${row.hq}`,
      n0(row.gatherUnits),
      perCand.map((x) => n0(x.gatherValue)).join(' / '),
      n0(row.campUnits),
      perCand.map((x) => n0(x.campValue)).join(' / '),
    ]);
  }
  out.push(table(['Tahap', 'Kumpul unit/jam', `Kumpul nilai/jam (${CANDIDATES.map((c) => c.id).join(' / ')})`, 'Kamp unit/jam', `Kamp nilai/jam (${CANDIDATES.map((c) => c.id).join(' / ')})`], outRows), '');

  out.push('### Sasaran brief', '');
  const checkRows: string[][] = [];
  for (const c of CANDIDATES) {
    for (const rule of ['single', 'bottleneck'] as const) {
      const t = targetCheck(c, rule);
      const m = meetsTargets(t);
      checkRows.push([
        c.label,
        rule === 'single' ? 'satu' : 'penghambat',
        `${ok(m.hq10)} ${signed(t.hq10Max)}`,
        `${ok(m.food)} ${pct(t.foodMin)}–${pct(t.foodMax)}`,
        `${ok(m.share)} ${pct(t.shareMax)}`,
        `${n2(t.incomeRatio[0])}–${n2(t.incomeRatio[1])}`,
        `${ok(m.survivorRatio)} ${n2(t.survivorRatio)}`,
        `${ok(m.benefit)} ${pct(t.benefitKept)}`,
      ]);
    }
  }
  out.push(
    table(['Kandidat', 'Aturan', 'Markas 10 ≤ 10% lebih cepat dari 11C (terbesar)', 'Pangan 50–65% tunggu (min–maks profil)', 'Pasar ≤ 15% pendapatan (terbesar)', 'Raider : gatherer pendapatan luar, nilai (info, lihat catatan)', 'Raider : gatherer Penyintas/hari 0,8–1,2', 'Manfaat Penyintas tersisa ≥ 70% (terkecil)'], checkRows),
    '',
  );
  const rec = targetCheck(CANDIDATES.find((c) => c.id === 'S')!, 'bottleneck');
  const unitRatios = incomeRatioRows(null).map((x) => x.ratio);
  const singleShare = Math.max(...CANDIDATES.map((c) => targetCheck(c, 'single').shareMax));
  out.push(
    '### Catatan dan rekomendasi',
    '',
    `- **Aturan tukar menentukan hasil lebih dari angka kandidat.** Dengan aturan satu sumber daya (rencana), Pasar memberi paling banyak ${pct(singleShare)} pendapatan dan waktu tunggu Pangan builder tetap ±85%, di kandidat mana pun.`,
    `- **Raider : gatherer pendapatan.** Dalam unit, rasionya ${n2(Math.min(...unitRatios))}–${n2(Math.max(...unitRatios))} dan tidak diubah Pasar (Pasar tidak menambah pendapatan dari luar). Angka ini memenuhi sasaran 11B-1c (1–1,5×) tetapi di atas 0,8–1,2 dari brief 11D; sudah begitu sebelum 11D, jadi tidak diubah di sini. Dinilai dengan nilai dasar, rasio turun di Sumbawa/Tambora karena kumpul tahap itu memuat Sulfur dan Geotermal yang bernilai tinggi: Pasar membuat kumpul lebih berharga dibanding kamp. Penyintas per hari tetap seimbang (≈ 1,0).`,
    '- **Kumpul untuk dijual.** Dengan nilai (D) atau (A), satu jam kumpul Geotermal bernilai jauh lebih banyak dari Pangan. Yang membatasi adalah kuota harian (lv10 Sedang: 80.000 nilai per hari game ≈ 9.600 Geotermal). Kuota adalah pengaman utama terhadap "kumpul lalu jual".',
    '- **Pengikut saran** (kartu Pasar + kartu tukar `suggestTrade`): lihat bagian "Saran upgrade". Dengan Pasar, pengikut bisa sedikit lebih lambat dari pemain rajin (paling buruk kota + kumpul + Penyintas Markas 6 ≈ +5%); batasnya diterima 2026-11-26.',
    '',
    `**Dipilih 2026-11-26: Sedang dengan aturan penghambat (sekarang di config; tukar selalu menutup penuh kekurangan sumber daya penghambat).** Saat dipilih, satu-satunya kombinasi yang memenuhi semua sasaran angka. Dengan angka sekarang: Markas 10 paling banyak ${signed(rec.hq10Max)} dari 11C (≤ 10%), Pangan builder ${pct(rec.food.builder)} dan gatherer ${pct(rec.food.gatherer)} waktu tunggu (50–65%), raider ${pct(rec.food.raider)} (di luar sasaran sejak campuran hadiah kamp 11F, 2026-12-23: raider lebih banyak menunggu Obsidian; simulasi lengkap ada di bagian "Fase 11F"), Pasar paling banyak ${pct(rec.shareMax)} pendapatan (≤ 15%), Penyintas raider : gatherer ${n2(rec.survivorRatio)}, manfaat Penyintas tersisa ≥ ${pct(rec.benefitKept)}. Konservatif hampir tidak terasa (Pangan builder tetap 83%); Longgar melewati batas Markas 10 dan porsi Pasar. Kalau aturan satu sumber daya dipertahankan, angka kandidat praktis tidak berpengaruh; pilih Konservatif agar perubahan ekonomi minimal.`,
    '',
  );
  return out.join('\n');
}
