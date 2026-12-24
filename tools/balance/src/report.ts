import { ECONOMY, LEGACY_V1_PRODUCTION, PRODUCTION_TABLES, ERUPTION, FACTION_KEYS, FORTRESS, MARCH, RESOURCE_KEYS, STARTING_RESOURCES, type ResourceKey } from '@nusantarax/shared';
import { DUEL_BUDGET, DUEL_POWER, PLAYER_GARRISONS, SIEGE_BUDGETS, STAGE_PRODUCTION_LEVEL, type Analysis } from './analysis';
import { BUILDING_NAME, FACTION_NAME, hm, n0, n1, n2, pct, RESOURCE_NAME, table, UNIT_CLASS, UNIT_NAME, ZONE_NAME } from './format';
import { proposals, STATUS_10B1 } from './proposals';
import { changesSection11b } from './changes11b';
import { staminaSection } from './stamina11c';
import { speedupSection11b2 } from './speedup11b2';
import { survivorSection11c } from './survivors11c';
import { recommendSection } from './recommend11cui';
import { marketSection11d } from './market11d';
import { questSection11e } from './quests11e';
import { finalSection11f } from './final11f';
import { mixedSection } from './mixed111';
import { rewardSection11e } from './rewards11e';
import { citySection } from './cityReport';
import type { Snapshot } from './snapshot';
import { COMPOSITIONS } from './sim/battle';
import type { EconomyResult, HqMilestone } from './sim/economy';
import { GATHER_STAGES, TYPICAL_DISTANCE_TILES } from './sim/gather';
import { median } from './sim/material';
import { hoursOfProduction, TRAIN_COUNT } from './sim/troops';

const at = (r: EconomyResult, hq: number) => r.milestones.find((m) => m.hq === hq);
const reached = (r: EconomyResult, hq: number) => at(r, hq)?.reachedAtMs ?? NaN;
const compLabel = (key: string) => COMPOSITIONS.find((c) => c.key === key)?.label ?? key;
/** "Ladang Abu #2" for plot ash_farm_2; unique buildings without a number. */
const plotLabel = (plotId: string) => {
  const m = /^(.*)_(\d)$/.exec(plotId);
  const key = (m ? m[1] : plotId === 'spear_barracks' ? 'barracks' : plotId) as keyof typeof BUILDING_NAME;
  return `${BUILDING_NAME[key] ?? plotId}${m ? ` #${m[2]}` : ''}`;
};
const zoneName = (z: string) => ZONE_NAME[z as keyof typeof ZONE_NAME] ?? z;

/** "Obsidian 84%, Pangan 16%" — wait time per bottleneck resource in a stage. */
function bottleneckText(m: HqMilestone | undefined): string {
  if (!m) return '—';
  const entries = Object.entries(m.bottlenecks) as [ResourceKey, number][];
  const total = entries.reduce((s, [, v]) => s + v, 0);
  if (total <= 0) return 'tidak ada (langsung terjangkau)';
  return entries
    .sort((a, b) => b[1] - a[1])
    .filter(([, v]) => v / total >= 0.05)
    .map(([r, v]) => `${RESOURCE_NAME[r]} ${pct(v / total)}`)
    .join(', ');
}

