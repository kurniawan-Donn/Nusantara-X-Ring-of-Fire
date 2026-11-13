import {
  expectedCampChests,
  expectedLootSpeedupSeconds,
  healingDurationMs,
  speedupSeconds,
  STARTER_PACK,
  trainingDurationMs,
  upgradeDurationMs,
  type BuildingKey,
  type Tier,
  type UnitType,
} from '@nusantarax/shared';
import { hm } from './format';
import { curveDurations, curveMultiplier, simulateQueues, type DurationCurve, type DurationFn, type QueueSimResult } from './sim/queues';

/**
 * Phase 11B-1b — duration study (what-if only; no game number changes). Prints the tables of the
 * duration proposal for the plan: scenarios a/b/c, durations per level, training and healing,
 * fortress recovery, the first 30 minutes of a new player, TIME_SCALE test times and the speedup
 * budget.   npm run balance -- --duration-study
 */

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const PRODUCTION = ['ash_farm', 'obsidian_mine', 'sulfur_refinery', 'geothermal_well'] as const;
const ALL: readonly BuildingKey[] = ['hq', 'warehouse', 'barracks', 'field_hospital', ...PRODUCTION];

/** Recommended proposal (P1): current durations ×1 up to level 3, ×60 at level 10, production instances ×3 more. */
export const PROPOSAL_P1: DurationCurve = { keepUpTo: 3, atTen: 60, extra: { ash_farm: 3, obsidian_mine: 3, sulfur_refinery: 3, geothermal_well: 3 } };
/** Alternative (P4): HQ relatively faster (×0.4) — better balance, HQ 10 in about two days. */
export const PROPOSAL_P4: DurationCurve = { ...PROPOSAL_P1, extra: { ...PROPOSAL_P1.extra, hq: 0.4 } };
/** Training and healing multipliers of the proposal. */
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

/** a: 1 queue, no items · b: 2 queues + free finish · c: b + speedup budget (capped at 20% of daily build time). */
export function scenarios(duration: DurationFn | undefined, withGather: boolean): ScenarioSet {
  const a = simulateQueues({ queues: 1, withGather, durationMs: duration });
  const b = simulateQueues({ queues: 2, withGather, durationMs: duration, freeFinishMs: FREE_FINISH_MS });
  const budgetPerDay = Math.min(speedupSources().designTotal, 0.2 * b.buildMsPerDay);
  const c = simulateQueues({ queues: 2, withGather, durationMs: duration, freeFinishMs: FREE_FINISH_MS, speedupPerDayMs: budgetPerDay });
  return { a, b, c, budgetPerDay };
}

const pct = (x: number) => `${Math.round(x * 100)}%`;
const at = (r: QueueSimResult, hq: number) => {
  const m = r.milestones.find((x) => x.hq === hq);
  return m ? hm(m.reachedAtMs) : '—';
};
const dur = (ms: number) => (ms < MIN ? `${Math.round(ms / 1000)} d` : hm(ms));

function scenarioTable(title: string, duration: DurationFn | undefined): string[] {
  const lines = [`### ${title}`, '', '| Varian | Skenario | Markas lv5 | Markas lv6 | Markas lv10 | Tunggu antrean | Tunggu sumber daya | vs a |', '|---|---|---|---|---|---|---|---|'];
  for (const withGather of [false, true]) {
    const s = scenarios(duration, withGather);
    for (const [name, r] of [['a', s.a], ['b', s.b], ['c', s.c]] as const) {
      lines.push(
        `| ${withGather ? 'kota + kumpul' : 'kota saja'} | ${name} | ${at(r, 5)} | ${at(r, 6)} | ${at(r, 10)} | ${pct(r.queueMs / r.totalMs)} | ${pct(r.resourceMs / r.totalMs)} | ${name === 'a' ? '—' : `${pct(1 - r.totalMs / s.a.totalMs)} lebih cepat`} |`,
      );
    }
    lines.push(`| ${withGather ? 'kota + kumpul' : 'kota saja'} | anggaran c | ${hm(s.budgetPerDay)} percepatan per hari | | | | | |`);
  }
  return [...lines, ''];
}

function durationTable(): string[] {
  const head = ['| Bangunan | Lv | Sekarang | Usulan P1 | Pengali |', '|---|---|---|---|---|'];
  const p1 = curveDurations(PROPOSAL_P1);
  const rows: string[] = [];
  for (const key of ALL) {
    for (let l = 1; l <= 10; l++) {
      const now = upgradeDurationMs(key, l, null, 1);
      const next = p1(key, l);
      rows.push(`| ${key} | ${l} | ${dur(now)} | ${dur(next)} | ×${(next / now).toFixed(1)} |`);
    }
    const sumNow = Array.from({ length: 10 }, (_, i) => upgradeDurationMs(key, i + 1, null, 1)).reduce((s, x) => s + x, 0);
    const sumNext = Array.from({ length: 10 }, (_, i) => p1(key, i + 1)).reduce((s, x) => s + x, 0);
    rows.push(`| **${key} total 1→10** | | **${dur(sumNow)}** | **${dur(sumNext)}** | ×${(sumNext / sumNow).toFixed(1)} |`);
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
  // Fortress loss: an attacker (40% of losses wounded, 60% dead) and a garrison (60% wounded) each losing 600 T2 units.
  // Barracks lv6 trains 300 per batch; the queue runs batch after batch. Hospital lv6 holds 1,200.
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
    // Training and healing are separate queues: recovery = the longer one.
    lines.push(
      `| ${c.who} | ${dur(train)} | ${dur(heal)} | ${dur(Math.max(train, heal))} | ${dur(train * MILITARY_PROPOSAL.training)} | ${dur(heal * MILITARY_PROPOSAL.healing)} | ${dur(Math.max(train * MILITARY_PROPOSAL.training, heal * MILITARY_PROPOSAL.healing))} |`,
    );
  }
  return [...lines, ''];
}

