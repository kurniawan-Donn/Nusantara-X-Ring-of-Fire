# Laporan balancing — Nusantara X: Ring of Fire

Dibuat oleh `npm run balance` (`tools/balance`) pada 2026-11-10 dari rumus dan config `@nusantarax/shared`, tanpa server. Jangan diedit manual: jalankan ulang perintahnya. **Semua waktu adalah waktu game pada TIME_SCALE=1 (kecepatan rilis)**, ditulis dalam jam dan menit.

## Ringkasan temuan

- **Markas lv5 (aliansi) dan lv6 (migrasi), waktu rilis (TIME_SCALE=1):** dengan kota saja, lv5 dicapai dalam **6 j 2 m** dan lv6 dalam **10 j 36 m**. Dengan kota + satu march kumpul, lv5 dalam **1 j 46 m** dan lv6 dalam **3 j 17 m**. Markas lv10: 42 j 23 m dengan kota saja, 13 j 3 m dengan kumpul (bagian a).
- **Penghambat utama:** Obsidian di hampir semua tahap kota saja. Setelah Markas 3, lebih dari 90% waktu tahap dihabiskan menunggu sumber daya, bukan membangun. Karena itu bonus waktu bangun Orde Obsidian hampir tidak terasa: Markas lv10 dalam 42 j 20 m vs 42 j 23 m tanpa faksi (bagian a).
- **Kumpul jauh melampaui produksi kota:** satu march awal menghasilkan 4.726/jam, sekitar 2,5× seluruh produksi kota di tahap itu (bagian e).
- **Pasukan:** T2 memberi 85% power per sumber daya dibanding T1. Pada biaya setara, komposisi T2 kalah dari T1 (bagian b–c).
- **Komposisi dominan:** pada biaya setara **Rover T1**; pada power setara tidak ada (bagian c).
- **PvE sangat menguntungkan:** hadiah kamp 3,5× atau lebih dari biaya korban, bahkan dengan pasukan minimum (bagian d).
- **Benteng Sumbawa Barat terlalu mudah:** garnisun NPC-nya (310 unit) jatuh dengan **1 serangan** berisi 281 unit campuran T2 (bagian f).
- **Material Letusan tidak diperebutkan:** bot pengumpul selesai dalam 11 m, sedangkan raider Sumbawa Barat butuh 17 m. Perebutan baru mungkin pada laju ≤ 10.642/jam, setara titik level ≤ 5 (sekarang level 8) (bagian g).
- **Uji bot tanpa --boost-refill:** 4 pergantian pemilik benteng dalam 5 j 1 m waktu game (Fase 8 dengan --boost-refill: 16). Rata-rata benteng dikuasai 54 m, dan Markas rata-rata bot 7,60 (bagian h).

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
| **Markas lv4** | 1 j 32 m | 95% | Obsidian 100% | 23 m | Obsidian 100% | 75% |
| **Markas lv5** (aliansi) | 6 j 2 m | 96% | Obsidian 100% | 1 j 46 m | Obsidian 93%, Pangan 7% | 71% |
| **Markas lv6** (migrasi) | 10 j 36 m | 96% | Obsidian 100% | 3 j 17 m | Pangan 100% | 69% |
| **Markas lv7** | 16 j 13 m | 95% | Obsidian 100% | 4 j 4 m | Obsidian 93%, Geotermal 7% | 75% |
| **Markas lv8** | 23 j 9 m | 94% | Obsidian 100% | 6 j 0 m | Obsidian 92%, Pangan 7% | 74% |
| **Markas lv9** | 31 j 45 m | 93% | Obsidian 100% | 8 j 54 m | Obsidian 91%, Pangan 9% | 72% |
| **Markas lv10** | 42 j 23 m | 91% | Obsidian 100% | 13 j 3 m | Obsidian 91%, Pangan 8% | 69% |

Per faksi (varian kota saja):

| Faksi | Markas lv5 | Markas lv6 | Markas lv10 |
| --- | --- | --- | --- |
| Tanpa faksi | 6 j 2 m | 10 j 36 m | 42 j 23 m |
| Orde Obsidian | 6 j 2 m | 10 j 35 m | 42 j 20 m |
| Klan Penjaga Bara | 6 j 2 m | 10 j 36 m | 42 j 23 m |
| Serikat Maritim Krakatau | 6 j 2 m | 10 j 36 m | 42 j 23 m |

Level akhir (kota saja): Markas Kaldera 10, Ladang Abu 8, Tambang Obsidian 8, Kilang Sulfur 8, Sumur Geotermal 8, Gudang 3, Barak 0, Rumah Sakit Lapangan 0. Barak dan Rumah Sakit tidak dibangun karena pemain ini tidak bertempur.