function sectionA(a: Analysis): string {
  const { city, gather, factions } = a.economy;
  const rows = city.milestones.map((m) => {
    const g = at(gather, m.hq);
    const mark = m.hq === 5 ? ' (aliansi)' : m.hq === 6 ? ' (migrasi)' : '';
    return [
      `**Markas lv${m.hq}**${mark}`,
      hm(m.reachedAtMs),
      pct(m.waitShare),
      bottleneckText(m),
      hm(g?.reachedAtMs ?? NaN),
      bottleneckText(g),
      g ? pct(1 - g.reachedAtMs / m.reachedAtMs) : '—',
    ];
  });
  const factionRows = [
    ['Tanpa faksi', ...[5, 6, 10].map((hq) => hm(reached(city, hq)))],
    ...FACTION_KEYS.map((k) => [FACTION_NAME[k], ...[5, 6, 10].map((hq) => hm(reached(factions[k], hq)))]),
  ];
  const levels = Object.entries(city.finalLevels)
    .map(([plotId, v]) => `${plotLabel(plotId)} ${v}`)
    .join(', ');
  return [
    '## a. Progres ekonomi',
    '',
    'Pemain "rajin" dari kota baru sampai Markas lv10, tanpa pertempuran. Antrean bangunan (satu slot) tidak pernah menganggur lebih lama dari perlu. Setiap kali antrean kosong, pilihan berikutnya diambil berurutan:',
    '1. plot produksi yang sudah terbuka dan masih kosong (instans terkecil dulu; sejak v1.1 setiap jenis punya beberapa plot);',
    '2. Gudang, kalau pilihan berikutnya membutuhkan lebih banyak dari kapasitasnya;',
    '3. instans produksi terendah yang masih di bawah Markas − 1 (kalau seri: sumber daya penghambat Markas berikutnya);',
    '4. Markas.',
    '',
    `Semua pilihan diperiksa dengan \`checkBuild\`/\`checkUpgrade\` dan memakai biaya, waktu, produksi, serta kapasitas dari config. Sumber daya awal: ${RESOURCE_KEYS.map((r) => `${RESOURCE_NAME[r]} ${n0(STARTING_RESOURCES[r])}`).join(', ')}.`,
    '',
    '**Dua varian:**',
    '1. **Kota saja:** hanya produksi kota.',
    `2. **Kota + kumpul:** ditambah satu march kumpul yang terus berjalan ke titik khas di zonanya (march dan titik dari bagian e; ${TYPICAL_DISTANCE_TILES} petak sekali jalan). Hasilnya dipakai untuk sumber daya yang paling kurang. Dalam varian ini pemain pindah ke Sumbawa Barat di Markas 6, dan Geotermal hanya bisa dikumpulkan di Sumbawa. Pasukan untuk march dianggap sudah ada (tidak dihitung biayanya).`,
    '',
    '"Tunggu" adalah bagian waktu tahap itu yang dipakai menunggu sumber daya (sisanya waktu bangun). "Penghambat" adalah sumber daya yang paling lama ditunggu, dibagi menurut lama tunggunya.',
    '',
    table(['Tahap', 'Kota saja', 'Tunggu', 'Penghambat (kota saja)', 'Kota + kumpul', 'Penghambat (kota + kumpul)', 'Lebih cepat'], rows),
    '',
    'Per faksi (varian kota saja):',
    '',
    table(['Faksi', 'Markas lv5', 'Markas lv6', 'Markas lv10'], factionRows),
    '',
    `Level akhir (kota saja): ${levels}. Barak dan Rumah Sakit tidak dibangun karena pemain ini tidak bertempur.`,
  ].join('\n');
}

function sectionB(a: Analysis): string {
  const rows = a.training.map((r) => [
    `${UNIT_NAME[r.unitType]} T${r.tier}`,
    `${n0(r.cost.food)} / ${n0(r.cost.obsidian)} / ${n0(r.cost.sulfur)} / ${n0(r.cost.geothermal)}`,
    hm(r.trainMs),
    `lv${r.barracksLevel} (${r.batches} batch)`,
    r.combat ? n0(r.power) : '—',
    r.combat ? n0(r.powerPer1000Resources) : '—',
    r.combat ? n0(r.powerPerTrainMinute) : '—',
    ...[1, 5, 10].map((lv) => hm(hoursOfProduction(r.cost, lv) * 3_600_000)),
  ]);
  const tierRows = ([1, 2, 3] as const).map((tier) => {
    const t = a.training.filter((r) => r.combat && r.tier === tier);
    const avg = (f: (r: (typeof t)[number]) => number) => t.reduce((s, r) => s + f(r), 0) / t.length;
    return [`T${tier}`, n0(avg((r) => r.powerPer1000Resources)), n0(avg((r) => r.powerPerTrainMinute)), n0(avg((r) => r.totalCost / TRAIN_COUNT))];
  });
  return [
    '## b. Pasukan',
    '',
    `Biaya dan waktu melatih ${TRAIN_COUNT} unit, dibanding produksi kota.`,
    '- "Jam produksi lvN": berapa lama seluruh bangunan produksi pada level N (tanpa faksi) membayar biaya itu, ditentukan oleh sumber daya yang paling lambat.',
    '- "Batch": jumlah latihan pada level Barak minimum untuk tier itu (batas 50 × level Barak per batch).',
    '- Power = ATK + DEF + HP/3 per unit (pasukan tempur saja).',
    '',
    table(['Unit', 'Biaya (P / O / S / G)', `Latih ${TRAIN_COUNT}`, 'Barak', 'Power', 'Power per 1.000 SD', 'Power per menit latih', 'Jam produksi lv1', 'lv5', 'lv10'], rows),
    '',
    'Rata-rata per tier (Penjaga, Rover, Pelontar):',
    '',
    table(['Tier', 'Power per 1.000 SD', 'Power per menit latih', 'Biaya per unit'], tierRows),
  ].join('\n');
}

