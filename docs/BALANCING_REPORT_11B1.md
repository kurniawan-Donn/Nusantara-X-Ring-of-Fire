# Laporan balancing — Nusantara X: Ring of Fire

Dibuat oleh `npm run balance` (`tools/balance`) pada 2026-11-12 dari rumus dan config `@nusantarax/shared`, tanpa server. Jangan diedit manual: jalankan ulang perintahnya. **Semua waktu adalah waktu game pada TIME_SCALE=1 (kecepatan rilis)**, ditulis dalam jam dan menit.

## Perubahan 10B-2

Angka yang diubah di Fase 10B-2. Kolom "sebelum" berasal dari `tools/balance/data/baseline-10b1.json`, yang diambil dengan config Fase 10B-1 (2026-11-10). Kolom "sesudah" dihitung dari config saat ini. Laporan lengkap sebelum perubahan ada di `docs/BALANCING_REPORT_10B1.md`.

| Angka | Sebelum | Sesudah |
| --- | --- | --- |
| Laju kumpul dasar (`MARCH.gather.baseRatePerHour`) | 6.000/jam | 2.500/jam |
| Tambang Obsidian lv1 | 500/jam | 650/jam |
| Pengali biaya T2 / T3 | ×1,80 / ×3,00 | ×1,55 / ×2,60 |
| Biaya Rover Abu T1 (P / O / S) | 20 / 30 / 10 | 25 / 35 / 10 |
| Garnisun NPC Sumbawa Barat / Timur / Tambora (unit) | 310 / 350 / 520 | 1.085 / 1.050 / 2.080 |
| Hadiah kamp lv1 / lv2 / lv3 (total) | 4.000 / 6.500 / 11.200 | 1.600 / 3.300 / 6.000 (lv4–8 tetap) |
| Jendela Material Letusan | 20 menit | 30 menit |
| Level Material Letusan | 8 | 8 (tetap; lihat Usulan) |

**Waktu Markas** (waktu rilis, TIME_SCALE=1):

|  | Sebelum | Sesudah |
| --- | --- | --- |
| Markas lv5, kota saja | 6 j 2 m | 4 j 47 m |
| Markas lv5, kota + kumpul | 1 j 46 m | 1 j 59 m |
| Markas lv6, kota saja | 10 j 36 m | 7 j 37 m |
| Markas lv6, kota + kumpul | 3 j 17 m | 3 j 36 m |
| Markas lv10, kota saja | 42 j 23 m | 34 j 39 m |
| Markas lv10, kota + kumpul | 13 j 3 m | 18 j 39 m |

**Komposisi dominan** (bagian c):

|  | Sebelum | Sesudah |
| --- | --- | --- |
| Biaya setara | Rover T1 | tidak ada |
| Power setara | tidak ada | tidak ada |
| Power per sumber daya T2 / T3 dibanding T1 | 85% / 77% | 97% / 87% |

**Hadiah kamp ÷ biaya korban** (campuran rata T1, pasukan minimum; format: hadiah → rasio):

|  | Sebelum | Sesudah |
| --- | --- | --- |
| Kamp lv1 | 4.000 → 10,8× | 1.600 → 3,6× |
| Kamp lv2 | 6.500 → 5,1× | 3.300 → 2,5× |
| Kamp lv3 | 11.200 → 4,5× | 6.000 → 2,1× |
| Kamp lv4 | 17.900 → 3,9× | 17.900 → 3,7× |
| Kamp lv5 | 27.800 → 3,6× | 27.800 → 3,4× |
| Kamp lv6 | 42.500 → 3,5× | 42.500 → 3,3× |
| Kamp lv7 | 62.500 → 3,5× | 62.500 → 3,4× |
| Kamp lv8 | 88.000 → 4,0× | 88.000 → 3,9× |

**Kumpul dibanding produksi kota** (march khas di titik khas tahapnya, bagian e):

| Tahap | Sebelum | Sesudah |
| --- | --- | --- |
| Awal | 4.726/jam ÷ 1.885/jam = 2,5× | 2.413/jam ÷ 1.898/jam = 1,3× |
| Menengah | 6.593/jam ÷ 3.186/jam = 2,1× | 3.048/jam ÷ 3.415/jam = 0,9× |
| Lanjut | 9.680/jam ÷ 6.999/jam = 1,4× | 4.225/jam ÷ 7.721/jam = 0,5× |

**Serangan sampai benteng NPC jatuh** (campuran rata T2, serangan 562 unit / 1.127 unit; bagian f):

| Benteng | Sebelum | Sesudah |
| --- | --- | --- |
| Sumbawa Barat | 1 / 1 | 2 / 1 |
| Sumbawa Timur | 1 / 1 | 3 / 1 |
| Kaldera Tambora | 2 / 1 | 8 / 3 |

**Material Letusan** (waktu mengisi muatan dibanding waktu tempuh raider, median; bagian g):

|  | Ringkas |
| --- | --- |
| Sebelum | bot pengumpul 11 m, march lanjut 31 m; raider Sumbawa Barat 17 m, Sumbawa Timur 11 m; jendela 20 m |
| Sesudah | bot pengumpul 27 m, march lanjut 1 j 15 m; raider Sumbawa Barat 17 m, Sumbawa Timur 11 m; jendela 30 m |

Sekarang bot pengumpul butuh lebih lama dari perjalanan raider dari kedua zona, dan muatannya masih penuh sebelum Material hilang. Perebutan menjadi mungkin.

Median waktu tempuh raider tidak berubah (17 m dari Sumbawa Barat): peta dan kecepatan march tidak diubah.

## Ringkasan temuan

- **Markas lv5 (aliansi) dan lv6 (migrasi), waktu rilis (TIME_SCALE=1):** dengan kota saja, lv5 dicapai dalam **4 j 47 m** dan lv6 dalam **7 j 37 m**. Dengan kota + satu march kumpul, lv5 dalam **1 j 59 m** dan lv6 dalam **3 j 36 m**. Markas lv10: 34 j 39 m dengan kota saja, 18 j 39 m dengan kumpul (bagian a).
- **Penghambat utama (kota saja):** Pangan 71%, Obsidian 29% dari seluruh waktu tunggu sampai Markas lv10. Lebih dari 90% waktu sebagian besar tahap dihabiskan menunggu sumber daya, bukan membangun, sehingga bonus waktu bangun Orde Obsidian hampir tidak terasa: Markas lv10 dalam 34 j 36 m vs 34 j 39 m tanpa faksi (bagian a).
- **Kumpul dibanding produksi kota:** Awal 1,3×, Menengah 0,9×, Lanjut 0,5× (satu march khas ÷ seluruh produksi kota di tahap itu; bagian e).
- **Pasukan:** T2 memberi 97% power per sumber daya dibanding T1 (bagian b).
- **Komposisi dominan:** pada biaya setara tidak ada; pada power setara tidak ada (bagian c).
- **Kamp Ash Walker:** hadiah ÷ biaya korban pada pasukan minimum 2,1–3,9× (bagian d).
- **Benteng NPC:** dengan serangan 562 unit campuran T2, Sumbawa Barat 2, Sumbawa Timur 3, Kaldera Tambora 8 serangan; dengan 1.127 unit, Sumbawa Barat 1, Sumbawa Timur 1, Kaldera Tambora 3 (bagian f).
- **Material Letusan:** bot pengumpul butuh 27 m untuk muatannya; raider Sumbawa Barat 17 m, jendela 30 m. Perebutan mungkin. (bagian g).
- **Uji bot tanpa --boost-refill:** 3 pergantian pemilik benteng dalam 5 j 1 m waktu game (Fase 8 dengan --boost-refill: 16). Rata-rata benteng dikuasai 56 m, dan Markas rata-rata bot 8,35. Pertempuran di titik Material: 5 (penyerang menang 0). (bagian h).