## b. Pasukan

Biaya dan waktu melatih 100 unit, dibanding produksi kota.
- "Jam produksi lvN": berapa lama seluruh bangunan produksi pada level N (tanpa faksi) membayar biaya itu, ditentukan oleh sumber daya yang paling lambat.
- "Batch": jumlah latihan pada level Barak minimum untuk tier itu (batas 50 × level Barak per batch).
- Power = ATK + DEF + HP/3 per unit (pasukan tempur saja).

| Unit | Biaya (P / O / S / G) | Latih 100 | Barak | Power | Power per 1.000 SD | Power per menit latih | Jam produksi lv1 | lv5 | lv10 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Penjaga Kaldera T1 | 3.000 / 2.000 / 0 / 0 | 10 m | lv1 (2 batch) | 3.000 | 600 | 300 | 5 j 0 m | 1 j 45 m | 28 m |
| Penjaga Kaldera T2 | 5.400 / 3.600 / 0 / 500 | 15 m | lv4 (1 batch) | 4.800 | 505 | 320 | 9 j 0 m | 3 j 9 m | 51 m |
| Penjaga Kaldera T3 | 9.000 / 6.000 / 0 / 1.500 | 22 m | lv7 (1 batch) | 7.500 | 455 | 341 | 15 j 0 m | 5 j 15 m | 1 j 25 m |
| Rover Abu T1 | 2.000 / 3.000 / 1.000 / 0 | 13 m | lv1 (2 batch) | 3.367 | 561 | 252 | 6 j 0 m | 2 j 6 m | 34 m |
| Rover Abu T2 | 3.600 / 5.400 / 1.800 / 500 | 20 m | lv4 (1 batch) | 5.387 | 477 | 269 | 10 j 48 m | 3 j 47 m | 1 j 1 m |
| Rover Abu T3 | 6.000 / 9.000 / 3.000 / 1.500 | 29 m | lv7 (1 batch) | 8.417 | 432 | 287 | 18 j 0 m | 6 j 18 m | 1 j 42 m |
| Pelontar Sulfur T1 | 2.000 / 1.500 / 2.500 / 0 | 13 m | lv1 (2 batch) | 3.033 | 506 | 227 | 10 j 0 m | 3 j 30 m | 57 m |
| Pelontar Sulfur T2 | 3.600 / 2.700 / 4.500 / 500 | 20 m | lv4 (1 batch) | 4.853 | 429 | 243 | 18 j 0 m | 6 j 18 m | 1 j 42 m |
| Pelontar Sulfur T3 | 6.000 / 4.500 / 7.500 / 1.500 | 29 m | lv7 (1 batch) | 7.583 | 389 | 259 | 30 j 0 m | 10 j 30 m | 2 j 50 m |
| Pengintai Abu T1 | 1.000 / 1.000 / 0 / 0 | 5 m | lv1 (2 batch) | — | — | — | 2 j 0 m | 42 m | 11 m |

Rata-rata per tier (Penjaga, Rover, Pelontar):

| Tier | Power per 1.000 SD | Power per menit latih | Biaya per unit |
| --- | --- | --- | --- |
| T1 | 556 | 260 | 57 |
| T2 | 470 | 277 | 107 |
| T3 | 425 | 295 | 185 |

## c. Pertempuran

Setiap komposisi menyerang setiap komposisi lain dengan `resolveBattle` (deterministik, tanpa bonus faksi). "M x%" berarti penyerang menang dan masih memiliki x% unitnya; "K" berarti penyerang kalah (seri dihitung kemenangan pihak bertahan). Ada dua ukuran setara:
- **Biaya setara:** 60.000 sumber daya latihan per pihak (setara biaya, sehingga harga unit ikut dinilai).
- **Power setara:** 20.000 power per pihak (hanya statistik dan segitiga keunggulan).

### Biaya setara

| Penyerang ↓ / Bertahan → | Penjaga T1 | Rover T1 | Pelontar T1 | Campuran rata T1 | Penjaga 2 : Rover 1 (T1) | Penjaga T2 | Rover T2 | Pelontar T2 | Campuran rata T2 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **Penjaga T1** | · | K | M 39% | K | K | M 41% | K | M 52% | M 38% |
| **Rover T1** | M 42% | · | M 6% | M 20% | M 33% | M 56% | M 38% | M 34% | M 44% |
| **Pelontar T1** | K | K | · | K | K | K | M 32% | M 27% | M 23% |
| **Campuran rata T1** | M 8% | K | M 19% | · | K | M 38% | M 29% | M 39% | M 37% |
| **Penjaga 2 : Rover 1 (T1)** | M 26% | K | M 30% | M 12% | · | M 48% | M 17% | M 47% | M 41% |
| **Penjaga T2** | K | K | M 14% | K | K | · | K | M 39% | K |
| **Rover T2** | M 14% | K | K | K | K | M 42% | · | M 8% | M 21% |
| **Pelontar T2** | K | K | K | K | K | K | K | · | K |
| **Campuran rata T2** | K | K | K | K | K | M 9% | K | M 20% | · |