function duelTable(a: Analysis, mode: 'budget' | 'power'): string {
  const duels = mode === 'budget' ? a.duels.budget : a.duels.power;
  const keys = COMPOSITIONS.map((c) => c.key);
  const rows = keys.map((attacker) => [
    `**${compLabel(attacker)}**`,
    ...keys.map((defender) => {
      if (attacker === defender) return '·';
      const d = duels.find((x) => x.attacker === attacker && x.defender === defender);
      if (!d) return '—';
      return d.winner === 'attacker' ? `M ${pct(d.winnerLeft)}` : `K`;
    }),
  ]);
  return table(['Penyerang ↓ / Bertahan →', ...keys.map(compLabel)], rows);
}

function sectionC(a: Analysis): string {
  const winsRow = (w: Record<string, number>) => COMPOSITIONS.map((c) => [compLabel(c.key), String(w[c.key] ?? 0)]);
  const total = (COMPOSITIONS.length - 1) * 2;
  const dom = (keys: string[]) => (keys.length ? keys.map(compLabel).join(', ') : 'tidak ada');
  return [
    '## c. Pertempuran',
    '',
    `Setiap komposisi menyerang setiap komposisi lain dengan \`resolveBattle\` (deterministik, tanpa bonus faksi). "M x%" berarti penyerang menang dan masih memiliki x% unitnya; "K" berarti penyerang kalah (seri dihitung kemenangan pihak bertahan). Ada dua ukuran setara:`,
    `- **Biaya setara:** ${n0(DUEL_BUDGET)} sumber daya latihan per pihak (setara biaya, sehingga harga unit ikut dinilai).`,
    `- **Power setara:** ${n0(DUEL_POWER)} power per pihak (hanya statistik dan segitiga keunggulan).`,
    '',
    '### Biaya setara',
    '',
    duelTable(a, 'budget'),
    '',
    `Komposisi dominan (menang di semua ${total} duelnya, sebagai penyerang maupun bertahan): **${dom(a.duels.dominantBudget)}**.`,
    '',
    '### Power setara',
    '',
    duelTable(a, 'power'),
    '',
    `Komposisi dominan: **${dom(a.duels.dominantPower)}**.`,
    '',
    'Jumlah kemenangan (dari ' + total + ' duel):',
    '',
    table(['Komposisi', 'Biaya setara', 'Power setara'], winsRow(a.duels.winsBudget).map(([label], i) => [label as string, String(a.duels.winsBudget[COMPOSITIONS[i]!.key] ?? 0), String(a.duels.winsPower[COMPOSITIONS[i]!.key] ?? 0)])),
  ].join('\n');
}

function campTable(rows: Analysis['camps']['t1']): string {
  return table(
    ['Level', 'Garnisun (unit / power)', 'Pasukan (unit / power)', 'Korban: terluka / gugur', 'Biaya korban', 'Hadiah', 'Hadiah ÷ biaya korban'],
    rows.map((r) => [
      `lv${r.level}`,
      `${n0(r.garrisonUnits)} / ${n0(r.garrisonPower)}`,
      `${n0(r.units)} / ${n0(r.power)}`,
      `${n0(r.wounded)} / ${n0(r.dead)}`,
      n0(r.lossCost),
      n0(r.reward),
      Number.isFinite(r.ratio) ? `${n1(r.ratio)}×` : '∞',
    ]),
  );
}

function sectionD(a: Analysis): string {
  return [
    '## d. Kamp Ash Walker',
    '',
    'Pasukan minimum untuk menang dicari dengan pencarian biner pada anggaran latihan (ketelitian sekitar 1%), untuk dua komposisi khas.',
    '- **Biaya korban:** unit gugur dihitung dengan biaya latihnya, unit terluka dengan biaya rawatnya. Persentase terluka PvE diambil dari config.',
    '- **Hadiah:** total sumber daya hadiah kamp. Hadiah dibawa pulang di luar batas angkut.',
    '',
    '### Campuran rata T1, pasukan minimum',
    '',
    campTable(a.camps.t1),
    '',
    '### Campuran rata T1, 1,5 × pasukan minimum (lebih aman, korban lebih sedikit)',
    '',
    campTable(a.camps.t1Safe),
    '',
    '### Campuran rata T2, pasukan minimum',
    '',
    campTable(a.camps.t2),
  ].join('\n');
}

