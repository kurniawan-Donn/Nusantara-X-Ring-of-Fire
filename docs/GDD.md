# Nusantara X: Ring of Fire — Dokumen Desain MVP (GDD)

Versi: 0.1 (MVP) · Platform: browser desktop · Bahasa: Indonesia (default) & Inggris
Genre: Classic 4X Strategy / March-Battle SLG · Gaya visual: isometrik (placeholder dulu)

> Semua angka di dokumen ini adalah **angka awal** untuk uji coba. Angka disimpan di `packages/shared/src/config/` dan akan disesuaikan (balancing) setelah dimainkan.

---

## 1. Lore ringkas

Cincin Api Pasifik mengalami supererupsi berantai: Toba, Tambora, Samalas, dan Krakatau meletus dalam satu dekade. Dunia tenggelam dalam **Malam Abadi**, musim dingin vulkanik selama ratusan tahun.

300 tahun kemudian abu di langit menipis. Daratan telah berubah menjadi **Nusantara Baru**: magma beku, terumbu yang terangkat, pantai yang bergeser. Para penyintas keluar dari bunker, gua vulkanik, dan benteng dataran tinggi untuk merebut kembali tanah yang subur. Tanah biasa telah mati karena asam; justru wilayah dekat panas bumi yang paling subur dan menjadi sumber energi.

Musuh terbesar selain sesama manusia: **Ash Walkers**, manusia yang termutasi gas belerang.

Nada cerita: penghormatan pada kekuatan alam, kebangkitan, dan perebutan sumber daya. Hindari unsur suku, agama, atau konflik nyata antardaerah. Geografi asli Lombok–Sumbawa hanya menjadi inspirasi bentuk.

---

## 2. Loop inti

1. **Bangun** kota: upgrade bangunan → produksi sumber daya naik.
2. **Latih** pasukan di Barak.
3. **Jelajah** peta: buka Kabut Abu dengan march dan pengintai.
4. **Kumpulkan** sumber daya dari titik di peta, **serang** kamp Ash Walker.
5. Markas level 5 → **gabung/buat aliansi**. Markas level 6 → **migrasi ke Sumbawa** (zona perang).
6. Aliansi merebut **Benteng Wilayah** untuk menguasai zona dan mendapat bonus.
7. Event **Kemarahan Cincin Api** mengguncang wilayah Tambora secara berkala.

Skala waktu: **menit**, bukan jam. Upgrade awal selesai dalam detik, level 10 sekitar 25–30 menit (sebelum TIME_SCALE).

**TIME_SCALE** (env server, default 1) mempercepat **seluruh waktu dunia**: durasi timer (bangunan, latihan, march, event) dibagi TIME_SCALE, dan **produksi sumber daya ikut dipercepat** (waktu game = waktu nyata × TIME_SCALE, jadi laju "per jam" berlaku per jam waktu game). Dipakai untuk pengujian. Angka di dokumen ini selalu dalam waktu game (TIME_SCALE = 1).

---

## 3. Faksi

Dipilih saat membuat akun. Bisa diganti sekali secara gratis (MVP). Semua faksi mulai di zona awal Lombok. Aliansi boleh campur faksi.

| Faksi | Kunci | Latar | Bonus MVP |
|---|---|---|---|
| Orde Obsidian | `obsidian_order` | Teknokrat bunker di bawah kaldera Toba | Waktu upgrade bangunan −10%; serangan Kendaraan +5% |
| Klan Penjaga Bara | `ember_clan` | Suku permukaan pemuja gunung | Produksi Pangan +10%; Infanteri tidak terkena penalti medan vulkanik |
| Serikat Maritim Krakatau | `krakatau_league` | Pelaut, pedagang, sekaligus bajak laut | Kecepatan di laut/penyeberangan +20%; kapasitas angkut +10% |

Warna placeholder: Obsidian = ungu gelap, Penjaga Bara = oranye, Maritim = biru toska.

---

## 4. Sumber daya

| Sumber daya | Kunci | Asal | Kegunaan utama |
|---|---|---|---|
| Pangan | `food` | Ladang Abu (dari Debu Subur) | Melatih & menjaga pasukan, upgrade |
| Obsidian | `obsidian` | Tambang Obsidian | Bangunan, pasukan |
| Sulfur | `sulfur` | Kilang Sulfur | Pasukan tingkat lanjut, artileri |
| Energi Geotermal | `geothermal` | Sumur Geotermal | Upgrade level tinggi (≥5), pasukan T2/T3 |

Aturan:
- Produksi dihitung *lazy* dari `lastUpdatedAt`: `jumlahBaru = min(kapasitasGudang, jumlahLama + laju × waktuBerlalu)` **hanya jika `jumlahLama` masih di bawah kapasitas**.
- **Kapasitas gudang hanya membatasi produksi.** Jumlah yang sudah di atas kapasitas (dari nilai awal, refund batal upgrade, atau sumber lain di fase berikutnya seperti jarahan/kumpul) **tidak dipotong**. Produksi saja yang berhenti sampai jumlahnya turun di bawah kapasitas.
- Jumlah disimpan presisi (pecahan). Pemain melihat dan membelanjakan unit utuh (dibulatkan ke bawah).
- Kapasitas & jumlah terlindung (tidak bisa dijarah) ditentukan oleh Gudang.
- Nilai awal akun baru: Pangan 2000, Obsidian 2000, Sulfur 500, Geotermal 0.

---

### Item dan inventori (Fase 11B-1)

Pemain menyimpan item di **inventori**. Data item ada di `packages/shared/src/config/items.ts`, dan efeknya dijalankan server lewat handler per jenis efek. Jenis baru (item hero v1.6, hadiah event v1.7) cukup menambah handler, tanpa mengubah skema DB.

- **Kategori:**
  - **Percepatan:** umum 1 m, 5 m, 15 m, 1 j, 3 j, 8 j; bangun 5 m, 15 m, 1 j; latih 15 m, 1 j, 3 j; rawat 5 m, 15 m, 1 j. Durasinya dalam waktu game.
  - **Paket sumber daya:** kecil dan sedang per jenis.
  - **Peti** (isi sejak Fase 11B-2, anggaran percepatan):
    - Peti Ash Walker: 1 tarikan, percepatan saja.
    - Peti Bara Letusan: 2 tarikan, minimal satu uncommon. Isinya percepatan sampai 1 jam dan paket sumber daya (harapan 0,96 paket per peti).
    - Percepatan 3 j dan 8 j tidak lagi ada di peti; dicadangkan sebagai calon hadiah quest dan misi 11E.
- **Rarity:** umum, tidak umum, langka, epik.
- **Paket sumber daya:**
  - boleh melebihi kapasitas Gudang;
  - kelebihannya tidak terlindung (bisa dijarah);
  - produksi jenis itu berhenti sampai jumlahnya turun di bawah kapasitas;
  - UI memperingatkan sebelum dipakai.
- **Percepatan** dipakai pada antrean (bangun, latih, rawat), bukan dari inventori. Aturannya di §5 "Antrean bangun kedua, percepatan, selesai gratis (Fase 11B-2)".
- **Sumber item (11B-1):**
  - **Kamp Ash Walker:** peluang 1 Peti Ash Walker per kemenangan, 15% (lv1) sampai 80% (lv8). Mulai lv6 ada tambahan 10% untuk peti kedua. Peti langsung masuk inventori saat pertempuran dan dicatat di laporan.
  - **Material Letusan:**
    - membawa pulang Material: 1 Peti Bara Letusan, +1 kalau pengumpulan tuntas (tidak dipanggil pulang, titik tidak hilang, seluruh muatan rencana terkirim);
    - merebut titik Material dari pengumpulnya: 1 Peti Bara Letusan.
  - **Paket awal** untuk akun baru saat kota dibuat: percepatan total ±5 j 25 m, 2 paket Pangan, 2 paket Obsidian, dan 1 Peti Ash Walker.
  - **Paket Pembaruan v1.1:** isinya sama dengan paket awal, diberikan sekali ke setiap akun lama (termasuk bot) saat server start, dengan laporan "Item diterima" dan toast saat masuk.
  - Quest dan misi harian menyusul di 11E.
- **Server otoritatif:**
  - Setiap perubahan jumlah tercatat di buku besar (ledger).
  - Pemberian item memakai kunci idempoten, sehingga Paket Pembaruan tidak bisa diterima dua kali.
  - Pemakaian membawa kunci dari client: klik ganda atau percobaan ulang tidak memakai item dua kali.
  - Pemakaian berjalan dalam satu transaksi, jadi kalau efek gagal, tidak ada item yang hilang.
- **UI:**
  - tombol **Inventori** di HUD kiri dengan lencana jumlah item baru;
  - laci dengan tab per kategori dan detail item;
  - jumlah yang dipakai bisa dipilih, dan isi peti ditampilkan setelah dibuka;
  - toast untuk item baru (lewat Socket.IO).

## 5. Bangunan

Semua bangunan level 1–10. Tidak ada bangunan yang boleh melebihi level Markas. **Dua antrean pembangunan** sejak Fase 11B-2: antrean kedua terbuka permanen saat Markas mencapai lv4.

> **Sejak v1.1 (Fase 11A-1):** bangunan produksi (Ladang, Tambang, Kilang, Sumur) bisa dibangun beberapa kali di plotnya masing-masing, dan angkanya per instans diambil dari tabel (lihat "Tata letak kota dan plot" dan "Bangunan produksi ganda" di bawah). Rumus dan tabel di bawah ini tetap berlaku untuk Markas, Gudang, Barak, dan Rumah Sakit, dan menjadi acuan v1.0 untuk bangunan produksi.

Rumus awal (v1.0):
- Biaya level `n` = `biayaDasar × 1.6^(n−1)` (dibulatkan ke 10 terdekat)
- Waktu level `n` = `waktuDasar × 1.45^(n−1)` detik (sebelum bonus faksi & TIME_SCALE)
- Produksi level `n` = `produksiDasar × 1.3^(n−1)` per jam

| Bangunan | Kunci | Fungsi | Biaya dasar (Pangan/Obsidian/Sulfur) | Waktu dasar |
|---|---|---|---|---|
| Markas Kaldera | `hq` | Batas level semua bangunan; buka fitur | 300 / 300 / 0 | 60 dtk |
| Ladang Abu | `ash_farm` | Produksi Pangan: 600/jam | 50 / 80 / 0 | 20 dtk |
| Tambang Obsidian | `obsidian_mine` | Produksi Obsidian: 650/jam (Fase 10B-2, sebelumnya 500) | 80 / 50 / 0 | 20 dtk |
| Kilang Sulfur | `sulfur_refinery` | Produksi Sulfur: 250/jam (buka di Markas 2) | 100 / 100 / 0 | 30 dtk |
| Sumur Geotermal | `geothermal_well` | Produksi Geotermal: 100/jam (buka di Markas 4) | 200 / 200 / 100 | 45 dtk |
| Gudang | `warehouse` | Kapasitas 10.000 × 1.5^(n−1) per sumber daya; terlindung 20% | 100 / 100 / 0 | 25 dtk |
| Barak | `barracks` | Latih pasukan; kapasitas latih per batch 50 × n; buka T2 di lv4, T3 di lv7 | 150 / 120 / 0 | 30 dtk |
| Rumah Sakit Lapangan | `field_hospital` | Kapasitas pasukan terluka 200 × n | 120 / 100 / 0 | 30 dtk |

Tambahan: upgrade level ≥ 5 butuh Geotermal sebesar 10% dari biaya Obsidian (dibulatkan ke 10 terdekat).

### Kurva level tinggi (Fase 11B-1b, diputuskan: varian P5)
Waktu dan sumber daya sama-sama menjadi batasan di level tinggi. Angkanya di `BUILD_CURVES` (`config/economy.ts`), rumusnya `buildCurveMultiplier` (`formulas/buildings.ts`).
- **Level 1–5 tidak berubah** (biaya dan durasi persis seperti sebelumnya).
- **Biaya level 6 / 7 / 8 / 9 / 10:** ×1,35 / ×1,83 / ×2,47 / ×3,33 / ×4,5 (geometris dari level 5, dibulatkan ke 10 per sumber daya). Berlaku untuk semua bangunan, termasuk kolom biaya tabel produksi.
- **Durasi level 6 / 7 / 8 / 9 / 10:** ×4,6 / ×8,6 / ×13,9 / ×20,9 / ×30 (bentuk 0,5: level tengah mendapat bagian kenaikan yang lebih besar).
- **Bangunan produksi** mendapat ×6 lagi di semua level (level 1–5 menjadi 1–10 menit; dengan selesai gratis 5 menit di 11B-2 hampir semuanya tetap seketika).
- **Produksi per jam tidak berubah.** Satu upgrade Markas lv10: 14 j 10 m, biaya 194.850.
- Sasaran (studi `docs/STUDI_DURASI_11B-1b.md`, skenario dengan antrean kedua dan percepatan 11B-2): Markas lv10 sekitar 3,8 hari kota saja dan 2,6 hari kota + kumpul; antrean dan percepatan memberi 23–31% lebih cepat; tunggu sumber daya tetap 32–59% dari waktu.
- Antrean yang sudah berjalan saat angka berubah tetap selesai di `endsAt` lamanya, dan batal mengembalikan 50% dari biaya yang dibayar (kolom `paid*`).

### Kapasitas Gudang dan biaya (Fase 11B-1b)
Biaya Markas tumbuh lebih cepat (±×2,2 per level) dari kapasitas Gudang (×1,5 per level), jadi Gudang menjadi bagian jalur:
- Upgrade yang **belum terjangkau** dan salah satu sumber daya biayanya **melebihi kapasitas Gudang** ditolak dengan alasan `warehouse_too_small` beserta level Gudang minimum (`warehouseLevelFor`). UI menampilkan "Kapasitas Gudang kurang: naikkan Gudang ke level X" dan tombol "Buka Gudang".
- Upgrade yang sudah terjangkau (misalnya dari paket yang melebihi kapasitas, keputusan K2) tidak pernah ditolak oleh aturan ini (`DESIGN-TODO`).
- Gudang minimum untuk upgrade Markas berikutnya: Markas lv1–6 → Gudang lv1; lv7 → lv8 butuh Gudang lv3; lv8 → lv9 butuh lv5; lv9 → lv10 butuh lv7. Setiap level Gudang muat di kapasitas level Gudang sebelumnya.

Kota baru dimulai dengan Markas, Ladang Abu, Tambang Obsidian, dan Gudang di level 1. Bangunan lain level 0 (belum dibangun) dan bisa dibangun begitu syarat Markas terpenuhi. Membangun = naik dari level 0 ke 1 (biaya & waktu level 1).

Antrean & batal: dua antrean pembangunan (yang kedua dari Markas lv4), dibatalkan per antrean. Upgrade yang dibatalkan mengembalikan 50% biaya yang dibayar (dibulatkan ke bawah, boleh melebihi kapasitas gudang); percepatan yang sudah dipakai tidak kembali. Durasi dibulatkan ke detik utuh setelah bonus faksi, sebelum TIME_SCALE.

### Antrean bangun kedua, percepatan, selesai gratis (Fase 11B-2)

**Antrean kedua**
- Terbuka permanen saat upgrade Markas mencapai lv4 (`QUEUES.secondBuildQueueHqLevel`). Markas yang diturunkan tidak menutupnya lagi. Kota lama dengan Markas ≥ 4 langsung mendapatkannya lewat migrasi.
- Kedua antrean setara. Bangunan baru memakai antrean kosong dengan nomor terkecil.
- Dua antrean tidak boleh mengerjakan instans bangunan yang sama (`same_building`). Aturan ini juga dijaga oleh indeks unik di database.
- Batas level memakai level Markas **saat ini**: Markas yang sedang naik 4 → 5 di antrean 1 belum menaikkan batas antrean 2.
- Biaya dan syarat Gudang (`warehouse_too_small`) dicek per antrean saat mulai. Semua antrean penuh: `no_free_slot`.

