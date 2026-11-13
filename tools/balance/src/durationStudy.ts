import {
  CAMPS,
  expectedCampChests,
  expectedLootSpeedupSeconds,
  healingDurationMs,
  RESOURCE_KEYS,
  speedupSeconds,
  STARTER_PACK,
  trainingDurationMs,
  upgradeCost,
  upgradeDurationMs,
  warehouseCapacity,
  type BuildingKey,
  type ResourceAmounts,
  type Tier,
  type UnitType,
} from '@nusantarax/shared';
import { hm } from './format';
import {
  curveCosts,
  curveDurations,
  curveMultiplier,
  simulateQueues,
  type CostCurve,
  type CostFn,
  type DurationCurve,
  type DurationFn,
  type QueueSimResult,
} from './sim/queues';

/**
 * Phase 11B-1b — duration (and cost) study, what-if only: no game number changes. Prints the tables
 * of the proposals for the plan: scenarios a/b/c, a comparison of P1 / P4 / P5, durations and costs
 * per level, training and healing, fortress recovery, the first 30 minutes of a new player, the
 * warehouse, gathering and camp rewards against the new costs, TIME_SCALE test times and the
 * speedup budget.   npm run balance -- --duration-study [--out file.md]
 */

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const PRODUCTION = ['ash_farm', 'obsidian_mine', 'sulfur_refinery', 'geothermal_well'] as const;
const ALL: readonly BuildingKey[] = ['hq', 'warehouse', 'barracks', 'field_hospital', ...PRODUCTION];
const prodExtra = (f: number) => ({ ash_farm: f, obsidian_mine: f, sulfur_refinery: f, geothermal_well: f });

export interface Proposal {
  name: string;
  label: string;
  duration: DurationCurve;
  cost?: CostCurve;
}

/** P1: durations only — ×1 up to level 3, ×60 at level 10, production instances ×3 more. */
export const PROPOSAL_P1: Proposal = { name: 'P1', label: 'durasi ×60 di lv10 (lv1–3 tetap), produksi ×3', duration: { keepUpTo: 3, atTen: 60, extra: prodExtra(3) } };
/** P4: P1 with the HQ at ×0.4. */
export const PROPOSAL_P4: Proposal = { name: 'P4', label: 'P1 dengan Markas ×0,4', duration: { keepUpTo: 3, atTen: 60, extra: { ...prodExtra(3), hq: 0.4 } } };
/**
 * P5 (recommended, 2026-11-13): costs ×1 up to level 5 rising to ×4.5 at level 10 (every building,
 * production tables included); durations ×1 up to level 5 rising to ×30 at level 10 with a flatter
 * shape (0.5: the middle levels take a larger share), production instances ×6 more.
 */
export const PROPOSAL_P5: Proposal = {
  name: 'P5',
  label: 'biaya ×4,5 dan durasi ×30 di lv10 (lv1–5 tetap), produksi ×6',
  duration: { keepUpTo: 5, atTen: 30, shape: 0.5, extra: prodExtra(6) },
  cost: { keepUpTo: 5, atTen: 4.5 },
};
export const PROPOSALS = [PROPOSAL_P1, PROPOSAL_P4, PROPOSAL_P5];
/** Training and healing multipliers (agreed 2026-11-13, D2). */
export const MILITARY_PROPOSAL = { training: 4, healing: 3 };
export const FREE_FINISH_MS = 5 * MIN;

/** Speedup game ms per day of an active player from the 11B-1 sources (assumptions in the text). */
export function speedupSources() {
  const camps = 8 * expectedCampChests(3) * expectedLootSpeedupSeconds('chest_ash') * 1000;
  const material = 3 * expectedLootSpeedupSeconds('chest_ember') * 1000;
  const starter = (speedupSeconds(STARTER_PACK) * 1000) / 7;
  const sources11b = camps + material + starter;
  return { camps, material, starter, sources11b, designTotal: sources11b / 0.4 };
}

export interface ScenarioSet {
  a: QueueSimResult;
  b: QueueSimResult;
  c: QueueSimResult;
  budgetPerDay: number;
}

const fnsOf = (p: Proposal | null): { durationMs?: DurationFn; cost?: CostFn } =>
  p ? { durationMs: curveDurations(p.duration), ...(p.cost ? { cost: curveCosts(p.cost) } : {}) } : {};