function sectionE(a: Analysis): string {
  const parts = ['## e. Pengumpulan', '', `March khas per tahap ke titik level 1–8, dengan perjalanan ${TYPICAL_DISTANCE_TILES} petak sekali jalan di tanah datar dan laju kumpul dari config (${n0(MARCH.gather.baseRatePerHour)}/jam × ${MARCH.gather.rateGrowth}^(level−1)), tanpa bonus wilayah. Kolom-kolomnya:`, '- **Muatan:** min(kapasitas angkut, isi titik).', '- **Waktu kumpul:** waktu mengumpulkan muatan itu.', '- **Siklus:** waktu kumpul ditambah perjalanan pulang-pergi.', '- **Per jam:** muatan ÷ siklus.', '- **Produksi kota:** seluruh bangunan produksi pada level khas tahap itu.', ''];
  for (const g of a.gather) {
    const lv = STAGE_PRODUCTION_LEVEL[g.stage.key];
    parts.push(`### ${g.stage.label}: ${g.stage.troops.map((t) => `${n0(t.count)} ${UNIT_NAME[t.unitType]} T${t.tier}`).join(' + ')}`);
    parts.push('');
    parts.push(
      table(
        ['Titik', 'Muatan', 'Waktu kumpul', 'Siklus', 'Per jam', `÷ produksi kota (lv${lv}: ${n0(g.cityPerHour)}/jam)`],
        g.cycles.map((c, i) => [`lv${i + 1}${i + 1 === g.stage.pointLevel ? ' (khas)' : ''}`, n0(c.load), hm(c.gatherMs), hm(c.cycleMs), n0(c.perHour), `${n1(c.perHour / g.cityPerHour)}×`]),
      ),
    );
    parts.push('');
  }
  return parts.join('\n');
}

function sectionF(a: Analysis): string {
  const npcRows = a.fortress.npc.flatMap((f) =>
    f.sieges.map((s, i) => [
      i === 0 ? `**${zoneName(f.zone)}** (${n0(f.units)} unit, power ${n0(f.power)})` : '',
      `${n0(SIEGE_BUDGETS[i] ?? 0)} SD → ${n0(s.attackUnits)} unit (power ${n0(s.attackPower)})`,
      Number.isFinite(s.attacks) ? String(s.attacks) : 'tidak tembus',
      n0(s.sent),
      n0(s.lost),
    ]),
  );
  const playerRows = a.fortress.player.map((p, i) => [`${n0(PLAYER_GARRISONS[i] ?? p.garrison)} unit campuran T2`, `${n0(p.units)} unit (power ${n0(p.power)})`, n0(p.lost)]);
  return [
    '## f. Benteng',
    '',
    `**Dari NPC:** serangan berulang dengan ukuran tetap (campuran rata T2). Kerusakan garnisun NPC tetap ada antar-serangan, karena serangan menyusul jauh sebelum garnisun pulih (${hm(FORTRESS.npcRecoverMs)} tanpa pertempuran). Benteng direbut saat seluruh pertahanan habis.`,
    '',
    table(['Benteng', 'Ukuran satu serangan', 'Jumlah serangan', 'Total unit dikirim', 'Total korban penyerang'], npcRows),
    '',
    `**Garnisun pemain:** serangan tunggal terkecil (campuran rata T2) yang merebut benteng yang dijaga garnisun campuran T2 berukuran khas. Kapasitas garnisun maksimal ${n0(FORTRESS.garrisonCapacity)} unit.`,
    '',
    table(['Garnisun', 'Serangan minimum', 'Korban penyerang'], playerRows),
  ].join('\n');
}

function sectionG(a: Analysis): string {
  const m = a.material;
  const travelRow = (zone: 'sumbawa_west' | 'sumbawa_east') => {
    const t = m.travel[zone];
    return [zoneName(zone), String(t.length), hm(t[0] ?? NaN), hm(median(t)), hm(t[t.length - 1] ?? NaN)];
  };
  const west = median(m.travel.sumbawa_west);
  const east = median(m.travel.sumbawa_east);
  const gRows = m.gatherers.map((g) => [g.label, n0(g.carry), hm(g.gatherMs), g.gatherMs > west ? 'ya' : 'tidak', g.gatherMs > east ? 'ya' : 'tidak', g.gatherMs <= m.windowMs ? 'ya' : `tidak (Material hilang lebih dulu)`]);
  return [
    '## g. Material Letusan',
    '',
    `Waktu tempuh raider khas (${m.raiderLabel}, kecepatan menurut unit paling lambat dan medan) dihitung dengan A* di peta asli. Asalnya 12 contoh petak kota valid di tiap zona, tujuannya 12 contoh titik Material (\`pickEruptionMaterialSpawns\`).`,
    '',
    table(['Asal raider', 'Contoh', 'Tercepat', 'Median', 'Terlama'], [travelRow('sumbawa_west'), travelRow('sumbawa_east')]),
    '',
    `Pengumpul di titik Material (level ${ERUPTION.material.level}, laju ${n0(m.threshold.currentRate)}/jam). Material bertahan ${hm(m.windowMs)} setelah letusan.`,
    '',
    table(['Pengumpul', 'Muatan', 'Waktu mengisi muatan', 'Lebih lama dari raider Sumbawa Barat (median)?', '… Sumbawa Timur?', 'Selesai sebelum Material hilang?'], gRows),
    '',
    ...materialVerdict(m, west, east),
    '',
    `**Kapan perebutan menjadi mungkin:** syaratnya waktu mengisi muatan lebih lama dari waktu tempuh raider, yaitu laju kumpul ≤ muatan ÷ waktu tempuh = ${n0(m.gatherers[0]?.carry ?? 0)} ÷ ${hm(west)} ≈ **${n0(m.threshold.maxRatePerHour)}/jam**. Itu setara titik **level ≤ ${m.threshold.maxLevel}** (sekarang level ${ERUPTION.material.level}, ${n0(m.threshold.currentRate)}/jam). Jendela Material juga harus cukup untuk perjalanan raider ditambah satu muatan penuh.`,
  ].join('\n');
}

