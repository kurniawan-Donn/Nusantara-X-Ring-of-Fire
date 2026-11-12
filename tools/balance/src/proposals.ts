/**
 * The "Usulan" section. Two parts:
 *   1. the status of the 10B-1 proposals (what Phase 10B-2 applied, and what it did not and why);
 *   2. further proposals, each produced only while the data still shows its problem.
 * NOTHING here is applied: current values are read from the shared config; impacts come from
 * what-if runs of the same simulations (parameters, never config changes) or are expectations.
 */
import { BUILDINGS, CAMPS, ERUPTION, PRODUCTION_TABLES, gatherRatePerHour, MARCH, RESOURCE_KEYS, TIER_RULES, UNITS, type UnitType } from '@nusantarax/shared';
import type { Analysis } from './analysis';
import { hm, n0, n1, n2, pct, RESOURCE_NAME, UNIT_NAME } from './format';
import { COMPOSITIONS } from './sim/battle';
import { simulateEconomy } from './sim/economy';
import { gatherCycle } from './sim/gather';
import { contestThreshold, median } from './sim/material';

export interface Proposal {
  title: string;
  /** Config location, e.g. config/eruption.ts → ERUPTION.material.level. */
  where: string;
  current: string;
  proposed: string;
  reason: string;
  impact: string;
}

export interface ProposalStatus {
  number: number;
  title: string;
  status: 'diterapkan' | 'diterapkan (diubah)' | 'tidak diterapkan';
  detail: string;
}

/** What became of the 10B-1 proposals (decided with the user in Phase 10B-2). */
export const STATUS_10B1: readonly ProposalStatus[] = [
  {
    number: 1,
    title: 'Material Letusan dikumpulkan lebih lambat (level 8 → 4)',
    status: 'tidak diterapkan',
    detail:
      'Tujuannya (raider sempat tiba) tercapai lewat laju kumpul dasar baru (usulan 8). Laju Material = laju dasar × 1,15^(level−1), jadi dengan 2.500/jam level 8 sudah membuat muatan bot pengumpul butuh ~27 m (> raider ~17 m) dan masih penuh dalam jendela 30 menit. Level 4 akan butuh ~47 m, sehingga muatan tidak pernah penuh. Level tetap 8.',
  },
  { number: 2, title: 'Jendela Material Letusan 20 → 30 menit', status: 'diterapkan', detail: '`ERUPTION.materialMs` = 30 menit.' },
  {
    number: 3,
    title: 'Garnisun NPC benteng diperkuat',
    status: 'diterapkan (diubah)',
    detail:
      'Diperluas ke ketiga benteng dengan urutan kesulitan tetap: Sumbawa Barat ×3,5, Sumbawa Timur ×3, Tambora ×4. Dengan serangan campuran T2 562 unit: Barat 2 serangan, Timur 3, Tambora 8 (dengan serangan ~1.100 unit: 3 kali).',
  },
  {
    number: 4,
    title: 'Perisai singkat setelah benteng direbut',
    status: 'tidak diterapkan',
    detail: 'Aturan baru, ditunda: diuji ulang setelah garnisun NPC diperkuat (TODO.md, Fase 10B).',
  },
  { number: 5, title: 'Pengali biaya T2 1,8 → 1,55', status: 'diterapkan', detail: 'Ditambah T3 3,0 → 2,6 (target 85–90% power per sumber daya T1).' },
  { number: 6, title: 'Biaya Rover Abu T1 20/30/10 → 25/35/10', status: 'diterapkan', detail: '' },
  {
    number: 7,
    title: 'Hadiah kamp dikurangi',
    status: 'diterapkan (diubah)',
    detail:
      'Hanya lv1–3: 1.600 / 3.300 / 6.000 (campuran sumber daya sama), sehingga hadiah ÷ biaya korban 2–4× pada pasukan minimum. Lv4–8 sudah 3–4× dan tidak diubah. Batas "≤ 1 jam kumpul Awal" tidak bisa dipenuhi lv2–3 bersamaan dengan rasio ≥ 2×; rasio diutamakan.',
  },
  {
    number: 8,
    title: 'Laju kumpul dasar diturunkan',
    status: 'diterapkan (diubah)',
    detail: 'Versi moderat: 2.500/jam (bukan 1.200), sehingga satu march Awal ≈ 1,2× produksi kota tahap itu (target 1,0–1,3×).',
  },
  { number: 9, title: 'Tambang Obsidian 500 → 650/jam', status: 'diterapkan', detail: '' },
];

