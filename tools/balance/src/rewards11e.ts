import { ACHIEVEMENTS, CHAPTERS, DAILY, DAILY_SLOTS, ITEMS, MARKET, MARKET_PARAMS, QUEUES, SURVIVORS, type ItemId, type ItemStack } from '@nusantarax/shared';
import { hm, n1, pct, table } from './format';
import { PROFILE_STAGES, profileRow } from './sim/profiles';
import { simulateQueues, type QueueSimOptions, type QueueSimResult } from './sim/queues';
import { BUILD_BUDGET_SHARE, CURRENT_SOURCES, flowOf, scenarioCItems, SOURCES_11B_SHARE, stageTimes, TRAIN_HEAL_BUDGET_SHARE, type Flow } from './sim/speedupBudget';
import { evaluateVariant } from './sim/profiles';
import { VARIANT_B } from './stamina11c';
import { scenarios11b2 } from './speedup11b2';

/**
 * Phase 11E-3 — reward budget of quests, chapters, daily missions and achievements (plan §6).
 *
 * Budget (decision 11B-2): speedups from 11E may cover 60% of the speedup budget, i.e. build side
 * (general + build) ≤ 60% × 20% of the daily build time, and train + heal side ≤ 60% × 25% of the
 * daily training + healing time of an active raider at each stage.
 *
 * Sources per profile (builder, gatherer, raider) and stage (HQ 5 / 7 / 9):
 *   - ONE-TIME: quest + chapter rewards (granted at the HQ level that completes the chapter) and
 *     achievement tiers reached in that stage, spread over the days the stage lasts;
 *   - RECURRING: daily milestones the profile reaches every day (builder: shared missions only;
 *     raider/gatherer: shared + their style), with two behaviours: every mission, or skipping the
 *     smallest one.
 * `any` items count on the build side by the build share of the stage (like 11B-2).
 *
 * Candidates (A hemat / B sedang / C longgar) are data here: daily milestone contents and a factor on
 * the one-time rewards of the config. B was chosen on 2026-12-12 and IS the config now (one-time
 * rewards halved per item from the temporary 11E-1/11E-2 numbers, which C ≈ 2× reproduces). The config holds the temporary 11E-1/11E-2 numbers; the
 * chosen candidate was written to the config in the `balance:` commit.
 */

export interface RewardCandidate {
  key: 'A' | 'B' | 'C';
  label: string;
  milestones: readonly (readonly ItemStack[])[];
  /** Factor on the config's quest, chapter and achievement rewards. */
  onceFactor: number;
}

const s = (...stacks: [ItemId, number][]): ItemStack[] => stacks.map(([itemId, count]) => ({ itemId, count }));

export const CANDIDATES: readonly RewardCandidate[] = [
  {
    key: 'A',
    label: 'A hemat',
    milestones: [s(['speed_any_5m', 2]), s(['speed_build_15m', 1]), s(['speed_train_15m', 1], ['res_food_s', 1]), s(['speed_any_15m', 2]), s(['speed_any_1h', 1])],
    onceFactor: 0.5,
  },
  // Chosen 2026-12-12: the config (daily milestones and one-time rewards).
  { key: 'B', label: 'B sedang (config)', milestones: DAILY.milestoneRewards, onceFactor: 1 },
  {
    key: 'C',
    label: 'C longgar',
    milestones: [s(['speed_any_15m', 1]), s(['speed_build_1h', 1]), s(['speed_train_1h', 1], ['stamina_s', 1]), s(['speed_any_1h', 1]), s(['speed_any_3h', 1], ['chest_ember', 1])],
    onceFactor: 2,
  },
];

export const PROFILES = ['builder', 'gatherer', 'raider'] as const;
/** One-time factors around B used to measure the simulation noise (report and test). */
export const NOISE_FACTORS = [0.9, 1, 1.1] as const;
export type Profile = (typeof PROFILES)[number];
const PROFILE_LABEL: Record<Profile, string> = { builder: 'builder', gatherer: 'gatherer', raider: 'raider' };
export const BEHAVIOURS = ['all', 'skip_smallest'] as const;
type Behaviour = (typeof BEHAVIOURS)[number];