/** a: 1 queue, no items · b: 2 queues + free finish · c: b + speedup budget (capped at 20% of daily build time). */
export function scenarios(p: Proposal | null, withGather: boolean): ScenarioSet {
  const f = fnsOf(p);
  const a = simulateQueues({ queues: 1, withGather, ...f });
  const b = simulateQueues({ queues: 2, withGather, ...f, freeFinishMs: FREE_FINISH_MS });
  const budgetPerDay = Math.min(speedupSources().designTotal, 0.2 * b.buildMsPerDay);
  const c = simulateQueues({ queues: 2, withGather, ...f, freeFinishMs: FREE_FINISH_MS, speedupPerDayMs: budgetPerDay });
  return { a, b, c, budgetPerDay };
}

const pct = (x: number) => `${Math.round(x * 100)}%`;
const at = (r: QueueSimResult, hq: number) => {
  const m = r.milestones.find((x) => x.hq === hq);
  return m ? hm(m.reachedAtMs) : '—';
};
const dur = (ms: number) => (ms < MIN ? `${Math.round(ms / 1000)} d` : hm(ms));
const days = (ms: number) => `${(ms / DAY).toFixed(1).replace('.', ',')} h`;
const num = (n: number) => Math.round(n).toLocaleString('id-ID');
const total = (a: ResourceAmounts) => RESOURCE_KEYS.reduce((s, r) => s + a[r], 0);

function scenarioTable(title: string, p: Proposal | null): string[] {
  const lines = [`### ${title}`, '', '| Varian | Skenario | Markas lv5 | Markas lv6 | Markas lv10 | Tunggu antrean | Tunggu sumber daya | vs a |', '|---|---|---|---|---|---|---|---|'];
  for (const withGather of [false, true]) {
    const s = scenarios(p, withGather);
    for (const [name, r] of [['a', s.a], ['b', s.b], ['c', s.c]] as const) {
      lines.push(
        `| ${withGather ? 'kota + kumpul' : 'kota saja'} | ${name} | ${at(r, 5)} | ${at(r, 6)} | ${at(r, 10)} | ${pct(r.queueMs / r.totalMs)} | ${pct(r.resourceMs / r.totalMs)} | ${name === 'a' ? '—' : `${pct(1 - r.totalMs / s.a.totalMs)} lebih cepat`} |`,
      );
    }
    lines.push(`| ${withGather ? 'kota + kumpul' : 'kota saja'} | anggaran c | ${hm(s.budgetPerDay)} percepatan per hari | | | | | |`);
  }
  return [...lines, ''];
}

/** One line per proposal against the agreed targets (2026-11-13). */
function comparison(): string[] {
  const lines = [
    '| | Markas lv10 c, kota saja (sasaran 3–4 h) | Markas lv10 c, kota + kumpul (≥ 2,5 h) | Antrean c, kota saja (40–60%) | Antrean c, kota + kumpul (50–70%) | c vs a, kota saja (15–35%) | c vs a, kota + kumpul (15–35%) | Satu upgrade Markas lv10 (12–18 j) | Biaya lv10 |',
    '|---|---|---|---|---|---|---|---|---|',
  ];
  for (const p of [null, ...PROPOSALS]) {
    const c = scenarios(p, false);
    const g = scenarios(p, true);
    const hq10 = p ? curveDurations(p.duration)('hq', 10) : upgradeDurationMs('hq', 10, null, 1);
    lines.push(
      `| ${p ? p.name : 'sekarang'} | ${days(c.c.totalMs)} | ${days(g.c.totalMs)} | ${pct(c.c.queueMs / c.c.totalMs)} | ${pct(g.c.queueMs / g.c.totalMs)} | ${pct(1 - c.c.totalMs / c.a.totalMs)} | ${pct(1 - g.c.totalMs / g.a.totalMs)} | ${hm(hq10)} | ×${p?.cost ? curveMultiplier(p.cost, 10).toFixed(1) : '1'} |`,
    );
  }
  return [...lines, ''];
}

function curveTable(p: Proposal): string[] {
  const levels = Array.from({ length: 10 }, (_, i) => i + 1);
  return [
    `| Level | ${levels.join(' | ')} |`,
    `|---|${'---|'.repeat(10)}`,
    `| Pengali durasi | ${levels.map((l) => `×${curveMultiplier(p.duration, l).toFixed(1)}`).join(' | ')} |`,
    `| Pengali biaya | ${levels.map((l) => `×${p.cost ? curveMultiplier(p.cost, l).toFixed(2) : '1'}`).join(' | ')} |`,
    '',
    `Bangunan produksi: durasi × ${p.duration.extra?.ash_farm ?? 1} lagi${p.duration.extra?.hq ? `; Markas × ${p.duration.extra.hq}` : ''}.`,
    '',
  ];
}