Komposisi dominan (menang di semua 16 duelnya, sebagai penyerang maupun bertahan): **Rover T1**.

### Power setara

| Penyerang ↓ / Bertahan → | Penjaga T1 | Rover T1 | Pelontar T1 | Campuran rata T1 | Penjaga 2 : Rover 1 (T1) | Penjaga T2 | Rover T2 | Pelontar T2 | Campuran rata T2 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **Penjaga T1** | · | K | M 5% | K | K | K | K | K | K |
| **Rover T1** | M 49% | · | K | M 16% | M 40% | M 47% | K | K | M 10% |
| **Pelontar T1** | K | M 25% | · | M 11% | M 11% | K | M 21% | K | M 4% |
| **Campuran rata T1** | M 28% | K | K | · | M 17% | M 22% | K | K | K |
| **Penjaga 2 : Rover 1 (T1)** | M 31% | K | K | K | · | M 26% | K | K | K |
| **Penjaga T2** | M 19% | K | M 14% | K | K | · | K | M 11% | K |
| **Rover T2** | M 51% | M 14% | K | M 23% | M 43% | M 50% | · | K | M 18% |
| **Pelontar T2** | M 5% | M 28% | M 5% | M 15% | M 15% | K | M 24% | · | M 10% |
| **Campuran rata T2** | M 32% | K | K | M 13% | M 23% | M 27% | K | K | · |

Komposisi dominan: **tidak ada**.

Jumlah kemenangan (dari 16 duel):

| Komposisi | Biaya setara | Power setara |
| --- | --- | --- |
| Penjaga T1 | 8 | 2 |
| Rover T1 | 16 | 10 |
| Pelontar T1 | 6 | 10 |
| Campuran rata T1 | 12 | 6 |
| Penjaga 2 : Rover 1 (T1) | 14 | 4 |
| Penjaga T2 | 4 | 6 |
| Rover T2 | 8 | 12 |
| Pelontar T2 | 0 | 14 |
| Campuran rata T2 | 4 | 8 |

## d. Kamp Ash Walker

Pasukan minimum untuk menang dicari dengan pencarian biner pada anggaran latihan (ketelitian sekitar 1%), untuk dua komposisi khas.
- **Biaya korban:** unit gugur dihitung dengan biaya latihnya, unit terluka dengan biaya rawatnya. Persentase terluka PvE diambil dari config.
- **Hadiah:** total sumber daya hadiah kamp. Hadiah dibawa pulang di luar batas angkut.

### Campuran rata T1, pasukan minimum

| Level | Garnisun (unit / power) | Pasukan (unit / power) | Korban: terluka / gugur | Biaya korban | Hadiah | Hadiah ÷ biaya korban |
| --- | --- | --- | --- | --- | --- | --- |
| lv1 | 20 / 602 | 19 / 594 | 7 / 3 | 371 | 4.000 | 10,8× |
| lv2 | 45 / 1.390 | 45 / 1.406 | 23 / 11 | 1.265 | 6.500 | 5,1× |
| lv3 | 80 / 2.480 | 80 / 2.500 | 47 / 21 | 2.500 | 11.200 | 4,5× |
| lv4 | 135 / 4.368 | 138 / 4.312 | 88 / 38 | 4.616 | 17.900 | 3,9× |
| lv5 | 140 / 6.976 | 230 / 7.188 | 149 / 64 | 7.791 | 27.800 | 3,6× |
| lv6 | 220 / 10.944 | 359 / 11.218 | 235 / 101 | 12.291 | 42.500 | 3,5× |
| lv7 | 310 / 16.202 | 528 / 16.500 | 345 / 148 | 18.035 | 62.500 | 3,5× |
| lv8 | 240 / 18.700 | 634 / 19.812 | 420 / 181 | 21.991 | 88.000 | 4,0× |

### Campuran rata T1, 1,5 × pasukan minimum (lebih aman, korban lebih sedikit)