/** Whether a raid on Material gatherers can happen with the current numbers, and why. */
function materialVerdict(m: Analysis['material'], west: number, east: number): string[] {
  const bot = m.gatherers[0];
  const big = m.gatherers[1];
  if (!bot) return [];
  const contested = bot.gatherMs > west && bot.gatherMs <= m.windowMs;
  if (contested) {
    return [
      '**Perebutan mungkin:**',
      `- Bot pengumpul butuh ${hm(bot.gatherMs)} untuk muatannya, lebih lama dari perjalanan raider Sumbawa Barat (${hm(west)}) maupun Sumbawa Timur (${hm(east)}). Raider yang berangkat begitu pengumpul mulai bekerja masih menemukannya di titik.`,
      `- Muatan itu masih penuh sebelum Material hilang (${hm(m.windowMs)}).${big && big.gatherMs > m.windowMs ? ` March besar (${hm(big.gatherMs)}) tidak sempat penuh dan pulang membawa hasil sebagian saat Material hilang.` : ''}`,
      '- Raider tetap butuh waktu untuk mengintai titik Material, jadi selisihnya harus cukup besar.',
    ];
  }
  return [
    '**Kenapa perebutan tidak terjadi:**',
    '- Raider baru bisa bereaksi setelah melihat pengumpul mulai bekerja. Ia tiba paling cepat setelah waktu tempuhnya, sementara pengumpul pergi begitu muatannya penuh.',
    bot.gatherMs <= west
      ? `- Bot pengumpul selesai dalam ${hm(bot.gatherMs)}, sebelum raider dari Sumbawa Barat tiba (median ${hm(west)}).`
      : `- Muatan bot pengumpul (${hm(bot.gatherMs)}) tidak penuh sebelum Material hilang (${hm(m.windowMs)}).`,
    '- Titik Material juga baru terlihat setelah diintai, sehingga raider biasanya terlambat lebih jauh lagi.',
  ];
}