function durationTable(p: Proposal): string[] {
  const d = curveDurations(p.duration);
  const head = [`| Bangunan | Lv | Durasi sekarang | Durasi ${p.name} | Biaya sekarang (total 4 sumber daya) | Biaya ${p.name} |`, '|---|---|---|---|---|---|'];
  const cost = p.cost ? curveCosts(p.cost) : upgradeCost;
  const rows: string[] = [];
  for (const key of ALL) {
    for (let l = 1; l <= 10; l++) rows.push(`| ${key} | ${l} | ${dur(upgradeDurationMs(key, l, null, 1))} | ${dur(d(key, l))} | ${num(total(upgradeCost(key, l)))} | ${num(total(cost(key, l)))} |`);
    const sum = (f: (l: number) => number) => Array.from({ length: 10 }, (_, i) => f(i + 1)).reduce((s, x) => s + x, 0);
    rows.push(
      `| **${key} total 1→10** | | **${dur(sum((l) => upgradeDurationMs(key, l, null, 1)))}** | **${dur(sum((l) => d(key, l)))}** | **${num(sum((l) => total(upgradeCost(key, l))))}** | **${num(sum((l) => total(cost(key, l))))}** |`,
    );
  }
  return [...head, ...rows, ''];
}

function militaryTables(): string[] {
  const types: UnitType[] = ['infantry', 'vehicle', 'artillery', 'scout'];
  const lines = ['| Unit | Tier | Latih 100 sekarang | Latih 100 usulan | Rawat 100 sekarang | Rawat 100 usulan |', '|---|---|---|---|---|---|'];
  for (const u of types)
    for (const tier of [1, 2, 3] as Tier[]) {
      if (u === 'scout' && tier > 1) continue;
      const t = trainingDurationMs(u, tier, 100, 1);
      const h = healingDurationMs([{ unitType: u, tier, count: 100 }], 1);
      lines.push(`| ${u} | T${tier} | ${dur(t)} | ${dur(t * MILITARY_PROPOSAL.training)} | ${dur(h)} | ${dur(h * MILITARY_PROPOSAL.healing)} |`);
    }
  lines.push('');
  const cases = [
    { who: 'Penyerang kalah (rugi 600 T2: 360 gugur, 240 luka)', dead: 360, wounded: 240 },
    { who: 'Garnisun kalah (rugi 600 T2: 240 gugur, 360 luka)', dead: 240, wounded: 360 },
    { who: 'Kekalahan besar (rugi 1.500 T2: 900 gugur, 600 luka)', dead: 900, wounded: 600 },
  ];
  lines.push('| Kasus (campuran Infanteri/Kendaraan/Artileri T2) | Latih ulang sekarang | Sembuh sekarang | Pulih sekarang | Latih ulang usulan | Sembuh usulan | Pulih usulan |', '|---|---|---|---|---|---|---|');
  const mix = (n: number, f: (u: UnitType, c: number) => number) => f('infantry', Math.round(n * 0.5)) + f('vehicle', Math.round(n * 0.25)) + f('artillery', Math.round(n * 0.25));
  for (const c of cases) {
    const train = mix(c.dead, (u, n) => trainingDurationMs(u, 2, n, 1));
    const heal = mix(c.wounded, (u, n) => healingDurationMs([{ unitType: u, tier: 2, count: n }], 1));
    lines.push(
      `| ${c.who} | ${dur(train)} | ${dur(heal)} | ${dur(Math.max(train, heal))} | ${dur(train * MILITARY_PROPOSAL.training)} | ${dur(heal * MILITARY_PROPOSAL.healing)} | ${dur(Math.max(train * MILITARY_PROPOSAL.training, heal * MILITARY_PROPOSAL.healing))} |`,
    );
  }
  return [...lines, ''];
}