## Kota v1.1: bangunan produksi ganda (Fase 11A-1)

Sejak v1.1 setiap jenis bangunan produksi punya beberapa plot. Angka per level per instans ada di `packages/shared/src/config/productionTables.ts`, dibuat oleh `npm run balance -- --production-tables`. Acuannya adalah v1.0 (satu bangunan per jenis, `LEGACY_V1_PRODUCTION`).

**Jalur standar:** pada Markas level L, semua plot produksi yang terbuka dibangun sampai level L. Investasi dihitung dari level 1, termasuk bangunan awal yang gratis, baik di v1.0 maupun v1.1.

**Syarat:**
1. Total produksi per sumber daya 0,90–1,10× v1.0.
2. Biaya kumulatif per sumber daya dan total waktu bangun 0,90–1,25× v1.0.
3. Produksi, biaya, dan waktu per level naik monoton.
4. Instans #2 dan seterusnya memakai tabel yang sama dengan #1.

Hasil pemeriksaan (`checkProductionTables`): **semua syarat terpenuhi.**

**Plot terbuka per level Markas** (jadwal berpasangan; lompatan 1 → 2 instans di antara dua level Markas berturut-turut tidak bisa memenuhi syarat 1 dan 3 sekaligus):

| Bangunan | M1 | M2 | M3 | M4 | M5 | M6 | M7 | M8 | M9 | M10 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Ladang Abu | 2 | 2 | 3 | 3 | 4 | 4 | 5 | 5 | 5 | 5 |
| Tambang Obsidian | 2 | 2 | 2 | 2 | 3 | 3 | 3 | 4 | 4 | 4 |
| Kilang Sulfur | 0 | 2 | 2 | 2 | 2 | 3 | 3 | 4 | 4 | 4 |
| Sumur Geotermal | 0 | 0 | 0 | 2 | 2 | 2 | 2 | 2 | 3 | 3 |

### Produksi per jam, v1.0 → v1.1 (jalur standar)

| Markas | Pangan | Obsidian | Sulfur | Geotermal |
| --- | --- | --- | --- | --- |
| 1 | 600 → 600 (×1,00) | 650 → 650 (×1,00) | — | — |
| 2 | 780 → 726 (×0,93) | 845 → 846 (×1,00) | 325 → 326 (×1,00) | — |
| 3 | 1.014 → 1.110 (×1,09) | 1.099 → 1.098 (×1,00) | 423 → 422 (×1,00) | — |
| 4 | 1.318 → 1.317 (×1,00) | 1.428 → 1.328 (×0,93) | 549 → 550 (×1,00) | 220 → 220 (×1,00) |
| 5 | 1.714 → 1.792 (×1,05) | 1.856 → 2.034 (×1,10) | 714 → 664 (×0,93) | 286 → 286 (×1,00) |
| 6 | 2.228 → 2.228 (×1,00) | 2.413 → 2.412 (×1,00) | 928 → 1.017 (×1,10) | 371 → 372 (×1,00) |
| 7 | 2.896 → 2.895 (×1,00) | 3.137 → 3.138 (×1,00) | 1.207 → 1.206 (×1,00) | 483 → 482 (×1,00) |
| 8 | 3.765 → 3.765 (×1,00) | 4.079 → 4.268 (×1,05) | 1.569 → 1.640 (×1,05) | 627 → 584 (×0,93) |
| 9 | 4.894 → 4.895 (×1,00) | 5.302 → 5.304 (×1,00) | 2.039 → 2.040 (×1,00) | 816 → 894 (×1,10) |
| 10 | 6.363 → 6.365 (×1,00) | 6.893 → 6.892 (×1,00) | 2.651 → 2.652 (×1,00) | 1.060 → 1.059 (×1,00) |

Penurunan di bawah 1,0 hanya muncul di level tepat sebelum plot ketiga terbuka (lompatan 2 → 3 instans), supaya produksi per instans tetap naik.

### Investasi kumulatif bangunan produksi, v1.0 → v1.1

| Markas | Pangan | Obsidian | Sulfur | Geotermal | Waktu bangun |
| --- | --- | --- | --- | --- | --- |
| 1 | 130 → 130 (×1,00) | 130 → 130 (×1,00) | — | — | < 1 m → < 1 m (×1,00) |
| 2 | 600 → 586 (×0,98) | 600 → 580 (×0,97) | — | — | 3 m → 3 m (×0,98) |
| 3 | 1.190 → 1.210 (×1,02) | 1.190 → 1.230 (×1,03) | — | — | 5 m → 6 m (×1,05) |
| 4 | 3.980 → 3.893 (×0,98) | 3.980 → 3.914 (×0,98) | 930 → 926 (×1,00) | — | 15 m → 14 m (×0,99) |
| 5 | 6.800 → 6.826 (×1,00) | 6.800 → 6.798 (×1,00) | 1.590 → 1.582 (×0,99) | 280 → 276 (×0,99) | 23 m → 24 m (×1,02) |
| 6 | 11.310 → 11.593 (×1,03) | 11.310 → 11.591 (×1,02) | 2.640 → 2.630 (×1,00) | 730 → 748 (×1,02) | 35 m → 37 m (×1,04) |
| 7 | 18.530 → 18.247 (×0,98) | 18.530 → 18.378 (×0,99) | 4.320 → 4.308 (×1,00) | 1.450 → 1.439 (×0,99) | 53 m → 53 m (×0,99) |
| 8 | 30.070 → 29.365 (×0,98) | 30.070 → 29.274 (×0,97) | 7.000 → 6.364 (×0,91) | 2.610 → 2.539 (×0,97) | 1 j 19 m → 1 j 18 m (×0,99) |
| 9 | 48.540 → 51.465 (×1,06) | 48.540 → 51.480 (×1,06) | 11.290 → 12.756 (×1,13) | 4.460 → 4.717 (×1,06) | 1 j 56 m → 2 j 5 m (×1,07) |
| 10 | 78.090 → 78.077 (×1,00) | 78.090 → 78.097 (×1,00) | 18.160 → 18.162 (×1,00) | 7.410 → 7.418 (×1,00) | 2 j 51 m → 2 j 51 m (×1,00) |