function sectionH(a: Analysis): string {
  const b = a.botrun;
  const p = a.botrunPrev && a.botrunPrev.ranAt !== a.botrun?.ranAt ? a.botrunPrev : null;
  if (!b) return ['## h. Uji bot tanpa --boost-refill', '', 'Belum dijalankan. Jalankan `npm run dev` dengan TIME_SCALE=10, lalu `npm run balance:botrun -- --minutes 30`, kemudian `npm run balance` lagi.'].join('\n');
  const gameMs = b.realDurationMs * b.timeScale;
  const holdRows = b.ownership.holdings.map((h) => [zoneName(h.zone), `[${h.tag}]`, hm(h.heldGameMs), h.open ? 'masih dikuasai saat run berakhir' : '']);
  const byZone = Object.entries(b.ownership.byZone).map(([z, n]) => [zoneName(z), String(n), b.ownership.finalOwners[z] ? `[${b.ownership.finalOwners[z]}]` : 'netral']);
  return [
    '## h. Uji bot tanpa --boost-refill',
    '',
    `Perintah: \`${b.command}\`. Sebelum run, ketiga benteng dibuat netral, dan bot memakai akun baru (berkas kredensial terpisah) serta aliansi baru. TIME_SCALE=${b.timeScale}: ${hm(b.realDurationMs)} nyata = **${hm(gameMs)} waktu game**. Pemilik benteng dibaca dari database server (read-only) setiap 5 detik. Kode keluar bot: ${b.exitCode}.`,
    '',
    ...(b.note ? [`**Catatan run:** ${b.note}`, ''] : []),
    table(['Ukuran', 'Run ini (--boost saja)', ...(p ? ['Fase 10B-1 (--boost saja, angka lama)'] : []), 'Fase 8 (--boost --boost-refill)'], [
      ['Pergantian pemilik benteng', String(b.ownership.changes), ...(p ? [String(p.ownership.changes)] : []), '16'],
      ['Rata-rata lama benteng dikuasai', hm(b.ownership.averageHeldGameMs), ...(p ? [hm(p.ownership.averageHeldGameMs)] : []), '—'],
      ['Markas rata-rata bot di akhir', `${n2(b.hq.average)} (${b.hq.bots} bot)`, ...(p ? [`${n2(p.hq.average)} (${p.hq.bots} bot)`] : []), '—'],
      ['Pertempuran di titik Material (penyerang menang)', b.material ? `${b.material.battles} (${b.material.attackerWins})` : 'tidak diukur', ...(p ? [p.material ? `${p.material.battles} (${p.material.attackerWins})` : 'tidak diukur'] : []), '—'],
      ['Laporan kumpul titik lv' + ERUPTION.material.level + ' di area letusan (Material hilang)', b.material ? `${b.material.gathers} (${b.material.expired})` : 'tidak diukur', ...(p ? [p.material ? `${p.material.gathers} (${p.material.expired})` : 'tidak diukur'] : []), '—'],
    ]),
    '',
    'Pertempuran di titik Material dihitung dari laporan pertempuran pihak penyerang (dari database server, read-only) yang menyasar march pengumpul di dalam radius letusan selama run. Laporan kumpul titik level Material di area itu sebagian besar berasal dari Material (Tambora juga punya titik biasa lv8).',
    '',
    'Pergantian pemilik per benteng:',
    '',
    table(['Benteng', 'Run ini', ...(p ? ['Fase 10B-1'] : []), ...(b.fortressAttacks ? ['Serangan ke benteng (berhasil merebut)'] : []), 'Pemilik di akhir'], byZone.map(([z, n, owner], i) => {
      const key = Object.keys(b.ownership.byZone)[i] as string;
      const f = b.fortressAttacks?.[key];
      return [z as string, n as string, ...(p ? [String(p.ownership.byZone[key] ?? 0)] : []), ...(b.fortressAttacks ? [f ? `${f.attacks} (${f.captures})` : '0'] : []), owner as string];
    })),
    '',
    holdRows.length ? table(['Benteng', 'Aliansi', 'Lama dikuasai', ''], holdRows) : 'Tidak ada benteng yang dikuasai aliansi selama run.',
    '',
    `Sebaran Markas bot di akhir: ${b.hq.levels.join(', ') || '—'}.`,
    '',
    'Ringkasan akhir dari bot:',
    '',
    '```',
    ...b.botSummary.slice(Math.max(0, b.botSummary.findIndex((l) => l.startsWith('ringkasan akhir')) + 1)),
    '```',
    '',
    '**Catatan perbandingan:**',
    '- Sejak Fase 8 kode bot ikut berubah: bot menghindari letusan dan berebut Material.',
    '- Di Fase 8 hanya Benteng Sumbawa Barat yang dinetralkan sebelum run; di run ini ketiganya.',
    '- Koordinator bot selalu menyasar benteng terlemah lebih dulu (Sumbawa Barat → Sumbawa Timur → Tambora), jadi angka per benteng terutama mencerminkan Sumbawa Barat.',
    '- `--boost` (100.000 Pangan/Obsidian sekali) membuat Markas bot naik jauh lebih cepat daripada pemain biasa (bagian a), sehingga Markas rata-rata di sini bukan ukuran progres rilis.',
    '',
    'Angkanya menunjukkan arah, tidak bisa dibandingkan persis.',
  ].join('\n');
}

/** "Pangan 100% dari waktu tunggu" — share of all resource waits up to HQ 10, by bottleneck resource. */
function bottleneckSummary(r: EconomyResult): string {
  const waits: Partial<Record<ResourceKey, number>> = {};
  for (const s of r.steps) if (s.bottleneck) waits[s.bottleneck] = (waits[s.bottleneck] ?? 0) + s.waitMs;
  const entries = Object.entries(waits) as [ResourceKey, number][];
  const total = entries.reduce((s, [, v]) => s + v, 0) || 1;
  return entries
    .sort((x, y) => y[1] - x[1])
    .map(([res, v]) => `${RESOURCE_NAME[res]} ${pct(v / total)}`)
    .join(', ') + ' dari seluruh waktu tunggu sampai Markas lv10';
}

/**
 * Numbers behind the summary's economy lines, from the same data as the tables of section a
 * (waitShare = the "Tunggu" column, faction rows = "Per faksi"). Never hand-written text.
 */
export function summaryFacts(a: Analysis) {
  const c = a.economy.city;
  const wait = (hq: number) => at(c, hq)?.waitShare ?? NaN;
  const obsidian = reached(a.economy.factions.obsidian_order, 10);
  const none = reached(c, 10);
  return {
    waitShare: { 5: wait(5), 6: wait(6), 10: wait(10) },
    /** Share of the time to HQ 10 the Obsidian Order saves with its build-time bonus. */
    obsidianFaster: 1 - obsidian / none,
    obsidianMs: obsidian,
    noneMs: none,
  };
}