| Level | Garnisun (unit / power) | Pasukan (unit / power) | Korban: terluka / gugur | Biaya korban | Hadiah | Hadiah ÷ biaya korban |
| --- | --- | --- | --- | --- | --- | --- |
| lv1 | 20 / 602 | 28 / 876 | 5 / 3 | 316 | 4.000 | 12,7× |
| lv2 | 45 / 1.390 | 67 / 2.094 | 17 / 7 | 881 | 6.500 | 7,4× |
| lv3 | 80 / 2.480 | 119 / 3.718 | 32 / 13 | 1.636 | 11.200 | 6,8× |
| lv4 | 135 / 4.368 | 208 / 6.500 | 54 / 24 | 2.885 | 17.900 | 6,2× |
| lv5 | 140 / 6.976 | 346 / 10.812 | 93 / 40 | 4.891 | 27.800 | 5,7× |
| lv6 | 220 / 10.944 | 538 / 16.812 | 146 / 63 | 7.691 | 42.500 | 5,5× |
| lv7 | 310 / 16.202 | 791 / 24.718 | 214 / 92 | 11.251 | 62.500 | 5,6× |
| lv8 | 240 / 18.700 | 951 / 29.718 | 257 / 109 | 13.420 | 88.000 | 6,6× |

### Campuran rata T2, pasukan minimum

| Level | Garnisun (unit / power) | Pasukan (unit / power) | Korban: terluka / gugur | Biaya korban | Hadiah | Hadiah ÷ biaya korban |
| --- | --- | --- | --- | --- | --- | --- |
| lv1 | 20 / 602 | 10 / 499 | 3 / 2 | 371 | 4.000 | 10,8× |
| lv2 | 45 / 1.390 | 26 / 1.299 | 15 / 6 | 1.437 | 6.500 | 4,5× |
| lv3 | 80 / 2.480 | 47 / 2.352 | 28 / 12 | 2.776 | 11.200 | 4,0× |
| lv4 | 135 / 4.368 | 86 / 4.301 | 50 / 21 | 4.892 | 17.900 | 3,7× |
| lv5 | 140 / 6.976 | 140 / 7.002 | 88 / 38 | 8.719 | 27.800 | 3,2× |
| lv6 | 220 / 10.944 | 218 / 10.899 | 144 / 61 | 14.131 | 42.500 | 3,0× |
| lv7 | 310 / 16.202 | 322 / 16.102 | 211 / 91 | 20.891 | 62.500 | 3,0× |
| lv8 | 240 / 18.700 | 386 / 19.302 | 254 / 109 | 25.077 | 88.000 | 3,5× |

## e. Pengumpulan

March khas per tahap ke titik level 1–8, dengan perjalanan 8 petak sekali jalan di tanah datar dan laju kumpul dari config (6.000/jam × 1.15^(level−1)), tanpa bonus wilayah. Kolom-kolomnya:
- **Muatan:** min(kapasitas angkut, isi titik).
- **Waktu kumpul:** waktu mengumpulkan muatan itu.
- **Siklus:** waktu kumpul ditambah perjalanan pulang-pergi.
- **Per jam:** muatan ÷ siklus.
- **Produksi kota:** seluruh bangunan produksi pada level khas tahap itu.

### Awal (Markas 1–3, Lombok): 100 Penjaga Kaldera T1

| Titik | Muatan | Waktu kumpul | Siklus | Per jam | ÷ produksi kota (lv2: 1.885/jam) |
| --- | --- | --- | --- | --- | --- |
| lv1 | 1.000 | 10 m | 14 m | 4.286 | 2,3× |
| lv2 (khas) | 1.000 | 9 m | 13 m | 4.726 | 2,5× |
| lv3 | 1.000 | 8 m | 12 m | 5.190 | 2,8× |
| lv4 | 1.000 | 7 m | 11 m | 5.674 | 3,0× |
| lv5 | 1.000 | 6 m | 10 m | 6.174 | 3,3× |
| lv6 | 1.000 | 5 m | 9 m | 6.688 | 3,5× |
| lv7 | 1.000 | 4 m | 8 m | 7.209 | 3,8× |
| lv8 | 1.000 | 4 m | 8 m | 7.733 | 4,1× |

### Menengah (Markas 4–5, Lombok): 200 Penjaga Kaldera T1 + 100 Rover Abu T1

| Titik | Muatan | Waktu kumpul | Siklus | Per jam | ÷ produksi kota (lv4: 3.186/jam) |
| --- | --- | --- | --- | --- | --- |
| lv1 | 2.600 | 26 m | 30 m | 5.200 | 1,6× |
| lv2 | 2.600 | 23 m | 27 m | 5.863 | 1,8× |
| lv3 (khas) | 2.600 | 20 m | 24 m | 6.593 | 2,1× |
| lv4 | 2.600 | 17 m | 21 m | 7.395 | 2,3× |
| lv5 | 2.600 | 15 m | 19 m | 8.269 | 2,6× |
| lv6 | 2.600 | 13 m | 17 m | 9.216 | 2,9× |
| lv7 | 2.600 | 11 m | 15 m | 10.236 | 3,2× |
| lv8 | 2.600 | 10 m | 14 m | 11.325 | 3,6× |