Waktu bangun adalah jumlah durasi semua upgrade bangunan produksi (tanpa bonus faksi). Dengan satu antrean, jumlah upgrade yang harus diklik lebih banyak walaupun totalnya hampir sama; antrean kedua menyusul di Fase 11B.

### Tabel per instans

**Ladang Abu** (v1.0 lv1: 600/jam)

| Level | Produksi/jam | Biaya | Waktu |
| --- | --- | --- | --- |
| 1 | 300 | Pangan 25, Obsidian 40 | < 1 m |
| 2 | 363 | Pangan 34, Obsidian 55 | < 1 m |
| 3 | 370 | Pangan 35, Obsidian 57 | < 1 m |
| 4 | 439 | Pangan 53, Obsidian 86 | < 1 m |
| 5 | 448 | Pangan 55, Obsidian 89, Geotermal 13 | < 1 m |
| 6 | 557 | Pangan 119, Obsidian 190, Geotermal 20 | < 1 m |
| 7 | 579 | Pangan 122, Obsidian 194, Geotermal 21 | < 1 m |
| 8 | 753 | Pangan 256, Obsidian 409, Geotermal 43 | < 1 m |
| 9 | 979 | Pangan 429, Obsidian 687, Geotermal 68 | 1 m |
| 10 | 1.273 | Pangan 687, Obsidian 1.100, Geotermal 110 | 2 m |

**Tambang Obsidian** (v1.0 lv1: 650/jam)

| Level | Produksi/jam | Biaya | Waktu |
| --- | --- | --- | --- |
| 1 | 325 | Pangan 40, Obsidian 25 | < 1 m |
| 2 | 423 | Pangan 64, Obsidian 40 | < 1 m |
| 3 | 549 | Pangan 102, Obsidian 64 | < 1 m |
| 4 | 664 | Pangan 131, Obsidian 82 | < 1 m |
| 5 | 678 | Pangan 135, Obsidian 85, Geotermal 10 | < 1 m |
| 6 | 804 | Pangan 229, Obsidian 143, Geotermal 17 | < 1 m |
| 7 | 1.046 | Pangan 378, Obsidian 237, Geotermal 24 | < 1 m |
| 8 | 1.067 | Pangan 389, Obsidian 243, Geotermal 25 | < 1 m |
| 9 | 1.326 | Pangan 789, Obsidian 493, Geotermal 52 | 1 m |
| 10 | 1.723 | Pangan 1.374, Obsidian 859, Geotermal 85 | 2 m |

**Kilang Sulfur** (v1.0 lv1: 250/jam)

| Level | Produksi/jam | Biaya | Waktu |
| --- | --- | --- | --- |
| 1 | 125 | Pangan 50, Obsidian 50 | < 1 m |
| 2 | 163 | Pangan 80, Obsidian 80 | < 1 m |
| 3 | 211 | Pangan 128, Obsidian 128 | < 1 m |
| 4 | 275 | Pangan 205, Obsidian 205 | < 1 m |
| 5 | 332 | Pangan 257, Obsidian 257, Geotermal 32 | < 1 m |
| 6 | 339 | Pangan 262, Obsidian 262, Geotermal 33 | < 1 m |
| 7 | 402 | Pangan 411, Obsidian 411, Geotermal 47 | < 1 m |
| 8 | 410 | Pangan 425, Obsidian 425, Geotermal 48 | < 1 m |
| 9 | 510 | Pangan 1.004, Obsidian 1.004, Geotermal 103 | 2 m |
| 10 | 663 | Pangan 1.718, Obsidian 1.718, Geotermal 173 | 4 m |

**Sumur Geotermal** (v1.0 lv1: 100/jam)

| Level | Produksi/jam | Biaya | Waktu |
| --- | --- | --- | --- |
| 1 | 50 | Pangan 100, Obsidian 100, Sulfur 50 | < 1 m |
| 2 | 65 | Pangan 160, Obsidian 160, Sulfur 80 | < 1 m |
| 3 | 85 | Pangan 256, Obsidian 256, Sulfur 128 | < 1 m |
| 4 | 110 | Pangan 410, Obsidian 410, Sulfur 205 | 1 m |
| 5 | 143 | Pangan 655, Obsidian 655, Sulfur 328, Geotermal 65 | 2 m |
| 6 | 186 | Pangan 1.049, Obsidian 1.049, Sulfur 524, Geotermal 105 | 2 m |
| 7 | 241 | Pangan 1.678, Obsidian 1.678, Sulfur 839, Geotermal 170 | 3 m |
| 8 | 292 | Pangan 2.055, Obsidian 2.055, Sulfur 1.028, Geotermal 215 | 4 m |
| 9 | 298 | Pangan 2.140, Obsidian 2.140, Sulfur 1.070, Geotermal 221 | 4 m |
| 10 | 353 | Pangan 3.603, Obsidian 3.603, Sulfur 1.802, Geotermal 373 | 4 m |

### Waktu balik modal per instans

Biaya satu level (semua sumber daya) ÷ produksi per jam instans di level itu, dalam jam waktu game. Di kurung: rasio terhadap v1.0. Tanda ⚠ = di luar 0,75–1,25× (8 dari 40). Hanya ditandai, tidak diratakan (keputusan 2026-11-12).

| Bangunan | lv1 | lv2 | lv3 | lv4 | lv5 | lv6 | lv7 | lv8 | lv9 | lv10 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Ladang Abu | 0,2 j (×1,00) | 0,2 j (×0,91) | 0,2 j (×0,76) | 0,3 j (×0,79) | 0,4 j (×0,67 ⚠) | 0,6 j (×0,91) | 0,6 j (×0,73 ⚠) | 0,9 j (×0,95) | 1,2 j (×1,00) | 1,5 j (×1,00) |
| Tambang Obsidian | 0,2 j (×1,00) | 0,2 j (×0,99) | 0,3 j (×1,01) | 0,3 j (×0,86) | 0,3 j (×0,72 ⚠) | 0,5 j (×0,83) | 0,6 j (×0,85) | 0,6 j (×0,69 ⚠) | 1,0 j (×0,92) | 1,3 j (×1,00) |
| Kilang Sulfur | 0,8 j (×1,00) | 1,0 j (×1,00) | 1,2 j (×0,99) | 1,5 j (×1,00) | 1,6 j (×0,84) | 1,6 j (×0,69 ⚠) | 2,2 j (×0,74 ⚠) | 2,2 j (×0,61 ⚠) | 4,1 j (×0,94) | 5,4 j (×1,00) |
| Sumur Geotermal | 5,0 j (×1,00) | 6,2 j (×1,00) | 7,5 j (×0,99) | 9,3 j (×1,00) | 11,9 j (×1,00) | 14,7 j (×1,00) | 18,1 j (×1,00) | 18,3 j (×0,82) | 18,7 j (×0,68 ⚠) | 26,6 j (×0,79) |

