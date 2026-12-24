import { maxMarches, RESOURCE_KEYS, STAMINA, SURVIVORS, UNITS, upgradeCost, upgradeDurationMs, type ResourceAmounts } from '@nusantarax/shared';
import { FINAL_HQS, finalOptions, finalRun, raidPerHour, raidStageOf, reachedAt } from './final11f';
import { hm, n2, table } from './format';
import { chapterGrants } from './rewards11e';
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
  ].join('\n');
}