/** Old daily rule (first draft, plan §6.3b): 6 missions, a pure profile reached 105, total 155. */
export const OLD_DAILY = { profile: 105, smallest: 15, total: 155 } as const;

// ---- daily points ----------------------------------------------------------------------------

const slotPoints = (style: 'shared' | 'raider' | 'gatherer') => DAILY_SLOTS.filter((x) => x.style === style).map((x) => x.points);

/** Points per day of a profile (every slot always exists, so the value does not depend on the draw). */
export function dailyPoints(profile: Profile, behaviour: Behaviour): number {
  const own = [...slotPoints('shared'), ...(profile === 'builder' ? [] : slotPoints(profile))];
  const total = own.reduce((a, b) => a + b, 0);
  return behaviour === 'all' ? total : total - Math.min(...own);
}

export const milestonesFor = (points: number) => DAILY.milestones.flatMap((need, i) => (points >= need ? [i] : []));

// ---- flows -----------------------------------------------------------------------------------

const DAY_S = 86_400;
const itemsOf = (stacks: readonly ItemStack[], factor = 1): Partial<Record<ItemId, number>> => {
  const out: Partial<Record<ItemId, number>> = {};
  for (const x of stacks) out[x.itemId] = (out[x.itemId] ?? 0) + x.count * factor;
  return out;
};
const staminaOf = (stacks: readonly ItemStack[], factor = 1) =>
  stacks.reduce((sum, x) => {
    const e = ITEMS[x.itemId].effect;
    return sum + (e.kind === 'stamina' ? e.amount * x.count * factor : 0);
  }, 0);
const sides = (f: Flow, anyToBuild: number) => ({ build: f.build + f.any * anyToBuild, trainHeal: f.trainHeal + f.any * (1 - anyToBuild) });

export function dailyItems(c: RewardCandidate, profile: Profile, behaviour: Behaviour): ItemStack[] {
  return milestonesFor(dailyPoints(profile, behaviour)).flatMap((i) => [...(c.milestones[i] ?? [])]);
}

// ---- one-time rewards: when are they granted -------------------------------------------------

/** HQ level that completes a chapter (its highest required HQ goal). */
export function chapterHq(chapterId: string): number {
  const ch = CHAPTERS.find((c) => c.id === chapterId)!;
  return Math.max(1, ...ch.quests.filter((q) => q.required && q.goal.kind === 'building' && q.goal.key === 'hq').map((q) => (q.goal.kind === 'building' ? q.goal.level : 1)));
}

/** Quest (required + the profile's optional ones) and chapter rewards granted at each HQ level. */
export function chapterGrants(profile: Profile | 'mixed'): { hq: number; items: ItemStack[]; survivors: number }[] {
  const optionalFor = (kind: string) =>
    profile === 'mixed' ||
    (profile === 'raider' && ['camps_defeated', 'units_healed', 'survivors_gained'].includes(kind)) ||
    (profile === 'gatherer' && ['gathered', 'market_trades', 'material_gathered', 'survivors_gained'].includes(kind)) ||
    kind === 'market_trades';
  return CHAPTERS.map((ch) => {
    const quests = ch.quests.filter((q) => q.required || optionalFor(q.goal.kind));
    return {
      hq: chapterHq(ch.id),
      items: [...quests.flatMap((q) => q.reward.items), ...ch.reward.items],
      survivors: quests.reduce((n, q) => n + (q.reward.survivors ?? 0), 0) + (ch.reward.survivors ?? 0),
    };
  });
}

// ---- progression references ------------------------------------------------------------------

function baseOptions(profile: Profile): QueueSimOptions {
  return {
    queues: 2,
    withGather: profile === 'gatherer',
    freeFinishMs: QUEUES.freeFinishSeconds * 1000,
    market: { params: MARKET_PARAMS, unlockHqLevel: MARKET.unlockHqLevel },
    picker: 'quests',
  };
}

/** Scenario c of 11B-2 WITHOUT the flat 11E reserve (only the 11B sources). */
export function items11b() {
  const c = scenarioCItems(CURRENT_SOURCES, scenarios11b2().buildPerDayS);
  const reserve = (BUILD_BUDGET_SHARE * (1 - SOURCES_11B_SHARE) * scenarios11b2().buildPerDayS) / 3600;
  return { ...c, perDay: { ...c.perDay, speed_build_1h: Math.max(0, (c.perDay.speed_build_1h ?? 0) - reserve) } };
}