### Lanjut (Markas 6+, Sumbawa Barat): 400 Penjaga Kaldera T2 + 200 Rover Abu T2

| Titik | Muatan | Waktu kumpul | Siklus | Per jam | ÷ produksi kota (lv7: 6.999/jam) |
| --- | --- | --- | --- | --- | --- |
| lv1 | 5.000 | 50 m | 54 m | 5.556 | 0,8× |
| lv2 | 7.000 | 1 j 1 m | 1 j 5 m | 6.475 | 0,9× |
| lv3 | 8.320 | 1 j 3 m | 1 j 7 m | 7.461 | 1,1× |
| lv4 | 8.320 | 55 m | 59 m | 8.503 | 1,2× |
| lv5 (khas) | 8.320 | 48 m | 52 m | 9.680 | 1,4× |
| lv6 | 8.320 | 41 m | 45 m | 11.004 | 1,6× |
| lv7 | 8.320 | 36 m | 40 m | 12.489 | 1,8× |
| lv8 | 8.320 | 31 m | 35 m | 14.150 | 2,0× |


## f. Benteng

**Dari NPC:** serangan berulang dengan ukuran tetap (campuran rata T2). Kerusakan garnisun NPC tetap ada antar-serangan, karena serangan menyusul jauh sebelum garnisun pulih (30 m tanpa pertempuran). Benteng direbut saat seluruh pertahanan habis.

| Benteng | Ukuran satu serangan | Jumlah serangan | Total unit dikirim | Total korban penyerang |
| --- | --- | --- | --- | --- |
| **Sumbawa Barat** (310 unit, power 10.160) | 30.000 SD → 281 unit (power 14.051) | 1 | 281 | 117 |
|  | 60.000 SD → 562 unit (power 28.102) | 1 | 562 | 91 |
|  | 120.000 SD → 1.127 unit (power 56.355) | 1 | 1.127 | 90 |
|  | 250.000 SD → 2.351 unit (power 117.565) | 1 | 2.351 | 90 |
| **Sumbawa Timur** (350 unit, power 17.440) | 30.000 SD → 281 unit (power 14.051) | 2 | 562 | 364 |
|  | 60.000 SD → 562 unit (power 28.102) | 1 | 562 | 194 |
|  | 120.000 SD → 1.127 unit (power 56.355) | 1 | 1.127 | 160 |
|  | 250.000 SD → 2.351 unit (power 117.565) | 1 | 2.351 | 160 |
| **Kaldera Tambora** (520 unit, power 29.696) | 30.000 SD → 281 unit (power 14.051) | 4 | 1.124 | 893 |
|  | 60.000 SD → 562 unit (power 28.102) | 2 | 1.124 | 619 |
|  | 120.000 SD → 1.127 unit (power 56.355) | 1 | 1.127 | 316 |
|  | 250.000 SD → 2.351 unit (power 117.565) | 1 | 2.351 | 264 |

**Garnisun pemain:** serangan tunggal terkecil (campuran rata T2) yang merebut benteng yang dijaga garnisun campuran T2 berukuran khas. Kapasitas garnisun maksimal 3.000 unit.

| Garnisun | Serangan minimum | Korban penyerang |
| --- | --- | --- |
| 500 unit campuran T2 | 507 unit (power 25.354) | 454 |
| 1.500 unit campuran T2 | 1.528 unit (power 76.410) | 1.353 |
| 3.000 unit campuran T2 | 3.056 unit (power 152.819) | 2.720 |

## g. Material Letusan

Waktu tempuh raider khas (300 infantry T2 + 150 vehicle T2 + 150 artillery T2, kecepatan menurut unit paling lambat dan medan) dihitung dengan A* di peta asli. Asalnya 12 contoh petak kota valid di tiap zona, tujuannya 12 contoh titik Material (`pickEruptionMaterialSpawns`).

| Asal raider | Contoh | Tercepat | Median | Terlama |
| --- | --- | --- | --- | --- |
| Sumbawa Barat | 12 | 12 m | 17 m | 22 m |
| Sumbawa Timur | 12 | 5 m | 11 m | 14 m |

Pengumpul di titik Material (level 8, laju 15.960/jam). Material bertahan 20 m setelah letusan.

