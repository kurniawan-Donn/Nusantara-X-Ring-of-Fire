import { campReward, MARKET, MARKET_PARAMS, maxMarches, QUEUES, RESOURCE_KEYS, type ResourceAmounts, type ZoneKey } from '@nusantarax/shared';
import { hm, n2, pct, RESOURCE_NAME, table } from './format';
import { valueOf, waitShares } from './market11d';
import { CANDIDATES, dailyBuildItems, chapterGrants, items11b } from './rewards11e';
import { gatherCycle, stageForHq } from './sim/gather';
import { evaluateVariant, type VariantStageRow } from './sim/profiles';
import { simulateQueues, type QueueSimOptions, type QueueSimResult } from './sim/queues';
import { CONFIG_SURVIVORS, LODGE_RULE } from './sim/survivors';
import { VARIANT_B } from './stamina11c';

/**
 * "Fase 11F": every system of v1.1 switched on together (two queues, speedup items, free finish,
 * stamina, survivors, Ember Market, quest/daily rewards of candidate B), three activities × three
 * ways to choose builds. What-if numbers are parameters here; nothing changes the config.
 *
 * Unlike the older sections, the gatherer uses ALL marches of its HQ level and the raider's camp
 * income is net of casualties, so the two activities are comparable.
 */
export const FINAL_HQS = [5, 6, 8, 10] as const;
export const ACTIVITIES = ['builder', 'gatherer', 'raider'] as const;
export type Activity = (typeof ACTIVITIES)[number];
export const PICKERS = ['diligent', 'suggestions', 'quests'] as const;
export type Picker = (typeof PICKERS)[number];
const PICKER_LABEL: Record<Picker, string> = { diligent: 'pemain rajin', suggestions: 'pengikut saran', quests: 'pengikut quest' };

/** Target of the brief: raider ÷ gatherer income from outside the city, valued with the Market values. */
export const VALUE_RATIO_TARGET = [0.8, 1.2] as const;

let stagesCache: VariantStageRow[] | null = null;
const raidStages = () => (stagesCache ??= evaluateVariant(VARIANT_B).stages);
export const raidStageOf = (hq: number): VariantStageRow => raidStages().find((s) => s.stage.key === (hq >= 9 ? 'tambora' : hq >= 6 ? 'sumbawa' : 'lombok')) as VariantStageRow;
const sum = (a: ResourceAmounts) => RESOURCE_KEYS.reduce((x, r) => x + a[r], 0);

export type RewardOf = (level: number, zone: ZoneKey) => ResourceAmounts;

/** All marches gathering, units per game hour. */
export function gatherPerHour(hq: number): number {
  const stage = stageForHq(hq);
  return gatherCycle(stage.troops, stage.pointLevel).perHour * maxMarches(hq);
}

/**
 * Net camp income per game hour: the stage's raider ÷ gatherer ratio (units, within stamina, after
 * casualties) × the gatherer's income at this HQ, in the resource mix of the camp reward.
 */
export function raidPerHour(hq: number, rewardOf: RewardOf = campReward): ResourceAmounts {
  const s = raidStageOf(hq);
  const now = campReward(s.best.level, s.stage.zone);
  const reward = rewardOf(s.best.level, s.stage.zone);
  // A what-if reward changes the gross income, not the casualties.
  const netUnits = s.ratio * gatherPerHour(hq) * ((s.best.net + sum(reward) - sum(now)) / s.best.net);
  return Object.fromEntries(RESOURCE_KEYS.map((r) => [r, (reward[r] / sum(reward)) * netUnits])) as ResourceAmounts;
}

export function finalOptions(activity: Activity, picker: Picker, what: { rewardOf?: RewardOf; rewards?: boolean } = {}): QueueSimOptions {
  const b = CANDIDATES.find((c) => c.key === 'B')!;
  const base = items11b();
  const daily = dailyBuildItems(b, activity);
  const perDay = { ...base.perDay };
  for (const [id, n] of Object.entries(daily)) perDay[id as keyof typeof perDay] = (perDay[id as keyof typeof perDay] ?? 0) + (n ?? 0);
  const items = what.rewards === false ? base : { ...base, perDay, grantsAtHq: chapterGrants(activity).map((g) => ({ hq: g.hq, items: g.items })) };
  return {
    queues: 2,
    withGather: activity === 'gatherer',
    gatherMarches: maxMarches,
    freeFinishMs: QUEUES.freeFinishSeconds * 1000,
    items,
    market: { params: MARKET_PARAMS, unlockHqLevel: MARKET.unlockHqLevel },
    survivors: { params: CONFIG_SURVIVORS, profile: activity, reserveIdle: 0, priority: 'scarcest', ...LODGE_RULE },
    ...(activity === 'raider' ? { extraIncome: (hq: number) => raidPerHour(hq, what.rewardOf) } : {}),
    ...(picker === 'diligent' ? {} : { picker }),
  };
}