/** Wording of a share of time saved: computed, so it never contradicts the tables. */
const felt = (share: number) => (share < 0.03 ? 'hampir tidak terasa' : share < 0.1 ? 'terasa sedikit' : 'terasa jelas');

function summary(a: Analysis): string {
  const facts = summaryFacts(a);
  const c = a.economy.city;
  const g = a.economy.gather;
  const west = median(a.material.travel.sumbawa_west);
  const minRatio = Math.min(...a.camps.t1.map((r) => r.ratio));
  const t1 = a.training.filter((r) => r.combat && r.tier === 1);
  const t2 = a.training.filter((r) => r.combat && r.tier === 2);
  const ratioT2 = t2.reduce((s, r) => s + r.powerPer1000Resources, 0) / t2.length / (t1.reduce((s, r) => s + r.powerPer1000Resources, 0) / t1.length);
  const lines = [
    '## Ringkasan temuan',
    '',
    `- **Markas lv5 (aliansi) dan lv6 (migrasi), waktu rilis (TIME_SCALE=1):** dengan kota saja, lv5 dicapai dalam **${hm(reached(c, 5))}** dan lv6 dalam **${hm(reached(c, 6))}**. Dengan kota + satu march kumpul, lv5 dalam **${hm(reached(g, 5))}** dan lv6 dalam **${hm(reached(g, 6))}**. Markas lv10: ${hm(reached(c, 10))} dengan kota saja, ${hm(reached(g, 10))} dengan kumpul (bagian a).`,
    `- **Penghambat utama (kota saja):** ${bottleneckSummary(c)}. Porsi waktu menunggu sumber daya (sisanya waktu bangun): Markas lv5 ${pct(facts.waitShare[5])}, lv6 ${pct(facts.waitShare[6])}, lv10 ${pct(facts.waitShare[10])}. Bonus waktu bangun Orde Obsidian ${felt(facts.obsidianFaster)}: Markas lv10 ${pct(facts.obsidianFaster)} lebih cepat (${hm(facts.obsidianMs)} vs ${hm(facts.noneMs)} tanpa faksi) (bagian a).`,
    `- **Kumpul dibanding produksi kota:** ${a.gather.map((x) => `${x.stage.label.split(' (')[0]} ${n1((x.cycles[x.stage.pointLevel - 1]?.perHour ?? 0) / x.cityPerHour)}×`).join(', ')} (satu march khas ÷ seluruh produksi kota di tahap itu; bagian e).`,
    `- **Pasukan:** T2 memberi ${pct(ratioT2)} power per sumber daya dibanding T1${ratioT2 < 0.9 ? ', sehingga pada biaya setara komposisi T2 kalah dari T1' : ''} (bagian b).`,
    `- **Komposisi dominan:** pada biaya setara ${a.duels.dominantBudget.length ? `**${a.duels.dominantBudget.map(compLabel).join(', ')}**` : 'tidak ada'}; pada power setara ${a.duels.dominantPower.length ? `**${a.duels.dominantPower.map(compLabel).join(', ')}**` : 'tidak ada'} (bagian c).`,
    `- **Kamp Ash Walker:** hadiah ÷ biaya korban pada pasukan minimum ${n1(minRatio)}–${n1(Math.max(...a.camps.t1.map((r) => r.ratio)))}× (bagian d).`,
    `- **Benteng NPC:** dengan serangan 562 unit campuran T2, ${a.fortress.npc.map((f) => `${zoneName(f.zone)} ${Number.isFinite(f.sieges[1]?.attacks ?? NaN) ? f.sieges[1]?.attacks : 'tidak tembus'}`).join(', ')} serangan; dengan 1.127 unit, ${a.fortress.npc.map((f) => `${zoneName(f.zone)} ${f.sieges[2]?.attacks ?? '—'}`).join(', ')} (bagian f).`,
    `- **Material Letusan:** bot pengumpul butuh ${hm(a.material.gatherers[0]?.gatherMs ?? NaN)} untuk muatannya; raider Sumbawa Barat ${hm(west)}, jendela ${hm(a.material.windowMs)}. ${(a.material.gatherers[0]?.gatherMs ?? 0) > west && (a.material.gatherers[0]?.gatherMs ?? 0) <= a.material.windowMs ? 'Perebutan mungkin.' : 'Perebutan tidak terjadi.'} (bagian g).`,
    a.botrun
      ? `- **Uji bot tanpa --boost-refill:** ${a.botrun.ownership.changes} pergantian pemilik benteng dalam ${hm(a.botrun.realDurationMs * a.botrun.timeScale)} waktu game (Fase 8 dengan --boost-refill: 16). Rata-rata benteng dikuasai ${hm(a.botrun.ownership.averageHeldGameMs)}, dan Markas rata-rata bot ${n2(a.botrun.hq.average)}.${a.botrun.material ? ` Pertempuran di titik Material: ${a.botrun.material.battles} (penyerang menang ${a.botrun.material.attackerWins}).` : ''} (bagian h).`
      : '- **Uji bot:** belum dijalankan (bagian h).',
  ];
  return lines.join('\n');
}

