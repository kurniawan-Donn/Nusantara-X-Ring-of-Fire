import { BUILDINGS, ECONOMY, ERUPTION, FACTION_KEYS, FORTRESS, MARCH, RESOURCE_KEYS, STARTING_RESOURCES, type ResourceKey } from '@nusantarax/shared';
import { DUEL_BUDGET, DUEL_POWER, PLAYER_GARRISONS, SIEGE_BUDGETS, STAGE_PRODUCTION_LEVEL, type Analysis } from './analysis';
import { BUILDING_NAME, FACTION_NAME, hm, n0, n1, n2, pct, RESOURCE_NAME, table, UNIT_CLASS, UNIT_NAME, ZONE_NAME } from './format';
import { proposals } from './proposals';
import { COMPOSITIONS } from './sim/battle';
import type { EconomyResult, HqMilestone } from './sim/economy';
import { GATHER_STAGES, TYPICAL_DISTANCE_TILES } from './sim/gather';
import { median } from './sim/material';
import { hoursOfProduction, TRAIN_COUNT } from './sim/troops';

const at = (r: EconomyResult, hq: number) => r.milestones.find((m) => m.hq === hq);
const reached = (r: EconomyResult, hq: number) => at(r, hq)?.reachedAtMs ?? NaN;
const compLabel = (key: string) => COMPOSITIONS.find((c) => c.key === key)?.label ?? key;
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
    .map(([k, v]) => `${BUILDING_NAME[k as keyof typeof BUILDING_NAME]} ${v}`)
    .join(', ');
  return [
    '## a. Progres ekonomi',
    '',
    'Pemain "rajin" dari kota baru sampai Markas lv10, tanpa pertempuran. Antrean bangunan (satu slot) tidak pernah menganggur lebih lama dari perlu. Setiap kali antrean kosong, pilihan berikutnya diambil berurutan:',
    '1. bangunan produksi yang baru terbuka (Kilang Sulfur di Markas 2, Sumur Geotermal di Markas 4);',
    '2. Gudang, kalau pilihan berikutnya membutuhkan lebih banyak dari kapasitasnya;',
    '3. bangunan produksi terendah yang masih di bawah Markas − 1 (kalau seri: sumber daya penghambat Markas berikutnya);',
    '4. Markas.',
    '',
    `Semua pilihan diperiksa dengan \`checkUpgrade\` dan memakai biaya, waktu, produksi, serta kapasitas dari config. Sumber daya awal: ${RESOURCE_KEYS.map((r) => `${RESOURCE_NAME[r]} ${n0(STARTING_RESOURCES[r])}`).join(', ')}.`,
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
    '**Kenapa perebutan tidak terjadi:**',
    '- Raider baru bisa bereaksi setelah melihat pengumpul mulai bekerja. Ia tiba paling cepat setelah waktu tempuhnya, sementara pengumpul pergi begitu muatannya penuh.',
    `- Bot pengumpul selesai dalam ${hm(m.gatherers[0]?.gatherMs ?? NaN)}, sebelum raider dari Sumbawa Barat tiba (median ${hm(west)}). Dari Sumbawa Timur (median ${hm(east)}) waktunya hampir sama, jadi raider hanya menang kalau berangkat seketika.`,
    `- March besar memang butuh lebih lama, tapi muatannya tidak terisi penuh sebelum Material hilang (${hm(m.windowMs)}).`,
    '- Titik Material juga baru terlihat setelah diintai, sehingga raider biasanya terlambat lebih jauh lagi.',
    '',
    `**Kapan perebutan menjadi mungkin:** syaratnya waktu mengisi muatan lebih lama dari waktu tempuh raider, yaitu laju kumpul ≤ muatan ÷ waktu tempuh = ${n0(m.gatherers[0]?.carry ?? 0)} ÷ ${hm(west)} ≈ **${n0(m.threshold.maxRatePerHour)}/jam**. Itu setara titik **level ≤ ${m.threshold.maxLevel}** (sekarang level ${ERUPTION.material.level}, ${n0(m.threshold.currentRate)}/jam). Jendela Material juga harus cukup untuk perjalanan raider ditambah satu muatan penuh.`,
  ].join('\n');
}

