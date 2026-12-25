import { CHAPTERS, MARKET, MARKET_PARAMS, QUEUES, type ChapterDef } from '@nusantarax/shared';
import { hm, table } from './format';
import { simulateQueues, type QueueSimOptions, type QueueSimResult } from './sim/queues';
import { scenarioCItems, CURRENT_SOURCES } from './sim/speedupBudget';
import { CONFIG_SURVIVORS, LODGE_RULE } from './sim/survivors';
import { scenarios11b2 } from './speedup11b2';

/**
 * "Fase 11E-1: pengikut quest": a player who follows the HUD quest tracker (picker 'quests') against
 * the suggestion follower (picker 'suggestions'), both with the Ember Market of the config. Quests
 * must never pull the player off the suggestion order: ≤ 2% slower to HQ 6, 8 and 10.
 */

export const QUEST_HQS = [6, 8, 10] as const;
export const QUEST_TOLERANCE = 0.02;

export const QUEST_CASES = [
  { label: 'kota saja', withGather: false, survivors: false },
  { label: 'kota saja + Penyintas', withGather: false, survivors: true },
  { label: 'kota + kumpul', withGather: true, survivors: false },
  { label: 'kota + kumpul + Penyintas', withGather: true, survivors: true },
] as const;

function options(c: (typeof QUEST_CASES)[number]): QueueSimOptions {
  return {
    queues: 2,
    withGather: c.withGather,
    freeFinishMs: QUEUES.freeFinishSeconds * 1000,
    items: scenarioCItems(CURRENT_SOURCES, scenarios11b2().buildPerDayS),
    market: { params: MARKET_PARAMS, unlockHqLevel: MARKET.unlockHqLevel },
    ...(c.survivors ? { survivors: { params: CONFIG_SURVIVORS, profile: c.withGather ? ('gatherer' as const) : ('builder' as const), reserveIdle: 0, priority: 'scarcest' as const, ...LODGE_RULE } } : {}),
  };
}

const reachedAt = (r: QueueSimResult, hq: number) => r.milestones.find((m) => m.hq === hq)?.reachedAtMs ?? NaN;

/**
 * Quest lists compared in v1.1.1. Until v1.1.0 this simulation could not build the Hospital, so it
 * never saw what "Rumah Sakit lv6" (Chapter 4) cost: that quest broke the 2% limit at HQ 8. Lowered
 * to lv3 on 2026-12-25 (`now` = the config); the other two stay as the record of that decision.
 */
const withHospital4 = (change: (quest: ChapterDef['quests'][number]) => ChapterDef['quests'][number]): readonly ChapterDef[] =>
  CHAPTERS.map((c) => ({ ...c, quests: c.quests.map((x) => (x.id === 'c4_hospital_6' ? change(x) : x)) }));
const HOSPITAL_6 = { kind: 'building', key: 'field_hospital', level: 6 } as const;
export const QUEST_LISTS = {
  now: { label: '**Dipilih (config sekarang):** Rumah Sakit lv3 wajib di Bab 4', chapters: CHAPTERS },
  lv6: { label: 'Sebelumnya: Rumah Sakit lv6 wajib', chapters: withHospital4((x) => ({ ...x, goal: HOSPITAL_6 })) },
  optional: { label: 'Tidak dipilih: Rumah Sakit lv6 menjadi opsional', chapters: withHospital4((x) => ({ ...x, goal: HOSPITAL_6, required: false })) },
} as const;
export type QuestList = keyof typeof QUEST_LISTS;

interface FollowerRow {
  label: string;
  suggestions: QueueSimResult;
  quests: QueueSimResult;
}
const cache = new Map<string, FollowerRow>();
export function questFollowerRow(c: (typeof QUEST_CASES)[number], list: QuestList = 'now'): FollowerRow {
  const id = `${c.label}|${list}`;
  let row = cache.get(id);
  if (!row) {
    const suggestions = list === 'now' ? simulateQueues({ ...options(c), picker: 'suggestions' }) : questFollowerRow(c).suggestions;
    cache.set(id, (row = { label: c.label, suggestions, quests: simulateQueues({ ...options(c), picker: 'quests', chapters: QUEST_LISTS[list].chapters }) }));
  }
  return row;
}
export const questFollowerRows = (list: QuestList = 'now') => QUEST_CASES.map((c) => questFollowerRow(c, list));

/** Quest follower ÷ suggestion follower − 1 (positive = slower). */
export const questSlowdown = (row: ReturnType<typeof questFollowerRows>[number], hq: number) => reachedAt(row.quests, hq) / reachedAt(row.suggestions, hq) - 1;

const signed = (v: number) => `${v >= 0 ? '+' : '−'}${(Math.abs(v) * 100).toFixed(1).replace('.', ',')}%`;

export function questSection11e(): string {
  const rows = questFollowerRows();
  return [
    '## Fase 11E-1: pengikut quest vs pengikut saran',
    '',
    'Pengikut quest mengikuti kartu saran (pelacak menyorot quest yang dimajukan kartu teratas), dan saat tidak ada kartu yang bisa dimulai ia memakai slot yang menganggur untuk quest bangunan yang tidak ditawarkan kartu (tombol "Pergi"). Quest hitungan (kamp, kumpul, latih) dianggap selesai bersamaan. Keduanya dengan Pasar config, skenario c 11B-2. Sasaran: paling lambat 2% ke Markas 6, 8, dan 10. Hadiah quest belum dihitung (11E-3).',
    '',
    table(
      ['Kasus', 'Pengikut saran Markas 6 / 8 / 10', 'Pengikut quest', 'Selisih (+ = lebih lambat)'],
      rows.map((r) => [
        r.label,
        QUEST_HQS.map((h) => hm(reachedAt(r.suggestions, h))).join(' / '),
        QUEST_HQS.map((h) => hm(reachedAt(r.quests, h))).join(' / '),
        QUEST_HQS.map((h) => signed(questSlowdown(r, h))).join(' / '),
      ]),
    ),
    '',
    '### v1.1.1: Rumah Sakit dan batas 2%',
    '',
    'Sampai v1.1.0 simulasi ini tidak bisa membangun Rumah Sakit, jadi biaya misi "Rumah Sakit lv6" (Bab 4) tidak pernah terlihat. Setelah terlihat, misi itu melewati batas 2% di Markas 8, jadi diturunkan ke lv3 (keputusan 2026-12-25). Kasus tanpa Penyintas berhenti di Bab 1 (misi "Penyintas bekerja"), jadi tidak ikut mengukur ini.',
    '',
    table(
      ['Daftar misi', ...QUEST_CASES.filter((c) => c.survivors).map((c) => `${c.label}: Markas 6 / 8 / 10`)],
      (Object.keys(QUEST_LISTS) as QuestList[]).map((list) => [
        QUEST_LISTS[list].label,
        ...QUEST_CASES.filter((c) => c.survivors).map((c) => QUEST_HQS.map((h) => signed(questSlowdown(questFollowerRow(c, list), h))).join(' / ')),
      ]),
    ),
    '',
    'Temuan saat menyusun Bab: (1) kalau pengikut mendahulukan kartu quest di atas kartu saran yang skornya lebih tinggi (mis. Markas sebelum plot baru atau Pondok), Markas 6 sampai 24% lebih lambat; karena itu pelacak menyorot quest kartu teratas dulu, lalu quest aktivitas, baru quest bangunan lain. (2) "Gudang lv4" di Bab 2 menarik Gudang mendahului Markas (Markas 6 +5–6%); diganti "Gudang lv3".',
  ].join('\n');
}