const cache = new Map<string, QueueSimResult>();
export function finalRun(activity: Activity, picker: Picker): QueueSimResult {
  const key = `${activity}|${picker}`;
  let r = cache.get(key);
  if (!r) cache.set(key, (r = simulateQueues(finalOptions(activity, picker))));
  return r;
}
export const reachedAt = (r: QueueSimResult, hq: number) => r.milestones.find((m) => m.hq === hq)?.reachedAtMs ?? NaN;

export interface RatioRow {
  label: string;
  units: number;
  value: number;
}
/** Raider ÷ gatherer per stage, in units and valued with the Market values (gathering split evenly over the stage's resources). */
export function ratioRows(rewardOf: RewardOf = campReward): RatioRow[] {
  return raidStages().map((s) => {
    const raid = raidPerHour(s.stage.hq, rewardOf);
    const stage = stageForHq(s.stage.hq);
    const gather = gatherPerHour(s.stage.hq);
    const perUnit = stage.resources.reduce((a, r) => a + MARKET.values[r], 0) / stage.resources.length;
    return { label: s.stage.label, units: sum(raid) / gather, value: valueOf(raid, MARKET.values) / (gather * perUnit) };
  });
}

/** `CAMPS.reward` lv5–8 before Phase 11F (same totals, less Sulfur and Geotermal). */
const REWARD_BEFORE_11F: Readonly<Record<number, ResourceAmounts>> = {
  5: { food: 12840, obsidian: 10700, sulfur: 5350, geothermal: 860 },
  6: { food: 14820, obsidian: 12350, sulfur: 6590, geothermal: 1240 },
  7: { food: 17640, obsidian: 14920, sulfur: 8140, geothermal: 1700 },
  8: { food: 19060, obsidian: 15890, sulfur: 9530, geothermal: 2120 },
};

/**
 * Camp rewards compared in Phase 11F. A was chosen and IS the config now; the others stay as the
 * record of that decision: Lombok zones × a multiplier, and from level `mix.from` another share of
 * Sulfur and Geotermal with the same number of units.
 */
export interface RewardCandidate {
  key: string;
  label: string;
  lombok: number;
  mix: { from: number; sulfur: number; geothermal: number } | null;
}
export const REWARD_CANDIDATES: readonly RewardCandidate[] = [
  { key: 'before', label: 'Sebelum 11F', lombok: 1, mix: null },
  { key: 'A', label: '**A (dipilih):** hanya campuran lv5–8 (Sulfur 20%, Geotermal 10%)', lombok: 1, mix: { from: 5, sulfur: 0.2, geothermal: 0.1 } },
  { key: 'B', label: 'B: A + hadiah kamp di Lombok ×0,9', lombok: 0.9, mix: { from: 5, sulfur: 0.2, geothermal: 0.1 } },
  { key: 'C', label: 'C: B dengan Sulfur 22%, Geotermal 12%', lombok: 0.9, mix: { from: 5, sulfur: 0.22, geothermal: 0.12 } },
];
export const rewardOfCandidate =
  (c: RewardCandidate): RewardOf =>
  (level, zone) => {
    if (c.key === 'A') return campReward(level, zone);
    const now = REWARD_BEFORE_11F[level] ?? campReward(level, zone);
    const total = sum(now);
    let r = now;
    if (c.mix && level >= c.mix.from) {
      const sulfur = c.mix.sulfur * total;
      const geothermal = c.mix.geothermal * total;
      const rest = (total - sulfur - geothermal) / (now.food + now.obsidian);
      r = { food: now.food * rest, obsidian: now.obsidian * rest, sulfur, geothermal };
    }
    const m = zone.startsWith('lombok') ? c.lombok : 1;
    return Object.fromEntries(RESOURCE_KEYS.map((k) => [k, Math.round((r[k] * m) / 10) * 10])) as ResourceAmounts;
  };