| Pengumpul | Muatan | Waktu mengisi muatan | Lebih lama dari raider Sumbawa Barat (median)? | … Sumbawa Timur? | Selesai sebelum Material hilang? |
| --- | --- | --- | --- | --- | --- |
| Bot pengumpul (300 Penjaga T1) | 3.000 | 11 m | tidak | ya | ya |
| March lanjut (400 Penjaga T2 + 200 Rover T2) | 8.320 | 31 m | ya | ya | tidak (Material hilang lebih dulu) |

**Kenapa perebutan tidak terjadi:**
- Raider baru bisa bereaksi setelah melihat pengumpul mulai bekerja. Ia tiba paling cepat setelah waktu tempuhnya, sementara pengumpul pergi begitu muatannya penuh.
- Bot pengumpul selesai dalam 11 m, sebelum raider dari Sumbawa Barat tiba (median 17 m). Dari Sumbawa Timur (median 11 m) waktunya hampir sama, jadi raider hanya menang kalau berangkat seketika.
- March besar memang butuh lebih lama, tapi muatannya tidak terisi penuh sebelum Material hilang (20 m).
- Titik Material juga baru terlihat setelah diintai, sehingga raider biasanya terlambat lebih jauh lagi.

**Kapan perebutan menjadi mungkin:** syaratnya waktu mengisi muatan lebih lama dari waktu tempuh raider, yaitu laju kumpul ≤ muatan ÷ waktu tempuh = 3.000 ÷ 17 m ≈ **10.642/jam**. Itu setara titik **level ≤ 5** (sekarang level 8, 15.960/jam). Jendela Material juga harus cukup untuk perjalanan raider ditambah satu muatan penuh.

## h. Uji bot tanpa --boost-refill

Perintah: `npm run bots -- --count 20 --mix builder:6,gatherer:8,raider:6 --alliances "Uji Barat,Uji Timur" --boost --duration 30m --seed balance-10b --credentials tools/balance/data/bots-10b.local.json`. Sebelum run, ketiga benteng dibuat netral, dan bot memakai akun baru (berkas kredensial terpisah) serta aliansi baru. TIME_SCALE=10: 30 m nyata = **5 j 1 m waktu game**. Pemilik benteng dibaca dari `dev.db` (read-only) setiap 5 detik. Kode keluar bot: 0.

| Ukuran | Run ini (--boost saja) | Fase 8 (--boost --boost-refill) |
| --- | --- | --- |
| Pergantian pemilik benteng | 4 | 16 |
| Rata-rata lama benteng dikuasai | 54 m | — |
| Markas rata-rata bot di akhir | 7,60 (20 bot) | — |

Per benteng:

| Benteng | Pergantian pemilik | Pemilik di akhir |
| --- | --- | --- |
| Sumbawa Barat | 4 | [UT2] |
| Kaldera Tambora | 0 | netral |
| Sumbawa Timur | 0 | netral |

| Benteng | Aliansi | Lama dikuasai |  |
| --- | --- | --- | --- |
| Sumbawa Barat | [UB1] | 13 m |  |
| Sumbawa Barat | [UT2] | 53 m |  |
| Sumbawa Barat | [UB1] | 11 m |  |
| Sumbawa Barat | [UT2] | 2 j 19 m | masih dikuasai saat run berakhir |

Sebaran Markas bot di akhir: 6, 6, 6, 6, 6, 6, 6, 6, 6, 7, 7, 7, 9, 9, 9, 10, 10, 10, 10, 10.

Ringkasan akhir dari bot:

```
aksi    upgrade=503 train=125 gather=124 scout=59 gather_material=26 boost=20 join_alliance=18 chat=15 attack_fortress=14 migrate=9 heal=7 attack_material=5 found_alliance=2 scout_eruption=2 scout_fortress=2 attack_player=1
kejadian attack_cancelled=9 battle_lost=6 defended_fortress_won=5 fortress_captured=4 defended_fortress_lost=3 battle_won=1
benteng direbut: 4 · pertempuran menang 1, kalah 6
```

**Catatan perbandingan:**
- Sejak Fase 8 kode bot ikut berubah: bot menghindari letusan dan berebut Material.
- Di Fase 8 hanya Benteng Sumbawa Barat yang dinetralkan sebelum run; di run ini ketiganya.
- Koordinator bot selalu menyasar benteng terlemah lebih dulu (Sumbawa Barat → Sumbawa Timur → Tambora), jadi angka per benteng terutama mencerminkan Sumbawa Barat.
- `--boost` (100.000 Pangan/Obsidian sekali) membuat Markas bot naik jauh lebih cepat daripada pemain biasa (bagian a), sehingga Markas rata-rata di sini bukan ukuran progres rilis.

