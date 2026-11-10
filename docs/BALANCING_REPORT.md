# Laporan balancing — Nusantara X: Ring of Fire

Dibuat oleh `npm run balance` (`tools/balance`) pada 2026-11-10 dari rumus dan config `@nusantarax/shared`, tanpa server. Jangan diedit manual: jalankan ulang perintahnya. **Semua waktu adalah waktu game pada TIME_SCALE=1 (kecepatan rilis)**, ditulis dalam jam dan menit.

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
| Markas lv5, kota saja | 6 j 2 m | 5 j 3 m |
| Markas lv5, kota + kumpul | 1 j 46 m | 2 j 0 m |
| Markas lv6, kota saja | 10 j 36 m | 8 j 51 m |
| Markas lv6, kota + kumpul | 3 j 17 m | 3 j 45 m |
| Markas lv10, kota saja | 42 j 23 m | 35 j 24 m |
| Markas lv10, kota + kumpul | 13 j 3 m | 18 j 37 m |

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
| Awal | 4.726/jam ÷ 1.885/jam = 2,5× | 2.413/jam ÷ 2.080/jam = 1,2× |
| Menengah | 6.593/jam ÷ 3.186/jam = 2,1× | 3.048/jam ÷ 3.515/jam = 0,9× |
| Lanjut | 9.680/jam ÷ 6.999/jam = 1,4× | 4.225/jam ÷ 7.723/jam = 0,5× |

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

- **Markas lv5 (aliansi) dan lv6 (migrasi), waktu rilis (TIME_SCALE=1):** dengan kota saja, lv5 dicapai dalam **5 j 3 m** dan lv6 dalam **8 j 51 m**. Dengan kota + satu march kumpul, lv5 dalam **2 j 0 m** dan lv6 dalam **3 j 45 m**. Markas lv10: 35 j 24 m dengan kota saja, 18 j 37 m dengan kumpul (bagian a).
- **Penghambat utama (kota saja):** Pangan 100% dari seluruh waktu tunggu sampai Markas lv10. Lebih dari 90% waktu sebagian besar tahap dihabiskan menunggu sumber daya, bukan membangun, sehingga bonus waktu bangun Orde Obsidian hampir tidak terasa: Markas lv10 dalam 35 j 21 m vs 35 j 24 m tanpa faksi (bagian a).
- **Kumpul dibanding produksi kota:** Awal 1,2×, Menengah 0,9×, Lanjut 0,5× (satu march khas ÷ seluruh produksi kota di tahap itu; bagian e).
- **Pasukan:** T2 memberi 97% power per sumber daya dibanding T1 (bagian b).
- **Komposisi dominan:** pada biaya setara tidak ada; pada power setara tidak ada (bagian c).
- **Kamp Ash Walker:** hadiah ÷ biaya korban pada pasukan minimum 2,1–3,9× (bagian d).
- **Benteng NPC:** dengan serangan 562 unit campuran T2, Sumbawa Barat 2, Sumbawa Timur 3, Kaldera Tambora 8 serangan; dengan 1.127 unit, Sumbawa Barat 1, Sumbawa Timur 1, Kaldera Tambora 3 (bagian f).
- **Material Letusan:** bot pengumpul butuh 27 m untuk muatannya; raider Sumbawa Barat 17 m, jendela 30 m. Perebutan mungkin. (bagian g).
- **Uji bot tanpa --boost-refill:** 3 pergantian pemilik benteng dalam 5 j 1 m waktu game (Fase 8 dengan --boost-refill: 16). Rata-rata benteng dikuasai 56 m, dan Markas rata-rata bot 8,35. Pertempuran di titik Material: 5 (penyerang menang 0). (bagian h).

## a. Progres ekonomi

Pemain "rajin" dari kota baru sampai Markas lv10, tanpa pertempuran. Antrean bangunan (satu slot) tidak pernah menganggur lebih lama dari perlu. Setiap kali antrean kosong, pilihan berikutnya diambil berurutan:
1. bangunan produksi yang baru terbuka (Kilang Sulfur di Markas 2, Sumur Geotermal di Markas 4);
2. Gudang, kalau pilihan berikutnya membutuhkan lebih banyak dari kapasitasnya;
3. bangunan produksi terendah yang masih di bawah Markas − 1 (kalau seri: sumber daya penghambat Markas berikutnya);
4. Markas.

Semua pilihan diperiksa dengan `checkUpgrade` dan memakai biaya, waktu, produksi, serta kapasitas dari config. Sumber daya awal: Pangan 2.000, Obsidian 2.000, Sulfur 500, Geotermal 0.