const signed = (v: number) => `${v >= 0 ? '+' : '−'}${(Math.abs(v) * 100).toFixed(1).replace('.', ',')}%`;

export function finalSection11f(): string {
  const out = [
    '## Fase 11F: semua sistem v1.1 bersama',
    '',
    'Dua antrean, item percepatan, selesai gratis, stamina, Penyintas (Atur otomatis "paling kurang"), Pasar Bara, serta hadiah quest, Bab, dan misi harian menyala bersama. Gatherer memakai semua march sepanjang hari dan pendapatan raider sudah dikurangi korban, jadi keduanya sebanding (bagian lama memakai satu march kumpul dan hadiah kamp kotor). Pencapaian tidak dihitung.',
    '',
    '### Waktu ke Markas 5 / 6 / 8 / 10',
    '',
    table(
      ['Aktivitas', ...PICKERS.map((p) => PICKER_LABEL[p]), 'Saran vs rajin', 'Quest vs saran'],
      ACTIVITIES.map((a) => {
        const [d, s, q] = PICKERS.map((p) => finalRun(a, p)) as [QueueSimResult, QueueSimResult, QueueSimResult];
        const times = (r: QueueSimResult) => FINAL_HQS.map((h) => hm(reachedAt(r, h))).join(' / ');
        const slower = (r: QueueSimResult, ref: QueueSimResult) => FINAL_HQS.map((h) => signed(reachedAt(r, h) / reachedAt(ref, h) - 1)).join(' / ');
        return [a, times(d), times(s), times(q), slower(s, d), slower(q, s)];
      }),
    ),
    '',
    'Selisih positif = lebih lambat.',
    '',
    '### Porsi waktu tunggu per sumber daya (sampai Markas 10)',
    '',
    table(
      ['Aktivitas', 'Cara memilih', ...RESOURCE_KEYS.map((r) => RESOURCE_NAME[r]), 'Menunggu sumber daya', 'Tukar di Pasar'],
      ACTIVITIES.flatMap((a) =>
        PICKERS.map((p) => {
          const r = finalRun(a, p);
          const w = waitShares(r);
          return [a, PICKER_LABEL[p], ...RESOURCE_KEYS.map((k) => pct(w[k])), pct(r.resourceMs / (r.resourceMs + r.queueMs)), String(r.market.trades)];
        }),
      ),
    ),
    '',
    '### Raider : gatherer',
    '',
    `Pendapatan luar kota per jam. Sasaran dalam nilai Pasar: ${n2(VALUE_RATIO_TARGET[0])}–${n2(VALUE_RATIO_TARGET[1])}.`,
    '',
    table(
      ['Tahap', 'Rasio unit', 'Rasio nilai Pasar'],
      ratioRows().map((r) => [r.label, n2(r.units), n2(r.value)]),
    ),
    '',
    'Sejak 11F hadiah kamp lv5–8 berisi 20% Sulfur dan 10% Geotermal, sumber daya termahal di Pasar, sehingga Sumbawa dan Tambora masuk sasaran. Lombok sengaja dibiarkan di atas sasaran: raider di sana sudah lebih lambat ke Markas 5 daripada gatherer, jadi memotong hadiahnya merugikan pemain awal. Anggapan: gatherer membagi waktu rata ke semua sumber daya di tahapnya.',
    '',
    '#### Hadiah kamp: sebelum dan kandidat (A diterapkan 2026-12-23)',
    '',
    table(
      ['Kandidat', ...ratioRows().map((r) => `Nilai: ${r.label}`), 'Raider (saran) ke Markas 5 / 6 / 8 / 10'],
      REWARD_CANDIDATES.map((c) => {
        const rewardOf = rewardOfCandidate(c);
        const run = c.key === 'A' ? finalRun('raider', 'suggestions') : simulateQueues(finalOptions('raider', 'suggestions', { rewardOf }));
        return [c.label, ...ratioRows(rewardOf).map((r) => n2(r.value)), FINAL_HQS.map((h) => hm(reachedAt(run, h))).join(' / ')];
      }),
    ),
  ];
  return out.join('\n');
}