Angkanya menunjukkan arah, tidak bisa dibandingkan persis.

## Usulan

**Belum ada yang diterapkan.** Nilai "sekarang" dibaca langsung dari config. Dampak yang berangka dihitung dengan simulasi yang sama (uji "bagaimana jika"), dan sisanya perlu diperiksa dengan `npm run balance` setelah angka diubah.

### 1. Material Letusan dikumpulkan lebih lambat

|  |  |
| --- | --- |
| Lokasi | `config/eruption.ts → ERUPTION.material.level` |
| Sekarang | level 8 (laju 15.960/jam) |
| Usulan | level 4 (laju 9.125/jam) |
| Alasan | Muatan bot pengumpul (3.000) selesai dalam 11 m, sedangkan raider dari Sumbawa Barat butuh 17 m (median) dan dari Sumbawa Timur 11 m. Perebutan hanya mungkin bila laju kumpul ≤ 10.642/jam (= muatan ÷ waktu tempuh raider), yaitu level ≤ 5. Diusulkan satu level di bawahnya sebagai margin untuk mengintai dan bereaksi. |
| Dampak | Muatan yang sama butuh 20 m: 3 m lebih lama dari perjalanan raider Sumbawa Barat dan 9 m lebih lama dari Sumbawa Timur. Titik 60.000 lebih lama habis, sehingga lebih banyak pemain sempat datang. Butuh jendela yang lebih panjang (usulan berikutnya). |

### 2. Material Letusan bertahan lebih lama

|  |  |
| --- | --- |
| Lokasi | `config/eruption.ts → ERUPTION.materialMs` |
| Sekarang | 20 menit |
| Usulan | 30 menit |
| Alasan | Raider perlu 17 m dari Sumbawa Barat untuk tiba, lalu masih harus bertarung dan memulai kumpul. Dengan jendela 20 m dan laju lebih lambat (usulan di atas), pengumpul yang datang belakangan tidak sempat mengisi muatan sebelum Material hilang. |
| Dampak | Lebih banyak waktu untuk merebut dan mengumpulkan; tumpang tindih dengan letusan berikutnya tetap tidak ada (5 + 10 + 30 < 60 menit). |

### 3. Garnisun NPC Benteng Sumbawa Barat diperkuat

|  |  |
| --- | --- |
| Lokasi | `config/fortress.ts → FORTRESS.npcGarrison.sumbawa_west` |
| Sekarang | 310 unit (power 10.160) |
| Usulan | ×3: 930 unit (power 30.480) |
| Alasan | Satu serangan 281 unit campuran T2 sudah merebutnya dalam 1 serangan, padahal raider bot menyerang dengan power ≥ 1.500. Benteng termudah terlalu murah untuk direbut ulang berkali-kali. |
| Dampak | Serangan 562 unit campuran T2 butuh 2 serangan (sebelumnya 1); total korban 610 unit. |

### 4. Perisai singkat setelah benteng direbut (usulan desain)

|  |  |
| --- | --- |
| Lokasi | `config/fortress.ts → (baru) FORTRESS.captureShieldMs` |
| Sekarang | tidak ada |
| Usulan | 10 menit waktu game |
| Alasan | Uji bot tanpa --boost-refill: 4 pergantian pemilik dalam 5 j 1 m waktu game, rata-rata dikuasai 54 m, terpendek 11 m (Fase 8 dengan --boost-refill: 16 kali). Tanpa isi ulang sumber daya pergantian sudah jauh lebih jarang, jadi perisai ini prioritas rendah: pertimbangkan setelah usulan garnisun NPC diterapkan dan diuji ulang. |
| Dampak | Pemilik baru sempat menempatkan garnisun sebelum serangan balasan, jadi kepemilikan terpendek tidak lagi beberapa menit. Ini aturan baru (bukan hanya angka), jadi perlu persetujuan desain dan test. |

### 5. Biaya T2 diturunkan

|  |  |
| --- | --- |
| Lokasi | `config/units.ts → TIER_RULES[2].costMultiplier` |
| Sekarang | ×1,80 (power per sumber daya T2 = 85% dari T1) |
| Usulan | ×1,55 (≈ 98% dari T1) |
| Alasan | Pada biaya setara, komposisi T2 kalah dari T1 (menang: Penjaga T2 4, Rover T2 8, Pelontar T2 0 dari 16; Rover T1 16). T2 juga butuh Barak lv4 dan Geotermal, jadi sedikit lebih mahal per power masih wajar, tapi tidak 15% lebih buruk. |
| Dampak | T2 menjadi pilihan nyata setelah Barak lv4; latihan T2 lebih murah dalam Pangan/Obsidian/Sulfur. Jalankan npm run balance lagi setelah diubah untuk memeriksa matriks bagian c. |