Yang menyimpang jauh: Ladang Abu lv5 (×0,67), Ladang Abu lv7 (×0,73), Tambang Obsidian lv5 (×0,72), Tambang Obsidian lv8 (×0,69), Kilang Sulfur lv6 (×0,69), Kilang Sulfur lv7 (×0,74), Kilang Sulfur lv8 (×0,61), Sumur Geotermal lv9 (×0,68). Semuanya level di sekitar penambahan plot: investasi kumulatif di sana dibagi ke lebih banyak plot, sehingga satu level instans murah dibanding produksinya. Upgrade itu terasa sangat menguntungkan; amati saat bermain.

## a. Progres ekonomi

Pemain "rajin" dari kota baru sampai Markas lv10, tanpa pertempuran. Antrean bangunan (satu slot) tidak pernah menganggur lebih lama dari perlu. Setiap kali antrean kosong, pilihan berikutnya diambil berurutan:
1. plot produksi yang sudah terbuka dan masih kosong (instans terkecil dulu; sejak v1.1 setiap jenis punya beberapa plot);
2. Gudang, kalau pilihan berikutnya membutuhkan lebih banyak dari kapasitasnya;
3. instans produksi terendah yang masih di bawah Markas − 1 (kalau seri: sumber daya penghambat Markas berikutnya);
4. Markas.

Semua pilihan diperiksa dengan `checkBuild`/`checkUpgrade` dan memakai biaya, waktu, produksi, serta kapasitas dari config. Sumber daya awal: Pangan 2.000, Obsidian 2.000, Sulfur 500, Geotermal 0.

**Dua varian:**
1. **Kota saja:** hanya produksi kota.
2. **Kota + kumpul:** ditambah satu march kumpul yang terus berjalan ke titik khas di zonanya (march dan titik dari bagian e; 8 petak sekali jalan). Hasilnya dipakai untuk sumber daya yang paling kurang. Dalam varian ini pemain pindah ke Sumbawa Barat di Markas 6, dan Geotermal hanya bisa dikumpulkan di Sumbawa. Pasukan untuk march dianggap sudah ada (tidak dihitung biayanya).

"Tunggu" adalah bagian waktu tahap itu yang dipakai menunggu sumber daya (sisanya waktu bangun). "Penghambat" adalah sumber daya yang paling lama ditunggu, dibagi menurut lama tunggunya.

| Tahap | Kota saja | Tunggu | Penghambat (kota saja) | Kota + kumpul | Penghambat (kota + kumpul) | Lebih cepat |
| --- | --- | --- | --- | --- | --- | --- |
| **Markas lv2** | 2 m | 0% | tidak ada (langsung terjangkau) | 2 m | tidak ada (langsung terjangkau) | 0% |
| **Markas lv3** | 4 m | 0% | tidak ada (langsung terjangkau) | 4 m | tidak ada (langsung terjangkau) | 0% |
| **Markas lv4** | 1 j 22 m | 93% | Obsidian 100% | 35 m | Obsidian 100% | 57% |
| **Markas lv5** (aliansi) | 4 j 47 m | 95% | Obsidian 100% | 1 j 59 m | Pangan 88%, Obsidian 12% | 59% |
| **Markas lv6** (migrasi) | 7 j 37 m | 92% | Pangan 63%, Obsidian 37% | 3 j 36 m | Pangan 83%, Obsidian 17% | 53% |
| **Markas lv7** | 12 j 15 m | 93% | Pangan 100% | 5 j 44 m | Pangan 82%, Obsidian 18% | 53% |
| **Markas lv8** | 17 j 7 m | 91% | Obsidian 70%, Pangan 30% | 8 j 32 m | Obsidian 83%, Pangan 11%, Geotermal 6% | 50% |
| **Markas lv9** | 24 j 34 m | 91% | Pangan 91%, Obsidian 9% | 12 j 34 m | Pangan 98% | 49% |
| **Markas lv10** | 34 j 39 m | 90% | Pangan 100% | 18 j 39 m | Pangan 80%, Obsidian 20% | 46% |

Per faksi (varian kota saja):

| Faksi | Markas lv5 | Markas lv6 | Markas lv10 |
| --- | --- | --- | --- |
| Tanpa faksi | 4 j 47 m | 7 j 37 m | 34 j 39 m |
| Orde Obsidian | 4 j 47 m | 7 j 36 m | 34 j 36 m |
| Klan Penjaga Bara | 4 j 47 m | 7 j 32 m | 32 j 32 m |
| Serikat Maritim Krakatau | 4 j 47 m | 7 j 37 m | 34 j 39 m |

Level akhir (kota saja): Markas Kaldera 10, Gudang 3, Tambang Obsidian #1 8, Ladang Abu #1 8, Tambang Obsidian #2 8, Ladang Abu #2 8, Kilang Sulfur #1 8, Kilang Sulfur #2 8, Ladang Abu #3 8, Sumur Geotermal #1 8, Sumur Geotermal #2 8, Tambang Obsidian #3 8, Ladang Abu #4 8, Kilang Sulfur #3 8, Ladang Abu #5 8, Tambang Obsidian #4 8, Kilang Sulfur #4 8, Sumur Geotermal #3 8. Barak dan Rumah Sakit tidak dibangun karena pemain ini tidak bertempur.

## b. Pasukan

Biaya dan waktu melatih 100 unit, dibanding produksi kota.
- "Jam produksi lvN": berapa lama seluruh bangunan produksi pada level N (tanpa faksi) membayar biaya itu, ditentukan oleh sumber daya yang paling lambat.
- "Batch": jumlah latihan pada level Barak minimum untuk tier itu (batas 50 × level Barak per batch).
- Power = ATK + DEF + HP/3 per unit (pasukan tempur saja).