const reached = (r: ReturnType<typeof simulateEconomy>, hq: number) => r.milestones.find((m) => m.hq === hq)?.reachedAtMs ?? NaN;
const sum = (r: { food: number; obsidian: number; sulfur: number; geothermal: number } | undefined) => (r ? r.food + r.obsidian + r.sulfur + r.geothermal : 0);

/** Further proposals: only those whose problem is still visible in the data. */
export function proposals(a: Analysis): Proposal[] {
  const out: Proposal[] = [];
  const westMedian = median(a.material.travel.sumbawa_west);

  // Eruption Material: contest possible only if a load takes longer than the raider's trip and fits the window.
  const bot = a.material.gatherers[0];
  if (bot && (bot.gatherMs <= westMedian || bot.gatherMs > a.material.windowMs)) {
    const t = contestThreshold(bot.carry, westMedian);
    out.push({
      title: 'Material Letusan: laju kumpul',
      where: 'config/eruption.ts → ERUPTION.material.level',
      current: `level ${ERUPTION.material.level} (${n0(gatherRatePerHour(ERUPTION.material.level))}/jam; muatan bot ${hm(bot.gatherMs)})`,
      proposed: `level ≤ ${t.maxLevel}`,
      reason: `Raider Sumbawa Barat butuh ${hm(westMedian)}; jendela ${hm(a.material.windowMs)}.`,
      impact: 'Muatan bot pengumpul butuh lebih lama dari perjalanan raider dan masih penuh dalam jendela.',
    });
  }

  // Fortresses: Sumbawa Barat should not fall to one mid-size attack.
  const west = a.fortress.npc.find((f) => f.zone === 'sumbawa_west');
  if (west && (west.sieges[1]?.attacks ?? 0) < 2) {
    out.push({
      title: 'Garnisun NPC Sumbawa Barat',
      where: 'config/fortress.ts → FORTRESS.npcGarrison.sumbawa_west',
      current: `${n0(west.units)} unit`,
      proposed: 'diperkuat sampai serangan 562 unit butuh 2 serangan',
      reason: `Serangan 562 unit campuran T2 merebutnya dalam ${west.sieges[1]?.attacks} serangan.`,
      impact: 'Benteng termudah tidak lagi direbut ulang dalam satu serangan.',
    });
  }

  // Tier value.
  const value = (tier: number) => {
    const rows = a.training.filter((r) => r.combat && r.tier === tier);
    return rows.reduce((s, r) => s + r.powerPer1000Resources, 0) / rows.length;
  };
  const t2 = value(2) / value(1);
  const t3 = value(3) / value(1);
  if (t2 < 0.9 || t3 < 0.8) {
    out.push({
      title: 'Nilai T2/T3 per sumber daya',
      where: 'config/units.ts → TIER_RULES[2|3].costMultiplier',
      current: `T2 ×${n2(TIER_RULES[2].costMultiplier)} (${pct(t2)} dari T1), T3 ×${n2(TIER_RULES[3].costMultiplier)} (${pct(t3)})`,
      proposed: 'turunkan pengali sampai T2 ≥ 90% dan T3 ≥ 85%',
      reason: 'Tier lebih tinggi butuh Barak dan Geotermal; nilai per sumber daya yang jauh lebih rendah membuatnya tidak menarik.',
      impact: 'Periksa ulang matriks bagian c.',
    });
  }

  // Dominant compositions: make the dominant unit slightly more expensive.
  const dominant = [...new Set([...a.duels.dominantBudget, ...a.duels.dominantPower])];
  for (const key of dominant) {
    const comp = COMPOSITIONS.find((c) => c.key === key);
    const unit = comp?.parts[0]?.unitType as UnitType | undefined;
    if (!comp || !unit) continue;
    const cost = UNITS[unit].cost;
    const total = RESOURCE_KEYS.reduce((s, r) => s + cost[r], 0);
    out.push({
      title: `${comp.label} masih dominan`,
      where: `config/units.ts → UNITS.${unit}.cost`,
      current: `${cost.food} / ${cost.obsidian} / ${cost.sulfur}`,
      proposed: `+10% (${Math.round(total * 1.1)} total per unit), lalu periksa ulang`,
      reason: `${comp.label} menang di semua duelnya (${a.duels.dominantBudget.includes(key) ? 'biaya setara' : 'power setara'}).`,
      impact: `${UNIT_NAME[unit]} tetap kuat lewat segitiga keunggulan, tetapi tidak lagi pilihan terbaik terhadap semua komposisi.`,
    });
  }

  // Camps: reward ÷ casualty cost with the minimum army should be 2–4×.
  const off = a.camps.t1.filter((c) => Number.isFinite(c.ratio) && (c.ratio < 2 || c.ratio > 4));
  if (off.length > 0) {
    out.push({
      title: 'Hadiah kamp di luar 2–4×',
      where: 'config/camps.ts → CAMPS.reward',
      current: off.map((c) => `lv${c.level} ${n0(c.reward)} (${n1(c.ratio)}×)`).join(', '),
      proposed: off.map((c) => `lv${c.level} ≈ ${n0(Math.round((c.lossCost * 3) / 100) * 100)} (3×)`).join(', '),
      reason: 'Rasio hadiah ÷ biaya korban pada pasukan minimum keluar dari kisaran 2–4×.',
      impact: 'PvE tetap menguntungkan tanpa menggantikan ekonomi kota.',
    });
  }

  // Gathering: an early march should bring 1.0–1.3× the city's production at that stage.
  const early = a.gather.find((g) => g.stage.key === 'early');
  const earlyCycle = early ? early.cycles[early.stage.pointLevel - 1] : undefined;
  if (early && earlyCycle) {
    const ratio = earlyCycle.perHour / early.cityPerHour;
    if (ratio < 1 || ratio > 1.3) {
      let rate: number = MARCH.gather.baseRatePerHour;
      for (const r of [1500, 2000, 2250, 2500, 2750, 3000, 3500, 4000, 5000, 6000]) {
        const c = gatherCycle(early.stage.troops, early.stage.pointLevel, undefined, r / MARCH.gather.baseRatePerHour);
        if (c.perHour / early.cityPerHour >= 1 && c.perHour / early.cityPerHour <= 1.3) {
          rate = r;
          break;
        }
      }
      out.push({
        title: 'Laju kumpul dasar',
        where: 'config/march.ts → MARCH.gather.baseRatePerHour',
        current: `${n0(MARCH.gather.baseRatePerHour)}/jam (march Awal ${n1(ratio)}× produksi kota)`,
        proposed: `${n0(rate)}/jam`,
        reason: 'Target: satu march Awal 1,0–1,3× produksi kota tahap itu.',
        impact: `Markas lv6 (kota + kumpul): ${hm(reached(simulateEconomy({ bonuses: null, withGather: true, gatherRateMultiplier: rate / MARCH.gather.baseRatePerHour }), 6))}.`,
      });
    }
  }

  // Obsidian still the bottleneck of almost every wait (city only)?
  const waits: Record<string, number> = {};
  for (const s of a.economy.city.steps) if (s.bottleneck) waits[s.bottleneck] = (waits[s.bottleneck] ?? 0) + s.waitMs;
  const all = Object.values(waits).reduce((s, v) => s + v, 0) || 1;
  const [topResource, topWait] = Object.entries(waits).sort((x, y) => y[1] - x[1])[0] ?? ['', 0];
  if (topResource && topWait / all > 0.8) {
    const key = { food: 'ash_farm', obsidian: 'obsidian_mine', sulfur: 'sulfur_refinery', geothermal: 'geothermal_well' }[topResource] as keyof typeof BUILDINGS;
    out.push({
      title: `${RESOURCE_NAME[topResource as keyof typeof RESOURCE_NAME] ?? topResource} menjadi penghambat utama`,
      where: `config/economy.ts → LEGACY_V1_PRODUCTION.buildings.${key} lalu npm run balance -- --production-tables (atau biaya bangunan non-produksi di config/buildings.ts)`,
      current: `${n0(PRODUCTION_TABLES[key as keyof typeof PRODUCTION_TABLES][0]?.perHour ?? 0)}/jam per instans di lv1; ${pct(topWait / all)} waktu tunggu (kota saja)`,
      proposed: 'naikkan produksi lagi, atau turunkan porsi sumber daya ini di biaya bangunan (keputusan desain)',
      reason: `Tanpa kumpul, ${pct(topWait / all)} dari seluruh waktu tunggu sampai Markas lv10 disebabkan sumber daya ini.`,
      impact: 'Waktu tunggu tersebar lebih merata; progres tanpa kumpul lebih cepat. Periksa dengan npm run balance.',
    });
  }

  // Camp reward check against one hour of early gathering (information for the reader).
  if (earlyCycle && sum(CAMPS.reward[0]) > earlyCycle.perHour * 1.2) {
    out.push({
      title: 'Hadiah kamp lv1 di atas 1 jam kumpul Awal',
      where: 'config/camps.ts → CAMPS.reward[0]',
      current: n0(sum(CAMPS.reward[0])),
      proposed: `≤ ${n0(earlyCycle.perHour)}`,
      reason: `Satu jam kumpul march Awal = ${n0(earlyCycle.perHour)}.`,
      impact: 'Kamp kecil tidak lebih menguntungkan dari kumpul.',
    });
  }

  return out;
}