const simCache = new Map<string, QueueSimResult>();
function sim(key: string, options: QueueSimOptions): QueueSimResult {
  let r = simCache.get(key);
  if (!r) {
    r = simulateQueues(options);
    simCache.set(key, r);
  }
  return r;
}

/** The 11D/11E-1 reference: scenario c with the flat 11E reserve (what the budget assumed). */
export const referenceRun = (profile: Profile) => sim(`ref:${profile}`, { ...baseOptions(profile), items: scenarioCItems(CURRENT_SOURCES, scenarios11b2().buildPerDayS) });

/** With a candidate: 11B sources + the profile's daily build items + one-time grants at their HQ. */
export function candidateRun(c: RewardCandidate, profile: Profile, behaviour: Behaviour = 'all'): QueueSimResult {
  return sim(`${c.key}:${profile}:${behaviour}`, {
    ...baseOptions(profile),
    items: {
      ...items11b(),
      perDay: addPerDay(items11b().perDay, buildSideItems(dailyItems(c, profile, behaviour))),
      grantsAtHq: chapterGrants(profile).map((g) => ({ hq: g.hq, items: g.items.map((x) => ({ ...x, count: x.count * c.onceFactor })) })),
    },
  });
}

function addPerDay(a: Partial<Record<ItemId, number>>, b: Partial<Record<ItemId, number>>) {
  const out = { ...a };
  for (const [id, n] of Object.entries(b)) out[id as ItemId] = (out[id as ItemId] ?? 0) + (n ?? 0);
  return out;
}

/** Speedup items usable on building (any at the Lombok build share, like scenario c). */
function buildSideItems(stacks: readonly ItemStack[]) {
  const anyToBuild = items11b().anyToBuild;
  const out: Partial<Record<ItemId, number>> = {};
  for (const x of stacks) {
    const e = ITEMS[x.itemId].effect;
    if (e.kind === 'chest') {
      for (const [id, n] of Object.entries(itemsOf([x]))) out[id as ItemId] = (out[id as ItemId] ?? 0) + (n ?? 0);
    } else if (e.kind === 'speedup' && (e.target === 'build' || e.target === 'any')) out[x.itemId] = (out[x.itemId] ?? 0) + x.count * (e.target === 'any' ? anyToBuild : 1);
  }
  return out;
}

/** Build-side items per day from the daily milestones of a profile (every mission done). */
export const dailyBuildItems = (c: RewardCandidate, profile: Profile) => buildSideItems(dailyItems(c, profile, 'all'));

const reachedAt = (r: QueueSimResult, hq: number) => r.milestones.find((m) => m.hq === hq)?.reachedAtMs ?? NaN;

// ---- achievements (estimates per profile) ----------------------------------------------------

/** Tiers reached by the end of a stage: activity of the profile up to that time (see report text). */
export function achievementTiersBy(profile: Profile, untilMs: number, ref: QueueSimResult): ItemStack[] {
  const days = untilMs / (DAY_S * 1000);
  const upgrades = ref.steps.filter((x) => x.doneMs <= untilMs).length;
  const times = stageTimes();
  let camps = 0;
  let rescued = 0;
  let campLevel = 0;
  let gathered = 0;
  let prev = 0;
  for (const [i, st] of PROFILE_STAGES.entries()) {
    const stageEnd = reachedAt(ref, st.hq);
    const from = prev;
    const to = Math.min(untilMs, Number.isFinite(stageEnd) ? stageEnd : untilMs);
    prev = Math.max(prev, to);
    if (to <= from) continue;
    const d = (to - from) / (DAY_S * 1000);
    const t = times[i]!;
    if (profile === 'raider') {
      camps += t.attacksPerDay * d;
      rescued += t.attacksPerDay * d * (SURVIVORS.rescuePerWin[t.campLevel - 1] ?? 0);
      campLevel = Math.max(campLevel, t.campLevel);
    }
    if (profile === 'gatherer') gathered += profileRow(st).gatherPerHour * 24 * d;
  }
  const trade = ref.market.receivedValue * Math.min(1, untilMs / Math.max(1, ref.totalMs));
  const value: Record<string, number> = { upgrades, camps, camp_level_max: campLevel, survivors: rescued, gathered, trade_value: trade };
  void days;
  return ACHIEVEMENTS.flatMap((a) => a.tiers.filter((t) => (value[a.metric] ?? 0) >= t.target).flatMap((t) => [...t.reward]));
}