| Unit | Biaya (P / O / S / G) | Latih 100 | Barak | Power | Power per 1.000 SD | Power per menit latih | Jam produksi lv1 | lv5 | lv10 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Penjaga Kaldera T1 | 3.000 / 2.000 / 0 / 0 | 10 m | lv1 (2 batch) | 3.000 | 600 | 300 | 5 j 0 m | 1 j 40 m | 28 m |
| Penjaga Kaldera T2 | 4.700 / 3.100 / 0 / 500 | 15 m | lv4 (1 batch) | 4.800 | 578 | 320 | — | 2 j 37 m | 44 m |
| Penjaga Kaldera T3 | 7.800 / 5.200 / 0 / 1.500 | 22 m | lv7 (1 batch) | 7.500 | 517 | 341 | — | 5 j 15 m | 1 j 25 m |
| Rover Abu T1 | 2.500 / 3.500 / 1.000 / 0 | 13 m | lv1 (2 batch) | 3.367 | 481 | 252 | — | 1 j 43 m | 30 m |
| Rover Abu T2 | 3.900 / 5.400 / 1.600 / 500 | 20 m | lv4 (1 batch) | 5.387 | 473 | 269 | — | 2 j 39 m | 47 m |
| Rover Abu T3 | 6.500 / 9.100 / 2.600 / 1.500 | 29 m | lv7 (1 batch) | 8.417 | 427 | 287 | — | 5 j 15 m | 1 j 25 m |
| Pelontar Sulfur T1 | 2.000 / 1.500 / 2.500 / 0 | 13 m | lv1 (2 batch) | 3.033 | 506 | 227 | — | 3 j 46 m | 57 m |
| Pelontar Sulfur T2 | 3.100 / 2.300 / 3.900 / 500 | 20 m | lv4 (1 batch) | 4.853 | 495 | 243 | — | 5 j 52 m | 1 j 28 m |
| Pelontar Sulfur T3 | 5.200 / 3.900 / 6.500 / 1.500 | 29 m | lv7 (1 batch) | 7.583 | 443 | 259 | — | 9 j 47 m | 2 j 27 m |
| Pengintai Abu T1 | 1.000 / 1.000 / 0 / 0 | 5 m | lv1 (2 batch) | — | — | — | 1 j 40 m | 33 m | 9 m |

Rata-rata per tier (Penjaga, Rover, Pelontar):

| Tier | Power per 1.000 SD | Power per menit latih | Biaya per unit |
| --- | --- | --- | --- |
| T1 | 529 | 260 | 60 |
| T2 | 515 | 277 | 98 |
| T3 | 463 | 295 | 171 |

## c. Pertempuran

Setiap komposisi menyerang setiap komposisi lain dengan `resolveBattle` (deterministik, tanpa bonus faksi). "M x%" berarti penyerang menang dan masih memiliki x% unitnya; "K" berarti penyerang kalah (seri dihitung kemenangan pihak bertahan). Ada dua ukuran setara:
- **Biaya setara:** 60.000 sumber daya latihan per pihak (setara biaya, sehingga harga unit ikut dinilai).
- **Power setara:** 20.000 power per pihak (hanya statistik dan segitiga keunggulan).

### Biaya setara

| Penyerang ↓ / Bertahan → | Penjaga T1 | Rover T1 | Pelontar T1 | Campuran rata T1 | Penjaga 2 : Rover 1 (T1) | Penjaga T2 | Rover T2 | Pelontar T2 | Campuran rata T2 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **Penjaga T1** | · | K | M 39% | M 22% | K | M 15% | K | M 40% | M 24% |
| **Rover T1** | M 10% | · | K | K | M 9% | M 14% | K | K | K |
| **Pelontar T1** | K | M 32% | · | K | K | K | M 33% | M 3% | K |
| **Campuran rata T1** | K | M 22% | M 9% | · | K | K | M 21% | M 12% | M 6% |
| **Penjaga 2 : Rover 1 (T1)** | M 12% | K | M 23% | M 14% | · | M 16% | K | M 25% | M 16% |
| **Penjaga T2** | K | K | M 37% | M 20% | K | · | K | M 38% | M 21% |
| **Rover T2** | M 12% | M 8% | K | K | M 11% | M 15% | · | K | K |
| **Pelontar T2** | K | M 32% | K | K | K | K | M 32% | · | K |
| **Campuran rata T2** | K | M 21% | M 7% | K | K | K | M 21% | M 10% | · |

Komposisi dominan (menang di semua 16 duelnya, sebagai penyerang maupun bertahan): **tidak ada**.

### Power setara

| Penyerang ↓ / Bertahan → | Penjaga T1 | Rover T1 | Pelontar T1 | Campuran rata T1 | Penjaga 2 : Rover 1 (T1) | Penjaga T2 | Rover T2 | Pelontar T2 | Campuran rata T2 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **Penjaga T1** | · | K | M 5% | K | K | K | K | K | K |
| **Rover T1** | M 49% | · | K | M 17% | M 41% | M 47% | K | K | M 10% |
| **Pelontar T1** | K | M 25% | · | M 10% | M 9% | K | M 21% | K | K |
| **Campuran rata T1** | M 26% | K | K | · | M 17% | M 20% | K | K | K |
| **Penjaga 2 : Rover 1 (T1)** | M 29% | K | K | K | · | M 23% | K | K | K |
| **Penjaga T2** | M 19% | K | M 14% | K | K | · | K | M 11% | K |
| **Rover T2** | M 51% | M 14% | K | M 23% | M 44% | M 50% | · | K | M 18% |
| **Pelontar T2** | M 5% | M 28% | M 5% | M 15% | M 14% | K | M 24% | · | M 8% |
| **Campuran rata T2** | M 31% | K | M 2% | M 13% | M 23% | M 25% | K | K | · |

Komposisi dominan: **tidak ada**.

Jumlah kemenangan (dari 16 duel):

| Komposisi | Biaya setara | Power setara |
| --- | --- | --- |
| Penjaga T1 | 10 | 2 |
| Rover T1 | 6 | 10 |
| Pelontar T1 | 6 | 8 |
| Campuran rata T1 | 10 | 6 |
| Penjaga 2 : Rover 1 (T1) | 12 | 4 |
| Penjaga T2 | 8 | 6 |
| Rover T2 | 8 | 12 |
| Pelontar T2 | 4 | 14 |
| Campuran rata T2 | 8 | 10 |

## d. Kamp Ash Walker

Pasukan minimum untuk menang dicari dengan pencarian biner pada anggaran latihan (ketelitian sekitar 1%), untuk dua komposisi khas.
- **Biaya korban:** unit gugur dihitung dengan biaya latihnya, unit terluka dengan biaya rawatnya. Persentase terluka PvE diambil dari config.
- **Hadiah:** total sumber daya hadiah kamp. Hadiah dibawa pulang di luar batas angkut.

### Campuran rata T1, pasukan minimum

