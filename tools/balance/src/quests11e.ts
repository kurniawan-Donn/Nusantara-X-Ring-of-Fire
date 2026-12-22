import { MARKET, MARKET_PARAMS, QUEUES } from '@nusantarax/shared';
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

const cache = new Map<string, { label: string; suggestions: QueueSimResult; quests: QueueSimResult }>();
export function questFollowerRow(c: (typeof QUEST_CASES)[number]) {
  let row = cache.get(c.label);
  if (!row) cache.set(c.label, (row = { label: c.label, suggestions: simulateQueues({ ...options(c), picker: 'suggestions' }), quests: simulateQueues({ ...options(c), picker: 'quests' }) }));
  return row;
}
export const questFollowerRows = () => QUEST_CASES.map(questFollowerRow);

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
    'Temuan saat menyusun Bab: (1) kalau pengikut mendahulukan kartu quest di atas kartu saran yang skornya lebih tinggi (mis. Markas sebelum plot baru atau Pondok), Markas 6 sampai 24% lebih lambat; karena itu pelacak menyorot quest kartu teratas dulu, lalu quest aktivitas, baru quest bangunan lain. (2) "Gudang lv4" di Bab 2 menarik Gudang mendahului Markas (Markas 6 +5–6%); diganti "Gudang lv3".',
  ].join('\n');
}