function firstMinutes(): string[] {
  const lines = ['| Waktu | Sekarang (1 antrean, tanpa item) | Usulan P1 (2 antrean dari Markas 4, selesai gratis 5 menit, tanpa percepatan) |', '|---|---|---|'];
  const now = simulateQueues({ queues: 1 });
  const next = simulateQueues({ queues: 2, durationMs: curveDurations(PROPOSAL_P1), freeFinishMs: FREE_FINISH_MS });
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
  const firstWait = (r: QueueSimResult) => r.steps.find((s) => s.doneMs - s.startMs >= 5 * MIN);
  const fw = (r: QueueSimResult) => {
    const s = firstWait(r);
    return s ? `${s.key === 'hq' ? 'Markas' : s.key} ${s.toLevel} (mulai menit ${Math.round(s.startMs / MIN)}, ${dur(s.doneMs - s.startMs)})` : '—';
  };
  lines.push('', `Bangunan selesai dalam 30 menit: sekarang ${count(now)}, usulan ${count(next)}.`, `Timer pertama ≥ 5 menit: sekarang ${fw(now)}; usulan ${fw(next)}.`, '');
  return lines;
}

export function durationStudy(): string {
  const src = speedupSources();
  const out: string[] = ['# Studi durasi Fase 11B-1b (hasil `npm run balance -- --duration-study`)', ''];
  out.push(
    '## Anggaran percepatan (per hari waktu game, pemain aktif)',
    '',
    `- Kamp: 8 kemenangan per hari di level 3 × ${expectedCampChests(3).toFixed(2)} peti × ${hm(expectedLootSpeedupSeconds('chest_ash') * 1000)} = ${hm(src.camps)}`,
    `- Material Letusan: 3 Peti Bara per hari × ${hm(expectedLootSpeedupSeconds('chest_ember') * 1000)} = ${hm(src.material)}`,
    `- Paket awal dibagi 7 hari: ${hm(src.starter)}`,
    `- Sumber 11B: ${hm(src.sources11b)}; rancangan total (11B = 40%, quest 11E = 60%): ${hm(src.designTotal)}`,
    '',
  );
  out.push(...scenarioTable('Durasi sekarang', undefined));
  out.push(...scenarioTable('Usulan P1 (×60 di level 10, produksi ×3)', curveDurations(PROPOSAL_P1)));
  out.push(...scenarioTable('Alternatif P4 (P1 dengan Markas ×0,4)', curveDurations(PROPOSAL_P4)));
  out.push('## Pengali kurva P1 per level', '', `| Level | ${Array.from({ length: 10 }, (_, i) => i + 1).join(' | ')} |`, `|---|${'---|'.repeat(10)}`, `| Pengali | ${Array.from({ length: 10 }, (_, i) => `×${curveMultiplier(PROPOSAL_P1, i + 1).toFixed(1)}`).join(' | ')} |`, '');
  out.push('## Durasi bangun per level (sekarang → P1)', '', ...durationTable());
  out.push(`## Latih dan rawat (latih ×${MILITARY_PROPOSAL.training}, rawat ×${MILITARY_PROPOSAL.healing})`, '', ...militaryTables());
  out.push('## 30 menit pertama pemain baru', '', ...firstMinutes());
  const p1c = scenarios(curveDurations(PROPOSAL_P1), false).c;
  const p1g = scenarios(curveDurations(PROPOSAL_P1), true).c;
  out.push(
    '## Waktu nyata pengujian sampai Markas lv10 (P1, skenario c)',
    '',
    '| TIME_SCALE | Kota saja | Kota + kumpul |',
    '|---|---|---|',
    ...[1, 10, 30, 60, 120].map((ts) => `| ${ts} | ${hm(p1c.totalMs / ts)} | ${hm(p1g.totalMs / ts)} |`),
    '',
    `(Durasi sekarang: ${hm(scenarios(undefined, false).a.totalMs / 10)} nyata di TIME_SCALE 10, kota saja, 1 antrean.) Satu hari waktu game = ${hm(DAY / 10)} nyata di TIME_SCALE 10.`,
    '',
  );
  return out.join('\n');
}