| Level | Garnisun (unit / power) | Pasukan (unit / power) | Korban: terluka / gugur | Biaya korban | Hadiah | Hadiah ÷ biaya korban |
| --- | --- | --- | --- | --- | --- | --- |
| lv1 | 20 / 602 | 18 / 560 | 9 / 3 | 445 | 1.600 | 3,6× |
| lv2 | 45 / 1.390 | 45 / 1.399 | 26 / 10 | 1.336 | 3.300 | 2,5× |
| lv3 | 80 / 2.480 | 80 / 2.489 | 52 / 22 | 2.811 | 6.000 | 2,1× |
| lv4 | 135 / 4.368 | 139 / 4.328 | 89 / 38 | 4.842 | 17.900 | 3,7× |
| lv5 | 140 / 6.976 | 232 / 7.224 | 152 / 65 | 8.281 | 27.800 | 3,4× |
| lv6 | 220 / 10.944 | 360 / 11.210 | 235 / 100 | 12.771 | 42.500 | 3,3× |
| lv7 | 310 / 16.202 | 535 / 16.658 | 340 / 145 | 18.500 | 62.500 | 3,4× |
| lv8 | 240 / 18.700 | 636 / 19.802 | 417 / 178 | 22.695 | 88.000 | 3,9× |

### Campuran rata T1, 1,5 × pasukan minimum (lebih aman, korban lebih sedikit)

| Level | Garnisun (unit / power) | Pasukan (unit / power) | Korban: terluka / gugur | Biaya korban | Hadiah | Hadiah ÷ biaya korban |
| --- | --- | --- | --- | --- | --- | --- |
| lv1 | 20 / 602 | 26 / 809 | 7 / 2 | 316 | 1.600 | 5,1× |
| lv2 | 45 / 1.390 | 68 / 2.117 | 17 / 7 | 901 | 3.300 | 3,7× |
| lv3 | 80 / 2.480 | 122 / 3.798 | 31 / 14 | 1.732 | 6.000 | 3,5× |
| lv4 | 135 / 4.368 | 208 / 6.475 | 57 / 23 | 3.026 | 17.900 | 5,9× |
| lv5 | 140 / 6.976 | 349 / 10.867 | 94 / 39 | 5.047 | 27.800 | 5,5× |
| lv6 | 220 / 10.944 | 540 / 16.813 | 147 / 62 | 7.952 | 42.500 | 5,3× |
| lv7 | 310 / 16.202 | 802 / 24.972 | 214 / 92 | 11.670 | 62.500 | 5,4× |
| lv8 | 240 / 18.700 | 954 / 29.703 | 256 / 111 | 14.011 | 88.000 | 6,3× |

### Campuran rata T2, pasukan minimum

| Level | Garnisun (unit / power) | Pasukan (unit / power) | Korban: terluka / gugur | Biaya korban | Hadiah | Hadiah ÷ biaya korban |
| --- | --- | --- | --- | --- | --- | --- |
| lv1 | 20 / 602 | 9 / 445 | 2 / 2 | 275 | 1.600 | 5,8× |
| lv2 | 45 / 1.390 | 26 / 1.294 | 16 / 5 | 1.247 | 3.300 | 2,6× |
| lv3 | 80 / 2.480 | 47 / 2.341 | 29 / 11 | 2.465 | 6.000 | 2,4× |
| lv4 | 135 / 4.368 | 85 / 4.236 | 51 / 22 | 4.586 | 17.900 | 3,9× |
| lv5 | 140 / 6.976 | 138 / 6.877 | 90 / 38 | 8.002 | 27.800 | 3,5× |
| lv6 | 220 / 10.944 | 219 / 10.914 | 140 / 60 | 12.545 | 42.500 | 3,4× |
| lv7 | 310 / 16.202 | 325 / 16.197 | 209 / 89 | 18.678 | 62.500 | 3,3× |
| lv8 | 240 / 18.700 | 389 / 19.386 | 252 / 108 | 22.577 | 88.000 | 3,9× |

## e. Pengumpulan

March khas per tahap ke titik level 1–8, dengan perjalanan 8 petak sekali jalan di tanah datar dan laju kumpul dari config (2.500/jam × 1.15^(level−1)), tanpa bonus wilayah. Kolom-kolomnya:
- **Muatan:** min(kapasitas angkut, isi titik).
- **Waktu kumpul:** waktu mengumpulkan muatan itu.
- **Siklus:** waktu kumpul ditambah perjalanan pulang-pergi.
- **Per jam:** muatan ÷ siklus.
- **Produksi kota:** seluruh bangunan produksi pada level khas tahap itu.

### Awal (Markas 1–3, Lombok): 100 Penjaga Kaldera T1

| Titik | Muatan | Waktu kumpul | Siklus | Per jam | ÷ produksi kota (lv2: 1.898/jam) |
| --- | --- | --- | --- | --- | --- |
| lv1 | 1.000 | 24 m | 28 m | 2.143 | 1,1× |
| lv2 (khas) | 1.000 | 21 m | 25 m | 2.413 | 1,3× |
| lv3 | 1.000 | 18 m | 22 m | 2.709 | 1,4× |
| lv4 | 1.000 | 16 m | 20 m | 3.033 | 1,6× |
| lv5 | 1.000 | 14 m | 18 m | 3.386 | 1,8× |
| lv6 | 1.000 | 12 m | 16 m | 3.766 | 2,0× |
| lv7 | 1.000 | 10 m | 14 m | 4.174 | 2,2× |
| lv8 | 1.000 | 9 m | 13 m | 4.607 | 2,4× |

### Menengah (Markas 4–5, Lombok): 200 Penjaga Kaldera T1 + 100 Rover Abu T1

| Titik | Muatan | Waktu kumpul | Siklus | Per jam | ÷ produksi kota (lv4: 3.415/jam) |
| --- | --- | --- | --- | --- | --- |
| lv1 | 2.600 | 1 j 2 m | 1 j 6 m | 2.349 | 0,7× |
| lv2 | 2.600 | 54 m | 58 m | 2.678 | 0,8× |
| lv3 (khas) | 2.600 | 47 m | 51 m | 3.048 | 0,9× |
| lv4 | 2.600 | 41 m | 45 m | 3.464 | 1,0× |
| lv5 | 2.600 | 36 m | 40 m | 3.932 | 1,2× |
| lv6 | 2.600 | 31 m | 35 m | 4.454 | 1,3× |
| lv7 | 2.600 | 27 m | 31 m | 5.036 | 1,5× |
| lv8 | 2.600 | 23 m | 27 m | 5.681 | 1,7× |

### Lanjut (Markas 6+, Sumbawa Barat): 400 Penjaga Kaldera T2 + 200 Rover Abu T2

