import { CAMPS, STAMINA, expectedCampChests, expectedLootSpeedupSeconds, RESOURCE_KEYS, type ZoneKey } from '@nusantarax/shared';
import { scenarios } from './durationStudy';
import { hm, n0, n2, table } from './format';
import { gatherCycle, GATHER_STAGES } from './sim/gather';
import { evaluateVariant, PROFILE_STAGES, profileRow, type StaminaVariant, type VariantResult } from './sim/profiles';

/**
 * "Stamina dan hadiah kamp (11B-1c)": variants A and B for decision C4, before (no stamina) vs
 * after, the chest speedup budget with stamina, and the note on weak late-game gathering.
 * Variants are data here; config/stamina.ts and CAMPS.reward change only after the user picks one.
 */
/** Camp rewards before 11B-1c (totals per level, 11B-1b). */
export const REWARD_BEFORE_11B1C = [1_600, 3_300, 6_000, 18_260, 29_750, 47_600, 70_000, 88_000];
/** Current config (variant B since 2026-11-13). */
const BASE = CAMPS.reward.map((r) => RESOURCE_KEYS.reduce((s, k) => s + r[k], 0));

/** Before 11B-1c: no stamina, rewards of 11B-1b, no zone multiplier. */
export const BEFORE: StaminaVariant = {
  key: 'A',
  label: 'sebelum (tanpa stamina)',
  max: Infinity,
  regenPerHour: 12,
  costs: REWARD_BEFORE_11B1C.map(() => 0),
  zoneMultiplier: { sumbawa: 1, tambora: 1 },
  rewardBase: REWARD_BEFORE_11B1C,
};

export const VARIANT_A: StaminaVariant = {
  key: 'A',
  label: 'A: biaya 2–55 seperti rencana',
  max: 120,
  regenPerHour: 12,
  costs: [2, 4, 6, 10, 16, 25, 38, 55],
  zoneMultiplier: { sumbawa: 1, tambora: 1 },
  rewardBase: REWARD_BEFORE_11B1C,
};

export const VARIANT_B: StaminaVariant = {
  key: 'B',
  label: 'B: biaya rapat 4–20 (5×), hadiah lv6–8 diratakan (DIPILIH, sekarang di config)',
  max: STAMINA.max,
  regenPerHour: STAMINA.regenPerHour,
  costs: STAMINA.campAttackCost,
  zoneMultiplier: { sumbawa: CAMPS.zoneRewardMultiplier.sumbawa_west, tambora: CAMPS.zoneRewardMultiplier.tambora },
  rewardBase: BASE,
};

const ZONE: Partial<Record<ZoneKey, string>> = { lombok_west: 'Lombok', sumbawa_west: 'Sumbawa', tambora: 'Tambora' };
const LIMIT: Record<string, string> = { stamina: 'stamina', training: 'latih ulang', healing: 'rawat', march: 'march' };
const x = (v: number) => (Number.isFinite(v) ? `${n2(v)}×` : '—');

function stageRows(r: VariantResult): string[][] {
  return r.stages.map((s) => [
    s.stage.label,
    `lv${s.best.level} (${LIMIT[s.best.limit] ?? s.best.limit})`,
    n0(s.raiderPerHour),
    n0(s.gatherPerHour),
    x(s.ratio),
    Number.isFinite(s.fullBarAttacks) ? `${s.fullBarAttacks} × lv${s.best.level}` : 'tak terbatas',
    Number.isFinite(s.refillHours) ? hm(s.refillHours * 3_600_000) : '—',
    Number.isFinite(s.burst.hours) ? `${hm(s.burst.hours * 3_600_000)} → ${n0(s.burst.income)} (= ${n2(s.burst.gatherHours)} j kumpul)` : '—',
  ]);
}

function levelRows(r: VariantResult): string[][] {
  return r.levels
    .filter((l) => l.zone in ZONE)
    .map((l) => [
      `lv${l.level} ${ZONE[l.zone]}`,
      n0(l.reward),
      l.cost > 0 ? String(l.cost) : '—',
      `${x(l.ratio)}${l.floorOk ? '' : ' ⚠ < 2×'}`,
      `${x(l.worst)} / ${l.cap}×${l.capOk ? '' : ' ⚠'}`,
      l.cost > 0 ? n0(l.netPerStamina) : '—',
    ]);
}

/** Chest speedups per day from camps for a raider who spends all refill (continuous), vs the 11B share of the budget. */
function chestBudget(r: VariantResult, budget11b: number): string[][] {
  const perChest = expectedLootSpeedupSeconds('chest_ash') * 1000;
  return r.stages.map((s) => {
    const attacksPerDay = s.best.perHour * 24;
    const ms = attacksPerDay * expectedCampChests(s.best.level) * perChest;
    return [s.stage.label, n2(attacksPerDay), n2(expectedCampChests(s.best.level)), hm(ms), `${Math.round((ms / budget11b) * 100)}%`];
  });
}