// ---- budget table ----------------------------------------------------------------------------

export interface BudgetRow11e {
  profile: Profile;
  /** HQ level at the end of the window (5 / 7 / 9 / 10). */
  hq: number;
  /** Game days from the start to this HQ (reference run). */
  days: number;
  /** Cumulative game seconds from the start, build side / train + heal side. */
  once: { build: number; trainHeal: number };
  daily: { build: number; trainHeal: number };
  budget: { build: number; trainHeal: number };
  /** Recurring (daily) per day against the daily budget of the stage, build side. */
  dailyShare: { build: number; trainHeal: number };
}

const flowOfStacks = (stacks: readonly ItemStack[], factor = 1) => flowOf(itemsOf(stacks, factor), CURRENT_SOURCES);
const WINDOWS = [5, 7, 9, 10] as const;

/**
 * Cumulative from the start to HQ 5 / 7 / 9 / 10: one-time rewards (granted at their HQ) and daily
 * milestones (per day × days), against the cumulative 11E budget (per day of each stage × its days).
 * One-time rewards are front-loaded on purpose, so they are judged on the cumulative total, not per day.
 */
export function budgetRows11e(c: RewardCandidate, behaviour: Behaviour = 'all'): BudgetRow11e[] {
  const rows: BudgetRow11e[] = [];
  const buildPerDayS = scenarios11b2().buildPerDayS;
  const times = stageTimes();
  const stageOf = (hq: number) => Math.max(0, PROFILE_STAGES.findIndex((st) => hq <= st.hq) < 0 ? PROFILE_STAGES.length - 1 : PROFILE_STAGES.findIndex((st) => hq <= st.hq));
  for (const profile of PROFILES) {
    const ref = referenceRun(profile);
    const grants = chapterGrants(profile);
    const dailyStacks = dailyItems(c, profile, behaviour);
    const acc = { once: { build: 0, trainHeal: 0 }, daily: { build: 0, trainHeal: 0 }, budget: { build: 0, trainHeal: 0 } };
    let prevMs = 0;
    let prevHq = 0;
    let prevAchv: ItemStack[] = [];

    for (const hq of WINDOWS) {
      const t = times[stageOf(hq)]!;
      const anyToBuild = buildPerDayS / (buildPerDayS + t.trainHealPerDay);
      const endMs = reachedAt(ref, hq);
      const d = (endMs - prevMs) / (DAY_S * 1000);
      const onceStacks = grants.filter((g) => g.hq > prevHq && g.hq <= hq).flatMap((g) => g.items);
      const achvNow = achievementTiersBy(profile, endMs, ref);
      const once = sides(flowOfStacks([...onceStacks, ...subtractStacks(achvNow, prevAchv)], c.onceFactor), anyToBuild);
      const daily = sides(flowOfStacks(dailyStacks), anyToBuild);
      const budget = { build: BUILD_BUDGET_SHARE * (1 - SOURCES_11B_SHARE) * buildPerDayS, trainHeal: TRAIN_HEAL_BUDGET_SHARE * (1 - SOURCES_11B_SHARE) * t.trainHealPerDay };
      acc.once.build += once.build;
      acc.once.trainHeal += once.trainHeal;
      acc.daily.build += daily.build * d;
      acc.daily.trainHeal += daily.trainHeal * d;
      acc.budget.build += budget.build * d;
      acc.budget.trainHeal += budget.trainHeal * d;
      const lastShare = { build: daily.build / budget.build, trainHeal: daily.trainHeal / budget.trainHeal };
      rows.push({ profile, hq, days: endMs / (DAY_S * 1000), once: { ...acc.once }, daily: { ...acc.daily }, budget: { ...acc.budget }, dailyShare: lastShare });
      prevMs = endMs;
      prevHq = hq;
      prevAchv = achvNow;
    }
  }
  return rows;
}