**Percepatan**
- Bisa dipakai di antrean bangun, latih, dan rawat. Item umum cocok untuk semua; item bangun/latih/rawat hanya untuk antreannya (`wrong_target`).
- Urutan dalam satu transaksi:
  1. catch-up dunia dan kota sampai saat pemakaian (antrean yang sudah selesai tidak memakan item: `queue_finished`);
  2. `endsAt` dipotong sebesar `scaleDuration(durasi item)`;
  3. kalau `endsAt` ≤ sekarang, antrean selesai saat itu juga, setelah semua yang selesai di catch-up;
  4. event `city:updated` mengirim semuanya berurutan.
  Kalau beberapa antrean selesai bersamaan, urutannya bangun → latih → rawat, lalu nomor antrean.
- Sisa durasi yang berlebih hangus. Pemilih memperingatkan kalau pemborosan > 25% nilai item dan > 5 menit waktu game.
- **Pakai otomatis** dihitung server (`planSpeedup`), dengan dua mode:
  - **Selesaikan**: total ≥ sisa, dengan pemborosan terkecil, lalu item khusus sebelum umum, lalu jumlah item paling sedikit;
  - **Tanpa pemborosan**: total ≤ sisa sebesar mungkin, dengan urutan prioritas yang sama.
  Pemain melihat pratinjau dulu, lalu mengonfirmasi. Kalau kombinasi server berubah karena waktu berjalan, server menolak dengan `plan_changed` tanpa memakai item, dan pemain mengonfirmasi lagi.
- Setiap pemakaian membawa kunci idempoten, jadi klik ganda tidak memakai item dua kali.
- Batal setelah percepatan tidak mengembalikan item.

**Selesai gratis**
- Hanya untuk antrean bangun, saat sisa ≤ 5 menit waktu game (`QUEUES.freeFinishSeconds`, calon bonus riset v1.4).
- Dengan TIME_SCALE 10 ambangnya 30 detik nyata, dengan TIME_SCALE 60 5 detik nyata.

**Tampilan waktu (keputusan K3)**
- Hitung mundur antrean di HUD memakai waktu nyata, sesuai jam.
- Durasi item, ambang selesai gratis, pratinjau sisa waktu, dan pemborosan memakai waktu game.

**Anggaran percepatan (keputusan P2/P3, laporan balancing "Fase 11B-2")**
- Percepatan umum + bangun per hari ≤ 20% (rentang 15–25%) dari waktu bangun harian pemain aktif.
- Sumber 11B mendapat 40% dari anggaran itu: paket awal 25%, kamp 40%, Material 35%. Sisanya 60% untuk quest dan misi harian 11E.
- Percepatan latih + rawat dihitung terpisah terhadap waktu latih + rawat harian (batas usulan 25%).
- Item umum dibagi di antara kedua sisi sebanding dengan waktu tunggunya.
- Keputusan isi peti (2026-11-17):
  - Peti Ash Walker 1 tarikan (dari 2); peluang per level kamp tetap naik.
  - Peti Bara 2 tarikan (dari 3) dengan minimal satu uncommon (dari rare), tanpa 3 j / 8 j, dan 1 j jarang.
  - Hasilnya: sumber 11B 75–110% dari porsinya. Kelebihan kamp di Lombok (pemain yang memakai semua isi ulang) dibiarkan.
- Waktu ke Markas 6 (kota + kumpul) dengan antrean kedua dan anggaran: ±4 jam. Tanpa tuas; cadangannya "paket awal saat Markas 6" (`docs/TODO.md`).

Fitur yang terbuka oleh Markas:
- Lv 2: Kilang Sulfur · Lv 4: Sumur Geotermal · Lv 5: Aliansi · Lv 6: Migrasi ke Sumbawa

### Tata letak kota dan plot (Fase 11A-1)

Config: `packages/shared/src/config/cityLayout.ts` (`CITY_LAYOUT`, divalidasi `validateCityLayout` di test dan saat server start).

