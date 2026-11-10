/**
 * The "Usulan" section: proposed number changes. NOTHING here is applied: current values are read
 * from the shared config, proposed values are only written into the report, and every impact is
 * either computed with a what-if run of the same simulations or stated as an expectation to check.
 */
import { BUILDINGS, CAMPS, ERUPTION, FORTRESS, gatherRatePerHour, MARCH, RESOURCE_KEYS, TIER_RULES, UNITS } from '@nusantarax/shared';
import type { Analysis } from './analysis';
import { hm, n0, n1, n2, pct } from './format';
import { simulateEconomy } from './sim/economy';
import { siegeNpc } from './sim/fortress';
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

const reached = (r: ReturnType<typeof simulateEconomy>, hq: number) => r.milestones.find((m) => m.hq === hq)?.reachedAtMs ?? NaN;

export function proposals(a: Analysis): Proposal[] {
  const out: Proposal[] = [];

  // ---- g. Eruption Material: gathering is faster than any raid. ----
  const botGatherer = a.material.gatherers[0];
  const westMedian = median(a.material.travel.sumbawa_west);
  const eastMedian = median(a.material.travel.sumbawa_east);
  if (botGatherer) {
    const t = contestThreshold(botGatherer.carry, westMedian);
    // One level below the threshold: a margin for scouting and reaction time.
    const level = Math.max(1, t.maxLevel - 1);
    const newGatherMs = (botGatherer.carry / gatherRatePerHour(level)) * 3_600_000;
    out.push({
      title: 'Material Letusan dikumpulkan lebih lambat',
      where: 'config/eruption.ts → ERUPTION.material.level',
      current: `level ${ERUPTION.material.level} (laju ${n0(gatherRatePerHour(ERUPTION.material.level))}/jam)`,
      proposed: `level ${level} (laju ${n0(gatherRatePerHour(level))}/jam)`,
      reason: `Muatan bot pengumpul (${n0(botGatherer.carry)}) selesai dalam ${hm(botGatherer.gatherMs)}, sedangkan raider dari Sumbawa Barat butuh ${hm(westMedian)} (median) dan dari Sumbawa Timur ${hm(eastMedian)}. Perebutan hanya mungkin bila laju kumpul ≤ ${n0(t.maxRatePerHour)}/jam (= muatan ÷ waktu tempuh raider), yaitu level ≤ ${t.maxLevel}. Diusulkan satu level di bawahnya sebagai margin untuk mengintai dan bereaksi.`,
      impact: `Muatan yang sama butuh ${hm(newGatherMs)}: ${hm(newGatherMs - westMedian)} lebih lama dari perjalanan raider Sumbawa Barat dan ${hm(newGatherMs - eastMedian)} lebih lama dari Sumbawa Timur. Titik 60.000 lebih lama habis, sehingga lebih banyak pemain sempat datang. Butuh jendela yang lebih panjang (usulan berikutnya).`,
    });
  }
  const windowMin = ERUPTION.materialMs / 60_000;
  out.push({
    title: 'Material Letusan bertahan lebih lama',
    where: 'config/eruption.ts → ERUPTION.materialMs',
    current: `${windowMin} menit`,
    proposed: `${windowMin + 10} menit`,
    reason: `Raider perlu ${hm(westMedian)} dari Sumbawa Barat untuk tiba, lalu masih harus bertarung dan memulai kumpul. Dengan jendela ${hm(a.material.windowMs)} dan laju lebih lambat (usulan di atas), pengumpul yang datang belakangan tidak sempat mengisi muatan sebelum Material hilang.`,
    impact: 'Lebih banyak waktu untuk merebut dan mengumpulkan; tumpang tindih dengan letusan berikutnya tetap tidak ada (5 + 10 + 30 < 60 menit).',
  });

  // ---- f. NPC fortress garrisons fall to one attack. ----
  const west = a.fortress.npc.find((f) => f.zone === 'sumbawa_west');
  if (west) {
    const mid = west.sieges.find((s) => s.attackUnits > 500) ?? west.sieges[1];
    const scale = 3;
    const whatIf = mid ? siegeNpc('sumbawa_west', 'mix2', SIEGE_MID_BUDGET, scale) : null;
    out.push({
      title: 'Garnisun NPC Benteng Sumbawa Barat diperkuat',
      where: 'config/fortress.ts → FORTRESS.npcGarrison.sumbawa_west',
      current: `${n0(west.units)} unit (power ${n0(west.power)})`,
      proposed: `×${scale}: ${n0(west.units * scale)} unit (power ${n0(west.power * scale)})`,
      reason: `Satu serangan ${n0(west.sieges[0]?.attackUnits ?? 0)} unit campuran T2 sudah merebutnya dalam ${west.sieges[0]?.attacks ?? '—'} serangan, padahal raider bot menyerang dengan power ≥ 1.500. Benteng termudah terlalu murah untuk direbut ulang berkali-kali.`,
      impact: whatIf
        ? `Serangan ${n0(whatIf.attackUnits)} unit campuran T2 butuh ${Number.isFinite(whatIf.attacks) ? whatIf.attacks : 'lebih dari 50'} serangan (sebelumnya ${mid?.attacks ?? '—'}); total korban ${n0(whatIf.lost)} unit.`
        : 'Lebih banyak serangan yang dibutuhkan.',
    });
  }
  const changes = a.botrun?.ownership.changes;
  out.push({
    title: 'Perisai singkat setelah benteng direbut (usulan desain)',
    where: 'config/fortress.ts → (baru) FORTRESS.captureShieldMs',
    current: 'tidak ada',
    proposed: '10 menit waktu game',
    reason:
      changes !== undefined
        ? `Uji bot tanpa --boost-refill: ${changes} pergantian pemilik dalam ${hm((a.botrun?.realDurationMs ?? 0) * (a.botrun?.timeScale ?? 1))} waktu game, rata-rata dikuasai ${hm(a.botrun?.ownership.averageHeldGameMs ?? 0)}, terpendek ${hm(Math.min(...(a.botrun?.ownership.holdings.map((h) => h.heldGameMs) ?? [0])))} (Fase 8 dengan --boost-refill: 16 kali). ${(changes ?? 0) <= 6 ? 'Tanpa isi ulang sumber daya pergantian sudah jauh lebih jarang, jadi perisai ini prioritas rendah: pertimbangkan setelah usulan garnisun NPC diterapkan dan diuji ulang.' : 'Pemilik baru hampir tidak sempat mengirim garnisun.'}`
        : 'Fase 8: 16 pergantian pemilik dalam 30 menit dengan --boost-refill; pemilik baru hampir tidak sempat mengirim garnisun.',
    impact: 'Pemilik baru sempat menempatkan garnisun sebelum serangan balasan, jadi kepemilikan terpendek tidak lagi beberapa menit. Ini aturan baru (bukan hanya angka), jadi perlu persetujuan desain dan test.',
  });

  // ---- b/c. T2 is worse value than T1. ----
  const t1 = a.training.filter((r) => r.combat && r.tier === 1);
  const t2 = a.training.filter((r) => r.combat && r.tier === 2);
  const avg = (rows: typeof t1, f: (r: (typeof t1)[number]) => number) => rows.reduce((s, r) => s + f(r), 0) / rows.length;
  const ratio = avg(t2, (r) => r.powerPer1000Resources) / avg(t1, (r) => r.powerPer1000Resources);
  // Cost multiplier giving T2 about 95% of T1's power per resource (power scales with statMultiplier).
  const base = (['infantry', 'vehicle', 'artillery'] as const).map((u) => RESOURCE_KEYS.reduce((s, r) => s + UNITS[u].cost[r], 0));
  const targetM = (m: number) => base.reduce((s, b) => s + (TIER_RULES[2].statMultiplier * b) / (b * m + TIER_RULES[2].geothermalPerUnit), 0) / base.length;
  let m = TIER_RULES[2].costMultiplier;
  while (m > 1.2 && targetM(m) < 0.95) m = Math.round((m - 0.05) * 100) / 100;
  out.push({
    title: 'Biaya T2 diturunkan',
    where: 'config/units.ts → TIER_RULES[2].costMultiplier',
    current: `×${n2(TIER_RULES[2].costMultiplier)} (power per sumber daya T2 = ${pct(ratio)} dari T1)`,
    proposed: `×${n2(m)} (≈ ${pct(targetM(m))} dari T1)`,
    reason: `Pada biaya setara, komposisi T2 kalah dari T1 (menang: Penjaga T2 ${a.duels.winsBudget.infantry2 ?? 0}, Rover T2 ${a.duels.winsBudget.vehicle2 ?? 0}, Pelontar T2 ${a.duels.winsBudget.artillery2 ?? 0} dari 16; Rover T1 ${a.duels.winsBudget.vehicle1 ?? 0}). T2 juga butuh Barak lv4 dan Geotermal, jadi sedikit lebih mahal per power masih wajar, tapi tidak ${pct(1 - ratio)} lebih buruk.`,
    impact: 'T2 menjadi pilihan nyata setelah Barak lv4; latihan T2 lebih murah dalam Pangan/Obsidian/Sulfur. Jalankan npm run balance lagi setelah diubah untuk memeriksa matriks bagian c.',
  });

  if (a.duels.dominantBudget.length > 0) {
    const v = UNITS.vehicle.cost;
    out.push({
      title: 'Rover Abu T1 sedikit lebih mahal',
      where: 'config/units.ts → UNITS.vehicle.cost',
      current: `${v.food} / ${v.obsidian} / ${v.sulfur} (Pangan / Obsidian / Sulfur)`,
      proposed: `${v.food + 5} / ${v.obsidian + 5} / ${v.sulfur} (+${pct(10 / (v.food + v.obsidian + v.sulfur))})`,
      reason: `Pada biaya setara, Rover T1 menang di semua ${a.duels.winsBudget.vehicle1 ?? 0} duelnya, sebagai penyerang maupun bertahan (satu-satunya komposisi dominan). Pada power setara ${a.duels.dominantPower.length ? 'ada komposisi dominan lain' : 'tidak ada yang dominan'} dan Rover T1 menang ${a.duels.winsPower.vehicle1 ?? 0} kali, jadi masalahnya harga, bukan statistik.`,
      impact: 'Rover tetap unggul atas Penjaga (segitiga keunggulan) tetapi tidak lagi menjadi pilihan terbaik terhadap semua komposisi. Periksa ulang matriks bagian c setelah diubah.',
    });
  }

  // ---- d. PvE is very profitable. ----
  const ratios = a.camps.t1.map((c) => c.ratio).filter(Number.isFinite);
  const minRatio = Math.min(...ratios);
  const factor = Math.max(0.4, Math.round((2.5 / minRatio) * 10) / 10);
  if (minRatio > 2.5) {
    out.push({
      title: 'Hadiah kamp Ash Walker dikurangi',
      where: 'config/camps.ts → CAMPS.reward',
      current: `lv1 ${n0(sumAmounts(CAMPS.reward[0]))} … lv8 ${n0(sumAmounts(CAMPS.reward[7]))} (total sumber daya)`,
      proposed: `×${n1(factor)} di semua level`,
      reason: `Dengan pasukan minimum (campuran T1), hadiah = ${n1(minRatio)}–${n1(Math.max(...ratios))}× biaya korban (gugur dihitung biaya latih, terluka biaya rawat); dengan pasukan 1,5× bahkan ${n1(Math.min(...a.camps.t1Safe.map((c) => c.ratio)))}–${n1(Math.max(...a.camps.t1Safe.map((c) => c.ratio)))}×. Kamp lv1 memberi ${n0(sumAmounts(CAMPS.reward[0]))} sumber daya, setara beberapa jam produksi kota awal.`,
      impact: `Rasio hadiah/korban menjadi sekitar ${n1(minRatio * factor)}–${n1(Math.max(...ratios) * factor)}× pada pasukan minimum: PvE tetap menguntungkan tetapi tidak lagi menggantikan ekonomi kota.`,
    });
  }

  // ---- a/e. Gathering outpaces the city. ----
  // Search: the highest base rate at which one gathering march at most halves the time to HQ 6
  // (gathering clearly helps, but the city still carries half the progress).
  const cityHq6 = reached(a.economy.city, 6);
  let proposedRate: number = MARCH.gather.baseRatePerHour;
  let whatIfGather = a.economy.gather;
  for (const rate of [5000, 4000, 3000, 2500, 2000, 1500, 1200, 1000, 800, 600]) {
    const sim = simulateEconomy({ bonuses: null, withGather: true, gatherRateMultiplier: rate / MARCH.gather.baseRatePerHour });
    proposedRate = rate;
    whatIfGather = sim;
    if (reached(sim, 6) >= cityHq6 / 2) break;
  }
  const early = a.gather.find((g) => g.stage.key === 'early');
  const earlyCycle = early?.cycles[(early.stage.pointLevel ?? 1) - 1];
  out.push({
    title: 'Laju kumpul dasar diturunkan',
    where: 'config/march.ts → MARCH.gather.baseRatePerHour',
    current: `${n0(MARCH.gather.baseRatePerHour)}/jam`,
    proposed: `${n0(proposedRate)}/jam`,
    reason: `Satu march kumpul awal (100 Penjaga T1, titik lv2) menghasilkan ${n0(earlyCycle?.perHour ?? 0)}/jam, sedangkan seluruh produksi kota di tahap itu ${n0(early?.cityPerHour ?? 0)}/jam. Akibatnya Markas lv6 dicapai dalam ${hm(reached(a.economy.gather, 6))} dengan kumpul vs ${hm(reached(a.economy.city, 6))} tanpa kumpul, jadi bangunan produksi hampir tidak berarti.`,
    impact: `Nilai usulan adalah laju tertinggi (dicari dengan simulasi bagian a) di mana satu march kumpul paling banyak memangkas separuh waktu ke Markas lv6. Dengan ${n0(proposedRate)}/jam (varian kota + kumpul): Markas lv5 ${hm(reached(whatIfGather, 5))} (sekarang ${hm(reached(a.economy.gather, 5))}), lv6 ${hm(reached(whatIfGather, 6))} (sekarang ${hm(reached(a.economy.gather, 6))}; kota saja ${hm(cityHq6)}), lv10 ${hm(reached(whatIfGather, 10))} (sekarang ${hm(reached(a.economy.gather, 10))}). Kumpul tetap penting tetapi tidak lagi menggantikan kota. GDD awalnya menulis 300/jam; nilai 6.000/jam berasal dari keputusan Fase 5 (DESIGN-TODO).`,
  });

  // ---- a. Obsidian is the bottleneck almost everywhere. ----
  const waitBy = (r: typeof a.economy.city) => {
    const total: Record<string, number> = {};
    for (const s of r.steps) if (s.bottleneck) total[s.bottleneck] = (total[s.bottleneck] ?? 0) + s.waitMs;
    return total;
  };
  const city = waitBy(a.economy.city);
  const allWait = Object.values(city).reduce((s, v) => s + v, 0);
  const obsidianShare = (city.obsidian ?? 0) / (allWait || 1);
  const mine = BUILDINGS.obsidian_mine.production?.basePerHour ?? 0;
  out.push({
    title: 'Tambang Obsidian berproduksi lebih banyak',
    where: 'config/buildings.ts → BUILDINGS.obsidian_mine.production.basePerHour',
    current: `${n0(mine)}/jam di lv1`,
    proposed: `${n0(mine * 1.3)}/jam di lv1 (+30%)`,
    reason: `Tanpa kumpul, ${pct(obsidianShare)} dari seluruh waktu tunggu sumber daya sampai Markas lv10 disebabkan Obsidian. Biaya bangunan memakai Obsidian sebanyak atau lebih dari Pangan, padahal Tambang Obsidian (${n0(mine)}/jam) lebih lambat dari Ladang Abu (${n0(BUILDINGS.ash_farm.production?.basePerHour ?? 0)}/jam).`,
    impact: 'Waktu tunggu tersebar lebih merata antar sumber daya; Markas lv5–lv6 lebih cepat untuk pemain yang tidak mengumpulkan. Jalankan npm run balance lagi untuk angka barunya.',
  });

  return out;
}

const SIEGE_MID_BUDGET = 60_000;
const sumAmounts = (r: { food: number; obsidian: number; sulfur: number; geothermal: number } | undefined) => (r ? r.food + r.obsidian + r.sulfur + r.geothermal : 0);

export { FORTRESS };