function subtractStacks(a: readonly ItemStack[], b: readonly ItemStack[]): ItemStack[] {
  const left = new Map<ItemId, number>();
  for (const x of a) left.set(x.itemId, (left.get(x.itemId) ?? 0) + x.count);
  for (const x of b) left.set(x.itemId, (left.get(x.itemId) ?? 0) - x.count);
  return [...left].filter(([, n]) => n > 0).map(([itemId, count]) => ({ itemId, count }));
}

/** Stamina from rewards: per day (daily milestones) and one-time total to HQ 10 (quests, chapters, achievements). */
export function staminaFromRewards(c: RewardCandidate, profile: Profile) {
  const ref = referenceRun(profile);
  const once = [...chapterGrants(profile).flatMap((g) => g.items), ...achievementTiersBy(profile, reachedAt(ref, 10), ref)];
  return { perDay: staminaOf(dailyItems(c, profile, 'all')), once: staminaOf(once, c.onceFactor) };
}

/** Raider ÷ gatherer income from outside the city, with the DAILY stamina potions as extra camp attacks. */
export function raiderRatios(c: RewardCandidate) {
  const v = evaluateVariant(VARIANT_B);
  const perDay = staminaFromRewards(c, 'raider').perDay;
  return v.stages.map((st) => {
    const extraAttacks = perDay / st.best.stamina;
    const raider = st.raiderPerHour * 24 + extraAttacks * st.best.net;
    return { stage: st.stage.label, base: st.ratio, withPotions: raider / (st.gatherPerHour * 24), extraAttacks };
  });
}

// ---- report ----------------------------------------------------------------------------------

const sd = (seconds: number) => hm(seconds * 1000);