| Titik | Muatan | Waktu kumpul | Siklus | Per jam | ÷ produksi kota (lv7: 7.721/jam) |
| --- | --- | --- | --- | --- | --- |
| lv1 | 5.000 | 2 j 0 m | 2 j 4 m | 2.419 | 0,3× |
| lv2 | 7.000 | 2 j 26 m | 2 j 30 m | 2.798 | 0,4× |
| lv3 | 8.320 | 2 j 31 m | 2 j 35 m | 3.221 | 0,4× |
| lv4 | 8.320 | 2 j 11 m | 2 j 15 m | 3.690 | 0,5× |
| lv5 (khas) | 8.320 | 1 j 54 m | 1 j 58 m | 4.225 | 0,5× |
| lv6 | 8.320 | 1 j 39 m | 1 j 43 m | 4.834 | 0,6× |
| lv7 | 8.320 | 1 j 26 m | 1 j 30 m | 5.527 | 0,7× |
| lv8 | 8.320 | 1 j 15 m | 1 j 19 m | 6.314 | 0,8× |


## f. Benteng

**Dari NPC:** serangan berulang dengan ukuran tetap (campuran rata T2). Kerusakan garnisun NPC tetap ada antar-serangan, karena serangan menyusul jauh sebelum garnisun pulih (30 m tanpa pertempuran). Benteng direbut saat seluruh pertahanan habis.

| Benteng | Ukuran satu serangan | Jumlah serangan | Total unit dikirim | Total korban penyerang |
| --- | --- | --- | --- | --- |
| **Sumbawa Barat** (1.085 unit, power 35.560) | 30.000 SD → 309 unit (power 15.397) | 4 | 1.236 | 1.005 |
|  | 60.000 SD → 619 unit (power 30.847) | 2 | 1.238 | 718 |
|  | 120.000 SD → 1.239 unit (power 61.743) | 1 | 1.239 | 378 |
|  | 250.000 SD → 2.584 unit (power 128.768) | 1 | 2.584 | 323 |
| **Sumbawa Timur** (1.050 unit, power 52.320) | 30.000 SD → 309 unit (power 15.397) | 6 | 1.854 | 1.760 |
|  | 60.000 SD → 619 unit (power 30.847) | 3 | 1.857 | 1.351 |
|  | 120.000 SD → 1.239 unit (power 61.743) | 1 | 1.239 | 748 |
|  | 250.000 SD → 2.584 unit (power 128.768) | 1 | 2.584 | 495 |
| **Kaldera Tambora** (2.080 unit, power 118.785) | 30.000 SD → 309 unit (power 15.397) | 17 | 5.253 | 5.032 |
|  | 60.000 SD → 619 unit (power 30.847) | 8 | 4.952 | 4.411 |
|  | 120.000 SD → 1.239 unit (power 61.743) | 3 | 3.717 | 3.169 |
|  | 250.000 SD → 2.584 unit (power 128.768) | 1 | 2.584 | 1.892 |

**Garnisun pemain:** serangan tunggal terkecil (campuran rata T2) yang merebut benteng yang dijaga garnisun campuran T2 berukuran khas. Kapasitas garnisun maksimal 3.000 unit.

| Garnisun | Serangan minimum | Korban penyerang |
| --- | --- | --- |
| 500 unit campuran T2 | 506 unit (power 25.215) | 453 |
| 1.500 unit campuran T2 | 1.524 unit (power 75.948) | 1.360 |
| 3.000 unit campuran T2 | 3.049 unit (power 151.944) | 2.734 |

## g. Material Letusan

Waktu tempuh raider khas (300 infantry T2 + 150 vehicle T2 + 150 artillery T2, kecepatan menurut unit paling lambat dan medan) dihitung dengan A* di peta asli. Asalnya 12 contoh petak kota valid di tiap zona, tujuannya 12 contoh titik Material (`pickEruptionMaterialSpawns`).

| Asal raider | Contoh | Tercepat | Median | Terlama |
| --- | --- | --- | --- | --- |
| Sumbawa Barat | 12 | 12 m | 17 m | 22 m |
| Sumbawa Timur | 12 | 5 m | 11 m | 14 m |

Pengumpul di titik Material (level 8, laju 6.650/jam). Material bertahan 30 m setelah letusan.

| Pengumpul | Muatan | Waktu mengisi muatan | Lebih lama dari raider Sumbawa Barat (median)? | … Sumbawa Timur? | Selesai sebelum Material hilang? |
| --- | --- | --- | --- | --- | --- |
| Bot pengumpul (300 Penjaga T1) | 3.000 | 27 m | ya | ya | ya |
| March lanjut (400 Penjaga T2 + 200 Rover T2) | 8.320 | 1 j 15 m | ya | ya | tidak (Material hilang lebih dulu) |

**Perebutan mungkin:**
- Bot pengumpul butuh 27 m untuk muatannya, lebih lama dari perjalanan raider Sumbawa Barat (17 m) maupun Sumbawa Timur (11 m). Raider yang berangkat begitu pengumpul mulai bekerja masih menemukannya di titik.
- Muatan itu masih penuh sebelum Material hilang (30 m). March besar (1 j 15 m) tidak sempat penuh dan pulang membawa hasil sebagian saat Material hilang.
- Raider tetap butuh waktu untuk mengintai titik Material, jadi selisihnya harus cukup besar.

**Kapan perebutan menjadi mungkin:** syaratnya waktu mengisi muatan lebih lama dari waktu tempuh raider, yaitu laju kumpul ≤ muatan ÷ waktu tempuh = 3.000 ÷ 17 m ≈ **10.642/jam**. Itu setara titik **level ≤ 8** (sekarang level 8, 6.650/jam). Jendela Material juga harus cukup untuk perjalanan raider ditambah satu muatan penuh.

## h. Uji bot tanpa --boost-refill

Perintah: `npm run bots -- --count 20 --mix builder:6,gatherer:8,raider:6 --alliances "Uji Barat B,Uji Timur B" --boost --duration 30m --seed balance-10b2 --credentials tools/balance/data/bots-10b2.local.json --server http://127.0.0.1:3100`. Sebelum run, ketiga benteng dibuat netral, dan bot memakai akun baru (berkas kredensial terpisah) serta aliansi baru. TIME_SCALE=10: 30 m nyata = **5 j 1 m waktu game**. Pemilik benteng dibaca dari database server (read-only) setiap 5 detik. Kode keluar bot: 0.

**Catatan run:** dijalankan di server kedua (port 3100, TIME_SCALE=10) dengan salinan dev.db yang direset lewat db:reset-world (dunia bersih, hanya akun dony). Run pertama langsung di dev.db tidak terpakai: Sumbawa Barat sudah penuh oleh 47 kota bot dari run sebelumnya, sehingga migrasi ke-20 bot ditolak placement_failed, tidak ada pertempuran, dan Markas berhenti di 6.