export function staminaSection(): string {
  const before = evaluateVariant(BEFORE);
  const a = evaluateVariant(VARIANT_A);
  const b = evaluateVariant(VARIANT_B);
  const s = scenarios(null, false);
  // 11B budget: speedups cover at most 20% of the daily build time, 11B sources get 40% of that.
  const budget11b = 0.4 * 0.2 * s.b.buildMsPerDay;
  const stageHead = ['Tahap', 'Kamp terbaik (pembatas)', 'Raider/jam', 'Gatherer/jam', 'Raider ÷ gatherer', 'Stamina penuh', 'Isi penuh', 'Habiskan sekali duduk'];
  const levelHead = ['Kamp', 'Hadiah', 'Biaya stamina', 'Hadiah ÷ korban (pasukan raider)', 'Terburuk / batas zona', 'Bersih per stamina'];

  const late = GATHER_STAGES[GATHER_STAGES.length - 1]!;
  const lateNow = gatherCycle(late.troops, late.pointLevel);
  const pointUp = gatherCycle(late.troops, late.pointLevel + 2);
  const growthUp = gatherCycle(late.troops, late.pointLevel, undefined, (1.25 / 1.15) ** (late.pointLevel - 1));
  const t3 = gatherCycle(late.troops.map((t) => ({ ...t, tier: 3 as const })), late.pointLevel);
  const tamboraGather = profileRow(PROFILE_STAGES[2]!).gatherPerHour;
  const tamboraCampNow = BASE[7] ?? 0; // current config (variant B)
  const gatherRow = (label: string, perMarch: number) => [label, n0(perMarch), n0(perMarch * (tamboraGather / lateNow.perHour)), n2(tamboraCampNow / (perMarch * (tamboraGather / lateNow.perHour)))];

  return [
    '## Stamina dan hadiah kamp (11B-1c)',
    '',
    'Model profil (`tools/balance/src/sim/profiles.ts`): satu kota di jalur standar, waktu game, tanpa PvP, tanpa persaingan kamp. Raider menyerang kamp di zonanya dengan 1,2× pasukan minimum dan memilih level dengan pendapatan bersih per jam terbesar. Laju serangan = paling kecil dari: march ÷ pulang-pergi (12 petak), 1 ÷ waktu latih ulang korban gugur, 1 ÷ waktu rawat korban luka, dan isi ulang stamina ÷ biaya. Gatherer memakai semua march-nya untuk kumpul. Pendapatan = di luar produksi kota (sama untuk keduanya).',
    '',
    'Sasaran: raider ÷ gatherer 1–1,5× di ketiga tahap. Hadiah ÷ korban minimal 2× (10B-2). Batas zona dicek per (level, zona) dengan komposisi paling untung: Lombok 4× (komposisi T1, keputusan C3), Sumbawa 5×, Tambora 6×.',
    '',
    '### Sebelum: tanpa stamina',
    '',
    table(stageHead, stageRows(before)),
    '',
    `### Varian ${VARIANT_A.label}`,
    '',
    `Kapasitas ${VARIANT_A.max}, isi ulang ${VARIANT_A.regenPerHour}/jam (penuh dalam ${hm((VARIANT_A.max / VARIANT_A.regenPerHour) * 3_600_000)}), biaya lv1–8: ${VARIANT_A.costs.join(' / ')}. Pengali zona Sumbawa ${n2(VARIANT_A.zoneMultiplier.sumbawa)}, Tambora ${n2(VARIANT_A.zoneMultiplier.tambora)}. Hadiah tetap seperti sekarang. Semua syarat: ${a.ok ? '**terpenuhi**' : '**tidak terpenuhi**'}.`,
    '',
    table(stageHead, stageRows(a)),
    '',
    table(levelHead, levelRows(a)),
    '',
    `### Varian ${VARIANT_B.label}`,
    '',
    `Kapasitas ${VARIANT_B.max}, isi ulang ${VARIANT_B.regenPerHour}/jam (penuh dalam ${hm((VARIANT_B.max / VARIANT_B.regenPerHour) * 3_600_000)}), biaya lv1–8: ${VARIANT_B.costs.join(' / ')} (termahal ${n2(Math.max(...VARIANT_B.costs) / Math.min(...VARIANT_B.costs))}× termurah). Pengali zona Sumbawa ${n2(VARIANT_B.zoneMultiplier.sumbawa)}, Tambora ${n2(VARIANT_B.zoneMultiplier.tambora)}. Hadiah lv6 / lv7 / lv8: ${[5, 6, 7].map((i) => `${n0(REWARD_BEFORE_11B1C[i] ?? 0)} → ${n0(VARIANT_B.rewardBase[i] ?? 0)}`).join(' / ')}; lv1–5 tetap. Semua syarat: ${b.ok ? '**terpenuhi**' : '**tidak terpenuhi**'}.`,
    '',
    table(stageHead, stageRows(b)),
    '',
    table(levelHead, levelRows(b)),
    '',
    '### Pengali zona',
    '',
    'Di kedua varian pengali zona Sumbawa dan Tambora menjadi 1,0. Dengan stamina, yang membatasi adalah sasaran raider ≤ 1,5× gatherer, bukan batas zona 5×/6×: pengali Sumbawa atau Tambora di atas ±1,03 langsung membuat raider di atas 1,5×. Batas zona tetap dicek (semua di dalam batas); aturan "+1×" (9a-3) tidak dipakai karena raider tidak pernah di bawah 1×.',
    '',
    '### Peti kamp dan anggaran percepatan',
    '',
    `Peti Ash Walker sekarang hanya berisi percepatan (paket sumber daya dihapus; nilai harapan sumber daya peti = 0). Nilai harapan percepatan per peti: ${hm(expectedLootSpeedupSeconds('chest_ash') * 1000)}. Porsi sumber 11B dari anggaran: 40% × 20% × waktu bangun harian (${hm(s.b.buildMsPerDay)}/hari, skenario b kota saja) = **${hm(budget11b)}/hari** untuk semua sumber 11B (kamp, Material, paket awal). Raider yang memakai seluruh isi ulang (24 jam):`,
    '',
    table(['Tahap', 'Serangan/hari', 'Peti per kemenangan', 'Percepatan/hari', 'dari porsi 11B'], chestBudget(b, budget11b)),
    '',
    'Varian A memberi hampir sama (pendapatan per stamina sama; levelnya berbeda). Raider yang memakai seluruh isi ulang setiap hari mendapat ±2× porsi 11B dari peti kamp saja, di ketiga tahap. **Tidak diubah sekarang**: diputuskan di 11B-2 bersama seluruh anggaran percepatan (K4), dengan syarat peluang peti tetap naik per level kamp (di varian B hadiah bersih per stamina lv4–8 hampir sama, jadi peti adalah alasan utama menyerang kamp yang lebih kuat).',
    '',
    '### Keputusan (C4, 2026-11-13)',
    '',
    '**Varian B dipilih** dan sudah ditulis ke config (`STAMINA.campAttackCost`, `CAMPS.reward` lv6–8, pengali zona 1,0). Alasannya: Pendapatan raider sama (1,3–1,4× gatherer di ketiga tahap) dan semua batas terpenuhi, tetapi stamina penuh cukup untuk 6–20 serangan, bukan 2–4 di Sumbawa/Tambora pada varian A. Sesi bermain terasa lebih wajar. Harganya: hadiah lv6–8 turun 26–47% (rasio terhadap korban 2,8–3,7×, tetap di atas 2×), dan biaya lv1–2 sama-sama 4.',
    '',
    '## Catatan: pengumpulan di akhir permainan lemah',
    '',
    `Gatherer tahap lanjut (${late.label}, ${late.troops.map((t) => `${t.count} ${t.unitType} T${t.tier}`).join(' + ')}, titik lv${late.pointLevel}) mendapat ±${n0(lateNow.perHour)}/jam per march, ${n0(tamboraGather)}/jam dengan semua march di Markas 9 — hampir sama dengan produksi kotanya. Satu hadiah kamp Tambora lv8 (sekarang ${n0(tamboraCampNow)}) setara ±${n2(tamboraCampNow / tamboraGather)} jam mengumpulkan. Usulan (TIDAK diterapkan; dampak dari uji "bagaimana jika" di simulasi):`,
    '',
    table(['Usulan', 'Per march/jam', 'Semua march (Markas 9)/jam', 'Satu kamp lv8 = jam kumpul'], [
      gatherRow('Sekarang', lateNow.perHour),
      gatherRow(`(a) titik lv${late.pointLevel + 2} untuk Markas 8+ (Tambora/Sumbawa Timur)`, pointUp.perHour),
      gatherRow('(b) laju naik ×1,25 per level titik (sekarang ×1,15)', growthUp.perHour),
      gatherRow('(c) tahap profil "akhir" dengan pasukan T3', t3.perHour),
    ]),
    '',
    'Keputusan menunggu sesi bermain dengan angka baru (`docs/TODO.md`). Gatherer yang lebih kuat juga menaikkan batas pendapatan raider (sasaran 1–1,5× gatherer), jadi biaya stamina wajib dihitung ulang kalau usulan (a) atau (b) diterapkan.',
  ].join('\n');
}