export function rewardSection11e(): string {
  const out: string[] = ['## Fase 11E-3: anggaran hadiah quest, misi harian, dan Pencapaian', ''];
  out.push(
    'Anggaran (keputusan 11B-2): percepatan dari 11E boleh menutup 60% anggaran, yaitu sisi bangun (umum + bangun) ≤ 60% × 20% waktu bangun harian (2 j 32 m/hari), dan sisi latih + rawat ≤ 60% × 25% waktu latih + rawat harian raider aktif di tiap tahap. `any` dihitung ke sisi bangun menurut porsi waktu bangun tahap itu. Hadiah sekali (quest, Bab, Pencapaian) sengaja menumpuk di awal (tahap Markas 1–5 hanya beberapa jam game), jadi dinilai secara KUMULATIF: total sejak awal sampai Markas 5 / 7 / 9 / 10 dibanding anggaran per hari × hari game yang sudah lewat (waktu pengikut quest dengan anggaran lama). Harian: builder hanya misi umum, raider/gatherer misi umum + gayanya. Pemeriksaan utama adalah tabel kemajuan di akhir: kandidat tidak boleh membuat Markas 10 jauh lebih cepat dari acuan (yang sudah memuat cadangan 11E penuh).',
    '',
    'Asumsi Pencapaian: upgrade = langkah simulasi; kamp, Penyintas selamat, dan level kamp = raider aktif varian B (stamina penuh terpakai) di tiap tahap; kumpul = gatherer dengan semua march; nilai tukar = Pasar simulasi. Penyintas dari temuan kumpul tidak dihitung (perkiraan rendah).',
    '',
  );

  out.push('### Poin harian per profil (aturan lama vs baru, keputusan 2026-12-10)', '');
  out.push(
    table(
      ['Profil', 'Semua misi: lama / baru', 'Lewati misi terkecil: lama / baru', 'Tonggak tercapai (baru): semua / lewati satu'],
      PROFILES.map((p) => {
        const all = dailyPoints(p, 'all');
        const skip = dailyPoints(p, 'skip_smallest');
        const old = p === 'builder' ? '—' : String(OLD_DAILY.profile);
        const oldSkip = p === 'builder' ? '—' : String(OLD_DAILY.profile - OLD_DAILY.smallest);
        const ms = (pts: number) =>
          milestonesFor(pts)
            .map((i) => DAILY.milestones[i])
            .join('/') || '—';
        return [PROFILE_LABEL[p], `${old} / ${all}`, `${oldSkip} / ${skip}`, `${ms(all)} · ${ms(skip)}`];
      }),
    ),
    '',
    `Aturan lama: raider/gatherer murni tepat ${OLD_DAILY.profile} poin, jadi tonggak 100 hilang begitu satu misi terlewat (${OLD_DAILY.profile - OLD_DAILY.smallest} poin, tonggak 80 masih). Aturan baru: tonggak 100 tetap tercapai walau satu misi terlewat, tonggak 80 tetap walau dua terlewat. Builder murni (hanya misi umum) berhenti di tonggak 60 pada kedua aturan. Dampaknya: tonggak 80 + 100 kini menjadi hadiah harian rutin raider/gatherer, sehingga isinya menentukan anggaran (tabel di bawah).`,
    '',
  );

  for (const c of CANDIDATES) {
    out.push(`### Kandidat ${c.label}`, '');
    out.push(`Tonggak 20/40/60/80/100: ${c.milestones.map((m) => m.map((x) => `${x.count}× ${x.itemId}`).join(' + ')).join(' · ')}. Hadiah sekali = config × ${n1(c.onceFactor)}.`, '');
    const rows = budgetRows11e(c);
    out.push(
      table(
        ['Profil', 'Sampai', 'Hari game', 'Bangun: sekali + harian / anggaran kumulatif', 'Latih + rawat: sekali + harian / anggaran kumulatif', 'Harian ÷ anggaran harian (bangun / latih+rawat)'],
        rows.map((r) => {
          const b = r.once.build + r.daily.build;
          const th = r.once.trainHeal + r.daily.trainHeal;
          return [
            PROFILE_LABEL[r.profile],
            `Markas ${r.hq}`,
            n1(r.days),
            `${sd(r.once.build)} + ${sd(r.daily.build)} = ${sd(b)} / ${sd(r.budget.build)} (**${pct(b / r.budget.build)}**)`,
            `${sd(r.once.trainHeal)} + ${sd(r.daily.trainHeal)} = ${sd(th)} / ${sd(r.budget.trainHeal)} (**${pct(th / r.budget.trainHeal)}**)`,
            `${pct(r.dailyShare.build)} / ${pct(r.dailyShare.trainHeal)}`,
          ];
        }),
      ),
      '',
    );
    const skip = budgetRows11e(c, 'skip_smallest').filter((r) => r.profile !== 'builder' && r.hq === 10);
    out.push(
      `Melewatkan satu misi terkecil tiap hari: sampai Markas 10 sisi bangun ${skip.map((r) => `${PROFILE_LABEL[r.profile]} ${pct((r.once.build + r.daily.build) / r.budget.build)}`).join(', ')} (tonggak tetap sama, jadi hampir tidak berubah).`,
      '',
      `Stamina dari hadiah: ${PROFILES.map((p) => {
        const st = staminaFromRewards(c, p);
        return `${PROFILE_LABEL[p]} ${n1(st.perDay)}/hari + ${n1(st.once)} sekali`;
      }).join(', ')}.`,
      '',
    );
    const ratios = raiderRatios(c);
    out.push(`Raider : gatherer (pendapatan luar kota, ramuan stamina = serangan kamp tambahan): ${ratios.map((r) => `${r.stage} ${n1(r.base)} → ${n1(r.withPotions)}`).join(', ')}.`, '');
  }

  out.push('### Kemajuan: waktu ke Markas 6 dan 10', '');
  out.push(
    table(
      ['Profil', 'Acuan (cadangan 11E rata)', ...CANDIDATES.map((c) => c.label), 'Selisih Markas 10 (A / B / C)'],
      PROFILES.map((p) => {
        const ref = referenceRun(p);
        const runs = CANDIDATES.map((c) => candidateRun(c, p));
        return [
          PROFILE_LABEL[p],
          `${hm(reachedAt(ref, 6))} / ${hm(reachedAt(ref, 10))}`,
          ...runs.map((r) => `${hm(reachedAt(r, 6))} / ${hm(reachedAt(r, 10))}`),
          runs.map((r) => signed(reachedAt(r, 10) / reachedAt(ref, 10) - 1)).join(' / '),
        ];
      }),
    ),
    '',
    'Acuan = skenario c 11B-2 (sumber 11B + cadangan 11E sebagai percepatan bangun rata per hari), dengan Pasar dan pengikut quest seperti laporan 11E-1. Kandidat = sumber 11B + item harian sisi bangun profil itu (semua misi) + hadiah Bab dan quest saat Markas menyelesaikan Bab. Raider disimulasikan sebagai kota saja (pendapatan kamp di luar simulasi kemajuan).',
    '',
  );

  const diff = (c: RewardCandidate) => PROFILES.map((p) => reachedAt(candidateRun(c, p), 10) / reachedAt(referenceRun(p), 10) - 1);
  const range = (v: number[]) => `${signed(Math.min(...v))} s.d. ${signed(Math.max(...v))}`;
  const [ca, cb, cc] = CANDIDATES as [RewardCandidate, RewardCandidate, RewardCandidate];
  const dailyB = budgetRows11e(cb).filter((r) => r.hq === 10 && r.profile !== 'builder');
  // Noise of the progression simulation near B: one-time rewards × 0.9 / 1.0 / 1.1.
  const noise = PROFILES.flatMap((p) =>
    NOISE_FACTORS.map((f) => reachedAt(candidateRun({ ...cb, key: `B${f}` as RewardCandidate['key'], onceFactor: f }, p), 10) / reachedAt(referenceRun(p), 10) - 1),
  );
  out.push(
    '### Bacaan dan rekomendasi',
    '',
    `- Hitungan nominal (detik percepatan) dan efek (simulasi kemajuan) berbeda: hadiah sekali datang menumpuk di awal, saat tahap masih pendek, dan sebagian percepatan disimpan (aturan tanpa boros) atau tidak mempercepat karena kemajuan tertahan sumber daya. Efek pada Markas 10: A ${range(diff(ca))}, B ${range(diff(cb))}, C (hadiah sekali 2× config) ${range(diff(cc))} dibanding acuan.`,
    `- Simulasi kemajuan berderau di sekitar B: hadiah sekali × 0,9 / 1,0 / 1,1 memberi ${range(noise)} (tidak monoton, karena urutan antrean berubah per langkah). Selisih di dalam rentang itu dianggap sama dengan acuan.`,
    `- Hadiah sekali dua kali lipat (C, kira-kira angka sementara 11E-1/11E-2) membuat Markas 10 jelas lebih cepat dari anggaran yang diasumsikan sejak 11B-2.`,
    `- **Dipilih: B sedang (keputusan 2026-12-12, sekarang di config).** Kemajuannya sama dengan acuan (cadangan 11E penuh yang sudah dipakai di laporan 11B-2, 11D, dan 11E-1), tonggak harian raider/gatherer memakai ${dailyB.map((r) => `${PROFILE_LABEL[r.profile]} ${pct(r.dailyShare.build)}`).join(', ')} anggaran bangun harian, dan ramuan stamina harian menjaga raider : gatherer di pita 11C (≤ 1,5). Hadiah sekali dibagi dua per item dari angka sementara (durasi percepatan dan jumlah paket dibagi dua, Peti Bara menjadi Peti Ash Walker; item tunggal yang tidak bisa dibagi tetap). Catatan: secara nominal kumulatif B tetap di atas anggaran (tabel di atas); A adalah pilihan kalau anggaran nominal yang dipegang.`,
    '',
  );
  const survivorsOnce = chapterGrants('builder').reduce((n, g) => n + g.survivors, 0);
  out.push(
    `Penyintas dari hadiah Bab: ${survivorsOnce} selama Bab 1–6 (Bab 3 dan Bab 5), tidak ada di tonggak harian atau Pencapaian, jadi manfaat Penyintas dan porsi Pasar dari 11C/11D tidak berubah berarti.`,
    '',
  );
  return out.join('\n');
}

const signed = (v: number) => `${v >= 0 ? '+' : '−'}${(Math.abs(v) * 100).toFixed(1).replace('.', ',')}%`;