**Dua varian:**
1. **Kota saja:** hanya produksi kota.
2. **Kota + kumpul:** ditambah satu march kumpul yang terus berjalan ke titik khas di zonanya (march dan titik dari bagian e; 8 petak sekali jalan). Hasilnya dipakai untuk sumber daya yang paling kurang. Dalam varian ini pemain pindah ke Sumbawa Barat di Markas 6, dan Geotermal hanya bisa dikumpulkan di Sumbawa. Pasukan untuk march dianggap sudah ada (tidak dihitung biayanya).

"Tunggu" adalah bagian waktu tahap itu yang dipakai menunggu sumber daya (sisanya waktu bangun). "Penghambat" adalah sumber daya yang paling lama ditunggu, dibagi menurut lama tunggunya.

| Tahap | Kota saja | Tunggu | Penghambat (kota saja) | Kota + kumpul | Penghambat (kota + kumpul) | Lebih cepat |
| --- | --- | --- | --- | --- | --- | --- |
| **Markas lv2** | 1 m | 0% | tidak ada (langsung terjangkau) | 1 m | tidak ada (langsung terjangkau) | 0% |
| **Markas lv3** | 4 m | 0% | tidak ada (langsung terjangkau) | 4 m | tidak ada (langsung terjangkau) | 0% |
| **Markas lv4** | 1 j 17 m | 94% | Pangan 100% | 33 m | Pangan 100% | 57% |
| **Markas lv5** (aliansi) | 5 j 3 m | 95% | Pangan 100% | 2 j 0 m | Pangan 77%, Obsidian 23% | 60% |
| **Markas lv6** (migrasi) | 8 j 51 m | 95% | Pangan 100% | 3 j 45 m | Pangan 86%, Obsidian 14% | 58% |
| **Markas lv7** | 13 j 33 m | 94% | Pangan 100% | 5 j 53 m | Pangan 90%, Obsidian 10% | 57% |
| **Markas lv8** | 19 j 20 m | 93% | Pangan 100% | 8 j 51 m | Pangan 88%, Obsidian 12% | 54% |
| **Markas lv9** | 26 j 32 m | 91% | Pangan 100% | 12 j 59 m | Pangan 88%, Obsidian 12% | 51% |
| **Markas lv10** | 35 j 24 m | 90% | Pangan 100% | 18 j 37 m | Pangan 88%, Obsidian 12% | 47% |

Per faksi (varian kota saja):

| Faksi | Markas lv5 | Markas lv6 | Markas lv10 |
| --- | --- | --- | --- |
| Tanpa faksi | 5 j 3 m | 8 j 51 m | 35 j 24 m |
| Orde Obsidian | 5 j 2 m | 8 j 50 m | 35 j 21 m |
| Klan Penjaga Bara | 4 j 41 m | 8 j 13 m | 32 j 54 m |
| Serikat Maritim Krakatau | 5 j 3 m | 8 j 51 m | 35 j 24 m |

Level akhir (kota saja): Markas Kaldera 10, Ladang Abu 8, Tambang Obsidian 8, Kilang Sulfur 8, Sumur Geotermal 8, Gudang 3, Barak 0, Rumah Sakit Lapangan 0. Barak dan Rumah Sakit tidak dibangun karena pemain ini tidak bertempur.

## b. Pasukan

Biaya dan waktu melatih 100 unit, dibanding produksi kota.
- "Jam produksi lvN": berapa lama seluruh bangunan produksi pada level N (tanpa faksi) membayar biaya itu, ditentukan oleh sumber daya yang paling lambat.
- "Batch": jumlah latihan pada level Barak minimum untuk tier itu (batas 50 × level Barak per batch).
- Power = ATK + DEF + HP/3 per unit (pasukan tempur saja).

| Unit | Biaya (P / O / S / G) | Latih 100 | Barak | Power | Power per 1.000 SD | Power per menit latih | Jam produksi lv1 | lv5 | lv10 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Penjaga Kaldera T1 | 3.000 / 2.000 / 0 / 0 | 10 m | lv1 (2 batch) | 3.000 | 600 | 300 | 5 j 0 m | 1 j 45 m | 28 m |
| Penjaga Kaldera T2 | 4.700 / 3.100 / 0 / 500 | 15 m | lv4 (1 batch) | 4.800 | 578 | 320 | 7 j 50 m | 2 j 45 m | 44 m |
| Penjaga Kaldera T3 | 7.800 / 5.200 / 0 / 1.500 | 22 m | lv7 (1 batch) | 7.500 | 517 | 341 | 15 j 0 m | 5 j 15 m | 1 j 25 m |
| Rover Abu T1 | 2.500 / 3.500 / 1.000 / 0 | 13 m | lv1 (2 batch) | 3.367 | 481 | 252 | 5 j 23 m | 1 j 53 m | 30 m |
| Rover Abu T2 | 3.900 / 5.400 / 1.600 / 500 | 20 m | lv4 (1 batch) | 5.387 | 473 | 269 | 8 j 18 m | 2 j 55 m | 47 m |
| Rover Abu T3 | 6.500 / 9.100 / 2.600 / 1.500 | 29 m | lv7 (1 batch) | 8.417 | 427 | 287 | 15 j 0 m | 5 j 15 m | 1 j 25 m |
| Pelontar Sulfur T1 | 2.000 / 1.500 / 2.500 / 0 | 13 m | lv1 (2 batch) | 3.033 | 506 | 227 | 10 j 0 m | 3 j 30 m | 57 m |
| Pelontar Sulfur T2 | 3.100 / 2.300 / 3.900 / 500 | 20 m | lv4 (1 batch) | 4.853 | 495 | 243 | 15 j 36 m | 5 j 28 m | 1 j 28 m |
| Pelontar Sulfur T3 | 5.200 / 3.900 / 6.500 / 1.500 | 29 m | lv7 (1 batch) | 7.583 | 443 | 259 | 26 j 0 m | 9 j 6 m | 2 j 27 m |
| Pengintai Abu T1 | 1.000 / 1.000 / 0 / 0 | 5 m | lv1 (2 batch) | — | — | — | 1 j 40 m | 35 m | 9 m |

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