- **Area 24×24 petak** (petak 64×32). Markas 3×3 di tengah (petak 10–12); semua plot lain 2×2. Pemain tidak memindah bangunan.
- **Cincin tepi** (petak 0 dan 23) dikosongkan untuk **Tembok v1.3**, begitu juga jalan keliling di dalamnya (petak 1 dan 22). Semua plot berada di petak 2–21, dan antarplot selalu ada jarak minimal 1 petak (jalan).
- Setiap plot punya `id`, `buildingType`, `tileX`, `tileY`, `size`, `district`, `unlock` (`{ hqLevel }` untuk plot aktif, `{ version }` untuk bangunan versi berikutnya yang tampil sebagai **reruntuhan**), dan `instanceIndex` (#1, #2, … per jenis, makin kecil makin dekat ke Markas).
- **Distrik** (utara = kanan atas layar, arah Tambora):

| Distrik | Isi |
|---|---|
| Pusat | Markas, Gudang, Pondok Penyintas (11C), Pasar Bara (11D), Pusat Riset (v1.4) |
| Utara (lereng) | Tambang Obsidian ×4, Kilang Sulfur ×4, Kedutaan (v1.5; dipindah dari jalan utara di Fase 11A-3) |
| Timur (celah uap) | Sumur Geotermal ×3 |
| Selatan (tanah abu subur dan aliran air) | Ladang Abu ×5 |
| Barat (gerbang) | Barak Tombak (tempat Barak v1.1), Kandang Kavaleri (v1.3), Lapangan Panah (v1.3), Rumah Sakit Lapangan, Menara Pengintai (v1.3), Balai Pahlawan (v1.6) |

`DESIGN-TODO`: distrik Pusat Riset, Kedutaan, dan Balai Pahlawan ditetapkan di peta 11A-1, belum dibahas di desain.

Ditambah **dua plot cadangan** yang tersembunyi dan tanpa tipe. Jalan utara dan selatan (kolom 10–13) serta jalan gerbang barat (baris 10–12) dibiarkan kosong; tidak ada plot di atas jalan (`validateCityGround`, data jalan di `CITY_GROUND`).

```
    0 1 2 3 4 5 6 7 8 9 0 1 2 3 4 5 6 7 8 9 0 1 2 3
 0  # # # # # # # # # # # # # # # # # # # # # # # #
 1  # . . . . . . . . . . . . . . . . . . . . . . #
 2  # . E E . o4o4 . o3o3. . . . s3s3. s4s4. ? ? . #
 3  # . E E . o4o4 . o3o3. . . . s3s3. s4s4. ? ? . #
 4  # . . . . . . . . . . . . . . . . . . . . . . #
 5  # . C C . o2o2 . o1o1. . . . s1s1. s2s2. K K . #
 6  # . C C . o2o2 . o1o1. . . . s1s1. s2s2. K K . #
 7  # . . . . . . . . . . . . . . . . . . . . . . #
 8  # . B B . . . W W . . . . . R R . . . . . . . #
 9  # . B B . . . W W . . . . . R R . . . . . . . #
10  # . . . . . . . . . H H H . . . . g1g1. g3g3. #
11  # . . . . . . . . . H H H . . . . g1g1. g3g3. #
12  # . . . . . . . . . H H H . . . . . . . . . . #
13  # . + + . . . P P . . . . . M M . g2g2. . . . #
14  # . + + . . . P P . . . . . M M . g2g2. . . . #
15  # . . . . . . . . . . . . . . . . . . . . . . #
16  # . A A . . . . . . . . . . . . . . . . . . . #
17  # . A A . . . . f1f1. . . . f2f2. f5f5. . . . #
18  # . . . . . . . f1f1. . . . f2f2. f5f5. . . . #
19  # . T T . . . . . . . . . . . . . . . . . . . #
20  # . T T . ? ? . f3f3. . . . f4f4. . . . . . . #
21  # . . . . ? ? . f3f3. . . . f4f4. . . . . . . #
22  # . . . . . . . . . . . . . . . . . . . . . . #
23  # # # # # # # # # # # # # # # # # # # # # # # #
```
(H Markas, W Gudang, P Pondok, M Pasar, R Riset, K Kedutaan, o Tambang, s Kilang, g Sumur, f Ladang, B Barak Tombak, C Kandang Kavaleri, A Lapangan Panah, + Rumah Sakit, T Menara Pengintai, E Balai Pahlawan, ? cadangan, # Tembok.)

**Plot terbuka menurut level Markas** (jadwal berpasangan, disetujui 2026-11-12):

| Jenis | Plot dan Markas yang membukanya |
|---|---|
| Ladang Abu | #1 #2 Markas 1, #3 Markas 3, #4 Markas 5, #5 Markas 7 |
| Tambang Obsidian | #1 #2 Markas 1, #3 Markas 5, #4 Markas 8 |
| Kilang Sulfur | #1 #2 Markas 2, #3 Markas 6, #4 Markas 8 |
| Sumur Geotermal | #1 #2 Markas 4, #3 Markas 9 |
| Gudang, Barak, Rumah Sakit | Markas 1 (satu plot) |

Setiap jenis dibuka **berpasangan**: lompatan 1 → 2 instans di antara dua level Markas berturut-turut tidak bisa sekaligus menjaga total produksi ±10% dari v1.0 dan membuat produksi per instans naik setiap level.

**Kota baru** mulai dengan Markas, Gudang, Ladang Abu #1, dan Tambang Obsidian #1 di level 1. Ladang Abu #2 dan Tambang Obsidian #2 kosong dan siap dibangun (nanti dipandu quest 11E).

**Bangun dan tingkatkan:**
- **Bangun di plot** (`POST /api/city/plots/:plotId/build`): plot kosong, terbuka menurut Markas, bukan reruntuhan, dan ada antrean bebas. Instans dibuat di level 0 bersama antreannya lalu menjadi level 1 saat selesai. Batal = plot kosong lagi (refund 50%).
- **Tingkatkan** (`POST /api/city/buildings/:buildingId/upgrade`): per instans, level ≤ Markas, ada antrean bebas, instans itu belum ada di antrean lain.
- Tolakan `upgrade_blocked` dengan alasan tambahan `plot_unavailable` (reruntuhan/cadangan), `plot_occupied`, dan `not_found`. Plot yang belum terbuka memakai `locked`.

**Barak v1.1 → v1.3 (usulan):** di v1.1 plot Barak Tombak ditempati Barak biasa (`convertsTo: { version: '1.3', type: 'spear_barracks' }`). Saat v1.3, migrasi data mengganti kuncinya menjadi `spear_barracks` dengan level dan antrean latihan tetap. Kandang Kavaleri dan Lapangan Panah terbuka dari level 0. Konversi pasukan lama ditentukan di desain v1.3 (usulan awal: Infanteri → Tombak, Kendaraan → Kavaleri, Artileri → Pemanah, tier tetap).

### Bangunan produksi ganda (Fase 11A-1)

- Angka per level per instans ada di `config/productionTables.ts`: produksi/jam, biaya, dan waktu bangun. Semua instans memakai tabel yang sama, jadi instans #2 dan seterusnya sama biayanya dengan #1. Tabel dibuat oleh `npm run balance -- --production-tables` dari acuan v1.0 yang dibekukan (`LEGACY_V1_PRODUCTION` di `config/economy.ts`), jangan diedit manual.
- Produksi kota = jumlah semua instans. Bonus tetap berlaku di atas tabel: Pangan Penjaga Bara +10% per instans, waktu bangun Orde Obsidian −10%, dan bonus produksi zona Sumbawa Timur +5%.
- **Jalur standar:** pada Markas level L, semua plot produksi yang terbuka dibangun sampai level L. Syarat tabel (diperiksa `checkProductionTables` di test):
  1. total produksi per sumber daya 0,9–1,1× v1.0 (satu bangunan level L) untuk L = 1..10;
  2. biaya kumulatif per sumber daya dan total waktu bangun kumulatif 0,9–1,25× v1.0 sampai Markas 5. **Sejak 11B-1b** acuan v1.0 diberi kurva yang sama dengan tabel, dan mulai Markas 6 syarat ini diganti 0,75–1,25× acuan berkurva;
  3. produksi, biaya, dan waktu per level naik monoton;
  4. biaya Markas dan bangunan non-produksi tidak berubah (di 11A-1; kurva 11B-1b berlaku untuk semua bangunan).
- Produksi di bawah 1,0× hanya muncul di level tepat sebelum plot ketiga suatu jenis terbuka (×0,93): Ladang di Markas 2, Tambang di Markas 4, Kilang di Markas 5, Sumur di Markas 8.
- Waktu balik modal per instans dilaporkan di `docs/BALANCING_REPORT.md`. Yang menyimpang jauh (< 0,75× v1.0) ada di sekitar level penambahan plot; ditandai saja, tidak diratakan.

### Migrasi kota v1.0 (Fase 11A-1)

Server memindahkan setiap kota lama saat start (`syncCityLayout`, `City.layoutVersion`), satu transaksi per kota:
1. Produksi diselesaikan sampai waktu migrasi dengan **rumus v1.0** (`LEGACY_V1_PRODUCTION`). Tabel baru baru berlaku setelahnya.
2. Bangunan lama menempati plot #1 jenisnya (Barak di plot Barak Tombak), dengan level dan antrean berjalan dipertahankan.
3. Plot tambahan yang sudah terbuka menurut Markas diisi dengan level yang sama.
4. Selama total produksi suatu sumber daya > 1,10× sebelumnya, instans dengan nomor terbesar diturunkan satu level (sampai 0 = plot kosong) sebelum menyentuh nomor sebelumnya. #1 tidak pernah diturunkan.
5. Kalau hasilnya tidak masuk rentang 0,99–1,10× (satu level melompati rentang, atau semua plot di level lama tetap kurang), dicari menyeluruh: #1 tetap di level lama, plot lain tidak naik menurut nomor; dulu dengan level ≤ level lama, lalu ≤ level Markas. Kalau tetap tidak ada, dipilih total terbesar yang tidak melebihi 1,10×.
6. Kekurangan yang tersisa (< 0,99×) dibayar **sekali** sebagai sumber daya = kekurangan per jam × 24 jam waktu game, dicatat di log server, dan pemain mendapat laporan **"Kompensasi pembaruan kota"** (`city_compensation`).
7. Produksi tidak pernah melebihi 1,10× sebelumnya.

Uji pada salinan `dev.db` (33 kota, termasuk `dony`): semua kota dalam 0,99–1,10×, tanpa kompensasi (`npm run db:check-layout -w @nusantarax/server -- --db <salinan>`).

### Tampilan kota (Fase 11A-2)

Kota digambar sebagai scene 24×24 yang dijelajahi langsung. Spesifikasi gambar ada di `docs/ASSET_SPEC.md`, dan semua gambar dimuat lewat manifest.

**Kamera:**
- Dibuka **berpusat di Markas**, di tengah area yang tidak tertutup kolom HUD.
- **Zoom default** = lebar canvas bebas ÷ 640, dibatasi 0,8–1,0: **1,0×** di layar 1280 px, **0,8×** di ±1000 px.
- **Geser** dengan drag (ambang 6 px, jadi geseran tidak memilih plot). **Zoom** dengan scroll ke arah kursor, rentang **0,6–1,5×**. Zoom terjauh dinamis (Fase 11A-3): tidak pernah lebih jauh dari zoom saat latar menutupi seluruh layar (di 1280×800 ±0,78), jadi tepi latar tidak pernah terlihat.
- Kamera **dibatasi tepi latar**, juga saat zoom berubah atau jendela membesar. Tepi latar memudar ke gelap seperti kabut abu di sekeliling kota.
- Tombol **"Ke Markas"** di kiri bawah. Posisi kamera disimpan saat berpindah ke peta dan kembali.

**Label:**
- Di semua zoom setiap plot hanya menampilkan **lencana** kecil: angka level, atau ikon status untuk terkunci, sedang dibangun, kosong, dan reruntuhan. Ukuran layarnya tetap di semua zoom. Perubahan ini dibuat di Fase 11A-3, karena dengan 30 plot nama-nama saling menumpuk.
- **Nama lengkap dan detail** hanya tampil untuk plot yang di-hover atau dipilih.
- Tombol **"Tampilkan nama"** di toolbar kota menyalakan semua nama sekaligus. Pilihan ini diingat per pemain di browser tersebut.
- Lencana dan nama digambar di lapisan label, tepat di atas puncak gambar plotnya sendiri (tinggi dari metadata), sehingga tidak pernah tertutup bangunan di depannya.
- Ikon status berupa sprite (terkunci, sedang dibangun, bisa dibangun, reruntuhan), bukan emoji.

**Status plot:**

| Status | Tampilan | Tooltip | Panel saat diklik |
|---|---|---|---|
| Kosong, siap dibangun | Patok dan garis putus-putus | "Kosong, siap dibangun." | Bangun: biaya, waktu, syarat |
| Terkunci | Tanah gelap + ikon gembok | "Butuh Markas level N." | Syarat Markas |
| Reruntuhan (versi mendatang) | Puing + ikon reruntuhan | "Reruntuhan. Dapat dibangun kembali di v1.x." | Deskripsi |
| Sedang dibangun / di-upgrade | Perancah, bilah progres, sisa waktu di label | "Sedang dibangun ke Lv N." | Progres dan batal |
| Bangunan | Gambar sesuai rentang level (1–3, 4–6, 7–10) | Level | Info, nomor instans ("Ladang Abu #3"), upgrade |

- **Hover** memberi cincin terang, **terpilih** memberi cincin putih. Tooltip juga menampilkan distrik.
- **Klik tanah kosong** menutup pilihan.
- **Garis grid** hanya tampil samar di mode bangun atau saat ada plot terpilih.
- **Mode bangun** (tombol di kiri bawah) menyorot hijau, berdenyut, semua plot kosong yang siap dibangun.

**Ringkasan kota** (kolom kanan, bisa dilipat):
- satu baris per jenis bangunan dengan format **"dibangun/terbuka"**, misalnya "3/5";
- teks kecil "· maks N" hanya kalau masih ada plot yang belum terbuka;
- angka maksimum di tooltip;
- titik hijau kalau ada plot terbuka yang masih kosong.
- Klik satu jenis **hanya memindahkan kamera** ke instans berikutnya (berputar) dengan sorotan singkat, tanpa membuka panel.

Panel "Daftar plot" sementara (Fase 11A-1) sudah dihapus.

---

### Penyintas dan Pondok Penyintas (Fase 11C)

**Prinsip**
- Penyintas hanya memberi BONUS. Bangunan tetap berjalan 100% tanpa pekerja.
- Penyintas tidak makan Pangan dan tidak bisa hilang (tidak terbunuh, tidak dijarah).
- Jumlahnya selalu lebih sedikit dari slot kerja, jadi pemain memilih prioritas.

**Pondok Penyintas**
- Satu instans di plot Pondok (Pusat). Kota baru mulai dengan Pondok lv1 dan 2 Penyintas menganggur.
- Kota lama mendapat Pondok lv1 dan 4 Penyintas, sekali saja (tanpa level gratis).
- Kelas bangunan non-produksi P5 dengan basis seperti Barak (keputusan K1), lalu biayanya diturunkan menjadi sekitar seperempat basis Barak pada balancing 11C (Pangan 40 / Obsidian 30 di lv1). Level ≤ Markas.
- Kapasitas lv1–10: 4 / 6 / 8 / 10 / 12 / 15 / 18 / 22 / 26 / 30.

**Sumber** (satu pintu `grantSurvivors`, semua tercatat di ledger Penyintas)
1. Kedatangan alami: 1 orang tiap beberapa jam waktu game, sampai batas alami 50% kapasitas.
   - Kota baru (2 dari batas 2) baru mendapat kedatangan alami setelah Pondok lv2 (keputusan K2).
   - Ledger mencatat satu baris per catch-up (keputusan K6).
2. Penyelamatan dari kamp Ash Walker yang dikalahkan: nilai harapan per kemenangan naik per level kamp. Hasilnya floor + sisa sebagai peluang (keputusan K3).
3. Temuan saat march kumpul pulang: peluang = min(batas, muatan terkirim ÷ angka acuan).
4. Hadiah quest 11E (fungsinya sudah siap).
- Kelebihan di atas kapasitas ditolak dan dicatat di laporan pertempuran atau kumpul.
- Angka final (kandidat C, 2026-11-18):
  - kedatangan alami tiap 3 jam;
  - penyelamatan per kemenangan kamp lv1–8: 0,03 / 0,03 / 0,05 / 0,10 / 0,19 / 0,30 / 0,38 / 0,45;
  - temuan saat kumpul: min(0,3, muatan ÷ 55.000);
  - bonus produksi per pekerja +9%;
  - biaya Pondok ±¼ basis Barak.
- Rincian di laporan balancing "Fase 11C". Sasarannya:
  - separuh atas kapasitas terisi ±1–2 hari bermain aktif;
  - raider ÷ gatherer 0,8–1,2;
  - penolakan jarang bagi pemain yang menaikkan Pondok;
  - dengan semua Penyintas bekerja: 2–8% lebih cepat ke Markas 10 dan tidak pernah lebih lambat ke Markas 6. Gatherer ±0% diterima, karena progresnya dibatasi antrean bangun, bukan sumber daya.
- **Temuan balancing 11C:** balance pertama (2026-11-17) membuat Penyintas terasa seperti pajak (progres sampai 7% lebih lambat). Penyebab utamanya: penugasan Seimbang menyebar pekerja ke sumber daya yang bukan penghambat, padahal waktu tunggu Markas berikutnya hampir selalu ditentukan satu sumber daya. Karena itu pilihan bawaan "Atur otomatis" adalah "Paling kurang untuk Markas berikutnya" (11C-2). Pondok yang selalu dinaikkan sampai level Markas dan biayanya ikut memperlambat.

**Slot kerja dan efek**
- Slot per instans: 1 di lv1–3, 2 di lv4–7, 3 di lv8–10.
- Bangunan dengan slot: Ladang Abu, Tambang Obsidian, Kilang Sulfur, Sumur Geotermal (per instans), Barak, Rumah Sakit Lapangan. Markas, Gudang, Pondok, dan Pasar tidak punya slot.
- Efek per pekerja:
  - produksi instans +9% (dikalibrasi dalam rentang 6–10%);
  - Barak −5% waktu latih;
  - Rumah Sakit −5% waktu rawat.
- Penyintas menganggur adalah tukang: +1% kecepatan bangun per orang (maks +10%) untuk kedua antrean.

**Aturan teknis**
- Bonus waktu (tukang, latih, rawat) dikunci saat antrean dimulai. Memindahkan pekerja tidak mengubah timer yang berjalan, dan percepatan 11B tetap memotong `endsAt`.
- Setiap perubahan penugasan didahului settle produksi sampai saat itu dalam transaksi yang sama.
- Validasi: pekerja ≤ slot instans, total pekerja ≤ total Penyintas. Pekerja boleh ditugaskan ke bangunan yang sedang di-upgrade; slot baru tersedia setelah upgrade selesai.
- "Atur otomatis" (keputusan K4, diperluas di 11C-2):
  - **Paling kurang untuk Markas berikutnya** (pilihan bawaan): semua pekerja ke sumber daya dengan waktu tunggu terlama (kekurangan ÷ produksi tanpa pekerja) untuk biaya Markas berikutnya, lalu sisanya seperti Seimbang. Kalau biaya Markas sudah cukup atau Markas lv10: seperti Seimbang. Fungsinya sama dengan rekomendasi upgrade 11C-UI (`formulas/scarcity.ts`);
  - Seimbang: Barak dan RS masing-masing 1 pekerja di akhir;
  - Militer: Pangan dan Obsidian dulu, lalu Barak dan RS;
  - satu sumber daya;
  - opsi "sisakan N untuk tukang".
  - Pilihan prioritas dan N diingat per kota.
- **"Atur ulang otomatis"** (11C-2, bisa dinyalakan/dimatikan, diingat per kota; bawaan NYALA untuk kota baru dan MATI untuk kota lama, agar penugasan manual yang sudah ada tidak ditimpa; kota baru langsung direncanakan sekali saat dibuat, jadi 2 Penyintas awal langsung bekerja): penugasan dihitung ulang dengan prioritas terpilih saat Penyintas bertambah (kedatangan alami tepat pada waktunya, penyelamatan, temuan), saat Markas naik level, dan saat bangunan dengan slot selesai di-upgrade. Penugasan manual tetap bisa dilakukan; jika opsi aktif, panel memberi tahu bahwa penugasan manual bisa ditimpa. Bonus waktu tetap dikunci saat antrean mulai.
  - Laporan balancing "Fase 11C": hasil opsi ini sama dengan asumsi C (penugasan dihitung ulang tiap jam), selisih ≤ 0,25 poin persen.
- **Tampilan (11C-2):**
  - panel bangunan dengan slot: baris "Pekerja 1/2 [−][+]" dan efeknya (+produksi/jam, −% waktu latih/rawat);
  - panel Pondok: jumlah, bekerja, menganggur (bonus tukang), kedatangan alami berikutnya atau alasan berhentinya, Atur otomatis + penjelasan prioritas + penghambat Markas sekarang, Atur ulang otomatis, daftar bangunan dengan slot;
  - petunjuk di panel Pondok jika penugasan sekarang jauh dari prioritas terpilih (rencana memindahkan/menempatkan ≥ 2 pekerja), misalnya penghambat Markas berikutnya dan berapa pekerja ada di sumber daya lain;
  - ringkasan kota: "Penyintas 12/30" dengan titik penanda jika ada Penyintas menganggur melebihi yang sengaja disisakan sementara slot kerja kosong;
  - laporan pertempuran dan kumpul: Penyintas diselamatkan/ditemukan dan yang ditolak; notifikasi hanya untuk penyelamatan dan temuan.
- Event untuk 11E (bus internal, tanpa tabel, keputusan K5): `survivor_rescued`, `survivor_found`, `survivor_assigned`, `pondok_upgraded`.

## 6. Pasukan

Tiga jenis tempur + satu pengintai. Tier T1/T2/T3.

Segitiga keunggulan (+25% kerusakan ke jenis yang dikalahkan):
**Kendaraan > Infanteri > Artileri > Kendaraan**

Statistik T1:

| Unit | Kunci | Jenis | ATK | DEF | HP | Kecepatan | Angkut | Biaya (Pangan/Obsidian/Sulfur) | Waktu latih/unit |
|---|---|---|---|---|---|---|---|---|---|
| Penjaga Kaldera | `infantry` | Infanteri | 10 | 10 | 30 | 1.0 | 10 | 30 / 20 / 0 | 6 dtk |
| Rover Abu | `vehicle` | Kendaraan | 14 | 8 | 35 | 1.2 | 6 | 25 / 35 / 10 | 8 dtk |
| Pelontar Sulfur | `artillery` | Artileri | 18 | 5 | 22 | 0.9 | 4 | 20 / 15 / 25 | 8 dtk |
| Pengintai Abu | `scout` | Pengintai | 0 | 1 | 5 | 2.0 | 0 | 10 / 10 / 0 | 3 dtk |

- T2: statistik ×1.6, biaya ×1.55 + Geotermal 5/unit, waktu latih ×1.5.
- T3: statistik ×2.5, biaya ×2.6 + Geotermal 15/unit, waktu latih ×2.2.
- **Diputuskan di Fase 10B-2:** biaya Rover naik dari 20/30/10 (pada biaya sama Rover T1 mengalahkan semua komposisi), biaya T2 turun dari ×1.8 dan T3 dari ×3 (nilai per sumber daya T2 85% dan T3 77% dari T1, sekarang 97% dan 87%). Hasil simulasi: tidak ada komposisi dominan di biaya sama maupun power sama (`docs/BALANCING_REPORT.md`).
- "Statistik" = ATK, DEF, HP, dan kapasitas angkut. **Kecepatan tidak dikali tier** (march T3 tidak lebih cepat).
- Biaya per unit T2/T3 dibulatkan ke bilangan bulat sebelum dikali jumlah. Pengali waktu latih per tier masih angka balancing (`DESIGN-TODO`).
- Pengintai tidak ikut bertempur; jika dicegat, ia hilang. **Pengintai hanya ada di T1.**
- Konsumsi Pangan pasukan: ditunda (bukan bagian MVP), tandai `DESIGN-TODO`.

### Barak (latihan)
- Barak harus sudah dibangun. T1 terbuka di Barak lv1, T2 di lv4, T3 di lv7.
- Batas per batch = 50 × level Barak (dicek saat latihan dimulai).
- Waktu batch = waktu latih per unit (sesuai tier) × jumlah, dibulatkan ke detik, lalu TIME_SCALE.
- **Sejak 11B-1b waktu latih ×4** (`MILITARY.trainingTimeMultiplier`): 100 Infanteri T1 = 40 menit. Kekalahan sedang butuh 3–4 jam untuk pulih, kekalahan besar ±10,5 jam.
- **Satu antrean latihan**, terpisah dari antrean bangunan; keduanya berjalan bersamaan. Upgrade Barak tidak menghentikan latihan yang sedang berjalan.
- Batal latihan mengembalikan 50% biaya (dibulatkan ke bawah), sama seperti bangunan.

### Rumah Sakit Lapangan (perawatan)
- Kapasitas terluka = 200 × level (0 jika belum dibangun).
- Pasukan yang sedang dirawat **tetap memakai tempat tidur** sampai sembuh.
- Jika pasukan terluka masuk melebihi tempat tidur kosong, tempat tidur dibagi **proporsional** antar jenis unit (sisa terbesar, deterministik); sisanya gugur.
- Rawat sebagian atau semua: biaya 50% biaya latih (dibulatkan ke atas per jenis unit), waktu 30% waktu latih dasar tier yang bersangkutan × 3 sejak 11B-1b (`MILITARY.healingTimeMultiplier`; dibulatkan ke detik, minimal 1 detik).
- **Satu antrean perawatan**, terpisah dari antrean lain. Batal perawatan mengembalikan pasukan ke daftar terluka dan 50% biaya perawatan.

### Power
`power = Σ jumlah × (ATK + DEF + HP/3)` (rumus *kekuatan* di bagian 7). Power di HUD hanya menghitung **pasukan tempur yang sehat**: pengintai, pasukan terluka, dan pasukan yang masih dilatih tidak dihitung.

---

## 7. Pertempuran

Otomatis, deterministik (memudahkan test), maksimal 6 ronde.

Setiap ronde, untuk setiap kelompok penyerang `g` dan kelompok bertahan `h` (simultan untuk kedua sisi):

```
porsi_h   = jumlah_h / totalUnitPihakBertahan
kerusakan = jumlah_g × ATK_g × pengaliKeunggulan(g, h) × porsi_h × (100 / (100 + DEF_h))
korban_h  = min(jumlah_h, floor(totalKerusakanKe_h / HP_h))
```

- Pertempuran selesai jika satu sisi habis atau setelah 6 ronde.
- Pemenang setelah 6 ronde: sisi dengan sisa *kekuatan* lebih besar.
  `kekuatan = Σ jumlah × (ATK + DEF + HP/3)`
- Korban menjadi **terluka** (masuk Rumah Sakit, sampai kapasitas; sisanya gugur):
  - Bertahan di kota sendiri: 60% terluka
  - Penyerang melawan pemain: 40% terluka
  - Melawan Ash Walker (PvE): 70% terluka
- Penyerang yang menang atas kota pemain menjarah sumber daya di atas jumlah terlindung, maksimal sebesar kapasitas angkut.
- Setiap pertempuran menghasilkan **laporan** untuk kedua pihak.
- Penyembuhan di Rumah Sakit butuh 50% biaya latih dan 30% waktu latih.

### Aturan rinci (Fase 6)
Rumus ada di `packages/shared/src/formulas/combat.ts` (`resolveBattle`, `splitCasualties`, `lootableResources`, `computeLoot`), dan angkanya di `config/combat.ts` dan `config/camps.ts`.

**Kelompok dan pasukan yang ikut bertempur**
- **Kelompok pasukan** = kombinasi jenis unit + tier. `porsi_h` dihitung dari jumlah unit tempur pihak itu.
- Serangan dihitung **simultan** dari jumlah awal ronde, dan bonus serangan Kendaraan faksi (Orde Obsidian +5%) ikut dihitung.
- **Pengintai tidak ikut bertempur.** Kalau ada di pihak bertahan, pengintai tidak dihitung. Kalau satu pihak hanya berisi pengintai (atau kosong), pihak itu dianggap tanpa pasukan.
  - Pihak bertahan tanpa pasukan tempur: penyerang langsung menang tanpa ronde.
  - Penyerang tanpa pasukan tempur: pihak bertahan menang.
  - March serang tidak boleh membawa pengintai (`scouts_not_allowed`).

**Pemenang dan korban**
- Seri kekuatan setelah 6 ronde dimenangkan pihak bertahan (`DESIGN-TODO`). Kalau dua pihak sama-sama kosong, pihak bertahan juga menang.
- Penyerang yang menang lewat kekuatan tetap dianggap menang (menjarah atau mengalahkan kamp) walaupun sebagian pasukan bertahan masih tersisa.
- **Terluka** = `round(korban × persen)` per kelompok, dan sisanya gugur (`DESIGN-TODO`: pembulatan).

**Urutan pertempuran**
- Pertempuran terjadi **saat march serang tiba**. March yang tiba bersamaan diproses berurutan menurut `endsAt` lalu `id`.
- Catch-up march berlaku untuk seluruh dunia, sehingga event pihak bertahan yang lebih awal (march pulang, latihan selesai) sudah diterapkan lebih dulu, termasuk setelah server mati.
- **Pihak bertahan kota** = pasukan sehat yang ada di kota saat itu. Pasukan yang sedang latihan, terluka, atau berada di luar tidak ikut.

**Terluka setelah pertempuran**
- **Terluka pihak bertahan kota** langsung masuk Rumah Sakit (`addWounded`), dan kelebihan kapasitas gugur. Yang gugur karena Rumah Sakit penuh tercatat di laporan.
- **Terluka penyerang** ikut march pulang dan baru masuk Rumah Sakit saat tiba di kota. Kelebihan kapasitas gugur dan dilaporkan lewat laporan singkat "Rumah Sakit penuh" (Fase 7).

**Jarahan**
- Jarahan diambil dari sumber daya kota **di atas jumlah terlindung Gudang**, dibagi **proporsional per jenis** (sisa terbesar, deterministik).
- Maksimalnya sebesar **kapasitas angkut pasukan penyerang yang tersisa** (yang sehat).
- Jarahan masuk gudang saat march pulang (boleh melebihi kapasitas).

**Batal serang**
- Kalau saat tiba target sudah hilang atau pindah, berperisai, atau berada di zona aman, tidak ada pertempuran.
- March pulang dan pemain mendapat laporan "Serangan batal".

### Serangan ke titik sumber daya yang ditempati
- **Hanya di zona perang.** Di Lombok, titik yang ditempati tidak bisa diserang (`pvp_safe_zone`).
- Penyerang bertempur melawan march yang **sedang mengumpulkan** di titik itu. Kalau pengumpul masih dalam perjalanan saat penyerang tiba, serangan batal (`DESIGN-TODO`).
- Pengumpul memakai persentase terluka pihak bertahan (60%). Terlukanya ikut pulang bersamanya (`DESIGN-TODO`).
- **Penyerang menang:**
  - Pengumpul pulang dengan pasukan tersisa (termasuk pengintainya) dan kehilangan muatannya.
  - Penyerang mengambil hasil kumpul sampai detik itu sebanyak sisa kapasitas angkutnya. **Sisanya tetap di titik.**
  - Penyerang lalu pulang dan tidak otomatis mengumpulkan.
- **Pengumpul menang:** pengumpul tetap mengumpulkan dengan pasukan yang tersisa. Jumlah yang dikumpulkan bisa turun mengikuti kapasitas angkut yang tersisa.

### Kamp Ash Walker [NPC]
- **Penempatan:** acak di petak valid zonanya, dengan aturan petak seperti titik sumber daya (jarak dari titik/kamp lain ≥ 3, dari kota ≥ 3).
  - Lombok Barat dan Lombok Timur: masing-masing 8 kamp, lv 1–3.
  - Sumbawa Barat: 10 kamp, lv 3–6.
  - Sumbawa Timur: 12 kamp, lv 3–6.
  - Tambora: 8 kamp, lv 5–8.
- **Garnisun dan hadiah** per level ada di `config/camps.ts`.
- **Hadiah (Fase 10B-2, diputuskan):** lv1 1.600, lv2 3.300, lv3 6.000 total sumber daya (sebelumnya jauh di bawah 2× biaya pasukan yang hilang). lv4–8 tidak berubah. Target: hadiah 2–4× nilai pasukan yang hilang untuk kemenangan minimum; batas "≤ 1 jam kumpul tahap awal" tidak bisa dipenuhi bersamaan untuk lv2–3, sehingga rasio yang diutamakan.
- **Hadiah per zona dan stamina (Fase 11B-1c, varian B, diputuskan):**
  - Hadiah = dasar per level × pengali zona (`CAMPS.zoneRewardMultiplier`). Semua pengali saat ini 1,0: dengan stamina, sasaran raider ≤ 1,5× gatherer sudah membatasi sebelum batas zona tercapai.
  - Batas hadiah ÷ biaya korban per zona (`CAMPS.rewardRatioCap`): Lombok 4× (dicek dengan komposisi T1, keputusan C3), Sumbawa 5×, Tambora 6×. Dicek untuk setiap (level, zona).
  - Hadiah lv6 / lv7 / lv8 diratakan menjadi 35.000 / 42.400 / 46.600 (sebelumnya 47.600 / 70.000 / 88.000). Rasio terhadap korban 2,8–3,7×, tetap minimal 2×.
  - **Campuran lv5–8 (Fase 11F, usulan A, diputuskan):** total tetap, isinya 20% Sulfur dan 10% Geotermal (sebelumnya 18–20% dan 3–5%). Pendapatan raider dalam nilai Pasar menjadi 0,86× gatherer di Sumbawa dan Tambora (sebelumnya 0,62–0,64×; sasaran 0,8–1,2×). Lombok 1,38× dibiarkan, karena raider di sana sudah lebih lambat ke Markas 5. Efek samping: di simulasi Pasar 11D porsi tunggu Pangan raider turun ke 23% (sasaran 50–65%); di simulasi lengkap 11F tetap 47–61%.
  - Di 11B-1c, lv1–5 tidak berubah. Info kamp di peta menampilkan hadiah sesuai zonanya.
  - Peti Ash Walker berisi percepatan saja (paket sumber daya dihapus). Kalau paket sumber daya kembali ke peti, nilai harapannya ikut dihitung dalam batas rasio zona.
- **Hadiah lv4–7 (Fase 11B-1b):** 18.260 / 29.750 / 47.600 / 70.000 (×1,02 / ×1,07 / ×1,12 / ×1,12); lv8 tetap 88.000. Ini kenaikan terbesar yang menjaga hadiah ≤ 4× biaya korban untuk semua komposisi. Hadiah terhadap biaya satu upgrade Markas di tahap pemain turun dari 1,6–2,5 menjadi 0,5–1,1, karena sasaran "mendekati rasio sebelum P5" tidak bisa dipenuhi bersamaan dengan batas 4× (`DESIGN-TODO`, lihat `docs/TODO.md`).
- **Garnisun yang rusak tetap rusak**, lalu pulih penuh setelah 15 menit tanpa diserang.
- **Kamp yang dikalahkan** hilang dan muncul lagi di petak valid acak di zona yang sama setelah 10 menit. Seeder tidak menggandakan kamp yang sedang menunggu muncul.
- **Hadiah** dibawa pulang oleh march, di luar batas angkut.
- Korban NPC tidak punya Rumah Sakit dan langsung hilang.
- Angka garnisun kamp masih angka balancing (`DESIGN-TODO`); hadiah lv1–3 diputuskan di Fase 10B-2.

---

## 8. Peta dunia

Grid isometrik **160 × 64 petak**. Peta statis dibuat dari generator berbasis *seed* + masker bentuk pulau di kode (`packages/shared/src/map`, config di `config/world.ts`; nanti bisa diganti file Tiled). Hanya objek dinamis (kota, march, titik sumber daya, kamp, benteng) disimpan di database.

- **Server dan client menjalankan generator yang sama** dari seed yang sama, jadi data medan tidak dikirim lewat jaringan. Medan statis boleh diketahui client; objek dinamis disaring server berdasarkan kabut.
- **`generatorVersion`** wajib dinaikkan setiap kali bentuk/medan/zona/dermaga bisa berubah. Server menyimpan versi terakhir di database. Saat start dan versinya berbeda: kota di petak yang tidak lagi valid dipindah ke petak valid terdekat di zona yang sama (fallback: acak di zona awal), titik sumber daya yang tidak valid dihapus lalu diisi ulang oleh seeder, benteng mengikuti posisi config. Ringkasannya dicatat di log server.
- **Orientasi isometrik "diamond"** (sama dengan grid kota): x bertambah ke kanan-bawah layar, y ke kiri-bawah. Akibatnya **utara mengarah ke kanan atas layar**; Lombok tampil di kiri atas, Sumbawa di kanan bawah. Pratinjau dev `/dev/map` (khusus development) menampilkan peta top-down dengan utara ke atas.
- Peta selalu dikelilingi **laut minimal 3 petak** di semua tepi.

### Wilayah
| Zona | Kunci | Lokasi | Status |
|---|---|---|---|
| Lombok Barat | `lombok_west` | x 4–29 | Zona awal (aman); Bukit Bara |
| Lombok Timur | `lombok_east` | x 30–55 | Zona awal (aman); Gunung Rinjani & Danau Segara Anak |
| Selat Alas | `alas_strait` | x 56–69 | Laut |
| Sumbawa Barat | `sumbawa_west` | x 70–99 (selain semenanjung Tambora) | Zona perang; Kawah Obsidian |
| Kaldera Tambora | `tambora` | **seluruh semenanjung utara** | Zona perang, paling bernilai |
| Sumbawa Timur | `sumbawa_east` | x ≥ 100 (selain semenanjung Tambora) | Zona perang; Padang Belerang |

**Zona Tambora bukan kotak.** Zona ini adalah seluruh semenanjung utara Sumbawa, dihitung dengan *flood fill* daratan dari pusat Kaldera Tambora yang dibatasi garis potong di **genting timur** (y ≤ 24, x ≤ 131). Genting itu menjadi satu-satunya perbatasan darat Tambora, yaitu dengan Sumbawa Timur. Teluk Saleh memisahkan semenanjung dari daratan utama.

### Landmark
| Landmark | Kunci | Zona | Bentuk |
|---|---|---|---|
| Gunung Rinjani | `rinjani` | Lombok Timur | Medan vulkanik, puncak lava beku |
| Danau Segara Anak | `segara_anak` | Lombok Timur | Danau di sisi barat puncak Rinjani |
| Kaldera Tambora | `tambora` | Tambora | Cincin lava beku dengan dua celah; lantai kaldera bisa dimasuki |
| Bukit Bara *(fiktif)* | `bukit_bara` | Lombok Barat | Medan vulkanik kecil di barat daya |
| Kawah Obsidian *(fiktif)* | `kawah_obsidian` | Sumbawa Barat | Medan vulkanik di tengah |
| Padang Belerang *(fiktif)* | `padang_belerang` | Sumbawa Timur | Medan vulkanik di timur |

Generator menjamin setiap pulau hanya punya **satu wilayah yang bisa dilewati** (4 arah). Kantong kecil yang terkurung lava/danau sengaja diubah menjadi lava beku, dan pulau kecil liar dihapus.

### Jenis petak
| Petak | Kunci | Bisa dilewati | Pengali kecepatan |
|---|---|---|---|
| Tanah Abu | `ash_plain` | Ya | 1.0 |
| Hutan Mati | `dead_forest` | Ya | 0.8 |
| Medan Vulkanik | `volcanic` | Ya | 0.7 (Infanteri Penjaga Bara: 1.0) |
| Lava Beku Tajam | `lava_rock` | Tidak | – |
| Danau | `lake` | Tidak | – |
| Laut | `sea` | Hanya lewat dermaga | 0.5 (Maritim ×1.2) |
| Dermaga | `port` | Ya | 1.0 |

### Laut dan dermaga
- Ada 3 pasang dermaga di Selat Alas: **Kayangan ↔ Poto Tano**, serta dua pasang fiktif **Tanjung Abu ↔ Teluk Bara** dan **Karang Hitam ↔ Batu Obsidian**. Dermaga berada di petak pantai yang menghadap selat.
- Lombok dan Sumbawa tidak tersambung lewat darat.
- March hanya bisa masuk petak laut dari dermaga dan harus keluar di dermaga pasangan. Pathfinding A* dengan biaya petak.

### Objek di peta
- **Kota pemain** (1 petak, menempati 2×2 secara visual).
  - Kota baru ditempatkan di petak acak **Tanah Abu atau Hutan Mati** di **Lombok Barat atau Timur**.
  - Jaraknya (Chebyshev) minimal 3 petak dari kota lain, dermaga, benteng, dan tepi area landmark, dan minimal 2 petak dari titik sumber daya.
  - Koordinat kota unik di database.
- **Titik sumber daya** level 1–8: Lombok lv1–3, Sumbawa lv3–6, Tambora lv5–8. Geotermal hanya muncul di Sumbawa (termasuk Tambora).
  - Jumlah per zona: Lombok Barat 30, Lombok Timur 30, Sumbawa Barat 35, Sumbawa Timur 45, Tambora 20.
  - Isi = 5.000 × 1,4^(level−1).
  - Posisi dihitung deterministik dari seed. Seeder di server bersifat idempotent dan mengisi kekurangan saat start.
  - Angka-angka ini masih angka balancing (`DESIGN-TODO`).
- **Kamp Ash Walker** level 1–8 (NPC, berlabel [NPC]), muncul kembali setelah dikalahkan (10 menit). Detail penempatan, garnisun, dan hadiah ada di §7 "Kamp Ash Walker [NPC]".
- **Benteng Wilayah**: satu per zona perang (3 total) di posisi tetap dari config, awalnya dijaga garnisun NPC (berlabel [NPC]).

### Kecepatan march
`kecepatan = 4 petak/menit × kecepatan unit paling lambat × pengali petak × bonus`

### Kabut Abu (fog of war)
- Petak yang belum terungkap tampil gelap; isinya tidak terlihat. Klik petak berkabut hanya menampilkan koordinat dan zona.
- Terungkap: radius 10 di sekitar kota, radius 3 sepanjang jalur march, radius 6 di tujuan pengintai. Radius diukur **Euclidean** (lingkaran).
- Disimpan per pemain sebagai **bitset** (1 bit per petak, 1.280 byte). **Server yang menyaring:** objek dinamis hanya dikirim kalau petaknya sudah terungkap untuk pemain itu.
- Petak yang sudah terungkap tetap terungkap (MVP).
- **Kabut bersama (Fase 7):**
  - Kabut yang dilihat pemain = gabungan (OR) bitset semua anggota aliansinya, dihitung saat dibaca. Gabungan ini dipakai untuk menampilkan peta dan untuk cek visibilitas target march.
  - Setiap pemain tetap menyimpan bitset-nya sendiri. Event `world:fog` dikirim ke semua anggota.
  - Saat keluar atau dikeluarkan dari aliansi, pemain langsung kembali hanya melihat kabutnya sendiri.
- **Penanda benteng menembus kabut:**
  - Posisi, nama, dan zona ketiga Benteng Wilayah selalu terlihat di peta dunia dan minimap, juga di dalam kabut. Datanya statis dari config shared (`config/mapMarkers.ts`), bukan dari server.
  - **Kepemilikan zona bersifat publik** (aturan Fase 7B, dipertahankan): tag aliansi pemilik dan warna wilayah dikirim untuk semua benteng. Alasannya, kepemilikan adalah informasi strategis publik dan dibutuhkan sistem perebutan benteng v1.5.
  - **Kekuatan pertahanan hanya lewat intai:** garnisun, keberadaan penjaga NPC, perisai, dan status perebutan tidak dikirim selama petak benteng masih berkabut bagi pemain itu.
  - Dua keadaan saja, karena petak yang terbuka tetap terbuka dan mengintai benteng membuka kabut di sekitarnya:
    - **Terbuka:** benteng digambar seperti biasa dengan informasi langsung.
    - **Tertutup:** penanda tersamar di atas lapisan kabut. Panelnya berisi nama, zona, "Dikuasai [TAG]" atau "Belum dikuasai", bonus zona, status "Belum diintai", dan tombol Intai.
  - Benteng yang tertutup lagi setelah pemain keluar dari aliansi memakai keadaan tertutup biasa.
  - Label penanda dan label benteng berukuran tetap di layar pada semua zoom.
  - Lapisan penanda bersifat umum (jenis `fortress` sekarang); dermaga Selat Alas adalah kandidat berikutnya.

---

## 9. March

Jenis march: **Kumpul** (ke titik sumber daya), **Serang** (kota, kamp, benteng), **Intai**, **Garnisun** (menjaga benteng aliansi), **Kembali**.

Di MVP sudah ada **Kumpul**, **Intai**, **Kembali** (Fase 5), dan **Serang** ke kamp, kota, dan titik yang ditempati (Fase 6). Serangan ke benteng dan Garnisun menyusul di Fase 7.

### Aturan umum
- **Batas march bersamaan per level Markas:** 2 march, menjadi 3 mulai Markas lv6. Tabelnya ada di `config/march.ts` (`maxConcurrentByHqLevel`). Semua jenis march dihitung, termasuk intai dan nanti garnisun.
- **Pasukan yang dikirim keluar dari daftar pasukan kota.** HUD menampilkan pasukan "di kota" dan "di luar" secara terpisah. Power tetap menghitung semua pasukan sehat milik pemain.
- **Jalur (A\*)**:
  - 8 arah, tanpa memotong sudut petak yang tidak bisa dilewati.
  - Biaya satu langkah = jarak (1 atau √2) ÷ rata-rata kecepatan kedua petak.
  - Laut hanya dilewati sebagai **satu penyeberangan dari dermaga ke dermaga pasangannya**, dengan biaya jarak lurus ÷ kecepatan laut.
- **Kecepatan per petak** = 4 petak/menit × kecepatan unit paling lambat × pengali petak, lalu `scaleDuration`.
  - Untuk pasukan campuran, yang dihitung adalah jenis unit paling lambat di petak itu. Contoh: Infanteri Penjaga Bara tidak terkena penalti Medan Vulkanik, tapi Rover di march yang sama tetap terkena.
  - Maritim ×1,2 di laut.
- **Posisi march** dihitung dari jalur + waktu (timeline). Server mengirim jalur dan waktu, lalu client menganimasikan dengan koreksi selisih jam server.
- **Kabut** terbuka radius 3 di sepanjang jalur saat march bergerak (diproses server per detik secara batch, dikirim lewat event `world:fog`), dan radius 6 di tujuan intai.
- March yang tiba, selesai kumpul, atau pulang saat server mati **diproses tepat waktu** saat server menyala, termasuk kabut di sepanjang jalurnya.

### Kumpul

**Pembagian peran (keputusan 2026-11-17, disengaja):** berburu kamp untuk sesi aktif (dibatasi stamina), mengumpulkan untuk penghasilan saat pemain tidak aktif. Angka pengumpulan akhir permainan tidak diubah.
- **Laju kumpul: 2.500/jam × 1,15^(levelTitik−1) per march** (waktu game). **Diputuskan di Fase 10B-2** (sebelumnya 6.000/jam, versi awal 300/jam): pada tahap awal kumpul ≈ 1,2× produksi kota, tahap menengah ≈ 0,9×, tahap lanjut ≈ 0,5× (diamati saat bermain, lihat TODO.md).
- **Muatan** = total kapasitas angkut pasukan (angkut per unit × tier, Maritim +10%).
- **Jumlah yang dikumpulkan ditetapkan saat march tiba** = min(kapasitas angkut, sisa titik saat tiba). Kalau sisa titik berubah antara berangkat dan tiba, yang dipakai adalah sisa saat tiba.
- **Satu titik hanya bisa dikumpulkan oleh satu march.** Kalau sudah ditempati (march menuju atau sedang mengumpulkan), kirim march ditolak dengan alasan `occupied`. Sejak Fase 6, titik yang ditempati di zona perang bisa diserang (lihat §7).
- **Hasil kumpul baru masuk gudang saat march tiba kembali di kota** (boleh melebihi kapasitas gudang), bukan saat tiba di titik.
- **Titik yang habis hilang.** Titik baru muncul di posisi acak yang valid di zona yang sama setelah 10 menit (lewat `scaleDuration`), dengan aturan level dan jenis yang sama seperti seeder.

### Intai
- March intai **hanya boleh berisi Pengintai Abu**. Tujuannya boleh petak mana pun yang bisa dilewati, termasuk yang masih berkabut.
- Saat tiba: kabut terbuka radius 6 dan **laporan intai** dibuat, lalu pengintai otomatis pulang.
- Isi laporan intai adalah isi petak tujuan. Kalau ada kota, laporan berisi perkiraan pasukan dan sumber daya (setiap angka × faktor acak 0,9–1,1). Titik sumber daya ditampilkan dengan perkiraan sisa. Sejak Fase 6, garnisun **kamp Ash Walker** dan **benteng** juga ditampilkan dengan perkiraan ±10%. Angka garnisun benteng masih placeholder dari config sampai Fase 7.

### Serang (Fase 6)
- **Target:** kamp Ash Walker (di mana saja), kota pemain lain, atau march pemain lain yang sedang mengumpulkan di titik sumber daya. Target harus sudah terungkap.
- **Alasan tolak** (`checkMarch`):
  - `pvp_safe_zone`: penyerang atau target berada di Lombok. Ini berlaku untuk serangan ke pemain; kamp tetap bisa diserang.
  - `target_shielded`: kota target berperisai.
  - `own_target`: target milik sendiri.
  - `scouts_not_allowed`: march serang membawa pengintai.
  - `nothing_to_attack`: petak tujuan kosong.
  - Alasan umum lain juga berlaku: `not_visible`, `max_marches`, `no_path`.
- **Serangan masuk:**
  - Pemilik kota target langsung melihat banner "Serangan masuk!" dengan nama penyerang dan hitung mundur waktu tiba.
  - Datanya ada di `CityState.incomingAttacks` dan dikirim lewat event socket `attack:incoming`.
  - Banner hilang saat serangan tiba atau dipanggil pulang.
- Serangan bisa dipanggil pulang selama masih berangkat. Setelah bertempur, march pulang membawa jarahan, hadiah, dan terlukanya.

### Stamina (Fase 11B-1c)
Stamina membatasi seberapa sering pemain menyerang kamp Ash Walker. Angkanya ada di `config/stamina.ts` (`STAMINA`), dan rumusnya di `formulas/stamina.ts`.
- **Per pemain.** Ada kapasitas maksimum, dan stamina terisi ulang sesuai waktu game (ikut TIME_SCALE), seperti produksi. Server menyimpan nilai dan waktunya (`Player.stamina`, `staminaUpdatedAt`; `null` berarti penuh); client hanya memprediksi.
- **Yang memakai stamina hanya serangan ke kamp Ash Walker.** Biayanya per level kamp. Serangan ke pemain, benteng, dan titik yang ditempati, intai, kumpul, dan garnisun tidak memakai stamina.
- **Dipotong saat march dikirim.** Kalau stamina kurang, march ditolak dengan alasan `insufficient_stamina`.
- **Dikembalikan penuh hanya kalau tidak ada pertempuran**: kamp sudah hilang saat tiba (`attack_cancelled`), march dipanggil pulang sebelum tiba, atau march dibatalkan. Kalah tidak dikembalikan. Pengembalian boleh membuat stamina melewati kapasitas.
- **Nilai di atas kapasitas** (dari ramuan atau pengembalian) tetap tersimpan; isi ulang berhenti sampai nilainya turun di bawah kapasitas.
- **Ramuan Stamina** (`stamina_s` +24, `stamina_m` +60) dipakai dari inventori. Ramuan belum ada di peti atau paket; calon hadiah quest dan misi harian (11E).
- **Tampilan:** HUD kiri menunjukkan "Stamina X/Y" dan kapan penuh (hitung mundur dan jam). Panel kirim march menunjukkan biaya stamina serangan kamp beserta alasan penolakan dan waktu tunggunya.
- **Angka (Fase 11B-1c, varian B, diputuskan):** kapasitas 120, isi ulang 12 per jam waktu game (penuh dalam 10 jam), biaya lv1–8: 4 / 4 / 6 / 10 / 16 / 17 / 19 / 20 (termahal 5× termurah). Stamina penuh cukup untuk 20 serangan lv3 di Lombok, 7 serangan lv6 di Sumbawa, dan 6 serangan lv7 di Tambora.
- **Sasaran:** pendapatan raider dari kamp 1–1,5× pendapatan gatherer di Lombok, Sumbawa, dan Tambora (model profil di `tools/balance/src/sim/profiles.ts`; hasilnya 1,32× / 1,42× / 1,42×). Tanpa stamina, raider mendapat 5–6× gatherer karena laju serangan hanya dibatasi waktu latih ulang dan rawat.
- **Hadiah bersih per stamina lv4–8 hampir sama** (±1.500). Alasan menyerang kamp yang lebih kuat adalah peluang peti yang lebih tinggi, jadi peluang peti per level harus tetap naik (syarat untuk keputusan anggaran percepatan 11B-2).

### Kembali (panggil pulang)
- March bisa dipanggil pulang kapan saja, **kecuali yang sudah berstatus kembali** (ditolak dengan alasan `already_returning`).
- **Sedang berangkat:** pulang dari posisi saat itu menyusuri jalur yang sudah dilewati, dengan waktu yang sama seperti waktu yang sudah ditempuh.
- **Sedang kumpul:** pulang membawa hasil yang sudah terkumpul (diambil dari titik).

### Laporan
- Laporan kumpul, intai, **pertempuran**, dan **serangan batal** tersedia di halaman **Laporan**, dengan penanda belum dibaca.
- **Laporan "Tidak ada tempat tidur" (Fase 7, sebelumnya "Rumah Sakit penuh"):** kalau terluka penyerang yang dibawa pulang tidak mendapat tempat tidur dan gugur, pemain mendapat laporan singkat. Isinya lokasi pertempuran dan unit yang gugur.
- **Laporan pertempuran** dibuat untuk kedua pihak (untuk kamp, hanya penyerang). Isinya:
  - peran (menyerang/bertahan), target, dan identitas kedua pihak dengan label [BOT]/[NPC];
  - pasukan awal, korban per ronde, terluka, gugur, gugur karena Rumah Sakit penuh, dan sisa;
  - jarahan atau hadiah, dan pemenang.
- Semua teks laporan lewat i18n.

### March pemain lain
- Ditampilkan kalau ada titik jalurnya yang berada di petak terungkap. Client hanya menggambar bagian yang terungkap. (`DESIGN-TODO`: lihat TODO.md "Sebelum online".)

---

## 10. Zona aman, perisai, dan migrasi

- **Lombok:** tidak ada serangan antarpemain. Hanya PvE (Ash Walker) dan pengumpulan.
- **Migrasi (Fase 7):** di Markas level 6, pemain bisa memindahkan kota ke Sumbawa sekali secara gratis.
  - Kota pindah ke petak valid acak di Sumbawa Barat, dengan aturan penempatan yang sama seperti kota baru.
  - **Syarat:** tidak ada march aktif, tidak ada serangan yang sedang menuju kota, dan kota masih di Lombok (`already_in_war_zone`, misalnya setelah dipindah lewat alat dev).
  - Antrean bangunan, latihan, dan penyembuhan tetap berjalan.
  - **Setelah migrasi:** perisai pendatang 20 menit waktu game (`grantNewcomerShield`) dan kabut radius 10 terbuka di lokasi baru. Kabut lama tetap terbuka.
  - Tolakan berbentuk `migration_blocked` dengan alasan `hq_level`, `already_used`, `already_in_war_zone`, `marches_active`, atau `incoming_attack`. Tombol Migrasi di HUD kiri menjelaskan syarat yang belum terpenuhi lalu meminta konfirmasi.
- **Perisai pendatang:** 20 menit setelah migrasi; hilang jika pemain menyerang pemain lain.
- **Perisai (Fase 6):**
  - Disimpan di kolom `City.shieldUntil`. Kota berperisai tidak bisa diserang atau dijarah.
  - Kalau perisai aktif saat serangan tiba, serangan batal dan pasukan pulang.
  - **Perisai pemilik hilang saat march serang ke pemain lain (kota atau march pengumpul) DIKIRIM, bukan saat tiba.** Menyerang kamp Ash Walker tidak menghapus perisai.
  - Fungsi `grantNewcomerShield` (20 menit waktu game) sudah siap, dan dipanggil saat migrasi di Fase 7.
  - HUD menampilkan sisa waktu perisai kota sendiri, dan peta menggambar garis perisai di sekitar kota berperisai.
- **Sumbawa:** PvP aktif.

---

## 11. Aliansi dan wilayah

- Buat aliansi: Markas lv5, biaya 2000 Obsidian. Nama (3–20 karakter) + tag (3–4 karakter).
- Maksimal 20 anggota. Peran: Ketua, Anggota. Gabung lewat permintaan yang disetujui ketua (atau "terbuka").
- Chat aliansi sederhana (teks, real-time).

### Aturan aliansi (Fase 7A)
- **Nama** 3–20 karakter, unik tanpa membedakan huruf besar/kecil. **Tag** 3–4 huruf/angka, unik, dan disimpan huruf besar (misalnya "gk1" menjadi "GK1").
- Satu pemain hanya bisa berada di satu aliansi. Pendiri otomatis menjadi Ketua, dan biaya diambil dari gudang kota.
- **Mode gabung:**
  - **Terbuka:** pemain langsung masuk.
  - **Perlu persetujuan:** pemain mengirim permintaan, lalu Ketua menerima atau menolaknya.
  - Saat pemain bergabung ke aliansi mana pun, semua permintaannya yang lain dihapus. Pemain bisa membatalkan permintaannya sendiri.
- **Ketua bisa:** menerima/menolak permintaan, mengeluarkan anggota, mengalihkan jabatan ketua, mengubah mode gabung, dan membubarkan aliansi.
- **Ketua tidak bisa keluar** sebelum mengalihkan jabatan (`leader_must_transfer`), kecuali ia anggota terakhir. Dalam hal itu aliansi bubar.
- **Anggota aliansi tidak bisa saling menyerang** (`same_alliance`), termasuk titik sumber daya yang sedang dikumpulkan sesama anggota.
  - Dicek saat march dikirim dan lagi saat march tiba.
  - Kalau target menjadi sekutu selama perjalanan, serangan batal dengan laporan "Serangan batal".
- **Chat:**
  - Setiap aliansi punya room Socket.IO sendiri, dan pesannya disimpan.
  - Saat panel dibuka, 100 pesan terakhir dimuat.
  - Panjang pesan maksimal 300 karakter, dan setiap pemain dibatasi 1 pesan per detik (`chat_rate_limited`).
- Di peta, kota tampil dengan tag aliansi ("[TAG] nama"). Kota dan march sekutu diberi warna hijau, berbeda dari lawan.
- Tolakan berbentuk `alliance_blocked` dengan alasan `hq_level`, `insufficient_resources`, `already_member`, `name_taken`, `tag_taken`, `not_member`, `not_leader`, `full`, `already_requested`, `leader_must_transfer`, `target_not_member`, atau `self`.

### Benteng Wilayah (Fase 7B)
Angka benteng ada di `config/fortress.ts` dan rumusnya di `formulas/fortress.ts`. Garnisun NPC diputuskan di Fase 10B-2; angka lain masih angka balancing (`DESIGN-TODO`).

**Garnisun NPC**
- Kekuatan berbeda per benteng (Fase 10B-2: Sumbawa Barat ×3,5, Sumbawa Timur ×3, Tambora ×4 dari angka awal):
  - Sumbawa Barat: 1.085 unit (420 Infanteri T1, 280 Rover T1, 280 Pelontar T1, 105 Infanteri T2);
  - Sumbawa Timur: 1.050 unit T2 (450 / 300 / 300);
  - Tambora: 2.080 unit (600 / 480 / 480 T2, 320 Infanteri T3, 200 Rover T3).
  - Tujuannya: benteng tidak jatuh dalam satu serangan pasukan tahap menengah. Dengan 562 unit campuran T2 (60.000 sumber daya) dibutuhkan 2 / 3 / 8 serangan berturut-turut (sebelumnya 1 / 1 / 2).
- Garnisun yang rusak **tetap rusak**, lalu pulih penuh setelah 30 menit tanpa diserang.
- Korban NPC langsung hilang.

**Siapa yang bisa menyerang**
- Hanya pemain yang **kotanya di zona perang (Sumbawa)** dan **sudah beraliansi**. Alasan tolak: `not_in_war_zone` dan `no_alliance`.
- Benteng milik aliansi sendiri tidak bisa diserang (`same_alliance`).
- Syarat ini dicek lagi saat march tiba. Kalau tidak terpenuhi, march batal dan pulang.
- Target benteng harus sudah terungkap.

**Perebutan**
- Benteng **direbut hanya kalau seluruh garnisun bertahan habis** dan penyerang masih punya sisa pasukan.
- Menang lewat kekuatan setelah 6 ronde **tidak** merebut benteng, tetapi kerusakannya tetap berlaku. Untuk merebut, mungkin perlu beberapa serangan.
- Saat direbut:
  - Sisa pasukan penyerang menetap sebagai garnisun (march berstatus `garrison`).
  - Terluka penyerang langsung masuk Rumah Sakit kotanya. Yang tidak dapat tempat tidur gugur dan dilaporkan lewat laporan "Tidak ada tempat tidur" (`DESIGN-TODO`).
- Persentase terluka penyerang: 70% melawan benteng NPC, 40% melawan benteng milik pemain.

**March Garnisun**
- Anggota aliansi pemilik bisa mengirim march jenis **Garnisun** untuk memperkuat benteng.
  - Kapasitas total garnisun per benteng 3.000 unit (march yang masih di jalan ikut dihitung). Alasan tolak: `garrison_full`, `not_own_fortress`, `scouts_not_allowed`.
  - March garnisun ikut dihitung dalam batas march per Markas.
- Saat tiba, kalau benteng sudah bukan milik aliansinya atau sudah penuh, march pulang dengan laporan "March batal".
- **Garnisun bisa dipanggil pulang** kapan saja dan pulang menyusuri jalurnya.
- Benteng tanpa garnisun tetap milik aliansi, dan bisa direbut oleh siapa pun yang memenuhi syarat dan tiba dengan pasukan tempur.

**Mempertahankan benteng aliansi**
- Semua march garnisun digabung sebagai pihak bertahan.
- Korban dibagi kembali ke setiap march garnisun per jenis + tier, secara proporsional terhadap kontribusinya (sisa terbesar, deterministik).
- Terluka (60%) langsung masuk Rumah Sakit kota masing-masing pemilik lewat `addWounded`. Yang tidak dapat tempat tidur gugur dan tercatat di laporan.
- **Laporan** dikirim ke penyerang dan ke setiap pemilik garnisun. Isinya status benteng direbut atau tidak, pemilik sebelumnya, dan tabel korban per pemilik.
- Intai benteng menampilkan garnisun sungguhan (NPC atau gabungan garnisun pemain, ±10%) beserta pemiliknya.
- Isi garnisun di peta hanya terlihat oleh aliansi pemilik. Pemilik benteng terlihat oleh semua pemain.

**Keluar, dikeluarkan, dan bubar**
- Kalau pemilik garnisun keluar atau dikeluarkan, garnisunnya **otomatis pulang**.
- Kalau aliansi bubar:
  - Semua garnisun anggota pulang.
  - Benteng menjadi netral, dan garnisun NPC muncul lagi setelah 30 menit. Selama itu benteng kosong dan bisa direbut siapa saja yang memenuhi syarat.
- Perisai penyerang hilang saat march serang ke benteng **milik pemain** dikirim. Menyerang benteng NPC tidak menghapus perisai.

### Bonus zona (Fase 7B)
- Bonus berlaku untuk semua anggota aliansi pemilik benteng zona itu:
  - **Sumbawa Barat:** pengumpulan di titik sumber daya di Sumbawa Barat +15%.
  - **Sumbawa Timur:** produksi kota +5% (semua sumber daya).
  - **Kaldera Tambora:** pengumpulan di Tambora +15% dan kecepatan march +10%.
- **Bonus kumpul** bergantung pada zona titik sumber daya, dan **ditetapkan saat march tiba** di titik (`March.gatherMultiplier`). Bonus itu tidak berubah selama march mengumpulkan.
- **Bonus kecepatan** hanya berlaku untuk march yang **dikirim** saat zona sedang dikuasai. March yang sedang berjalan tidak dihitung ulang.
- **Bonus produksi:** setiap kali kepemilikan benteng berubah, atau anggota masuk/keluar/dikeluarkan/aliansi bubar, kota semua pemain terdampak di-*catch-up* dulu sampai waktu kejadian dengan bonus lama (`settleCities`). Setelah itu bonus baru berlaku. Hasilnya tepat walaupun scheduler terlambat atau server sempat mati.
- **Tampilan bonus:**
  - Panel Aliansi menampilkan wilayah yang dikuasai (garnisun/kapasitas) dan bonus yang aktif.
  - Panel kirim march menampilkan "+15% bonus wilayah" pada perkiraan waktu kumpul.
  - Panel info benteng menampilkan bonus zonanya.
- **Peta:**
  - Zona yang dikuasai diberi warna tipis: hijau untuk aliansi sendiri, merah untuk aliansi lain. Lapisan ini ada di bawah kabut.
  - Benteng diberi warna sesuai pemilik dan labelnya menampilkan tag aliansi.

---

## 12. Event: Kemarahan Cincin Api

Ringkasnya: letusan berkala di Kaldera Tambora. Ada peringatan, lalu letusan yang melukai pasukan dan menghentikan pengumpulan, lalu muncul Material Letusan yang diperebutkan. Perubahan peta permanen (lava menjadi daratan baru) bukan MVP.

### Jadwal dan tahap (Fase 9)
- **Angka di `config/eruption.ts`**, semuanya waktu game lewat `scaleDuration`:
  - interval 60 menit dari awal letusan ke awal letusan berikutnya;
  - peringatan 5 menit sebelum letusan;
  - letusan 10 menit;
  - Material Letusan bertahan 30 menit setelah letusan berakhir (Fase 10B-2, sebelumnya 20 menit).
- **Tahap dunia:** `idle` (tenang) → `warning` (peringatan) → `eruption` (letusan) → `aftermath` (Material Letusan) → `idle`.
- **Disimpan di database:** satu baris `Eruption` per siklus, berisi waktu keempat tahap, tahap yang sudah diproses, jumlah menit korban, dan `nextDueAt`.
  - Siklus berikutnya dibuat saat letusan berakhir.
  - Siklus pertama dijadwalkan 60 menit setelah server pertama kali start (tanpa siklus di database).
- **Catch-up global:** kejadian letusan (ganti tahap, korban per menit, Material hilang) diproses **berurutan menurut waktu bersama event march** di `catchUpMarches`. Pada waktu yang sama, kejadian letusan didahulukan. Siklus yang terlewat saat server mati diproses berurutan begitu server hidup lagi.
- **Area terdampak:** lingkaran radius 12 (Euclidean) dari puncak Kaldera Tambora (113, 12), **hanya petak darat** (laut dan danau tidak termasuk). Posisi pecahan dibulatkan ke petak terdekat.

### Efek selama letusan
- **Korban march:** setiap akhir menit game, march yang posisinya di area kehilangan **2% pasukan tempur**. Pengintai tidak terdampak.
  - Posisi dihitung pada menit itu: march yang bergerak di jalurnya (termasuk yang **hanya melintas**), march yang mengumpulkan di titiknya, dan garnisun di bentengnya.
  - **Pecahan korban dibawa ke menit berikutnya.** Korban ditambahkan ke akumulasi pecahan per march, dan hanya unit utuh yang diambil (dibagi ke jenis/tier dengan metode sisa terbesar). Jadi march kecil tetap terdampak secara adil: 5 unit kehilangan 1 unit dalam 10 menit, 24 unit kehilangan 4, dan 500 unit sekitar 91. Akumulasi direset saat letusan berakhir.
  - Korban menjadi **terluka**. Untuk march biasa, terluka ikut march dan masuk Rumah Sakit saat pulang. Untuk **garnisun**, terluka langsung masuk Rumah Sakit lewat `addWounded`, sama seperti korban benteng. Tanpa tempat tidur, mereka gugur.
  - **Menahan garnisun di Benteng Tambora saat letusan adalah pilihan strategis yang berisiko (disengaja).** Benteng itu (106, 17) berada di dalam area, jadi garnisun pemain terus kehilangan pasukan selama letusan. Garnisun NPC dan kamp Ash Walker tidak terdampak.
  - **Laporan "Korban letusan"**: satu laporan per march per letusan. Dibuat saat letusan berakhir, atau lebih awal kalau march itu tiba di rumah atau hilang.
- **Pengumpulan berhenti:** di titik dalam area, kemajuan kumpul tidak bertambah selama letusan.
  - Waktu selesai kumpul mundur sebesar tumpang tindihnya.
  - March yang tiba saat letusan baru mulai mengumpulkan setelah letusan berakhir.
  - Recall, pertempuran di titik, dan hilangnya Material memakai kemajuan tanpa jeda letusan.
- **Hasil kumpul dibatasi kapasitas angkut yang tersisa** saat kumpul selesai, dipanggil pulang, atau titiknya hilang. Kelebihannya tetap di titik. Ini berlaku untuk semua pengumpulan, karena pasukan bisa berkurang di tengah jalan.
- **Produksi kota di area −50%** selama letusan. `catchUpCity` menghitung per segmen waktu, sama seperti pergantian bonus wilayah.
  - Aturan penempatan kota (jarak dari landmark Tambora) membuat kota hampir tidak mungkin berada di dalam radius pada peta MVP. **Penalti ini sengaja dipertahankan untuk peta masa depan** (gunung berapi lain, landmark lebih kecil, atau area letusan yang lebih luas). Penalti ini juga berlaku untuk kota hasil pindah dev, dan sudah diuji di test server.
- **March baru tetap boleh dikirim ke area**, dan pemain menanggung risikonya. Panel kirim march menampilkan peringatan kalau jalur atau tujuan masuk area saat peringatan atau letusan.

### Setelah letusan: Material Letusan
- **6 titik Material Letusan** muncul di petak valid dalam area (aturan petak titik sumber daya, jarak 3 dari titik/kamp lain, dan jauh dari kota).
  - Isinya 60.000 Obsidian atau Geotermal (50:50), level 8. Jumlah titik dan isi masih `DESIGN-TODO` balancing.
  - **Level 8 dipertahankan (diputuskan di Fase 10B-2).** Usulan 10B-1 menurunkannya ke level 4 agar pengumpul lebih lama di titik. Dengan laju dasar baru 2.500/jam, level 4 membuat satu kumpul ±47 menit, lebih lama dari jendela Material, sehingga hampir semua pengumpul pulang dengan hasil terpotong. Pada level 8 pengumpul butuh ±27 menit, cukup lama untuk didatangi raider dari Sumbawa (±11–17 menit) di jendela 30 menit.
- **Titik hilang setelah 30 menit.** March yang sedang mengumpulkan saat itu pulang membawa hasil yang sudah terkumpul, dan laporan kumpulnya menandai "Material hilang". March yang masih di jalan pulang tanpa hasil.
- **Aturan kumpul, ditempati, dan serangan** ke titik yang ditempati sama seperti titik biasa (Tambora zona perang).
- **Tidak diganti:** Material yang habis tidak dijadwalkan muncul lagi, dan tidak dihitung dalam jumlah titik per zona.

### Pemberitahuan dan tampilan
- **Notifikasi global** (`eruption:changed`, ke semua socket) di setiap pergantian tahap: peringatan, letusan dimulai, letusan berakhir dan Material muncul, Material hilang.
  - `CityState.eruption` berisi siklus yang belum selesai, dan client menghitung tahap serta hitung mundur sendiri dengan `worldEruptionStage`.
- **HUD:** baris status letusan. Saat tenang, hitung mundur ke peringatan. Saat peringatan berkedip oranye, saat letusan merah. Saat Material, kuning. Klik baris ini memusatkan peta ke Tambora.
- **Peta:**
  - peringatan: petak area berkedip oranye;
  - letusan: lapisan merah-oranye semi-transparan dan partikel abu;
  - Material Letusan: ikon bintang.
  - Lapisan area digambar di atas kabut (area bahaya diketahui semua orang). Gaya ada di `world.eruption` di manifest.
- **Info petak** Material menampilkan jam hilangnya. Daftar march menampilkan kemajuan kumpul dengan jeda letusan.

### Bot (Fase 9)
- **Saat peringatan atau letusan:**
  - gatherer tidak memilih titik di area;
  - semua march bot yang jalur atau tujuannya masuk area ditolak sebelum dikirim (`precheckMarch`, alasan `eruption_area`).
- **Setelah letusan:**
  - gatherer memilih Material Letusan bebas lebih dulu;
  - raider menyerang pengumpul lawan di titik Material, lalu mengumpulkan Material sendiri;
  - kalau Material belum terlihat, satu pengintai per aliansi bot mengintai kaldera (kabut aliansi dibagi).

---

## 13. Bot dan NPC

**NPC dalam dunia (selalu berlabel):**
- Kamp Ash Walker (bagian dari lore, target PvE). Di peta tampil sebagai "[NPC] Ash Walker Lv n", hanya di petak terungkap (lihat §7).
- Garnisun NPC di Benteng Wilayah.

**Bot penguji (`tools/bots`, khusus development):**
- Akun biasa dengan `isBot = true`, memakai API yang sama seperti pemain.
- Username bot mengikuti aturan username biasa (3–20 karakter: huruf, angka, `_`), misalnya `bot_builder_1`. Label **[BOT]** tidak menjadi bagian dari username, tetapi ditampilkan oleh UI berdasarkan `isBot`. Dengan begitu pemain tidak bisa menyamar sebagai bot (atau sebaliknya) hanya lewat nama.
- Strategi: `builder` (fokus upgrade), `gatherer` (fokus kumpul), `raider` (menyerang kamp & pemain).
- Bisa membentuk aliansi bot (misal "Bara Hitam", tampil dengan label [BOT]) agar perang aliansi bisa diuji seorang diri.

### Bot penguji (Fase 8)
- **Program terpisah** di `tools/bots`, dijalankan dengan `npm run bots -- [opsi]`.
  - Bot memakai **REST API dan Socket.IO yang sama** seperti client browser (cookie sesi, `city:updated`, dan seterusnya).
  - Bot **tidak** mengakses database dan **tidak** memakai endpoint dev untuk bermain. Pengecualiannya hanya `POST /api/dev/mark-bot` (menandai akun sendiri sebagai bot setelah daftar biasa) dan `POST /api/dev/resources` untuk `--boost`/`--boost-refill`.
- **Akun:** dibuat lewat `POST /api/auth/register` biasa, lalu ditandai `isBot=true`.
  - Username mengikuti pola `bot_<strategi>_<n>`.
  - Kredensial disimpan di `tools/bots/.bots.local.json` (di-ignore git) dan dipakai ulang di run berikutnya. Kalau login gagal (misalnya DB direset), bot mendaftar ulang.
- **Pengecekan sebelum aksi:** bot memakai fungsi dari `@nusantarax/shared` (`checkUpgrade`, `checkTraining`, `checkHealing`, `checkMarch` lengkap dengan jalur A*, `checkMigration`, `checkCreateAlliance`), supaya tidak membanjiri server dengan request yang pasti ditolak. Sumber daya diprediksi dengan `accrueResources`, sama seperti client.
- **Siklus keputusan:** setiap bot berjalan dengan jeda acak 5–15 detik waktu nyata, dan **paling banyak satu aksi per siklus**. Pilihan acak memakai `createRng(seed)`, jadi bisa diulang dengan `--seed`.
- **Prioritas yang sama untuk semua bot:**
  0. Langkah item (Fase 11B-2): builder selalu menekan "Selesaikan gratis" dan memakai pakai otomatis mode tanpa pemborosan untuk upgrade Markas dengan sisa > 1 jam waktu game (`QUEUES.botAutoSpeedupMinSeconds`). Semua bot memakai paket sumber daya hanya kalau pilihan berikutnya menunggu sumber daya dan paketnya muat di Gudang. Peti hanya dibuka saat perlu: builder saat percepatan bangunnya < 1 jam; bot lain membuka Peti Bara saat menunggu sumber daya tanpa paket. Builder menaikkan Markas lebih dulu kalau terjangkau. Kalau belum, upgrade lain dan latihan hanya memakai sisa setelah biaya Markas berikutnya (gatherer juga, untuk latihan di bawah Markas 6). Builder juga bangun lebih awal saat sebuah antrean masuk jendela selesai gratis (di TIME_SCALE 60 jendelanya hanya 5 detik nyata).
  0a. Bangunan builder (Fase 11C-UI): bot builder mengikuti kartu saran upgrade lewat fungsi yang sama dengan pemain (`recommendUpgrades` + `pickSuggestion`); gatherer dan raider tetap menaikkan Markas sampai lv6 di langkah 4.
  0b. Penyintas (Fase 11C-2): semua bot memakai "Atur otomatis" bawaan ("Paling kurang untuk Markas berikutnya") dengan "Atur ulang otomatis" menyala dan tanpa tukang yang disisakan; server yang menghitung ulang. Semua bot menaikkan Pondok begitu kedatangan alami berhenti, paling tinggi Markas − 1 (aturan simulasi C); builder melakukannya setelah Markas, gatherer dan raider sebelum aksi strateginya, dari sisa setelah biaya Markas berikutnya.
  1. Rawat pasukan terluka.
  2. Migrasi ke Sumbawa saat Markas lv6. Sejak Markas lv6, bot tidak mengirim march baru sampai migrasi selesai.
  3. Dirikan atau bergabung ke aliansi bot yang ditentukan.
  4. Naikkan Markas sampai lv6.
  5. Jalankan aksi strategi.
- **Strategi:**
  - **builder**: upgrade bangunan menurut prioritas, sesekali melatih Infanteri.
  - **gatherer**: menjaga march kumpul tetap berjalan ke titik bebas terdekat, dengan kapasitas angkut secukupnya. Sesekali upgrade produksi atau melatih pasukan.
  - **raider**:
    - Melatih pasukan (termasuk ±10 pengintai) dan menyerang kamp Ash Walker yang garnisunnya ≤ 60% power yang dikirim.
    - Di zona perang, mengintai kota pemain non-sekutu lalu menyerang yang kekuatannya (perkiraan intai, ≤ 3 menit) ≤ 70% power yang dikirim.
- **Aliansi bot:** bot pertama tiap aliansi menjadi ketua, mendirikan aliansi di Markas lv5 dengan mode terbuka, lalu anggota lain bergabung. Tag dibuat dari inisial + nomor, misalnya "Bara Hitam" → `BH1`.
  - **Koordinasi benteng** dilakukan di dalam proses bot, tanpa bantuan server:
    - Target adalah benteng terlemah yang belum dikuasai (Sumbawa Barat → Sumbawa Timur → Tambora).
    - Raider di zona perang dengan power ≥ 1.500 mengintai lalu menyerangnya. Kerusakan garnisun NPC tetap berlaku antar-serangan.
    - Setelah benteng direbut, ±1/3 anggota mengirim march Garnisun.
- **Chat bot:** pesan singkat di chat aliansi pada momen penting (aliansi berdiri, mulai menyerang benteng, benteng direbut, garnisun dikirim). Teksnya dari daftar di `tools/bots/src/messages.ts`, satu pesan per kejadian, dan mengikuti batas chat (≤ 300 karakter, 1 pesan/detik).
- **Opsi CLI:**
  - `--count`, `--mix builder:N,gatherer:N,raider:N`;
  - `--alliances N|"Nama A,Nama B"`;
  - `--duration 30m`;
  - `--peaceful`: tidak menyerang pemain manusia, hanya NPC dan bot;
  - `--boost`: sumber daya awal sekali, 100.000 Pangan/Obsidian, 50.000 Sulfur, 20.000 Geotermal;
  - `--boost-refill`: isi ulang tiap 5 menit kalau ada sumber daya di bawah 20.000;
  - `--seed`, `--server`.
- **Log:** ringkasan di terminal setiap menit (jumlah aksi per jenis, error per kode API, pertempuran, benteng direbut, bot di zona perang, power total). Ctrl+C menghentikan bot dengan rapi dan mencetak ringkasan akhir.
- **Metrik server** (khusus development): `GET /api/dev/metrics` berisi:
  - request per menit;
  - durasi catch-up global rata-rata/maksimum (menit terakhir dan sejak start);
  - durasi tick scheduler (rata-rata/maksimum/terakhir dan jumlah tick lambat);
  - jumlah march per status, jumlah pemain, dan jumlah bot.
  - Server menulis log `warn` kalau satu tick scheduler lebih dari 200 ms.

### Serangan masuk ke benteng (Fase 8)
- Serangan yang menuju benteng milik aliansi muncul di daftar "Serangan masuk" **semua anggota** aliansi pemilik.
- Banner menampilkan "Benteng X diserang [nama] dalam mm:ss".
- Saat serangan dikirim, tiba, atau dipanggil pulang, semua anggota mendapat push.

**Panel developer (hanya saat `NODE_ENV=development`):**
Tambahan Fase 8:
- "Selesaikan semua timer" (`POST /api/dev/city/finish`): hanya antrean bangunan, latihan, dan perawatan; march tidak, `DESIGN-TODO`.
- Fase 11B-2: "Atur sisa waktu" antrean bangun 1/2, latih, atau rawat dalam menit waktu game (`POST /api/dev/city/queue-remaining`), dan buka/tutup antrean bangun kedua (`POST /api/dev/city/second-queue`; antrean 2 yang sedang berjalan tetap selesai).
- "Munculkan kamp" di petak tertentu (`POST /api/dev/camps {x, y, level}`), dengan aturan petak dan jarak seperti kamp biasa.
- Ringkasan metrik server, dimuat ulang tiap 5 detik.

Tambahan Fase 9:
- "Picu letusan" (`POST /api/dev/eruption {skipWarning}`): memulai tahap peringatan sekarang, atau langsung letusan dengan "Lewati peringatan".
  - Ditolak (409 `eruption_active`) saat peringatan atau letusan sedang berjalan. Boleh dipakai saat Material masih ada.
  - Jadwal yang sudah ada diganti, dan letusan berikutnya menyusul 60 menit setelah letusan ini mulai.
- Panel Dev menampilkan tahap letusan saat ini dan hitung mundurnya.

Rincian semua alat developer:
tambah sumber daya, selesaikan semua timer, munculkan kamp, picu letusan, pindahkan kota, buat N bot.
Sudah ada sejak Fase 3: `POST /api/dev/resources` (tambah sumber daya, boleh melebihi kapasitas) dan `POST /api/dev/wounded` (tambah pasukan terluka lewat aturan kapasitas Rumah Sakit). Di mode selain development endpoint ini tidak terdaftar (404).

Dimajukan dari Fase 8 ke Fase 6 (khusus development, semua 404 di mode lain), dengan tombol di **Panel Dev** (tombol DEV di kanan bawah):
- `POST /api/dev/city/move`: pindahkan kota saya ke petak tertentu `{x, y}` (aturan penempatan tetap berlaku, zona mana pun) atau ke petak acak di zona tertentu `{zone}`. Ditolak kalau masih ada march di luar (`marches_active`).
- `POST /api/dev/opponents` / `GET /api/dev/opponents`: buat dan daftar lawan uji.
  - Lawan uji adalah akun `isBot=true` dengan password acak yang tidak bisa dipakai, berisi kota di zona tertentu, pasukan dan sumber daya tertentu, dan tanpa perisai.
  - Opsi `reveal` membuka kabut di sekitar kota lawan untuk pembuatnya.
- `POST /api/dev/shield`: atur (menit waktu game) atau hapus (`null`) perisai kota saya atau kota `username`.
- `POST /api/dev/city/hq` (Fase 7): atur level Markas kota saya (1–10), untuk menguji syarat lv5/lv6 dengan cepat.
- `POST /api/dev/alliances` (Fase 7B): buat aliansi bot berisi N lawan uji di zona tertentu, dengan pasukan dan sumber daya tertentu.
  - Opsional langsung menguasai benteng (`fortressZone`) dengan garnisun milik anggota pertama.
  - Kabut di sekitar semua benteng dibuka untuk ketua bot, supaya bot bisa langsung menyerang benteng.
- `POST /api/dev/fortress` (Fase 7B): atur pemilik benteng berdasarkan tag aliansi, atau kembalikan ke netral dengan garnisun NPC penuh (`null`). Garnisun pemilik lama pulang dan bonus diselesaikan dengan aturan yang sama seperti perebutan.
- `POST /api/dev/impersonate`: masuk sebagai akun **bot** tanpa password, untuk melihat sisi lawan (misalnya laporan pihak bertahan). Akun dengan `isBot=false` selalu ditolak (403 `not_a_bot`), juga di mode development.

---

## 14. Layar & UI (React di atas Phaser)

1. Masuk / Daftar
2. Pilih faksi (3 kartu)
3. Kota (isometrik 24×24, geser dan zoom; lihat §5 "Tampilan kota") + bilah sumber daya + antrean + ringkasan kota
4. Panel bangunan (info, biaya, tombol upgrade)
5. Panel Barak & Rumah Sakit
6. Peta dunia (isometrik, geser & zoom, info petak)
7. Panel kirim march (pilih pasukan & jenis march)
8. Laporan (pertempuran, intai, kumpul)
9. Aliansi (daftar, anggota, chat, wilayah)
10. Pengaturan (bahasa ID/EN)

Bahasa: semua teks lewat `i18next`, file `locales/id.json` dan `locales/en.json`. Default `id`, pilihan disimpan per pemain.

### Tata letak HUD (Fase 10A)
- **Dua kolom di atas canvas yang tidak pernah saling menutup:**
  - **Kiri**: judul, tab (Kota, Peta, Laporan, Aliansi), pemain, koneksi, bahasa, dan tombol akun. Bisa dilipat sampai tinggal tab dan titik koneksi. Di bagian bawahnya ada minimap, "Ke kota saya", dan tombol DEV.
  - **Kanan**: peringatan (serangan masuk, koneksi terputus), lalu HUD kota (sumber daya, status letusan, pasukan, antrean, march), lalu **laci**.
- **Laci:** panel bangunan, info petak, kirim march, dan Panel Dev. Setiap laci punya tombol lipat dan tutup. Laci yang terbuka berbagi tinggi kolom, masing-masing bisa digulir, dan HUD kota menciut lebih dulu.
- **Lebar layar:** target lebar minimum 1280 px. Di bawah 720 px kolom bertumpuk, dan minimap disembunyikan.
- **Kamera:** kamera kota dan pemusatan peta memperhitungkan lebar kolom.
- **Layar penuh** Laporan dan Aliansi punya tombol "Kembali ke permainan" (juga tombol Esc).
- **Badge tab Aliansi** dihitung di server, jadi bertahan setelah reload. Isinya chat anggota lain yang belum dibaca, ditambah permintaan bergabung untuk ketua. Membuka (atau meninggalkan) tab menandai chat sudah dibaca. Perubahan aliansi lain (anggota bergabung atau keluar, pengaturan) tampil sebagai toast.
- **Error** selalu tampil sebagai pesan i18n. Kunci yang tidak dikenal jatuh ke pesan umum kelompoknya, tidak pernah tampil sebagai teks mentah.
- **Koneksi terputus:** banner menampilkan percobaan menyambung ulang, lalu kota, peta, dan aliansi dimuat ulang otomatis setelah tersambung.

---

### Bantuan keputusan (Fase 11C-UI)

**Saran upgrade** (`formulas/recommend.ts`, angka di `config/recommend.ts`, dihitung client dari state kota; bukan aksi, tanpa endpoint):
- Kandidat: semua bangun/upgrade yang bisa sekarang atau hanya menunggu sumber daya. Instans di antrean, plot terkunci, di atas Markas, dan level maksimum tidak pernah disarankan.
- Skor (penyeimbangan 11C-UI, laporan balancing "Saran upgrade"; urutan pemain rajin simulasi): Pondok saat kedatangan alami berhenti dan Pondok < Markas − 1 96; plot produksi baru yang terbuka 95; instans produksi yang tertinggal ≥ 2 level dari Markas 92 (level terendah dulu, lalu sumber daya yang paling lama ditunggu Markas); Gudang yang dibutuhkan Markas berikutnya 91; Markas berikutnya 90; instans terendah dari sumber daya paling kurang untuk Markas berikutnya (atau batch latihan yang sedang berjalan) 60 + hingga 15; upgrade yang menambah slot kerja saat ada Penyintas menganggur 40. +10 kalau terjangkau, −20 kalau kekurangannya butuh > 2 jam produksi (kecuali Markas dan Gudang untuk Markas).
- Cara mengikuti saran (`pickSuggestion`, sama untuk bot builder dan simulasi "pengikut saran"): dari atas ke bawah, hanya kartu yang setara atau di atas Markas berikutnya; kartu di bawahnya menunggu sampai Markas masuk antrean, lalu hanya yang selesai sebelum Markas. Kartu yang belum terjangkau ditunggu kalau kekurangannya tertutup dalam 2 jam, kalau tidak kartu berikutnya didahulukan.
- Di simulasi, pemain yang mengikuti saran sama cepat dengan pemain rajin ke Markas 6, 8, dan 10 (selisih ≤ 0,25% dari urutan seri), kota saja maupun kota + kumpul. Sebelum penyeimbangan, Markas mendahului produksi dan bot yang mengikuti saran berhenti di Markas 7. Sejak 11D (dengan Pasar) batasnya Markas 10 ≤ 1% dan Markas 6/8 ≤ 6% lebih lambat (lihat Pasar Bara).
- "Paling kurang" memakai fungsi yang sama dengan "Atur otomatis" (`formulas/scarcity.ts`).
- Tampil di antrean bangun yang kosong (paling banyak 2 kartu per antrean), klik memfokuskan kamera dan membuka panel. Bisa disembunyikan per pemain.

**Peluang menang** (`POST /api/marches/battle-preview`, `formulas/battlePreview.ts`, `config/battlePreview.ts`):
- Pertempuran deterministik, jadi "beberapa kali" berarti lima skenario dalam rentang perkiraan intai ±10% (semua rendah, tengah, tinggi, dua campuran). Kamp: satu skenario dari garnisun publik per level (kamp dianggap utuh).
- Kota dan benteng: HANYA laporan intai terakhir milik pemain sendiri untuk target yang sama (kota yang sama lewat `cityId`; benteng yang sama lewat zona). Garnisun terkini tidak pernah dibaca. Tanpa laporan, atau petak kini ditempati kota lain: "tidak diketahui, intai dulu".
- Label: Mustahil (kalah semua), Sulit (menang sebagian, atau korban > 50%), Sedang (20–50%), Mudah (< 20%). Korban = gugur + terluka dengan pembagian luka pertempuran sungguhan.
- Label selalu diikuti kalimat ("pasti menang, tetapi sekitar 37% pasukan menjadi korban"). Peringatan merah hanya muncul kalau tempat tidur kosong lebih sedikit dari perkiraan terluka, atau belum ada Rumah Sakit (v1.1.1).
- Usia data dalam waktu nyata ("intai 3 jam lalu"); lebih dari 2 jam waktu game diberi peringatan.
- Beban: ≤ 5 pertempuran per permintaan, cache 30 detik, 20 permintaan per 10 detik per pemain (429 `preview_rate_limited`), client menunggu 300 ms.

**Informasi benteng:** `territories[].since` (waktu rebut, publik seperti kepemilikan). Panel benteng dan penanda benteng tersamar menampilkan "dikuasai sejak … (X jam lalu)". Perebutan selesai saat menang, jadi tidak ada progres untuk ditampilkan (bertahan 10 menit di v1.5).

**Banner serangan masuk** (Kota dan Peta): "Ke kota", "Tarik pasukan" (semua march sendiri yang berangkat atau mengumpulkan, setelah konfirmasi; garnisun benteng tidak ikut), "N march di luar", warna mendesak saat tiba < 1 menit nyata.

### Pasar Bara (Fase 11D)

Pasar Bara menukar kelebihan satu sumber daya dengan sumber daya yang kurang, **hanya dengan pedagang NPC** (tanpa pasar antarpemain; kirim sumber daya antaranggota aliansi menyusul di v1.5). Semua angka di `config/market.ts`, rumus murni di `formulas/market.ts`, saran di `formulas/marketSuggest.ts`. Rencana: `docs/RENCANA_FASE_11D.txt`.

**Bangunan**
- Plot Pasar (Pusat) terbuka di **Markas 5**. Satu instans, level 1–10 ≤ Markas, kurva biaya/durasi P5 non-produksi, tanpa slot Penyintas.
- Kota lama melihat plotnya terbuka sesuai Markas, tanpa Pasar gratis.

**Rumus tukar**
- Diterima = floor(jumlah × nilai_asal ÷ nilai_tujuan × (1 − biaya[level])).
- Nilai dasar (Pangan = 1): Obsidian 0,74 · Sulfur 1,5 · Geotermal 8,3. Asalnya rata-rata geometris "harga produksi" (investasi instans ÷ produksi per jam, kurva P5) dan nilai (C) rencana.
- Biaya per level 30% → 15% (linear). Biaya selalu > 0, jadi lingkaran tukar mana pun (2, 3, atau 4 sumber daya) selalu rugi. Ini dikunci test berbasis properti untuk semua level.
- Kuota harian dihitung dalam **nilai keluaran** (diterima × nilai_tujuan) per hari game: 4.000 → 80.000 (geometris).
- Hasil tidak boleh melewati kapasitas Gudang dan ditolak sebelum transaksi (`warehouse_full` dengan jumlah maksimum yang muat). Stok di atas kapasitas (dari paket) boleh dijual.
- Server: satu transaksi (catch-up → cek → pindah → ledger `MarketTrade`), idempoten lewat kunci permintaan. Tolakan `market_blocked`: `no_market`, `same_resource`, `not_enough`, `quota_exceeded`, `warehouse_full`, `too_small`.

**Hari game dan jam reset** (`formulas/gameDay.ts`, `config/gameDay.ts`)
- Jam game kontinu: waktu game = jangkar game + (sekarang − jangkar nyata) × TIME_SCALE, disimpan di tabel `GameClock`. Saat server mulai dengan TIME_SCALE lain, jangkar dipasang ulang pada waktu game sekarang, jadi jam game tidak melompat. Hanya lajunya yang berubah, dan tidak ada hari yang terlewat atau terulang.
- `gameDayIndex`: hari berganti pukul **00.00 WIB** (UTC+7, bisa diatur di config). Di TIME_SCALE 1, reset tiap tengah malam WIB. Di TIME_SCALE 10/60, satu hari game = 2 j 24 m / 24 m nyata.
- Panel Pasar menampilkan sisa kuota dan "reset dalam …" (waktu nyata) + waktu game. Dipakai juga oleh misi harian 11E.

**Saran tukar** (`suggestTrade`, sama untuk kartu, panel, bot, dan simulasi pengikut)
- Tujuan: kartu saran yang sedang ditunggu (`pickSuggestion`). Kalau semua slot bangun sibuk: kartu pertama yang belum terjangkau.
- Dibeli: **sumber daya penghambat** tujuan, yaitu kekurangan dengan tunggu terlama menurut produksi sekarang (`scarcestResource`). Sumber daya lain yang juga kurang tetap ditunggu (keputusan balance 11D, aturan "penghambat").
- Tidak pernah menjual yang dibutuhkan tujuan DAN langkah sesudahnya (kartu berikutnya setelah tujuan terbeli, atau Markas berikutnya).
- Jumlah = minimum yang menutup penuh kekurangan penghambat, dari kelebihan dengan nilai terbesar, dalam kuota dan kapasitas Gudang. Tidak ada tukar sebagian.
- Kartu "Tukar X → Y · cukup untuk …" di antrean bangun kosong pertama (atau di bawah antrean bangun kalau semua sibuk). Klik membuka panel Pasar yang sudah terisi.
- Kartu saran Pasar: bangun (89), tertinggal lebih dari 1 level dari Markas (89), kuota hari ini terpakai ≥ 90% (45).

**Balancing 11D** (laporan balancing "Fase 11D: Pasar Bara", kandidat **Sedang** dipilih 2026-11-26)
- Pemain rajin: builder Markas 10 9,5% lebih cepat dari 11C, gatherer +3,3%, raider +3,5%.
- Pangan 61–64% waktu tunggu (sebelumnya builder 87%).
- Pasar ≤ 10% pendapatan; manfaat Penyintas tetap ≥ 93%.
- Pengikut saran dengan Pasar boleh sedikit lebih lambat dari pemain rajin (Markas 10 ≤ 1%, Markas 6/8 ≤ 6%; paling buruk kota + kumpul + Penyintas di Markas 6 ≈ +5%). Batas ini diterima 2026-11-26. Penyebabnya: kartu tukar menyisakan biaya dua tujuan.
- Kuota harian adalah pengaman utama terhadap "kumpul lalu jual" (misalnya Geotermal bernilai 8,3).

### Misi bertahap per Bab (Fase 11E-1)

Rencana: `docs/RENCANA_FASE_11E.txt`. Definisi di `config/quests.ts`, evaluator murni di `formulas/progress.ts`, server di `apps/server/src/quests/`.

**Mesin kemajuan: data tersimpan = sumber kebenaran, event = pemicu**
- Kemajuan selalu dihitung dari data tersimpan: level bangunan dan keadaan kota, laporan pertempuran dan kumpul, ledger Penyintas, item (percepatan), dan Pasar, serta tabel baru `ActivityLog` (bangunan, latihan, dan perawatan yang selesai; ditulis `catchUpCity` dalam transaksi yang sama).
- Event (bus internal, push kota, request yang selesai) hanya menjadwalkan evaluasi ulang per pemain, digabung dalam 500 ms. Event yang hilang (misalnya server restart) tidak mengubah hasil: evaluasi berikutnya (login, panel dibuka, event lain) membaca sumber yang sama.
- Dua jenis tujuan:
  - **keadaan** (bangunan/level, jumlah instans, Penyintas bekerja, aliansi, tingkat zona): dicek dari kota sekarang;
  - **hitungan** (kamp, kumpul, Material, Penyintas dari kamp/kumpul, tukar Pasar, upgrade, latih, rawat, menit percepatan): hanya baris SEJAK Bab dibuka, tidak berlaku surut.
- Zona disebut sebagai tingkat (zona awal / zona perang), bukan nama pulau, karena peta berubah di v1.2.
- Kolom kemajuan hanya cache; `activatedAt` (saat Bab dibuka) adalah jangkar tujuan hitungan.

**Bab, quest wajib dan opsional**
- Setiap Bab berisi 4–6 quest yang aktif bersamaan. Bab berikutnya terbuka, dan hadiah Bab bisa diklaim, saat semua quest WAJIB selesai. Quest opsional (gaya bermain tertentu: zona perang, aliansi, hanya berburu, hanya mengumpulkan, Pasar) bisa diselesaikan dan diklaim kapan saja. Pemain yang tidak pernah migrasi dan tidak beraliansi tetap bisa menyelesaikan Bab 6.
- Bab 1 "Keluar dari Bunker" (Markas 1–3): Ladang Abu #2, Tambang Obsidian #2, Pondok lv2, 2 Penyintas bekerja, Markas lv3.
- Bab 2 "Tanah Abu Bernapas" (Markas 3–5): bangun Rumah Sakit (v1.1.1, tampil paling dulu), 2 kamp (opsional), kumpulkan 8.000 (opsional), latih 50 pasukan (100 sebelum v1.1.1), Markas lv4, Gudang lv3.
- Bab 3 "Tangan-Tangan Baru" (Markas 5–6): bangun Pasar Bara, tukar 1× (opsional), 3 Penyintas bekerja (4 sebelum v1.1.1), 2 Penyintas dari kamp/kumpul (opsional), Pondok lv4, Markas lv6.
- Keputusan 2026-12-12: kamp dan kumpul di Bab 2 serta Penyintas dari kamp/kumpul di Bab 3 dijadikan opsional, karena bergantung gaya bermain (uji bot: builder dan gatherer murni tertahan di Bab 2). "Latih 100 pasukan" tetap wajib (semua gaya butuh pasukan).
- Bab 4 "Seberang Selat" (Markas 6–7): pindah ke zona perang (opsional), kamp lv5+ (opsional), kumpulkan 30.000 (opsional), Rumah Sakit lv3 (sebelum v1.1.1: lv6), Markas lv7.
- Bab 5 "Bara Bersatu" (Markas 7–8): aliansi (opsional), rawat 100 (opsional), percepatan 60 menit, Pasar lv5, Markas lv8.
- Bab 6 "Bayang Tambora" (Markas 8–10): kamp lv7 (opsional), Material Letusan (opsional), 3 Ladang Abu lv8, Pondok lv7, Markas lv10.
- Pelacak HUD (v1.1.1): satu quest WAJIB, dan di bawahnya satu quest opsional di baris kecil. Quest wajib dipilih selaras dengan saran upgrade: (1) quest yang dimajukan kartu saran teratas, (2) quest aktivitas, (3) quest bangunan yang ada di kartu saran, (4) quest pertama. Simulasi "pengikut quest" paling lambat 2% dari "pengikut saran" ke Markas 6/8/10 (laporan balancing "Fase 11E-1"). Usulan awal "Gudang lv4" di Bab 2 membuat pengikut quest ±6% lebih lambat ke Markas 6, jadi diganti "Gudang lv3".
- Tombol "Pergi": plot dan panel bangunan (tab latih/rawat), layar Aliansi, tombol Migrasi, panel Percepat, atau peta dunia di titik sumber daya terdekat yang terlihat. Untuk kamp: level terendah dulu, lalu yang terdekat (v1.1.1). "Pergi" menutup panel Misi.

**Klaim**
- Manual, lewat `grantItems`/`grantSurvivors` dengan kunci tetap `quest:{id}` dan `chapter:{id}` (klik ganda dan dua tab tidak bisa memberi dua kali).
- Hadiah berisi Penyintas yang tidak muat di Pondok ditolak utuh (`lodge_full`, "Pondok penuh: naikkan Pondok untuk menerima hadiah ini") dan bisa diklaim nanti; tidak pernah diberikan sebagian.
- Hadiah: kandidat B "sedang" (keputusan 2026-12-12, laporan "Fase 11E-3"): angka sementara 11E-1 dibagi dua per item.

**Kota lama (migrasi, keputusan K6)**
- Saat start (`syncQuests`), kota tanpa status quest: Bab yang semua quest WAJIB-nya tujuan keadaan yang sudah terpenuhi dilewati tanpa hadiah (beserta quest hitungan dan opsionalnya). Di Bab pertama yang tidak dilewati, quest keadaan yang sudah terpenuhi selesai tanpa hadiah. Quest keadaan Bab sesudahnya yang sudah terpenuhi juga disimpan selesai tanpa hadiah (tetap tersembunyi sampai Babnya terbuka). Aman dijalankan dua kali.
- Hasil di salinan DB (hadiah sementara): dony mulai di Bab 1 dengan 11 quest selesai tanpa hadiah (545 menit percepatan tidak diberikan); bot uji 11D Markas 6–9 mulai di Bab 2 (13–18 quest, 340–700 menit). Cek: `npm run db:check-quests -w @nusantarax/server -- --db <salinan.db>`.

## 15. Roadmap setelah MVP

Urutan versi (diperbarui di Fase 11C-UI, 2026-11-20; menggantikan urutan 11A-1):

| Versi | Fokus | Isi utama |
|---|---|---|
| **v1.1** (selesai) | Kota lebih dalam | Plot kota 24×24 dan bangunan produksi ganda (11A), antrean kedua dan item percepatan (11B), Penyintas dan Pondok Penyintas + bantuan keputusan (11C, 11C-UI), Pasar Bara (11D), quest bertahap dan misi harian (11E), aset kota final (Aset-0 sampai Aset-3), persiapan rilis v1.1.0 (11F) |
| v1.2 | Peta dunia | Perluasan dan visual peta dunia (peta sesak, garis grid terlihat), kapasitas zona migrasi (wajib sebelum online) |
| v1.3 | Militer baru + pertahanan | Kavaleri, Pemanah, Tombak dengan segitiga baru; barak terpisah per jenis (slot Penyintas per barak); varian pasukan per faksi; Menara Pengintai menggantikan unit Pengintai (peringatan serangan rinci); Tembok; tinjau ulang indikator peluang menang |
| v1.4 | Riset | Pusat Riset dengan pohon ekonomi, militer, pertahanan (calon bonus selesai gratis) |
| v1.5 | Aliansi lanjutan + Kedutaan | Rally, bantuan dan bala bantuan aliansi, teknologi aliansi, boss "Titan Abu", perburuan monster bertingkat dan induk monster lewat rally, sistem benteng baru, berbagi laporan intai antaranggota (dipertimbangkan), Kedutaan |
| v1.6 | Hero | Balai Pahlawan, koleksi hero, level, skill, pemimpin march |
| v1.7 | Event & peringkat | Event berkala, papan peringkat, hadiah |

Rincian per versi ada di `docs/TODO.md`. Arsip rencana fase (`docs/RENCANA_*.txt`) dan laporan lama sengaja tidak diubah: nomor versi di sana mengikuti urutan saat ditulis.

**Ide yang sudah dipetakan ke versi (rincian di `docs/TODO.md`):**
- **11E (v1.1):** hadiah saat menyelesaikan bangunan dan membunuh monster, sebagai bagian dari quest dan misi harian.
- **v1.2:** peta dunia lebih luas dan rapi; perluasan ke Flores dan pulau lain tetap jalur tersendiri sebelum online.
- **v1.3:** pertempuran terasa kurang seru (masukan perombakan militer); pemain menghindari Material Letusan karena takut kota diserang saat pasukan di luar → Tembok + Menara Pengintai (dan bala bantuan aliansi di v1.5).
- **v1.5 (bersama rally):** rancangan awal sistem perebutan benteng baru.
  - Benteng dibuka berkala dan awalnya dijaga pemberontak lemah.
  - Penguasa harus bertahan 10 menit, dan hitungan diulang setiap kali benteng direbut pihak lain; panel benteng menampilkan "berkuasa sampai kapan".
  - Pemenang menguasai benteng selama 2 hari dengan hadiah dan buff.
  - Jenis benteng berbeda memberi hadiah dan buff berbeda.
  - **Pertanyaan terbuka:** durasi jendela perebutan.
- **v1.5:** jenis monster lebih banyak, perburuan bertingkat, induk monster lewat rally, boss Titan Abu.
- **v1.7:** event letusan dikaitkan dengan event lain.

**Belum direncanakan (jangan dikerjakan dulu):** gacha, toko & monetisasi, kapal perang, perubahan peta permanen, versi mobile, server ganda, konsumsi Pangan oleh pasukan.


### Misi harian (Fase 11E-2)

- Setiap hari game (reset 00.00 WIB) pemain mendapat 7 misi: 3 umum (selesaikan upgrade 30 poin, lalu dua dari latih/percepatan 25 dan 15 poin), 2 pemburu (25 dan 20 poin), 2 pengumpul (25 dan 20 poin). Target mengikuti pita Markas saat pertama kali membuka hari itu, dan daftar tidak berubah sampai reset.
- Total poin sehari paling banyak 160. Pemain murni (pemburu saja atau pengumpul saja) bisa mencapai 115–120 poin, dan tetap mencapai 100 walau melewatkan satu misi terkecil.
- Tonggak 20/40/60/80/100 poin memberi item (percepatan, sumber daya, peti). Tonggak tidak pernah memberi Penyintas. Tonggak yang tercapai tapi belum diambil diberikan otomatis setelah reset.
- Kemajuan dihitung dari data tersimpan dalam jendela hari itu, sama seperti misi Bab. Hadiah tonggak: kandidat B "sedang" (2026-12-12), dengan Ramuan Stamina Kecil di tonggak 80.


### Pencapaian (Fase 11E-3)

- Penghitung seumur akun dengan tingkat: Pembangun (upgrade selesai 10/50/150/400), Pemburu Abu (kamp 5/25/100/300), Pemburu Puncak (kamp lv3/5/7/8), Penyelamat (Penyintas dari kamp/kumpul 5/15/40/100), Pengumpul (50 rb/250 rb/1 jt/5 jt), Pedagang Bara (nilai tukar 20 rb/100 rb/500 rb).
- Tingkat diklaim berurutan; hadiah hanya item. Dihitung dari data tersimpan (upgrade tercatat sejak 11E-1). Hadiah: kandidat B "sedang" (2026-12-12, laporan "Fase 11E-3").