| Ukuran | Run ini (--boost saja) | Fase 10B-1 (--boost saja, angka lama) | Fase 8 (--boost --boost-refill) |
| --- | --- | --- | --- |
| Pergantian pemilik benteng | 3 | 4 | 16 |
| Rata-rata lama benteng dikuasai | 56 m | 54 m | — |
| Markas rata-rata bot di akhir | 8,35 (20 bot) | 7,60 (20 bot) | — |
| Pertempuran di titik Material (penyerang menang) | 5 (0) | tidak diukur | — |
| Laporan kumpul titik lv8 di area letusan (Material hilang) | 36 (4) | tidak diukur | — |

Pertempuran di titik Material dihitung dari laporan pertempuran pihak penyerang (dari database server, read-only) yang menyasar march pengumpul di dalam radius letusan selama run. Laporan kumpul titik level Material di area itu sebagian besar berasal dari Material (Tambora juga punya titik biasa lv8).

Pergantian pemilik per benteng:

| Benteng | Run ini | Fase 10B-1 | Serangan ke benteng (berhasil merebut) | Pemilik di akhir |
| --- | --- | --- | --- | --- |
| Sumbawa Barat | 3 | 4 | 30 (3) | [UT2] |
| Kaldera Tambora | 0 | 0 | 11 (0) | netral |
| Sumbawa Timur | 0 | 0 | 0 (0) | netral |

| Benteng | Aliansi | Lama dikuasai |  |
| --- | --- | --- | --- |
| Sumbawa Barat | [UT2] | 33 m |  |
| Sumbawa Barat | [UB1] | 27 m |  |
| Sumbawa Barat | [UT2] | 1 j 48 m | masih dikuasai saat run berakhir |

Sebaran Markas bot di akhir: 6, 6, 6, 6, 6, 6, 6, 6, 9, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10.

Ringkasan akhir dari bot:

```
aksi    upgrade=821 train=238 gather=147 heal=78 scout=58 attack_fortress=44 gather_material=38 attack_material=29 chat=25 boost=20 migrate=20 join_alliance=18 attack_player=15 attack_camp=7 found_alliance=2 scout_eruption=2
kejadian battle_lost=46 attack_cancelled=27 battle_won=18 defended_city_lost=12 defended_fortress_won=7 defended_gather_won=5 fortress_captured=3 defended_city_won=3 defended_fortress_lost=2
benteng direbut: 3 · pertempuran menang 18, kalah 46
```

**Catatan perbandingan:**
- Sejak Fase 8 kode bot ikut berubah: bot menghindari letusan dan berebut Material.
- Di Fase 8 hanya Benteng Sumbawa Barat yang dinetralkan sebelum run; di run ini ketiganya.
- Koordinator bot selalu menyasar benteng terlemah lebih dulu (Sumbawa Barat → Sumbawa Timur → Tambora), jadi angka per benteng terutama mencerminkan Sumbawa Barat.
- `--boost` (100.000 Pangan/Obsidian sekali) membuat Markas bot naik jauh lebih cepat daripada pemain biasa (bagian a), sehingga Markas rata-rata di sini bukan ukuran progres rilis.

Angkanya menunjukkan arah, tidak bisa dibandingkan persis.

## Usulan

### Status usulan Fase 10B-1

| # | Usulan | Status | Keterangan |
| --- | --- | --- | --- |
| 1 | Material Letusan dikumpulkan lebih lambat (level 8 → 4) | tidak diterapkan | Tujuannya (raider sempat tiba) tercapai lewat laju kumpul dasar baru (usulan 8). Laju Material = laju dasar × 1,15^(level−1), jadi dengan 2.500/jam level 8 sudah membuat muatan bot pengumpul butuh ~27 m (> raider ~17 m) dan masih penuh dalam jendela 30 menit. Level 4 akan butuh ~47 m, sehingga muatan tidak pernah penuh. Level tetap 8. |
| 2 | Jendela Material Letusan 20 → 30 menit | diterapkan | `ERUPTION.materialMs` = 30 menit. |
| 3 | Garnisun NPC benteng diperkuat | diterapkan (diubah) | Diperluas ke ketiga benteng dengan urutan kesulitan tetap: Sumbawa Barat ×3,5, Sumbawa Timur ×3, Tambora ×4. Dengan serangan campuran T2 562 unit: Barat 2 serangan, Timur 3, Tambora 8 (dengan serangan ~1.100 unit: 3 kali). |
| 4 | Perisai singkat setelah benteng direbut | tidak diterapkan | Aturan baru, ditunda: diuji ulang setelah garnisun NPC diperkuat (TODO.md, Fase 10B). |
| 5 | Pengali biaya T2 1,8 → 1,55 | diterapkan | Ditambah T3 3,0 → 2,6 (target 85–90% power per sumber daya T1). |
| 6 | Biaya Rover Abu T1 20/30/10 → 25/35/10 | diterapkan | — |
| 7 | Hadiah kamp dikurangi | diterapkan (diubah) | Hanya lv1–3: 1.600 / 3.300 / 6.000 (campuran sumber daya sama), sehingga hadiah ÷ biaya korban 2–4× pada pasukan minimum. Lv4–8 sudah 3–4× dan tidak diubah. Batas "≤ 1 jam kumpul Awal" tidak bisa dipenuhi lv2–3 bersamaan dengan rasio ≥ 2×; rasio diutamakan. |
| 8 | Laju kumpul dasar diturunkan | diterapkan (diubah) | Versi moderat: 2.500/jam (bukan 1.200), sehingga satu march Awal ≈ 1,2× produksi kota tahap itu (target 1,0–1,3×). |
| 9 | Tambang Obsidian 500 → 650/jam | diterapkan | — |

### Usulan berikutnya

**Tidak ada usulan angka baru:** semua pemeriksaan otomatis (perebutan Material, benteng Sumbawa Barat, nilai T2/T3, komposisi dominan, rasio hadiah kamp, rasio kumpul Awal, penghambat sumber daya) berada di target.


---

Angka dasar yang dipakai: pertumbuhan biaya ×1.6 per level, waktu ×1.45, untuk bangunan selain produksi; bangunan produksi per instans dari tabel (lv1: Ladang Abu 300/jam, Tambang Obsidian 325/jam, Kilang Sulfur 125/jam, Sumur Geotermal 50/jam; v1.0: 600 / 650 / 250 / 100/jam). Unit: Penjaga Kaldera (Infanteri), Rover Abu (Kendaraan), Pelontar Sulfur (Artileri), Pengintai Abu (Pengintai). Tahap pengumpulan: Awal (Markas 1–3, Lombok); Menengah (Markas 4–5, Lombok); Lanjut (Markas 6+, Sumbawa Barat).