| Titik | Muatan | Waktu kumpul | Siklus | Per jam | ÷ produksi kota (lv2: 2.080/jam) |
| --- | --- | --- | --- | --- | --- |
| lv1 | 1.000 | 24 m | 28 m | 2.143 | 1,0× |
| lv2 (khas) | 1.000 | 21 m | 25 m | 2.413 | 1,2× |
| lv3 | 1.000 | 18 m | 22 m | 2.709 | 1,3× |
| lv4 | 1.000 | 16 m | 20 m | 3.033 | 1,5× |
| lv5 | 1.000 | 14 m | 18 m | 3.386 | 1,6× |
| lv6 | 1.000 | 12 m | 16 m | 3.766 | 1,8× |
| lv7 | 1.000 | 10 m | 14 m | 4.174 | 2,0× |
| lv8 | 1.000 | 9 m | 13 m | 4.607 | 2,2× |

### Menengah (Markas 4–5, Lombok): 200 Penjaga Kaldera T1 + 100 Rover Abu T1

| Titik | Muatan | Waktu kumpul | Siklus | Per jam | ÷ produksi kota (lv4: 3.515/jam) |
| --- | --- | --- | --- | --- | --- |
| lv1 | 2.600 | 1 j 2 m | 1 j 6 m | 2.349 | 0,7× |
| lv2 | 2.600 | 54 m | 58 m | 2.678 | 0,8× |
| lv3 (khas) | 2.600 | 47 m | 51 m | 3.048 | 0,9× |
| lv4 | 2.600 | 41 m | 45 m | 3.464 | 1,0× |
| lv5 | 2.600 | 36 m | 40 m | 3.932 | 1,1× |
| lv6 | 2.600 | 31 m | 35 m | 4.454 | 1,3× |
| lv7 | 2.600 | 27 m | 31 m | 5.036 | 1,4× |
| lv8 | 2.600 | 23 m | 27 m | 5.681 | 1,6× |

### Lanjut (Markas 6+, Sumbawa Barat): 400 Penjaga Kaldera T2 + 200 Rover Abu T2

| Titik | Muatan | Waktu kumpul | Siklus | Per jam | ÷ produksi kota (lv7: 7.723/jam) |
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

**Belum ada yang diterapkan.** Usulan ini muncul karena datanya masih menunjukkan masalah. Nilai "sekarang" dibaca dari config.

### 1. Pangan menjadi penghambat utama

|  |  |
| --- | --- |
| Lokasi | `config/buildings.ts → BUILDINGS.ash_farm.production.basePerHour (atau biaya bangunan di config/buildings.ts)` |
| Sekarang | 600/jam di lv1; 100% waktu tunggu (kota saja) |
| Usulan | naikkan produksi lagi, atau turunkan porsi sumber daya ini di biaya bangunan (keputusan desain) |
| Alasan | Tanpa kumpul, 100% dari seluruh waktu tunggu sampai Markas lv10 disebabkan sumber daya ini. |
| Dampak | Waktu tunggu tersebar lebih merata; progres tanpa kumpul lebih cepat. Periksa dengan npm run balance. |


---

Angka dasar yang dipakai: pertumbuhan biaya ×1.6 per level, waktu ×1.45, produksi ×1.3; Ladang Abu 600/jam, Tambang Obsidian 650/jam, Kilang Sulfur 250/jam, Sumur Geotermal 100/jam di lv1. Unit: Penjaga Kaldera (Infanteri), Rover Abu (Kendaraan), Pelontar Sulfur (Artileri), Pengintai Abu (Pengintai). Tahap pengumpulan: Awal (Markas 1–3, Lombok); Menengah (Markas 4–5, Lombok); Lanjut (Markas 6+, Sumbawa Barat).