function firstMinutes(p: Proposal): string[] {
  const lines = [`| Waktu | Sekarang (1 antrean, tanpa item) | ${p.name} (2 antrean dari Markas 4, selesai gratis 5 menit, tanpa percepatan) |`, '|---|---|---|'];
  const now = simulateQueues({ queues: 1 });
  const next = simulateQueues({ queues: 2, ...fnsOf(p), freeFinishMs: FREE_FINISH_MS });
  const done = (r: QueueSimResult, from: number, to: number) =>
    r.steps
      // Builds done at minute 0 (free finish) belong to the first row.
      .filter((s) => (from === 0 ? s.doneMs >= 0 : s.doneMs > from) && s.doneMs <= to)
      .map((s) => `${s.key === 'hq' ? 'Markas' : s.key} ${s.toLevel}`)
      .join(', ') || '—';
  for (const [from, to] of [
    [0, 5],
    [5, 10],
    [10, 20],
    [20, 30],
  ] as const)
    lines.push(`| ${from}–${to} m | ${done(now, from * MIN, to * MIN)} | ${done(next, from * MIN, to * MIN)} |`);
  const count = (r: QueueSimResult) => r.steps.filter((s) => s.doneMs <= 30 * MIN).length;
  const fw = (r: QueueSimResult) => {
    const s = r.steps.find((x) => x.doneMs - x.startMs >= 5 * MIN);
    return s ? `${s.key === 'hq' ? 'Markas' : s.key} ${s.toLevel} (mulai menit ${Math.round(s.startMs / MIN)}, ${dur(s.doneMs - s.startMs)})` : '—';
  };
  lines.push('', `Bangunan selesai dalam 30 menit: sekarang ${count(now)}, ${p.name} ${count(next)}.`, `Timer pertama ≥ 5 menit: sekarang ${fw(now)}; ${p.name} ${fw(next)}.`, '');
  return lines;
}

/** Warehouse level whose capacity holds the largest single resource of a cost. */
const warehouseFor = (cost: ResourceAmounts) => {
  const need = Math.max(...RESOURCE_KEYS.map((r) => cost[r]));
  for (let w = 1; w <= 10; w++) if (warehouseCapacity(w) >= need) return w;
  return 11;
};