### 6. Rover Abu T1 sedikit lebih mahal

|  |  |
| --- | --- |
| Lokasi | `config/units.ts → UNITS.vehicle.cost` |
| Sekarang | 20 / 30 / 10 (Pangan / Obsidian / Sulfur) |
| Usulan | 25 / 35 / 10 (+17%) |
| Alasan | Pada biaya setara, Rover T1 menang di semua 16 duelnya, sebagai penyerang maupun bertahan (satu-satunya komposisi dominan). Pada power setara tidak ada yang dominan dan Rover T1 menang 10 kali, jadi masalahnya harga, bukan statistik. |
| Dampak | Rover tetap unggul atas Penjaga (segitiga keunggulan) tetapi tidak lagi menjadi pilihan terbaik terhadap semua komposisi. Periksa ulang matriks bagian c setelah diubah. |

### 7. Hadiah kamp Ash Walker dikurangi

|  |  |
| --- | --- |
| Lokasi | `config/camps.ts → CAMPS.reward` |
| Sekarang | lv1 4.000 … lv8 88.000 (total sumber daya) |
| Usulan | ×0,7 di semua level |
| Alasan | Dengan pasukan minimum (campuran T1), hadiah = 3,5–10,8× biaya korban (gugur dihitung biaya latih, terluka biaya rawat); dengan pasukan 1,5× bahkan 5,5–12,7×. Kamp lv1 memberi 4.000 sumber daya, setara beberapa jam produksi kota awal. |
| Dampak | Rasio hadiah/korban menjadi sekitar 2,4–7,5× pada pasukan minimum: PvE tetap menguntungkan tetapi tidak lagi menggantikan ekonomi kota. |

### 8. Laju kumpul dasar diturunkan

|  |  |
| --- | --- |
| Lokasi | `config/march.ts → MARCH.gather.baseRatePerHour` |
| Sekarang | 6.000/jam |
| Usulan | 1.200/jam |
| Alasan | Satu march kumpul awal (100 Penjaga T1, titik lv2) menghasilkan 4.726/jam, sedangkan seluruh produksi kota di tahap itu 1.885/jam. Akibatnya Markas lv6 dicapai dalam 3 j 17 m dengan kumpul vs 10 j 36 m tanpa kumpul, jadi bangunan produksi hampir tidak berarti. |
| Dampak | Nilai usulan adalah laju tertinggi (dicari dengan simulasi bagian a) di mana satu march kumpul paling banyak memangkas separuh waktu ke Markas lv6. Dengan 1.200/jam (varian kota + kumpul): Markas lv5 3 j 0 m (sekarang 1 j 46 m), lv6 5 j 34 m (sekarang 3 j 17 m; kota saja 10 j 36 m), lv10 26 j 8 m (sekarang 13 j 3 m). Kumpul tetap penting tetapi tidak lagi menggantikan kota. GDD awalnya menulis 300/jam; nilai 6.000/jam berasal dari keputusan Fase 5 (DESIGN-TODO). |

### 9. Tambang Obsidian berproduksi lebih banyak

|  |  |
| --- | --- |
| Lokasi | `config/buildings.ts → BUILDINGS.obsidian_mine.production.basePerHour` |
| Sekarang | 500/jam di lv1 |
| Usulan | 650/jam di lv1 (+30%) |
| Alasan | Tanpa kumpul, 100% dari seluruh waktu tunggu sumber daya sampai Markas lv10 disebabkan Obsidian. Biaya bangunan memakai Obsidian sebanyak atau lebih dari Pangan, padahal Tambang Obsidian (500/jam) lebih lambat dari Ladang Abu (600/jam). |
| Dampak | Waktu tunggu tersebar lebih merata antar sumber daya; Markas lv5–lv6 lebih cepat untuk pemain yang tidak mengumpulkan. Jalankan npm run balance lagi untuk angka barunya. |


---

Angka dasar yang dipakai: pertumbuhan biaya ×1.6 per level, waktu ×1.45, produksi ×1.3; Ladang Abu 600/jam, Tambang Obsidian 500/jam, Kilang Sulfur 250/jam, Sumur Geotermal 100/jam di lv1. Unit: Penjaga Kaldera (Infanteri), Rover Abu (Kendaraan), Pelontar Sulfur (Artileri), Pengintai Abu (Pengintai). Tahap pengumpulan: Awal (Markas 1–3, Lombok); Menengah (Markas 4–5, Lombok); Lanjut (Markas 6+, Sumbawa Barat).