function sectionH(a: Analysis): string {
  const b = a.botrun;
  if (!b) return ['## h. Uji bot tanpa --boost-refill', '', 'Belum dijalankan. Jalankan `npm run dev` dengan TIME_SCALE=10, lalu `npm run balance:botrun -- --minutes 30`, kemudian `npm run balance` lagi.'].join('\n');
  const gameMs = b.realDurationMs * b.timeScale;
  const holdRows = b.ownership.holdings.map((h) => [zoneName(h.zone), `[${h.tag}]`, hm(h.heldGameMs), h.open ? 'masih dikuasai saat run berakhir' : '']);
  const byZone = Object.entries(b.ownership.byZone).map(([z, n]) => [zoneName(z), String(n), b.ownership.finalOwners[z] ? `[${b.ownership.finalOwners[z]}]` : 'netral']);
  return [
    '## h. Uji bot tanpa --boost-refill',
    '',
    `Perintah: \`${b.command}\`. Sebelum run, ketiga benteng dibuat netral, dan bot memakai akun baru (berkas kredensial terpisah) serta aliansi baru. TIME_SCALE=${b.timeScale}: ${hm(b.realDurationMs)} nyata = **${hm(gameMs)} waktu game**. Pemilik benteng dibaca dari \`dev.db\` (read-only) setiap 5 detik. Kode keluar bot: ${b.exitCode}.`,
    '',
    table(['Ukuran', 'Run ini (--boost saja)', 'Fase 8 (--boost --boost-refill)'], [
      ['Pergantian pemilik benteng', String(b.ownership.changes), '16'],
      ['Rata-rata lama benteng dikuasai', hm(b.ownership.averageHeldGameMs), '—'],
      ['Markas rata-rata bot di akhir', `${n2(b.hq.average)} (${b.hq.bots} bot)`, '—'],
    ]),
    '',
    'Per benteng:',
    '',
    table(['Benteng', 'Pergantian pemilik', 'Pemilik di akhir'], byZone),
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

function summary(a: Analysis): string {
  const c = a.economy.city;
  const g = a.economy.gather;
  const west = median(a.material.travel.sumbawa_west);
  const npcWest = a.fortress.npc.find((f) => f.zone === 'sumbawa_west');
  const minRatio = Math.min(...a.camps.t1.map((r) => r.ratio));
  const early = a.gather.find((x) => x.stage.key === 'early');
  const earlyCycle = early ? early.cycles[early.stage.pointLevel - 1] : undefined;
  const t1 = a.training.filter((r) => r.combat && r.tier === 1);
  const t2 = a.training.filter((r) => r.combat && r.tier === 2);
  const ratioT2 = t2.reduce((s, r) => s + r.powerPer1000Resources, 0) / t2.length / (t1.reduce((s, r) => s + r.powerPer1000Resources, 0) / t1.length);
  const lines = [
    '## Ringkasan temuan',
    '',
    `- **Markas lv5 (aliansi) dan lv6 (migrasi), waktu rilis (TIME_SCALE=1):** dengan kota saja, lv5 dicapai dalam **${hm(reached(c, 5))}** dan lv6 dalam **${hm(reached(c, 6))}**. Dengan kota + satu march kumpul, lv5 dalam **${hm(reached(g, 5))}** dan lv6 dalam **${hm(reached(g, 6))}**. Markas lv10: ${hm(reached(c, 10))} dengan kota saja, ${hm(reached(g, 10))} dengan kumpul (bagian a).`,
    `- **Penghambat utama:** Obsidian di hampir semua tahap kota saja. Setelah Markas 3, lebih dari 90% waktu tahap dihabiskan menunggu sumber daya, bukan membangun. Karena itu bonus waktu bangun Orde Obsidian hampir tidak terasa: Markas lv10 dalam ${hm(reached(a.economy.factions.obsidian_order, 10))} vs ${hm(reached(c, 10))} tanpa faksi (bagian a).`,
    `- **Kumpul jauh melampaui produksi kota:** satu march awal menghasilkan ${n0(earlyCycle?.perHour ?? 0)}/jam, sekitar ${n1((earlyCycle?.perHour ?? 0) / (early?.cityPerHour ?? 1))}× seluruh produksi kota di tahap itu (bagian e).`,
    `- **Pasukan:** T2 memberi ${pct(ratioT2)} power per sumber daya dibanding T1. Pada biaya setara, komposisi T2 kalah dari T1 (bagian b–c).`,
    `- **Komposisi dominan:** pada biaya setara ${a.duels.dominantBudget.length ? `**${a.duels.dominantBudget.map(compLabel).join(', ')}**` : 'tidak ada'}; pada power setara ${a.duels.dominantPower.length ? a.duels.dominantPower.map(compLabel).join(', ') : 'tidak ada'} (bagian c).`,
    `- **PvE sangat menguntungkan:** hadiah kamp ${n1(minRatio)}× atau lebih dari biaya korban, bahkan dengan pasukan minimum (bagian d).`,
    `- **Benteng Sumbawa Barat terlalu mudah:** garnisun NPC-nya (${n0(npcWest?.units ?? 0)} unit) jatuh dengan **${npcWest?.sieges[0]?.attacks ?? '—'} serangan** berisi ${n0(npcWest?.sieges[0]?.attackUnits ?? 0)} unit campuran T2 (bagian f).`,
    `- **Material Letusan tidak diperebutkan:** bot pengumpul selesai dalam ${hm(a.material.gatherers[0]?.gatherMs ?? NaN)}, sedangkan raider Sumbawa Barat butuh ${hm(west)}. Perebutan baru mungkin pada laju ≤ ${n0(a.material.threshold.maxRatePerHour)}/jam, setara titik level ≤ ${a.material.threshold.maxLevel} (sekarang level ${ERUPTION.material.level}) (bagian g).`,
    a.botrun
      ? `- **Uji bot tanpa --boost-refill:** ${a.botrun.ownership.changes} pergantian pemilik benteng dalam ${hm(a.botrun.realDurationMs * a.botrun.timeScale)} waktu game (Fase 8 dengan --boost-refill: 16). Rata-rata benteng dikuasai ${hm(a.botrun.ownership.averageHeldGameMs)}, dan Markas rata-rata bot ${n2(a.botrun.hq.average)} (bagian h).`
      : '- **Uji bot:** belum dijalankan (bagian h).',
  ];
  return lines.join('\n');
}

function proposalSection(a: Analysis): string {
  const list = proposals(a);
  return [
    '## Usulan',
    '',
    '**Belum ada yang diterapkan.** Nilai "sekarang" dibaca langsung dari config. Dampak yang berangka dihitung dengan simulasi yang sama (uji "bagaimana jika"), dan sisanya perlu diperiksa dengan `npm run balance` setelah angka diubah.',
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

export function buildReport(a: Analysis, generatedAt: Date): string {
  return [
    '# Laporan balancing — Nusantara X: Ring of Fire',
    '',
    `Dibuat oleh \`npm run balance\` (\`tools/balance\`) pada ${generatedAt.toISOString().slice(0, 10)} dari rumus dan config \`@nusantarax/shared\`, tanpa server. Jangan diedit manual: jalankan ulang perintahnya. **Semua waktu adalah waktu game pada TIME_SCALE=1 (kecepatan rilis)**, ditulis dalam jam dan menit.`,
    '',
    summary(a),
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
    `Angka dasar yang dipakai: pertumbuhan biaya ×${ECONOMY.costGrowth} per level, waktu ×${ECONOMY.durationGrowth}, produksi ×${ECONOMY.productionGrowth}; Ladang Abu ${n0(BUILDINGS.ash_farm.production?.basePerHour ?? 0)}/jam, Tambang Obsidian ${n0(BUILDINGS.obsidian_mine.production?.basePerHour ?? 0)}/jam, Kilang Sulfur ${n0(BUILDINGS.sulfur_refinery.production?.basePerHour ?? 0)}/jam, Sumur Geotermal ${n0(BUILDINGS.geothermal_well.production?.basePerHour ?? 0)}/jam di lv1. Unit: ${(['infantry', 'vehicle', 'artillery', 'scout'] as const).map((u) => `${UNIT_NAME[u]} (${UNIT_CLASS[u]})`).join(', ')}. Tahap pengumpulan: ${GATHER_STAGES.map((s) => s.label).join('; ')}.`,
    '',
  ].join('\n');
}