/** P5 against warehouse, gathering and camp rewards. */
function resourceImpact(p: Proposal): string[] {
  const cost = p.cost ? curveCosts(p.cost) : upgradeCost;
  const out: string[] = ['### Kapasitas Gudang', '', '| Markas lv | Sumber daya terbesar sekarang | Gudang yang dibutuhkan sekarang | Sumber daya terbesar P5 | Gudang yang dibutuhkan P5 |', '|---|---|---|---|---|'];
  for (let l = 5; l <= 10; l++) {
    const now = upgradeCost('hq', l);
    const next = cost('hq', l);
    out.push(`| ${l} | ${num(Math.max(...RESOURCE_KEYS.map((r) => now[r])))} | lv${warehouseFor(now)} | ${num(Math.max(...RESOURCE_KEYS.map((r) => next[r])))} | lv${warehouseFor(next)} |`);
  }
  const nowC = scenarios(null, false).c;
  const nextC = scenarios(p, false).c;
  out.push(
    '',
    `Gudang di akhir jalur (kota saja, skenario c): sekarang lv${nowC.warehouseLevel}, ${p.name} lv${nextC.warehouseLevel}. Pemain menaikkan Gudang sendiri saat biaya berikutnya tidak muat (aturan pemain rajin), jadi Gudang menjadi bagian jalur dan ikut memakan antrean.`,
    '',
  );
  const nowG = scenarios(null, true);
  const nextG = scenarios(p, true);
  const nowCity = scenarios(null, false);
  const nextCity = scenarios(p, false);
  out.push(
    '### Nilai march kumpul',
    '',
    '| | Sekarang | ' + p.name + ' |',
    '|---|---|---|',
    `| Porsi sumber daya dari kumpul (kota + kumpul, c) | ${pct(nowG.c.gathered / (nowG.c.gathered + nowG.c.produced))} | ${pct(nextG.c.gathered / (nextG.c.gathered + nextG.c.produced))} |`,
    `| Markas lv10 lebih cepat karena kumpul (c, kota + kumpul vs kota saja) | ${pct(1 - nowG.c.totalMs / nowCity.c.totalMs)} | ${pct(1 - nextG.c.totalMs / nextCity.c.totalMs)} |`,
    `| Waktu tunggu sumber daya yang tersisa dengan kumpul (c) | ${pct(nowG.c.resourceMs / nowG.c.totalMs)} | ${pct(nextG.c.resourceMs / nextG.c.totalMs)} |`,
    '',
  );
  out.push(
    '### Hadiah kamp terhadap biaya',
    '',
    'Hadiah kamp (total 4 sumber daya) dibanding biaya satu upgrade Markas pada tahap pemain yang menyerang kamp itu (Lombok lv1–3: Markas 4–5; Sumbawa lv3–6: Markas 6–8; Tambora lv5–8: Markas 8–10).',
    '',
    `| Kamp lv | Hadiah | Markas pembanding | Hadiah ÷ biaya Markas sekarang | Hadiah ÷ biaya Markas ${p.name} |`,
    '|---|---|---|---|---|',
  );
  const vs: [number, number][] = [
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
  for (const [camp, hq] of vs) {
    const reward = total(CAMPS.reward[camp - 1] as ResourceAmounts);
    out.push(`| ${camp} | ${num(reward)} | Markas ${hq} | ${(reward / total(upgradeCost('hq', hq))).toFixed(2)} | ${(reward / total(cost('hq', hq))).toFixed(2)} |`);
  }
  out.push('');
  return out;
}

export function durationStudy(): string {
  const src = speedupSources();
  const out: string[] = ['# Studi durasi dan biaya Fase 11B-1b (hasil `npm run balance -- --duration-study`)', ''];
  out.push('## Perbandingan ringkas', '', ...comparison());
  out.push(
    '## Anggaran percepatan (per hari waktu game, pemain aktif)',
    '',
    `- Kamp: 8 kemenangan per hari di level 3 × ${expectedCampChests(3).toFixed(2)} peti × ${hm(expectedLootSpeedupSeconds('chest_ash') * 1000)} = ${hm(src.camps)}`,
    `- Material Letusan: 3 Peti Bara per hari × ${hm(expectedLootSpeedupSeconds('chest_ember') * 1000)} = ${hm(src.material)}`,
    `- Paket awal dibagi 7 hari: ${hm(src.starter)}`,
    `- Sumber 11B: ${hm(src.sources11b)}; rancangan total (11B = 40%, quest 11E = 60%): ${hm(src.designTotal)}; dibatasi 20% dari waktu bangun harian.`,
    '',
  );
  out.push(...scenarioTable('Sekarang', null));
  for (const p of PROPOSALS) out.push(...scenarioTable(`${p.name}: ${p.label}`, p));
  out.push(`## Kurva ${PROPOSAL_P5.name}`, '', ...curveTable(PROPOSAL_P5));
  out.push(`## Durasi dan biaya per level (sekarang → ${PROPOSAL_P5.name})`, '', ...durationTable(PROPOSAL_P5));
  out.push(`## Durasi per level P1 (pembanding)`, '', ...durationTable(PROPOSAL_P1).map((l) => l.replace(/\| [\d.]+ \| [\d.]+ \|$/, '| | |')));
  out.push(`## Dampak biaya ${PROPOSAL_P5.name}`, '', ...resourceImpact(PROPOSAL_P5));
  out.push(`## Latih dan rawat (latih ×${MILITARY_PROPOSAL.training}, rawat ×${MILITARY_PROPOSAL.healing})`, '', ...militaryTables());
  out.push('## 30 menit pertama pemain baru', '', ...firstMinutes(PROPOSAL_P5));
  out.push('## Waktu nyata pengujian sampai Markas lv10 (skenario c)', '', '| TIME_SCALE | P1 kota saja | P1 kota + kumpul | P5 kota saja | P5 kota + kumpul |', '|---|---|---|---|---|');
  const p1 = [scenarios(PROPOSAL_P1, false).c.totalMs, scenarios(PROPOSAL_P1, true).c.totalMs];
  const p5 = [scenarios(PROPOSAL_P5, false).c.totalMs, scenarios(PROPOSAL_P5, true).c.totalMs];
  for (const ts of [1, 10, 30, 60, 120]) out.push(`| ${ts} | ${hm((p1[0] as number) / ts)} | ${hm((p1[1] as number) / ts)} | ${hm((p5[0] as number) / ts)} | ${hm((p5[1] as number) / ts)} |`);
  out.push('', `(Sekarang: ${hm(scenarios(null, false).a.totalMs / 10)} nyata di TIME_SCALE 10, kota saja, 1 antrean.) Satu hari waktu game = ${hm(DAY / 10)} nyata di TIME_SCALE 10.`, '');
  return out.join('\n');
}