function proposalSection(a: Analysis): string {
  const list = proposals(a);
  return [
    '## Usulan',
    '',
    '### Status usulan Fase 10B-1',
    '',
    table(
      ['#', 'Usulan', 'Status', 'Keterangan'],
      STATUS_10B1.map((s) => [String(s.number), s.title, s.status, s.detail || '—']),
    ),
    '',
    '### Usulan berikutnya',
    '',
    list.length
      ? '**Belum ada yang diterapkan.** Usulan ini muncul karena datanya masih menunjukkan masalah. Nilai "sekarang" dibaca dari config.'
      : '**Tidak ada usulan angka baru:** semua pemeriksaan otomatis (perebutan Material, benteng Sumbawa Barat, nilai T2/T3, komposisi dominan, rasio hadiah kamp, rasio kumpul Awal, penghambat sumber daya) berada di target.',
    '',
    ...list.flatMap((p, i) => [
      `### ${i + 1}. ${p.title}`,
      '',
      table(['', ''], [
        ['Lokasi', `\`${p.where}\``],
        ['Sekarang', p.current],
        ['Usulan', p.proposed],
        ['Alasan', p.reason],
        ['Dampak', p.impact],
      ]),
      '',
    ]),
  ].join('\n');
}

export function buildReport(a: Analysis, generatedAt: Date, baseline: Snapshot | null = null): string {
  return [
    '# Laporan balancing — Nusantara X: Ring of Fire',
    '',
    `Dibuat oleh \`npm run balance\` (\`tools/balance\`) pada ${generatedAt.toISOString().slice(0, 10)} dari rumus dan config \`@nusantarax/shared\`, tanpa server. Jangan diedit manual: jalankan ulang perintahnya. **Semua waktu adalah waktu game pada TIME_SCALE=1 (kecepatan rilis)**, ditulis dalam jam dan menit.`,
    '',
    mixedSection(),
    '',
    finalSection11f(),
    '',
    rewardSection11e(),
    '',
    questSection11e(),
    '',
    marketSection11d(),
    '',
    recommendSection(),
    '',
    survivorSection11c(),
    '',
    speedupSection11b2(),
    '',
    ...(baseline ? [changesSection11b(a, baseline), ''] : []),
    staminaSection(),
    '',
    summary(a),
    '',
    citySection(),
    '',
    sectionA(a),
    '',
    sectionB(a),
    '',
    sectionC(a),
    '',
    sectionD(a),
    '',
    sectionE(a),
    '',
    sectionF(a),
    '',
    sectionG(a),
    '',
    sectionH(a),
    '',
    proposalSection(a),
    '',
    '---',
    '',
    `Angka dasar yang dipakai: pertumbuhan biaya ×${ECONOMY.costGrowth} per level, waktu ×${ECONOMY.durationGrowth}, untuk bangunan selain produksi; bangunan produksi per instans dari tabel (lv1: Ladang Abu ${n0(PRODUCTION_TABLES.ash_farm[0]?.perHour ?? 0)}/jam, Tambang Obsidian ${n0(PRODUCTION_TABLES.obsidian_mine[0]?.perHour ?? 0)}/jam, Kilang Sulfur ${n0(PRODUCTION_TABLES.sulfur_refinery[0]?.perHour ?? 0)}/jam, Sumur Geotermal ${n0(PRODUCTION_TABLES.geothermal_well[0]?.perHour ?? 0)}/jam; v1.0: ${n0(LEGACY_V1_PRODUCTION.buildings.ash_farm.basePerHour)} / ${n0(LEGACY_V1_PRODUCTION.buildings.obsidian_mine.basePerHour)} / ${n0(LEGACY_V1_PRODUCTION.buildings.sulfur_refinery.basePerHour)} / ${n0(LEGACY_V1_PRODUCTION.buildings.geothermal_well.basePerHour)}/jam). Unit: ${(['infantry', 'vehicle', 'artillery', 'scout'] as const).map((u) => `${UNIT_NAME[u]} (${UNIT_CLASS[u]})`).join(', ')}. Tahap pengumpulan: ${GATHER_STAGES.map((s) => s.label).join('; ')}.`,
    '',
  ].join('\n');
}
