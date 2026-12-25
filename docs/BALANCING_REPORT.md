# Laporan balancing — Nusantara X: Ring of Fire

Dibuat oleh `npm run balance` (`tools/balance`) pada 2026-12-25 dari rumus dan config `@nusantarax/shared`, tanpa server. Jangan diedit manual: jalankan ulang perintahnya. **Semua waktu adalah waktu game pada TIME_SCALE=1 (kecepatan rilis)**, ditulis dalam jam dan menit.

## v1.1.1: pemain campuran

Mengumpulkan, berburu kamp, memakai percepatan, dan mengikuti misi sekaligus. March dan stamina dibagi, jadi pendapatan tidak dihitung dua kali: di Markas 5, 2,00 serangan per jam memakai rata-rata 0,22 march, dan 1,78 march sisanya mengumpulkan.

| Pemain | Markas 5 | Markas 6 | Markas 8 | Markas 10 |
| --- | --- | --- | --- | --- |
| Campuran (stamina isi ulang saja) | 1 j 14 m | 2 j 20 m | 4 j 42 m | 39 j 2 m |
| Campuran + bilah stamina awal habis sebelum Markas 6 | 30 m | 1 j 40 m | 3 j 52 m | 37 j 57 m |
| Gatherer, pengikut misi | 1 j 39 m | 3 j 39 m | 7 j 57 m | 44 j 58 m |
| Raider, pengikut misi | 2 j 1 m | 3 j 7 m | 6 j 42 m | 46 j 50 m |
| Sesi bermain 11F | 1 j 44 m | 2 j 48 m | – | – |

Batas bawah Markas 6 adalah 3 j 30 m (rencana 11E). Campuran 1 j 10 m di bawah batas; dengan bilah stamina awal 1 j 50 m di bawah batas. Angka ini adalah batas tercepat: simulasi tidak pernah menganggur, dan sejak awal sudah menyerang kamp lv3 dengan pasukan yang cukup. Pemain sungguhan lebih lambat, seperti terlihat di sesi 11F.

### Usulan kalau tempo awal mau diperlambat (belum diterapkan)

| Usulan | Markas 5 | Markas 6 | Markas 8 | Markas 10 | Markas 6 dengan bilah stamina awal | Markas 6 builder (pengikut misi) |
| --- | --- | --- | --- | --- | --- | --- |
| T7: paket awal baru diberikan di Markas 6 | 1 j 14 m | 2 j 20 m | 4 j 42 m | 38 j 23 m | 1 j 40 m | 7 j 49 m |
| Biaya Markas lv5 dan lv6 ×1,5 | 1 j 29 m | 3 j 19 m | 5 j 16 m | 38 j 54 m | 1 j 58 m | 10 j 3 m |
| Biaya Markas lv5 dan lv6 ×1,75 | 1 j 29 m | 3 j 36 m | 5 j 27 m | 39 j 25 m | 2 j 16 m | 10 j 38 m |
| Durasi Markas lv5 dan lv6 ×2 | 1 j 17 m | 2 j 21 m | 4 j 43 m | 39 j 13 m | 1 j 40 m | 7 j 49 m |

Builder sekarang mencapai Markas 6 dalam 7 j 49 m.

### Studi sebelum angka v1.2 dikunci: Markas 10 terlalu cepat

Campuran mencapai Markas 10 dalam 39 j 2 m (1,63 hari). Sasaran lama 2,50 hari–4,00 hari. Builder: 77 j 41 m (3,24 hari).

Setiap baris mematikan satu sumber dan membiarkan sisanya. Tambahan waktunya tidak boleh dijumlahkan, karena sumber saling menggantikan. Tanpa keenamnya: 98 j 6 m (4,09 hari); antrean kedua dan selesai gratis tetap menyala.

| Tanpa sumber ini | Markas 6 | Markas 8 | Markas 10 | Tambahan waktu ke Markas 10 |
| --- | --- | --- | --- | --- |
| Kamp (sumber daya) | 3 j 48 m | 8 j 15 m | 45 j 25 m | +16,4% |
| Pengumpulan (sumber daya) | 3 j 7 m | 6 j 42 m | 46 j 43 m | +19,7% |
| Item percepatan (paket awal, kamp, Material) | 2 j 20 m | 5 j 49 m | 41 j 14 m | +5,6% |
| Hadiah misi (Bab dan harian) | 2 j 20 m | 7 j 15 m | 46 j 46 m | +19,8% |
| Penyintas (bonus produksi dan bangun) | 2 j 20 m | 4 j 44 m | 39 j 3 m | +0,0% |
| Pasar Bara (tanpa tukar) | 2 j 22 m | 5 j 9 m | 39 j 12 m | +0,4% |

Penyintas dan Pasar tetap dibangun di barisnya (misi membutuhkannya), hanya manfaatnya yang dimatikan. Baris kamp dan kumpul hanya mematikan sumber dayanya; item dan Penyintas dari keduanya tetap dihitung.

Penghambatnya berubah di tengah jalan. Campuran menunggu antrean (bukan sumber daya) 20% dari waktu Markas 7→8, 90% dari 8→9, dan 100% dari 9→10; builder 1%, 46%, dan 68%. Jadi sejak Markas 8 sumber daya campuran berlebih, dan memotong hadiah kamp atau laju kumpul hanya sedikit memperlambatnya.

#### Tuas untuk Markas 10 (usulan, belum diterapkan)

Semua baris memakai pemain rajin, karena kartu saran selalu membaca biaya dari config. Angka "Config sekarang" karena itu sedikit berbeda dari tabel di atas.

| Tuas | Campuran Markas 10 | Dalam hari | Gatherer | Raider | Builder | Builder vs sekarang |
| --- | --- | --- | --- | --- | --- | --- |
| Config sekarang | 41 j 31 m | 1,73 hari | 46 j 57 m | 48 j 26 m | 78 j 59 m | +0,0% |
| Sumber daya kamp dan kumpul ×0,5 sejak Markas 8 | 45 j 1 m | 1,88 hari | 51 j 7 m | 51 j 5 m | 78 j 59 m | +0,0% |
| Sumber daya kamp dan kumpul ×0,1 sejak Markas 8 | 53 j 45 m | 2,24 hari | 60 j 3 m | 59 j 35 m | 78 j 59 m | +0,0% |
| Durasi Markas lv9 dan lv10 ×2 | 60 j 5 m | 2,50 hari | 64 j 56 m | 67 j 48 m | 97 j 44 m | +23,7% |
| Durasi Markas lv9 dan lv10 ×1,5, biayanya ×0,6 | 49 j 5 m | 2,05 hari | 52 j 41 m | 53 j 2 m | 77 j 0 m | −2,5% |
| Durasi Markas lv9 dan lv10 ×2, biayanya ×0,3 | 58 j 0 m | 2,42 hari | 62 j 29 m | 60 j 13 m | 79 j 50 m | +1,1% |

Durasi lebih lama menahan pemain yang kaya sumber daya, dan biaya lebih murah mengembalikan waktu builder yang menabung. Yang belum diuji: `checkUpgrade`, kartu saran, dan syarat Gudang dengan biaya baru, serta rasanya antrean Markas yang sangat panjang.

## Fase 11F: semua sistem v1.1 bersama

Dua antrean, item percepatan, selesai gratis, stamina, Penyintas (Atur otomatis "paling kurang"), Pasar Bara, serta hadiah quest, Bab, dan misi harian menyala bersama. Gatherer memakai semua march sepanjang hari dan pendapatan raider sudah dikurangi korban, jadi keduanya sebanding (bagian lama memakai satu march kumpul dan hadiah kamp kotor). Pencapaian tidak dihitung.

### Waktu ke Markas 5 / 6 / 8 / 10

| Aktivitas | pemain rajin | pengikut saran | pengikut quest | Saran vs rajin | Quest vs saran |
| --- | --- | --- | --- | --- | --- |
| builder | 4 j 26 m / 7 j 35 m / 22 j 19 m / 78 j 59 m | 4 j 26 m / 7 j 42 m / 21 j 42 m / 77 j 44 m | 5 j 0 m / 7 j 49 m / 22 j 5 m / 77 j 41 m | +0,0% / +1,4% / −2,8% / −1,6% | +12,7% / +1,6% / +1,7% / −0,1% |
| gatherer | 1 j 37 m / 3 j 37 m / 7 j 53 m / 46 j 57 m | 1 j 37 m / 3 j 37 m / 7 j 51 m / 45 j 43 m | 1 j 39 m / 3 j 39 m / 7 j 57 m / 44 j 58 m | +0,0% / +0,2% / −0,6% / −2,6% | +2,0% / +0,9% / +1,3% / −1,6% |
| raider | 2 j 0 m / 3 j 6 m / 6 j 37 m / 48 j 26 m | 2 j 0 m / 3 j 6 m / 6 j 36 m / 45 j 47 m | 2 j 1 m / 3 j 7 m / 6 j 42 m / 46 j 50 m | +0,0% / +0,0% / −0,1% / −5,4% | +0,5% / +0,3% / +1,5% / +2,3% |

Selisih positif = lebih lambat.

### Porsi waktu tunggu per sumber daya (sampai Markas 10)

| Aktivitas | Cara memilih | Pangan | Obsidian | Sulfur | Geotermal | Menunggu sumber daya | Tukar di Pasar |
| --- | --- | --- | --- | --- | --- | --- | --- |
| builder | pemain rajin | 63% | 28% | 9% | 0% | 54% | 89 |
| builder | pengikut saran | 74% | 25% | 1% | 0% | 55% | 59 |
| builder | pengikut quest | 77% | 22% | 1% | 0% | 56% | 81 |
| gatherer | pemain rajin | 35% | 34% | 0% | 30% | 22% | 63 |
| gatherer | pengikut saran | 23% | 46% | 0% | 31% | 21% | 35 |
| gatherer | pengikut quest | 20% | 47% | 0% | 33% | 19% | 29 |
| raider | pemain rajin | 61% | 39% | 0% | 0% | 27% | 56 |
| raider | pengikut saran | 56% | 44% | 0% | 0% | 25% | 32 |
| raider | pengikut quest | 48% | 52% | 0% | 0% | 25% | 43 |

### Raider : gatherer

Pendapatan luar kota per jam. Sasaran dalam nilai Pasar: 0,80–1,20.

| Tahap | Rasio unit | Rasio nilai Pasar |
| --- | --- | --- |
| Lombok (Markas 5) | 1,32 | 1,38 |
| Sumbawa (Markas 7) | 1,42 | 0,86 |
| Kaldera Tambora (Markas 9) | 1,42 | 0,86 |

Sejak 11F hadiah kamp lv5–8 berisi 20% Sulfur dan 10% Geotermal, sumber daya termahal di Pasar, sehingga Sumbawa dan Tambora masuk sasaran. Lombok sengaja dibiarkan di atas sasaran: raider di sana sudah lebih lambat ke Markas 5 daripada gatherer, jadi memotong hadiahnya merugikan pemain awal. Anggapan: gatherer membagi waktu rata ke semua sumber daya di tahapnya.

#### Hadiah kamp: sebelum dan kandidat (A diterapkan 2026-12-23)

| Kandidat | Nilai: Lombok (Markas 5) | Nilai: Sumbawa (Markas 7) | Nilai: Kaldera Tambora (Markas 9) | Raider (saran) ke Markas 5 / 6 / 8 / 10 |
| --- | --- | --- | --- | --- |
| Sebelum 11F | 1,38 | 0,62 | 0,64 | 2 j 0 m / 3 j 6 m / 6 j 57 m / 45 j 55 m |
| **A (dipilih):** hanya campuran lv5–8 (Sulfur 20%, Geotermal 10%) | 1,38 | 0,86 | 0,86 | 2 j 0 m / 3 j 6 m / 6 j 36 m / 45 j 47 m |
| B: A + hadiah kamp di Lombok ×0,9 | 1,17 | 0,86 | 0,86 | 2 j 0 m / 3 j 11 m / 7 j 41 m / 46 j 56 m |
| C: B dengan Sulfur 22%, Geotermal 12% | 1,17 | 0,94 | 0,94 | 2 j 0 m / 3 j 11 m / 7 j 41 m / 47 j 15 m |

## Fase 11E-3: anggaran hadiah quest, misi harian, dan Pencapaian

Anggaran (keputusan 11B-2): percepatan dari 11E boleh menutup 60% anggaran, yaitu sisi bangun (umum + bangun) ≤ 60% × 20% waktu bangun harian (2 j 32 m/hari), dan sisi latih + rawat ≤ 60% × 25% waktu latih + rawat harian raider aktif di tiap tahap. `any` dihitung ke sisi bangun menurut porsi waktu bangun tahap itu. Hadiah sekali (quest, Bab, Pencapaian) sengaja menumpuk di awal (tahap Markas 1–5 hanya beberapa jam game), jadi dinilai secara KUMULATIF: total sejak awal sampai Markas 5 / 7 / 9 / 10 dibanding anggaran per hari × hari game yang sudah lewat (waktu pengikut quest dengan anggaran lama). Harian: builder hanya misi umum, raider/gatherer misi umum + gayanya. Pemeriksaan utama adalah tabel kemajuan di akhir: kandidat tidak boleh membuat Markas 10 jauh lebih cepat dari acuan (yang sudah memuat cadangan 11E penuh).

Asumsi Pencapaian: upgrade = langkah simulasi; kamp, Penyintas selamat, dan level kamp = raider aktif varian B (stamina penuh terpakai) di tiap tahap; kumpul = gatherer dengan semua march; nilai tukar = Pasar simulasi. Penyintas dari temuan kumpul tidak dihitung (perkiraan rendah).

### Poin harian per profil (aturan lama vs baru, keputusan 2026-12-10)

| Profil | Semua misi: lama / baru | Lewati misi terkecil: lama / baru | Tonggak tercapai (baru): semua / lewati satu |
| --- | --- | --- | --- |
| builder | — / 70 | — / 55 | 20/40/60 · 20/40 |
| gatherer | 105 / 115 | 90 / 100 | 20/40/60/80/100 · 20/40/60/80/100 |
| raider | 105 / 115 | 90 / 100 | 20/40/60/80/100 · 20/40/60/80/100 |

Aturan lama: raider/gatherer murni tepat 105 poin, jadi tonggak 100 hilang begitu satu misi terlewat (90 poin, tonggak 80 masih). Aturan baru: tonggak 100 tetap tercapai walau satu misi terlewat, tonggak 80 tetap walau dua terlewat. Builder murni (hanya misi umum) berhenti di tonggak 60 pada kedua aturan. Dampaknya: tonggak 80 + 100 kini menjadi hadiah harian rutin raider/gatherer, sehingga isinya menentukan anggaran (tabel di bawah).

### Kandidat A hemat

Tonggak 20/40/60/80/100: 2× speed_any_5m · 1× speed_build_15m · 1× speed_train_15m + 1× res_food_s · 2× speed_any_15m · 1× speed_any_1h. Hadiah sekali = config × 0,5.

| Profil | Sampai | Hari game | Bangun: sekali + harian / anggaran kumulatif | Latih + rawat: sekali + harian / anggaran kumulatif | Harian ÷ anggaran harian (bangun / latih+rawat) |
| --- | --- | --- | --- | --- | --- |
| builder | Markas 5 | 0,2 | 38 m + 4 m = 42 m / 30 m (**139%**) | 25 m + 4 m = 29 m / 21 m (**135%**) | 14% / 17% |
| builder | Markas 7 | 0,6 | 2 j 34 m + 12 m = 2 j 46 m / 1 j 28 m (**188%**) | 1 j 6 m + 11 m = 1 j 17 m / 1 j 19 m (**97%**) | 13% / 13% |
| builder | Markas 9 | 1,9 | 4 j 11 m + 39 m = 4 j 51 m / 4 j 57 m (**98%**) | 2 j 14 m + 38 m = 2 j 52 m / 5 j 41 m (**50%**) | 13% / 10% |
| builder | Markas 10 | 3,7 | 6 j 52 m + 1 j 15 m = 8 j 7 m / 9 j 25 m (**86%**) | 3 j 42 m + 1 j 14 m = 4 j 56 m / 11 j 19 m (**44%**) | 13% / 10% |
| gatherer | Markas 5 | 0,1 | 38 m + 6 m = 44 m / 12 m (**366%**) | 25 m + 4 m = 29 m / 8 m (**344%**) | 52% / 48% |
| gatherer | Markas 7 | 0,3 | 2 j 35 m + 21 m = 2 j 57 m / 45 m (**394%**) | 1 j 7 m + 17 m = 1 j 24 m / 41 m (**203%**) | 46% / 39% |
| gatherer | Markas 9 | 1,2 | 4 j 20 m + 1 j 19 m = 5 j 39 m / 3 j 0 m (**188%**) | 2 j 22 m + 1 j 15 m = 3 j 37 m / 3 j 32 m (**103%**) | 43% / 34% |
| gatherer | Markas 10 | 2,5 | 7 j 1 m + 2 j 46 m = 9 j 47 m / 6 j 24 m (**153%**) | 3 j 51 m + 2 j 42 m = 6 j 33 m / 7 j 48 m (**84%**) | 43% / 34% |
| raider | Markas 5 | 0,2 | 38 m + 16 m = 53 m / 30 m (**177%**) | 40 m + 10 m = 50 m / 21 m (**236%**) | 52% / 48% |
| raider | Markas 7 | 0,6 | 2 j 35 m + 43 m = 3 j 18 m / 1 j 28 m (**224%**) | 1 j 52 m + 33 m = 2 j 25 m / 1 j 19 m (**183%**) | 46% / 39% |
| raider | Markas 9 | 1,9 | 4 j 16 m + 2 j 11 m = 6 j 28 m / 4 j 57 m (**131%**) | 4 j 19 m + 2 j 2 m = 6 j 20 m / 5 j 41 m (**111%**) | 43% / 34% |
| raider | Markas 10 | 3,7 | 6 j 57 m + 4 j 5 m = 11 j 3 m / 9 j 25 m (**117%**) | 5 j 47 m + 3 j 57 m = 9 j 44 m / 11 j 19 m (**86%**) | 43% / 34% |

Melewatkan satu misi terkecil tiap hari: sampai Markas 10 sisi bangun gatherer 153%, raider 117% (tonggak tetap sama, jadi hampir tidak berubah).

Stamina dari hadiah: builder 0,0/hari + 12,0 sekali, gatherer 0,0/hari + 12,0 sekali, raider 0,0/hari + 36,0 sekali.

Raider : gatherer (pendapatan luar kota, ramuan stamina = serangan kamp tambahan): Lombok (Markas 5) 1,3 → 1,3, Sumbawa (Markas 7) 1,4 → 1,4, Kaldera Tambora (Markas 9) 1,4 → 1,4.

### Kandidat B sedang (config)

Tonggak 20/40/60/80/100: 2× speed_any_5m · 1× speed_build_15m + 1× res_food_s · 1× speed_train_15m + 1× res_obsidian_s · 2× speed_any_15m + 1× stamina_s · 1× speed_any_1h + 1× chest_ash. Hadiah sekali = config × 1,0.

| Profil | Sampai | Hari game | Bangun: sekali + harian / anggaran kumulatif | Latih + rawat: sekali + harian / anggaran kumulatif | Harian ÷ anggaran harian (bangun / latih+rawat) |
| --- | --- | --- | --- | --- | --- |
| builder | Markas 5 | 0,2 | 1 j 15 m + 4 m = 1 j 19 m / 30 m (**263%**) | 50 m + 4 m = 53 m / 21 m (**253%**) | 14% / 17% |
| builder | Markas 7 | 0,6 | 5 j 8 m + 12 m = 5 j 20 m / 1 j 28 m (**362%**) | 2 j 12 m + 11 m = 2 j 23 m / 1 j 19 m (**181%**) | 13% / 13% |
| builder | Markas 9 | 1,9 | 8 j 23 m + 39 m = 9 j 2 m / 4 j 57 m (**183%**) | 4 j 27 m + 38 m = 5 j 6 m / 5 j 41 m (**90%**) | 13% / 10% |
| builder | Markas 10 | 3,7 | 13 j 44 m + 1 j 15 m = 14 j 59 m / 9 j 25 m (**159%**) | 7 j 24 m + 1 j 14 m = 8 j 38 m / 11 j 19 m (**76%**) | 13% / 10% |
| gatherer | Markas 5 | 0,1 | 1 j 15 m + 7 m = 1 j 22 m / 12 m (**682%**) | 50 m + 4 m = 54 m / 8 m (**644%**) | 55% / 52% |
| gatherer | Markas 7 | 0,3 | 5 j 11 m + 23 m = 5 j 34 m / 45 m (**742%**) | 2 j 14 m + 18 m = 2 j 32 m / 41 m (**369%**) | 49% / 43% |
| gatherer | Markas 9 | 1,2 | 8 j 40 m + 1 j 23 m = 10 j 4 m / 3 j 0 m (**335%**) | 4 j 45 m + 1 j 21 m = 6 j 6 m / 3 j 32 m (**173%**) | 45% / 37% |
| gatherer | Markas 10 | 2,5 | 14 j 2 m + 2 j 55 m = 16 j 57 m / 6 j 24 m (**265%**) | 7 j 41 m + 2 j 56 m = 10 j 37 m / 7 j 48 m (**136%**) | 45% / 37% |
| raider | Markas 5 | 0,2 | 1 j 15 m + 17 m = 1 j 32 m / 30 m (**304%**) | 1 j 20 m + 11 m = 1 j 31 m / 21 m (**429%**) | 55% / 52% |
| raider | Markas 7 | 0,6 | 5 j 11 m + 45 m = 5 j 56 m / 1 j 28 m (**403%**) | 3 j 44 m + 36 m = 4 j 20 m / 1 j 19 m (**328%**) | 49% / 43% |
| raider | Markas 9 | 1,9 | 8 j 33 m + 2 j 18 m = 10 j 51 m / 4 j 57 m (**220%**) | 8 j 37 m + 2 j 12 m = 10 j 50 m / 5 j 41 m (**190%**) | 45% / 37% |
| raider | Markas 10 | 3,7 | 13 j 55 m + 4 j 19 m = 18 j 14 m / 9 j 25 m (**194%**) | 11 j 34 m + 4 j 17 m = 15 j 51 m / 11 j 19 m (**140%**) | 45% / 37% |

Melewatkan satu misi terkecil tiap hari: sampai Markas 10 sisi bangun gatherer 265%, raider 194% (tonggak tetap sama, jadi hampir tidak berubah).

Stamina dari hadiah: builder 0,0/hari + 24,0 sekali, gatherer 24,0/hari + 24,0 sekali, raider 24,0/hari + 72,0 sekali.

Raider : gatherer (pendapatan luar kota, ramuan stamina = serangan kamp tambahan): Lombok (Markas 5) 1,3 → 1,4, Sumbawa (Markas 7) 1,4 → 1,5, Kaldera Tambora (Markas 9) 1,4 → 1,5.

### Kandidat C longgar

Tonggak 20/40/60/80/100: 1× speed_any_15m · 1× speed_build_1h · 1× speed_train_1h + 1× stamina_s · 1× speed_any_1h · 1× speed_any_3h + 1× chest_ember. Hadiah sekali = config × 2,0.

| Profil | Sampai | Hari game | Bangun: sekali + harian / anggaran kumulatif | Latih + rawat: sekali + harian / anggaran kumulatif | Harian ÷ anggaran harian (bangun / latih+rawat) |
| --- | --- | --- | --- | --- | --- |
| builder | Markas 5 | 0,2 | 2 j 30 m + 14 m = 2 j 44 m / 30 m (**544%**) | 1 j 40 m + 13 m = 1 j 52 m / 21 m (**532%**) | 46% / 61% |
| builder | Markas 7 | 0,6 | 10 j 16 m + 40 m = 10 j 56 m / 1 j 28 m (**743%**) | 4 j 24 m + 38 m = 5 j 2 m / 1 j 19 m (**382%**) | 45% / 44% |
| builder | Markas 9 | 1,9 | 16 j 45 m + 2 j 12 m = 18 j 57 m / 4 j 57 m (**383%**) | 8 j 55 m + 2 j 11 m = 11 j 5 m / 5 j 41 m (**195%**) | 44% / 35% |
| builder | Markas 10 | 3,7 | 27 j 29 m + 4 j 11 m = 31 j 39 m / 9 j 25 m (**336%**) | 14 j 48 m + 4 j 10 m = 18 j 58 m / 11 j 19 m (**168%**) | 44% / 35% |
| gatherer | Markas 5 | 0,1 | 2 j 30 m + 19 m = 2 j 49 m / 12 m (**1.409%**) | 1 j 40 m + 12 m = 1 j 52 m / 8 m (**1.332%**) | 154% / 148% |
| gatherer | Markas 7 | 0,3 | 10 j 22 m + 1 j 4 m = 11 j 26 m / 45 m (**1.527%**) | 4 j 28 m + 52 m = 5 j 20 m / 41 m (**774%**) | 139% / 119% |
| gatherer | Markas 9 | 1,2 | 17 j 21 m + 3 j 59 m = 21 j 20 m / 3 j 0 m (**710%**) | 9 j 29 m + 3 j 46 m = 13 j 16 m / 3 j 32 m (**376%**) | 129% / 103% |
| gatherer | Markas 10 | 2,5 | 28 j 4 m + 8 j 22 m = 36 j 26 m / 6 j 24 m (**569%**) | 15 j 23 m + 8 j 9 m = 23 j 32 m / 7 j 48 m (**302%**) | 129% / 103% |
| raider | Markas 5 | 0,2 | 2 j 30 m + 47 m = 3 j 17 m / 30 m (**653%**) | 2 j 40 m + 31 m = 3 j 11 m / 21 m (**903%**) | 154% / 148% |
| raider | Markas 7 | 0,6 | 10 j 22 m + 2 j 8 m = 12 j 29 m / 1 j 28 m (**848%**) | 7 j 28 m + 1 j 40 m = 9 j 9 m / 1 j 19 m (**693%**) | 139% / 119% |
| raider | Markas 9 | 1,9 | 17 j 6 m + 6 j 36 m = 23 j 42 m / 4 j 57 m (**479%**) | 17 j 14 m + 6 j 9 m = 23 j 23 m / 5 j 41 m (**411%**) | 129% / 103% |
| raider | Markas 10 | 3,7 | 27 j 49 m + 12 j 23 m = 40 j 12 m / 9 j 25 m (**427%**) | 23 j 8 m + 11 j 56 m = 35 j 3 m / 11 j 19 m (**310%**) | 129% / 103% |

Melewatkan satu misi terkecil tiap hari: sampai Markas 10 sisi bangun gatherer 569%, raider 427% (tonggak tetap sama, jadi hampir tidak berubah).

Stamina dari hadiah: builder 24,0/hari + 48,0 sekali, gatherer 24,0/hari + 48,0 sekali, raider 24,0/hari + 144,0 sekali.

Raider : gatherer (pendapatan luar kota, ramuan stamina = serangan kamp tambahan): Lombok (Markas 5) 1,3 → 1,4, Sumbawa (Markas 7) 1,4 → 1,5, Kaldera Tambora (Markas 9) 1,4 → 1,5.

### Kemajuan: waktu ke Markas 6 dan 10

| Profil | Acuan (cadangan 11E rata) | A hemat | B sedang (config) | C longgar | Selisih Markas 10 (A / B / C) |
| --- | --- | --- | --- | --- | --- |
| builder | 7 j 59 m / 88 j 59 m | 7 j 59 m / 90 j 5 m | 7 j 59 m / 88 j 52 m | 7 j 59 m / 83 j 11 m | +1,2% / −0,1% / −6,5% |
| gatherer | 4 j 1 m / 60 j 28 m | 4 j 1 m / 61 j 24 m | 4 j 1 m / 58 j 34 m | 4 j 1 m / 53 j 32 m | +1,5% / −3,1% / −11,5% |
| raider | 7 j 59 m / 88 j 59 m | 7 j 59 m / 87 j 26 m | 7 j 59 m / 86 j 56 m | 7 j 59 m / 79 j 19 m | −1,7% / −2,3% / −10,9% |

Acuan = skenario c 11B-2 (sumber 11B + cadangan 11E sebagai percepatan bangun rata per hari), dengan Pasar dan pengikut quest seperti laporan 11E-1. Kandidat = sumber 11B + item harian sisi bangun profil itu (semua misi) + hadiah Bab dan quest saat Markas menyelesaikan Bab. Raider disimulasikan sebagai kota saja (pendapatan kamp di luar simulasi kemajuan).

### Bacaan dan rekomendasi

- Hitungan nominal (detik percepatan) dan efek (simulasi kemajuan) berbeda: hadiah sekali datang menumpuk di awal, saat tahap masih pendek, dan sebagian percepatan disimpan (aturan tanpa boros) atau tidak mempercepat karena kemajuan tertahan sumber daya. Efek pada Markas 10: A −1,7% s.d. +1,5%, B −3,1% s.d. −0,1%, C (hadiah sekali 2× config) −11,5% s.d. −6,5% dibanding acuan.
- Simulasi kemajuan berderau di sekitar B: hadiah sekali × 0,9 / 1,0 / 1,1 memberi −3,1% s.d. +0,2% (tidak monoton, karena urutan antrean berubah per langkah). Selisih di dalam rentang itu dianggap sama dengan acuan.
- Hadiah sekali dua kali lipat (C, kira-kira angka sementara 11E-1/11E-2) membuat Markas 10 jelas lebih cepat dari anggaran yang diasumsikan sejak 11B-2.
- **Dipilih: B sedang (keputusan 2026-12-12, sekarang di config).** Kemajuannya sama dengan acuan (cadangan 11E penuh yang sudah dipakai di laporan 11B-2, 11D, dan 11E-1), tonggak harian raider/gatherer memakai gatherer 45%, raider 45% anggaran bangun harian, dan ramuan stamina harian menjaga raider : gatherer di pita 11C (≤ 1,5). Hadiah sekali dibagi dua per item dari angka sementara (durasi percepatan dan jumlah paket dibagi dua, Peti Bara menjadi Peti Ash Walker; item tunggal yang tidak bisa dibagi tetap). Catatan: secara nominal kumulatif B tetap di atas anggaran (tabel di atas); A adalah pilihan kalau anggaran nominal yang dipegang.

Penyintas dari hadiah Bab: 2 selama Bab 1–6 (Bab 3 dan Bab 5), tidak ada di tonggak harian atau Pencapaian, jadi manfaat Penyintas dan porsi Pasar dari 11C/11D tidak berubah berarti.


## Fase 11E-1: pengikut quest vs pengikut saran

Pengikut quest mengikuti kartu saran (pelacak menyorot quest yang dimajukan kartu teratas), dan saat tidak ada kartu yang bisa dimulai ia memakai slot yang menganggur untuk quest bangunan yang tidak ditawarkan kartu (tombol "Pergi"). Quest hitungan (kamp, kumpul, latih) dianggap selesai bersamaan. Keduanya dengan Pasar config, skenario c 11B-2. Sasaran: paling lambat 2% ke Markas 6, 8, dan 10. Hadiah quest belum dihitung (11E-3).

| Kasus | Pengikut saran Markas 6 / 8 / 10 | Pengikut quest | Selisih (+ = lebih lambat) |
| --- | --- | --- | --- |
| kota saja | 7 j 55 m / 23 j 53 m / 88 j 39 m | 7 j 59 m / 24 j 22 m / 88 j 59 m | +0,7% / +2,0% / +0,4% |
| kota saja + Penyintas | 7 j 42 m / 22 j 44 m / 77 j 23 m | 7 j 49 m / 23 j 10 m / 76 j 12 m | +1,6% / +1,9% / −1,5% |
| kota + kumpul | 4 j 0 m / 14 j 19 m / 60 j 27 m | 4 j 1 m / 14 j 21 m / 60 j 28 m | +0,6% / +0,2% / +0,0% |
| kota + kumpul + Penyintas | 4 j 13 m / 14 j 28 m / 59 j 33 m | 4 j 16 m / 14 j 32 m / 59 j 13 m | +1,4% / +0,6% / −0,6% |

### v1.1.1: Rumah Sakit dan batas 2%

Sampai v1.1.0 simulasi ini tidak bisa membangun Rumah Sakit, jadi biaya misi "Rumah Sakit lv6" (Bab 4) tidak pernah terlihat. Setelah terlihat, misi itu melewati batas 2% di Markas 8, jadi diturunkan ke lv3 (keputusan 2026-12-25). Kasus tanpa Penyintas berhenti di Bab 1 (misi "Penyintas bekerja"), jadi tidak ikut mengukur ini.

| Daftar misi | kota saja + Penyintas: Markas 6 / 8 / 10 | kota + kumpul + Penyintas: Markas 6 / 8 / 10 |
| --- | --- | --- |
| **Dipilih (config sekarang):** Rumah Sakit lv3 wajib di Bab 4 | +1,6% / +1,9% / −1,5% | +1,4% / +0,6% / −0,6% |
| Sebelumnya: Rumah Sakit lv6 wajib | +1,6% / +6,1% / +1,9% | +1,4% / +4,2% / −0,1% |
| Tidak dipilih: Rumah Sakit lv6 menjadi opsional | +1,6% / +0,8% / −1,3% | +1,4% / +0,1% / −0,6% |

Temuan saat menyusun Bab: (1) kalau pengikut mendahulukan kartu quest di atas kartu saran yang skornya lebih tinggi (mis. Markas sebelum plot baru atau Pondok), Markas 6 sampai 24% lebih lambat; karena itu pelacak menyorot quest kartu teratas dulu, lalu quest aktivitas, baru quest bangunan lain. (2) "Gudang lv4" di Bab 2 menarik Gudang mendahului Markas (Markas 6 +5–6%); diganti "Gudang lv3".

## Fase 11D: Pasar Bara

Simulasi kota skenario c 11B-2 (aturan antrean nyata, item percepatan) dengan Penyintas kandidat C, pemain rajin per profil. Pasar dibangun begitu plotnya terbuka lalu dijaga di Markas − 2. Saat pilihan berikutnya menunggu sumber daya, pemain menukar jumlah minimum dari kelebihan terbesar (nilai), menyisakan biaya pilihan itu dan Markas berikutnya, dalam kuota hari game dan kapasitas Gudang (rumus `checkTrade` shared). Raider mendapat hadiah kamp per jam (isi ulang stamina ÷ biaya serang × hadiah kamp level profil 11C), sehingga acuan 11C di bagian ini untuk raider sudah memuat hadiah kamp. Acuan 11B-2 = tanpa Penyintas, tanpa Pasar.

### Kandidat

|  | Markas pembuka | Nilai dasar (Pangan / Obsidian / Sulfur / Geotermal) | Biaya lv1 → lv10 | Kuota/hari game lv1 → lv10 (nilai) |
| --- | --- | --- | --- | --- |
| **Konservatif** | 5 | (C) geometris A·B: 1,00 / 0,78 / 0,71 / 3,07 | 40% → 25% | 2.500 → 50.000 |
| **Sedang** | 5 | (D) geometris A·C: 1,00 / 0,74 / 1,50 / 8,30 | 30% → 15% | 4.000 → 80.000 |
| **Longgar** | 4 | (A) harga produksi: 1,00 / 0,70 / 3,18 / 22,55 | 25% → 10% | 6.000 → 140.000 |

Config sekarang (= Sedang): Markas pembuka 5, nilai 1,00 / 0,74 / 1,50 / 8,30, biaya 30% → 15%, kuota 4.000 → 80.000.

### Temuan utama: aturan tukar

Rencana yang disetujui (bagian 4) hanya menyarankan tukar kalau tujuan menunggu **satu** sumber daya. Di jalur pemain rajin, Markas dan bangunan produksi hampir selalu kekurangan Pangan **dan** Obsidian sekaligus, jadi aturan itu jarang terpakai di kandidat mana pun. Pembanding "penghambat" (what-if) menukar untuk sumber daya dengan tunggu terlama walaupun sumber daya lain juga kurang (sisanya tetap ditunggu).

| Kandidat | Aturan | builder (kota saja): Markas 10 vs 11C · porsi Pasar · tunggu Pangan | gatherer (kota + kumpul): Markas 10 vs 11C · porsi Pasar · tunggu Pangan | raider (kota + hadiah kamp): Markas 10 vs 11C · porsi Pasar · tunggu Pangan |
| --- | --- | --- | --- | --- |
| Konservatif | satu sumber daya (rencana) | +1,6% · Pasar 2% · Pangan 84% | −0,6% · Pasar 0% · Pangan 55% | −0,3% · Pasar 0% · Pangan 49% |
| Konservatif | penghambat (dipilih) | +4,7% · Pasar 4% · Pangan 83% | −0,7% · Pasar 3% · Pangan 64% | −0,3% · Pasar 1% · Pangan 49% |
| Sedang | satu sumber daya (rencana) | +1,3% · Pasar 2% · Pangan 86% | −0,6% · Pasar 0% · Pangan 55% | −0,3% · Pasar 0% · Pangan 49% |
| Sedang | penghambat (dipilih) | +9,5% · Pasar 10% · Pangan 64% | +3,3% · Pasar 9% · Pangan 61% | +2,1% · Pasar 3% · Pangan 23% |
| Longgar | satu sumber daya (rencana) | +1,5% · Pasar 2% · Pangan 92% | −0,7% · Pasar 0% · Pangan 54% | −0,3% · Pasar 0% · Pangan 49% |
| Longgar | penghambat (dipilih) | +17,2% · Pasar 17% · Pangan 56% | +5,3% · Pasar 11% · Pangan 58% | +2,1% · Pasar 5% · Pangan 78% |

Akibatnya: dengan aturan satu sumber daya, sasaran "Pangan 50–65% waktu tunggu" tidak tercapai oleh kandidat mana pun, karena Pasar hampir tidak dipakai. Tabel di bawah memakai aturan **penghambat**, yang dipilih 2026-11-26. `suggestTrade` (shared, dipakai kartu, panel, bot, dan simulasi pengikut) sudah diubah: tujuan boleh kurang lebih dari satu sumber daya, tukar menutup penuh kekurangan sumber daya penghambat (tunggu terlama menurut produksi per jam, `scarcestResource`), dan tetap tidak menjual biaya tujuan dan tujuan sesudahnya.

### Markas 6 dan 10 per profil (aturan penghambat)

| Profil | Varian | Markas 6 | Markas 10 | Markas 10 vs 11B-2 | Markas 10 vs 11C | Tukar | Porsi pendapatan lewat Pasar |
| --- | --- | --- | --- | --- | --- | --- | --- |
| builder (kota saja) | acuan 11B-2 | 8,2 j | 91,4 j | — | — | — | — |
| builder (kota saja) | acuan 11C | 8,0 j | 84,8 j | +7,2% | — | — | — |
| builder (kota saja) | Konservatif | 7,9 j | 80,8 j | +11,5% | +4,7% | 39 | 4% |
| builder (kota saja) | Sedang | 7,6 j | 76,8 j | +16,0% | +9,5% | 70 | 10% |
| builder (kota saja) | Longgar | 6,8 j | 70,3 j | +23,1% | +17,2% | 106 | 17% |
| gatherer (kota + kumpul) | acuan 11B-2 | 4,0 j | 61,2 j | — | — | — | — |
| gatherer (kota + kumpul) | acuan 11C | 4,0 j | 61,3 j | −0,1% | — | — | — |
| gatherer (kota + kumpul) | Konservatif | 4,1 j | 61,7 j | −0,8% | −0,7% | 33 | 3% |
| gatherer (kota + kumpul) | Sedang | 4,0 j | 59,2 j | +3,2% | +3,3% | 51 | 9% |
| gatherer (kota + kumpul) | Longgar | 3,8 j | 58,0 j | +5,2% | +5,3% | 86 | 11% |
| raider (kota + hadiah kamp) | acuan 11B-2 | 3,5 j | 61,4 j | — | — | — | — |
| raider (kota + hadiah kamp) | acuan 11C | 2,4 j | 53,6 j | +12,7% | — | — | — |
| raider (kota + hadiah kamp) | Konservatif | 2,3 j | 53,8 j | +12,4% | −0,3% | 16 | 1% |
| raider (kota + hadiah kamp) | Sedang | 2,1 j | 52,5 j | +14,5% | +2,1% | 28 | 3% |
| raider (kota + hadiah kamp) | Longgar | 2,1 j | 52,5 j | +14,6% | +2,1% | 31 | 5% |

### Porsi waktu tunggu per sumber daya

Sumber daya penghambat = yang paling lama ditunggu untuk pilihan yang sedang ditunggu.

| Profil | Varian | Pangan | Obsidian | Sulfur | Geotermal |
| --- | --- | --- | --- | --- | --- |
| builder (kota saja) | acuan 11C | 87% | 13% | 0% | 0% |
| builder (kota saja) | Konservatif | 83% | 16% | 2% | 0% |
| builder (kota saja) | Sedang | 64% | 29% | 7% | 0% |
| builder (kota saja) | Longgar | 56% | 35% | 8% | 0% |
| gatherer (kota + kumpul) | acuan 11C | 55% | 43% | 0% | 2% |
| gatherer (kota + kumpul) | Konservatif | 64% | 34% | 2% | 0% |
| gatherer (kota + kumpul) | Sedang | 61% | 38% | 2% | 0% |
| gatherer (kota + kumpul) | Longgar | 58% | 26% | 1% | 15% |
| raider (kota + hadiah kamp) | acuan 11C | 19% | 81% | 0% | 0% |
| raider (kota + hadiah kamp) | Konservatif | 49% | 51% | 0% | 0% |
| raider (kota + hadiah kamp) | Sedang | 23% | 77% | 0% | 0% |
| raider (kota + hadiah kamp) | Longgar | 78% | 22% | 0% | 0% |

### Raider : gatherer

Pendapatan dari luar kota per jam game (profil 11B-1c varian B = config sekarang: hadiah kamp bersih setelah korban dalam batas stamina, semua march mengumpulkan; sasaran 11B-1c 1–1,5×), dalam unit dan dinilai dengan nilai dasar kandidat (hadiah kamp menurut campurannya, kumpul dibagi rata ke sumber daya tahapnya). Pasar tidak menambah pendapatan dari luar; ia mengubah nilainya karena unit bisa ditukar. Penyintas per hari dari simulasi kota sampai Markas 10 (kedatangan alami + dari aktivitas).

| Tahap | Pendapatan luar: rasio unit (tanpa Pasar) | Rasio nilai Konservatif | Rasio nilai Sedang | Rasio nilai Longgar |
| --- | --- | --- | --- | --- |
| Lombok (Markas 5) | 1,32 | 1,44 | 1,38 | 1,36 |
| Sumbawa (Markas 7) | 1,42 | 1,10 | 0,86 | 0,72 |
| Kaldera Tambora (Markas 9) | 1,42 | 1,10 | 0,86 | 0,72 |

| Varian | Penyintas gatherer/hari | Penyintas raider/hari | Rasio |
| --- | --- | --- | --- |
| acuan 11C | 6,7 | 6,7 | 1,01 |
| Konservatif | 6,6 | 6,7 | 1,01 |
| Sedang | 6,9 | 6,9 | 1,00 |
| Longgar | 6,6 | 6,9 | 1,04 |

### Manfaat Penyintas dengan dan tanpa Pasar

Manfaat = produksi dengan pekerja ÷ tanpa pekerja − 1, rata-rata menurut waktu sampai Markas 10 (ukuran 11C). "Tersisa" = manfaat dengan Pasar ÷ tanpa Pasar. Di bawahnya: Markas 10 lebih cepat dengan Penyintas dibanding tanpa Penyintas (Pasar sama).

| Profil | Tanpa Pasar | Konservatif | Sedang | Longgar |
| --- | --- | --- | --- | --- |
| builder (kota saja) | +6,0% · Markas 10 +7,2% | +6,1% (tersisa 101%) · Markas 10 +12,0% | +6,1% (tersisa 101%) · Markas 10 +14,8% | +6,1% (tersisa 102%) · Markas 10 +20,4% |
| gatherer (kota + kumpul) | +7,8% · Markas 10 −0,1% | +7,8% (tersisa 100%) · Markas 10 −0,2% | +7,6% (tersisa 97%) · Markas 10 +4,1% | +7,6% (tersisa 96%) · Markas 10 +2,6% |
| raider (kota + hadiah kamp) | +7,3% · Markas 10 +12,7% | +7,5% (tersisa 102%) · Markas 10 +13,3% | +7,4% (tersisa 101%) · Markas 10 +18,2% | +7,0% (tersisa 95%) · Markas 10 +13,3% |

### Nilai kumpul dan berburu kamp per jam

Unit per jam game dan nilainya dengan nilai dasar tiap kandidat (satuan nilai Pangan). Pasar tidak mengubah jumlahnya; yang berubah adalah berapa Pangan yang bisa didapat darinya.

| Tahap | Kumpul unit/jam | Kumpul nilai/jam (K / S / L) | Kamp unit/jam | Kamp nilai/jam (K / S / L) |
| --- | --- | --- | --- | --- |
| Markas 4 | 3.048 | 2.530 / 3.292 / 4.958 | 12.000 | 10.893 / 13.563 / 20.122 |
| Markas 6 | 4.225 | 5.872 / 12.188 / 28.970 | 24.706 | 26.657 / 43.167 / 86.360 |
| Markas 8 | 4.225 | 5.872 / 12.188 / 28.970 | 24.706 | 26.657 / 43.167 / 86.360 |
| Markas 10 | 4.225 | 5.872 / 12.188 / 28.970 | 26.779 | 28.879 / 46.772 / 93.586 |

### Sasaran brief

| Kandidat | Aturan | Markas 10 ≤ 10% lebih cepat dari 11C (terbesar) | Pangan 50–65% tunggu (min–maks profil) | Pasar ≤ 15% pendapatan (terbesar) | Raider : gatherer pendapatan luar, nilai (info, lihat catatan) | Raider : gatherer Penyintas/hari 0,8–1,2 | Manfaat Penyintas tersisa ≥ 70% (terkecil) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Konservatif | satu | ✓ +1,6% | ✗ 49%–84% | ✓ 2% | 1,10–1,44 | ✓ 1,01 | ✓ 99% |
| Konservatif | penghambat | ✓ +4,7% | ✗ 49%–83% | ✓ 4% | 1,10–1,44 | ✓ 1,01 | ✓ 100% |
| Sedang | satu | ✓ +1,3% | ✗ 49%–86% | ✓ 2% | 0,86–1,38 | ✓ 1,01 | ✓ 99% |
| Sedang | penghambat | ✓ +9,5% | ✗ 23%–64% | ✓ 10% | 0,86–1,38 | ✓ 1,00 | ✓ 97% |
| Longgar | satu | ✓ +1,5% | ✗ 49%–92% | ✓ 2% | 0,72–1,36 | ✓ 1,01 | ✓ 99% |
| Longgar | penghambat | ✗ +17,2% | ✗ 56%–78% | ✗ 17% | 0,72–1,36 | ✓ 1,04 | ✓ 95% |

### Catatan dan rekomendasi

- **Aturan tukar menentukan hasil lebih dari angka kandidat.** Dengan aturan satu sumber daya (rencana), Pasar memberi paling banyak 2% pendapatan dan waktu tunggu Pangan builder tetap ±85%, di kandidat mana pun.
- **Raider : gatherer pendapatan.** Dalam unit, rasionya 1,32–1,42 dan tidak diubah Pasar (Pasar tidak menambah pendapatan dari luar). Angka ini memenuhi sasaran 11B-1c (1–1,5×) tetapi di atas 0,8–1,2 dari brief 11D; sudah begitu sebelum 11D, jadi tidak diubah di sini. Dinilai dengan nilai dasar, rasio turun di Sumbawa/Tambora karena kumpul tahap itu memuat Sulfur dan Geotermal yang bernilai tinggi: Pasar membuat kumpul lebih berharga dibanding kamp. Penyintas per hari tetap seimbang (≈ 1,0).
- **Kumpul untuk dijual.** Dengan nilai (D) atau (A), satu jam kumpul Geotermal bernilai jauh lebih banyak dari Pangan. Yang membatasi adalah kuota harian (lv10 Sedang: 80.000 nilai per hari game ≈ 9.600 Geotermal). Kuota adalah pengaman utama terhadap "kumpul lalu jual".
- **Pengikut saran** (kartu Pasar + kartu tukar `suggestTrade`): lihat bagian "Saran upgrade". Dengan Pasar, pengikut bisa sedikit lebih lambat dari pemain rajin (paling buruk kota + kumpul + Penyintas Markas 6 ≈ +5%); batasnya diterima 2026-11-26.

**Dipilih 2026-11-26: Sedang dengan aturan penghambat (sekarang di config; tukar selalu menutup penuh kekurangan sumber daya penghambat).** Saat dipilih, satu-satunya kombinasi yang memenuhi semua sasaran angka. Dengan angka sekarang: Markas 10 paling banyak +9,5% dari 11C (≤ 10%), Pangan builder 64% dan gatherer 61% waktu tunggu (50–65%), raider 23% (di luar sasaran sejak campuran hadiah kamp 11F, 2026-12-23: raider lebih banyak menunggu Obsidian; simulasi lengkap ada di bagian "Fase 11F"), Pasar paling banyak 10% pendapatan (≤ 15%), Penyintas raider : gatherer 1,00, manfaat Penyintas tersisa ≥ 97%. Konservatif hampir tidak terasa (Pangan builder tetap 83%); Longgar melewati batas Markas 10 dan porsi Pasar. Kalau aturan satu sumber daya dipertahankan, angka kandidat praktis tidak berpengaruh; pilih Konservatif agar perubahan ekonomi minimal.


## Fase 11C-UI: Saran upgrade (pengikut saran vs pemain rajin)

Pengikut saran memakai `recommendUpgrades` dan `pickSuggestion` dari shared, persis seperti kartu di HUD dan bot builder: dari atas ke bawah, hanya kartu yang skornya setara atau di atas Markas berikutnya (kartu di bawahnya baru boleh saat Markas sedang dibangun dan selesai sebelum Markas). Kartu yang belum terjangkau ditunggu kalau kekurangannya tertutup produksi (dan kumpul) dalam 2 jam; kalau lebih lama, kartu berikutnya didahulukan. Pemain rajin = urutan simulasi ini (plot produksi baru, instans yang tertinggal, lalu Markas; Pondok lebih dulu begitu kedatangan alami berhenti). Skenario c 11B-2 (dua antrean, item percepatan), dengan Pasar Bara (11D). Tanda + = pengikut lebih cepat.

| Kasus | Pemain rajin Markas 6 / 8 / 10 | Pengikut saran | Selisih |
| --- | --- | --- | --- |
| kota saja | 7 j 59 m / 24 j 36 m / 90 j 7 m | 7 j 55 m / 23 j 53 m / 88 j 39 m | +0,8% / +2,9% / +1,6% |
| kota saja + Penyintas | 7 j 35 m / 23 j 19 m / 76 j 48 m | 7 j 42 m / 22 j 44 m / 77 j 23 m | −1,4% / +2,5% / −0,8% |
| kota + kumpul | 4 j 0 m / 14 j 24 m / 61 j 48 m | 4 j 0 m / 14 j 19 m / 60 j 27 m | +0,3% / +0,5% / +2,2% |
| kota + kumpul + Penyintas | 4 j 1 m / 14 j 24 m / 59 j 14 m | 4 j 13 m / 14 j 28 m / 59 j 33 m | −5,1% / −0,4% / −0,5% |

Skor baru (`config/recommend.ts`): Pondok 96, plot baru 95, tertinggal 92, Gudang untuk Markas 91, Markas 90, sumber daya paling kurang 60, slot kerja 40. Skor lama: Gudang 100, Markas 90, plot baru 70, paling kurang 60, slot kerja 40, Pondok 35, tertinggal 20.

Sebelum perbaikan (skor lama dan aturan bot lama: kartu terjangkau pertama, selain Markas dibayar dari sisa setelah biaya Markas; diukur 2026-11-20 saat penelusuran): kota + kumpul Markas 6 / 8 / 10 = 7 j 18 m / 21 j 12 m / 144 j 42 m (pemain rajin 3 j 59 m / 14 j 23 m / 61 j 12 m), kota + kumpul + Penyintas 5 j 48 m / 22 j 6 m / 120 j 36 m, kota saja macet di Markas 7, kota saja + Penyintas Markas 6 di 14 j 36 m (pemain rajin 8 j 1 m) lalu macet. Uji bot TIME_SCALE 60: builder berhenti di Markas 7 (urutan lama bot: Markas 8).

### Penyebab yang ditemukan

- **Markas mendahului produksi.** Dengan skor lama, kartu Markas (90) di atas plot baru (70) dan instans tertinggal (20). Pengikut menaikkan Markas lebih dulu, sehingga produksinya tertinggal dan waktu tunggu sumber daya membengkak (bot 11C-UI: Markas 7, bukan 8). Pemain rajin membangun plot produksi baru dan menyusul instans tertinggal lebih dulu.
- **Kartu Markas yang belum terjangkau kena penalti.** Kekurangan lebih dari 2 jam produksi mengurangi skor 20 poin, jadi Markas (90 → 70) turun di bawah kartu produksi yang terjangkau. Kartu itu lalu memakai slot bangun (berjam-jam) yang ditunggu Markas. Sekarang Markas dan Gudang untuk Markas tidak pernah kena penalti.
- **Kartu di bawah Markas memakai slot dan percepatan.** Aturan tabungan lama (bayar kartu bawah dari sisa setelah biaya Markas) tetap mengisi slot dengan upgrade berjam-jam. Sekarang kartu di bawah Markas menunggu sampai Markas masuk antrean, dan saat Markas dibangun hanya kartu yang selesai lebih dulu yang boleh mulai.
- **Gudang terlalu awal.** Gudang untuk Markas (100) didahulukan jauh sebelum Markas terjangkau, sehingga sumber daya terpakai sebelum produksi menyusul. Sekarang tepat di atas Markas (91).
- Sisa selisih di bawah 0,25% (paling lama beberapa menit waktu game) berasal dari urutan seri: instans setingkat dengan waktu tunggu sama disusun pemain rajin menurut urutan daftarnya, kartu menurut urutan plot. Arah selisihnya berganti-ganti kalau urutan seri diubah.

### Dengan Pasar Bara (Fase 11D)

Sejak 11D semua kasus di tabel memakai Pasar config. Pemain rajin membangun Pasar begitu plotnya terbuka, menjaganya di Markas − 2, dan menukar untuk sumber daya penghambat pilihannya (menyisakan biaya pilihan itu dan Markas berikutnya). Pengikut memakai kartu Pasar (bangun 89, tertinggal lebih dari 2 level dari Markas 92, kuota habis 45) dan kartu tukar `suggestTrade` (menyisakan biaya tujuan DAN langkah sesudahnya). Karena itu pengikut menemukan lebih sedikit yang boleh dijual dan bisa sedikit tertinggal. Batas yang diterima (keputusan 2026-11-26): Markas 10 paling lambat 1%, Markas 6 dan 8 paling lambat 6% dibanding pemain rajin. Tukar sebagian (sebanyak yang muat) membuat pengikut menyusul, tetapi mendorong kandidat Sedang melewati sasaran 11D, jadi tidak dipakai.

## Fase 11C: Penyintas

Simulasi kota skenario c 11B-2 (aturan antrean nyata, item percepatan) ditambah Penyintas (`tools/balance/src/sim/survivors.ts`, rumus sama dengan `formulas/survivors.ts`). Profil: builder (kedatangan alami saja), gatherer (alami + temuan saat kumpul, semua march sepanjang hari), raider (alami + penyelamatan, semua isi ulang stamina di kamp tahapnya). Penugasan memakai `planAutoAssign` dengan prioritas "Paling kurang untuk Markas berikutnya" (sumber daya dengan waktu tunggu terlama untuk biaya Markas berikutnya), dihitung ulang setiap jam waktu game. Strategi a: semua ditugaskan; b: sisakan sepertiga sebagai tukang (+1% kecepatan bangun per orang, maks +10%). Aturan pemain: Pondok dinaikkan (sebelum pilihan lain) begitu kedatangan alami berhenti, paling tinggi Markas − 1. Bonus waktu dikunci saat antrean mulai. Pembanding = skenario c 11B-2 tanpa Penyintas. Tanda + = lebih cepat, − = lebih lambat.

### Angka final (kandidat C, diputuskan 2026-11-18, sudah di config)

Kandidat C menggantikan balance pertama (2026-11-17), yang membuat Penyintas terasa seperti pajak: progres ke Markas 6 dan 10 bisa lebih lambat daripada tanpa Penyintas.

| Angka | Draf rencana | Balance pertama (2026-11-17) | Final C (config) |
| --- | --- | --- | --- |
| Kapasitas Pondok lv1–10 | 4 / 6 / 8 / 10 / 12 / 15 / 18 / 22 / 26 / 30 | 4 / 6 / 8 / 10 / 12 / 15 / 18 / 22 / 26 / 30 | 4 / 6 / 8 / 10 / 12 / 15 / 18 / 22 / 26 / 30 |
| Batas kedatangan alami | 50% kapasitas | sama | 50% kapasitas |
| Kedatangan alami | 1 tiap 3 j 0 m | sama | 1 tiap 3 j 0 m |
| Bonus produksi per pekerja | 10% | 10% | 9% |
| Penyelamatan per kemenangan kamp lv1–8 (per 100 stamina) | 0,04 / 0,04 / 0,07 / 0,14 / 0,25 / 0,36 / 0,50 / 0,60 | sama dengan final | 0,03 (0,75) / 0,03 (0,75) / 0,05 (0,83) / 0,10 (1,00) / 0,19 (1,19) / 0,30 (1,76) / 0,38 (2,00) / 0,45 (2,25) |
| Temuan saat kumpul | min(0,30, muatan ÷ 40.000) | sama dengan final | min(0,30, muatan ÷ 55.000) |
| Biaya Pondok (basis Pangan / Obsidian; total 4 sumber daya) | 150 / 120 (= Barak): lv1 270 / lv5 1.850 / lv6 4.000 / lv8 18.670 / lv10 87.270 | 75 / 60: lv1 140 / lv5 930 / lv6 2.000 / lv8 9.340 / lv10 43.640 | 40 / 30 (±¼ Barak): lv1 70 / lv5 480 / lv6 1.030 / lv8 4.840 / lv10 22.600 |
| Waktu Pondok | lv1 < 1 m, lv6 15 m, lv10 7 j 5 m | tetap | tetap |
| Latih / rawat per pekerja Barak / RS | −5% / −5% | tetap | tetap |
| Tukang menganggur | +1% kecepatan bangun per orang, maks +10% | tetap | tetap |
| Asumsi simulasi | — | Seimbang, Pondok ≤ Markas, b = sisakan 5 | Paling kurang untuk Markas berikutnya, Pondok ≤ Markas − 1, b = sisakan 1/3 |

### Sebelum dan sesudah (lebih cepat ke Markas 6 / Markas 10)

Sasaran C: strategi a 2–8% lebih cepat ke Markas 10 untuk ketiga profil dan tidak pernah lebih lambat ke Markas 6; strategi b tidak lebih buruk dari tanpa Penyintas. Gatherer ±0% diterima: progresnya dibatasi antrean bangun (±65% waktu), bukan sumber daya, jadi produksi tambahan tidak mempercepatnya.

| Profil | Strategi | Balance pertama | Kandidat C | Produksi (rata-rata waktu) |
| --- | --- | --- | --- | --- |
| builder (kota saja) | a | −3% / −6% | +2% / +7% | +7% → +6% |
| builder (kota saja) | b | −5% / −7% | +1% / +5% | +3% → +4% |
| gatherer (kota + kumpul) | a | +0% / −4% | −0% / −0% | +8% → +8% |
| gatherer (kota + kumpul) | b | −1% / −1% | −0% / +0% | +5% → +6% |
| raider (kota saja, hadiah kamp tidak dihitung) | a | −3% / −4% | +2% / +9% | +10% → +8% |
| raider (kota saja, hadiah kamp tidak dihitung) | b | −5% / −5% | +1% / +8% | +7% → +6% |

### Penyebab, langkah demi langkah (strategi a)

| Langkah | Builder Markas 6 / 10 | Gatherer Markas 6 / 10 | Raider Markas 6 / 10 | Produksi b / g / r |
| --- | --- | --- | --- | --- |
| Balance pertama: Seimbang, Pondok ≤ Markas, Pondok 75/60, bonus 10% | −3% / −6% | +0% / −4% | −3% / −4% | +7% / +8% / +10% |
| + Pondok ≤ Markas − 1 | −3% / −3% | +0% / −1% | −3% / −1% | +6% / +8% / +9% |
| + prioritas "Paling kurang untuk Markas berikutnya" | −0% / +7% | −1% / −0% | −0% / +8% | +7% / +9% / +9% |
| + Pondok 40/30 (±¼ Barak) | +2% / +8% | −0% / −0% | +2% / +10% | +7% / +9% / +9% |
| + bonus 9% = kandidat C | +2% / +7% | −0% / −0% | +2% / +9% | +6% / +8% / +8% |
| Kandidat C, tetapi penugasan Seimbang | −1% / −3% | +1% / −0% | −1% / +1% | +5% / +7% / +8% |

### Sumber per tahap (laju di bawah kapasitas)

Sasaran: separuh atas kapasitas (di atas batas alami) terisi dalam ±1–2 hari bermain aktif, raider ÷ gatherer 0,8–1,2. Pondok tiap tahap diasumsikan Markas − 1.

| Tahap | Raider | Gatherer | Raider ÷ gatherer | Alami mengisi separuh bawah |
| --- | --- | --- | --- | --- |
| Markas 5 (Pondok lv4, separuh atas 5) | 2,40/hari → 2,08 hari (kamp lv3) | 2,66/hari → 1,88 hari | 0,90 | 15 j |
| Markas 7 (Pondok lv6, separuh atas 8) | 5,08/hari → 1,57 hari (kamp lv6) | 5,53/hari → 1,45 hari | 0,92 | 21 j |
| Markas 9 (Pondok lv8, separuh atas 11) | 5,76/hari → 1,91 hari (kamp lv7) | 5,53/hari → 1,99 hari | 1,04 | 33 j |

Draf rencana untuk pembanding:

| Tahap | Raider | Gatherer | Raider ÷ gatherer | Alami mengisi separuh bawah |
| --- | --- | --- | --- | --- |
| Markas 5 (Pondok lv4, separuh atas 5) | 3,36/hari → 1,49 hari (kamp lv3) | 3,66/hari → 1,37 hari | 0,92 | 15 j |
| Markas 7 (Pondok lv6, separuh atas 8) | 6,10/hari → 1,31 hari (kamp lv6) | 7,60/hari → 1,05 hari | 0,80 | 21 j |
| Markas 9 (Pondok lv8, separuh atas 11) | 7,58/hari → 1,45 hari (kamp lv7) | 7,60/hari → 1,45 hari | 1,00 | 33 j |

### Progres, produksi, dan penolakan (kandidat C)

| Profil | Strategi | Markas 5 | Markas 6 | Markas 10 | Produksi (rata-rata waktu) | Masuk: alami / kegiatan | Ditolak (Pondok penuh) | Pondok, Penyintas di Markas 6 | di Markas 10 | Tunggu antrean: 11B-2 → 11C |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| builder (kota saja) | a (semua ditugaskan) | 4 j 26 m (+6%) | 8 j 1 m (+2%) | 84 j 51 m (+7%) | +6% | 9 / 0 | 0 dari 0 (0%) | lv4, 4 (4 kerja) | lv8, 11 (11 kerja) | 38% → 45% |
| builder (kota saja) | b (sisakan 1/3 sebagai tukang) | 4 j 26 m (+6%) | 8 j 5 m (+1%) | 86 j 42 m (+5%) | +4% | 9 / 0 | 0 dari 0 (0%) | lv4, 4 (3 kerja) | lv8, 11 (8 kerja) | 38% → 41% |
| gatherer (kota + kumpul) | a (semua ditugaskan) | 1 j 52 m (+0%) | 4 j 0 m (−0%) | 61 j 15 m (−0%) | +8% | 4 / 13 | 0 dari 13 (0%) | lv3, 3 (3 kerja) | lv8, 19 (19 kerja) | 65% → 66% |
| gatherer (kota + kumpul) | b (sisakan 1/3 sebagai tukang) | 1 j 52 m (+0%) | 3 j 59 m (−0%) | 61 j 3 m (+0%) | +6% | 4 / 13 | 0 dari 13 (0%) | lv3, 3 (2 kerja) | lv8, 19 (13 kerja) | 65% → 65% |
| raider (kota saja, hadiah kamp tidak dihitung) | a (semua ditugaskan) | 4 j 26 m (+6%) | 8 j 1 m (+2%) | 83 j 26 m (+9%) | +8% | 3 / 17 | 0 dari 17 (0%) | lv4, 4 (4 kerja) | lv8, 22 (22 kerja) | 38% → 45% |
| raider (kota saja, hadiah kamp tidak dihitung) | b (sisakan 1/3 sebagai tukang) | 4 j 26 m (+6%) | 8 j 5 m (+1%) | 84 j 0 m (+8%) | +6% | 3 / 17 | 0 dari 17 (0%) | lv4, 4 (3 kerja) | lv8, 22 (15 kerja) | 38% → 41% |

Acuan 11B-2 skenario c: Markas 6 3 j 59 m kota + kumpul; Markas 10 3,81 hari kota saja dan 2,55 hari kota + kumpul.

### "Atur ulang otomatis" (11C-2)

Asumsi C menghitung ulang penugasan setiap jam. Opsi game "Atur ulang otomatis" menghitung ulang hanya saat Penyintas bertambah, Markas naik level, atau bangunan dengan slot kerja selesai di-upgrade. Simulasi yang sama dengan pemicu itu:

| Profil | Strategi | Tiap jam (asumsi C) | Saat kejadian (opsi game) |
| --- | --- | --- | --- |
| builder (kota saja) | a | +2% / +7% | +2% / +7% |
| builder (kota saja) | b | +1% / +5% | +1% / +5% |
| gatherer (kota + kumpul) | a | −0% / −0% | −0% / −0% |
| gatherer (kota + kumpul) | b | −0% / +0% | −0% / +0% |
| raider (kota saja, hadiah kamp tidak dihitung) | a | +2% / +9% | +2% / +9% |
| raider (kota saja, hadiah kamp tidak dihitung) | b | +1% / +8% | +1% / +8% |

Selisih terbesar 0,20 poin persen: hasil opsi ini sama dengan asumsi C, jadi tidak perlu simulasi baru.

### Temuan

- **Penyebab utama "pajak": penugasan Seimbang menyebar pekerja ke sumber daya yang bukan penghambat.** Seimbang membagi pekerja menurut produksi, padahal waktu tunggu Markas berikutnya hampir selalu ditentukan satu sumber daya (sebagian besar Pangan). Bonus di sumber daya lain hanya menumpuk di gudang. Prioritas "Paling kurang untuk Markas berikutnya" menaruh pekerja di sumber daya penghambat, dan itu yang membuat builder dan raider menjadi lebih cepat.
- Aturan Pondok yang agresif (selalu dinaikkan sampai level Markas) dan biaya Pondok ikut memperlambat, karena Pondok bersaing dengan Markas untuk sumber daya dan slot antrean. Pondok ≤ Markas − 1 dan biaya ±¼ Barak menghilangkan sebagian besar beban itu.
- Gatherer tetap ±0%: progresnya dibatasi antrean bangun, bukan sumber daya. Keputusan: diterima (peran gatherer sengaja berbeda).
- Bonus 9% (bukan 10%) menjaga Markas 10 di bawah +10% untuk semua profil. Penolakan karena Pondok penuh tetap 0% di simulasi.
- Raider di simulasi ini tidak menghitung hadiah sumber daya kamp (hanya Penyintas), jadi waktu Markas raider = kota saja. Pengurangan waktu latih/rawat (−5% per pekerja) tidak menambah laju serangan, karena serangan dibatasi stamina.

## Fase 11B-2: antrean kedua, percepatan, anggaran

Simulasi kota (`tools/balance/src/sim/queues.ts`) kini memakai aturan game yang sebenarnya: `checkBuild`/`checkUpgrade` dengan dua slot (instans yang sama tidak boleh di dua antrean, batas level = Markas saat ini), antrean kedua terbuka saat upgrade Markas mencapai lv4 (`unlocksSecondQueue`), selesai gratis lewat `canFreeFinish` (≤ 5 m), dan percepatan berupa ITEM utuh yang dipilih `planSpeedup(…, 'no_waste')` pada slot yang selesai paling akhir, sampai ambang selesai gratis. Pemain diasumsikan selalu aktif (selesai gratis langsung ditekan). Waktu game, TIME_SCALE=1.

### Progres: skenario a, b, c

Skenario c: paket awal pada menit 0 (peti dibuka pada isi harapannya), lalu setiap hari peti kamp raider aktif di Lombok (semua isi ulang), 3 Peti Bara, dan cadangan quest/misi 11E (60% anggaran total) sebagai Percepatan Bangun. Item "umum" dihitung sebesar bagian bangun di Lombok (lihat anggaran); item latih/rawat tidak dipakai di kota. Kolom "studi P5" dari `docs/STUDI_DURASI_11B-1b.md` (toleransi ±10%).

| Varian | Skenario | Markas lv5 | Markas lv6 | Markas lv10 | Markas lv10 studi P5 (selisih) | Tunggu antrean | Percepatan terpakai | Selesai gratis |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| kota saja | a (1 antrean) | 4 j 50 m | 8 j 42 m | 120 j 7 m (5,00 h) | 120 j 7 m (−0%) | 71% | — | 0 |
| kota saja | b (2 antrean + selesai gratis) | 4 j 42 m | 8 j 31 m | 96 j 14 m (4,01 h) | 96 j 14 m (−0%) | 51% | — | 141 |
| kota saja | c (b + anggaran final, isi peti 11B-2) | 4 j 42 m | 8 j 11 m | 91 j 24 m (3,81 h) | 92 j 12 m (−1%) | 38% | 17 j 35 m | 141 |
| kota saja | c (b + anggaran, isi peti sebelum 11B-2) | 4 j 42 m | 8 j 11 m | 87 j 49 m (3,66 h) | 92 j 12 m (−5%) | 31% | 26 j 55 m | 141 |
| kota + kumpul | a (1 antrean) | 2 j 4 m | 4 j 34 m | 90 j 46 m (3,78 h) | 90 j 46 m (+0%) | 93% | — | 0 |
| kota + kumpul | b (2 antrean + selesai gratis) | 1 j 52 m | 4 j 19 m | 68 j 44 m (2,86 h) | 68 j 44 m (+0%) | 74% | — | 141 |
| kota + kumpul | c (b + anggaran final, isi peti 11B-2) | 1 j 52 m | 3 j 59 m | 61 j 12 m (2,55 h) | 62 j 26 m (−2%) | 65% | 13 j 35 m | 141 |
| kota + kumpul | c (b + anggaran, isi peti sebelum 11B-2) | 1 j 52 m | 3 j 59 m | 58 j 23 m (2,43 h) | 62 j 26 m (−6%) | 62% | 18 j 25 m | 141 |

Satu upgrade Markas lv10: **14 j 10 m** (studi P5: 14 j 10 m).

Selisih dengan studi P5 semuanya di dalam ±10%. Skenario a dan b sama persis: aturan slot nyata memberi urutan bangun yang sama dengan model studi. Skenario c sedikit lebih cepat, karena paket awal kini diberikan di menit 0. Di studi, paket itu dihitung sebagai aliran harian.

**Waktu ke Markas 6:** b 8 j 31 m (kota saja) / 4 j 19 m (kota + kumpul); c 8 j 11 m / 3 j 59 m. Studi P5 c kota + kumpul: 3 j 55 m. Sebelum Markas 6 waktu hampir seluruhnya menunggu sumber daya. Percepatan hanya memotong upgrade Markas 5 → 6 (29 m), jadi c ±20 m lebih cepat dari b.

### Anggaran percepatan (keputusan P2, P3)

Waktu bangun harian pemain aktif (skenario b, kota saja, rata-rata Markas 1 → 10): **21 j 10 m/hari**. Anggaran utama = percepatan *umum + bangun* ≤ 20% dari itu (rentang 15–25%) = **4 j 14 m/hari**. Sumber 11B mendapat 40% = **1 j 42 m/hari**: paket awal 25 m, kamp 41 m, Material 36 m. Sisanya 2 j 32 m/hari disisihkan untuk quest dan misi harian 11E.

Percepatan *latih + rawat* dibandingkan dengan waktu latih + rawat harian raider aktif: latih ulang dan rawat korban serangan kamp (laju serangan dibatasi stamina, varian B), ditambah satu kekalahan benteng (600 T2 campuran, 360 gugur, 240 luka) setiap 2 hari. Hasilnya Lombok (Markas 5) 11 j 52 m, Sumbawa (Markas 7) 16 j 54 m, Kaldera Tambora (Markas 9) 21 j 19 m per hari. Batas usulan **25%** (rentang 20–30%). Batas ini lebih longgar dari bangun karena serangan kamp dibatasi stamina, sehingga percepatan latih/rawat terutama memendekkan pemulihan setelah perang, bukan menambah pendapatan. Sumber 11B tetap 40% dari batas itu.

**Pembagian item "umum":** item umum bisa dipakai di antrean mana pun, jadi dibagi sebanding dengan waktu tunggu tiap sisi. Bagian bangun = waktu bangun harian ÷ (waktu bangun harian + waktu latih/rawat harian), yaitu Lombok (Markas 5) 64%, Sumbawa (Markas 7) 56%, Kaldera Tambora (Markas 9) 50%. Sisanya dihitung di sisi latih/rawat.

Asumsi sumber: kamp = raider yang memakai semua isi ulang stamina (atau 2/3), di level kamp terbaiknya (laporan 11B-1c); Material = 3 Peti Bara per hari; paket awal dibagi 7 hari (isinya 4 j 1 m umum + bangun, 1 j 3 m latih/rawat, ditambah 1 Peti Ash Walker).

#### Sisi bangun: sebelum 11B-2

| Pemain aktif | Bagian "umum" | Paket awal ÷ 7 hari (sasaran 25%) | Kamp (sasaran 40%) | Material (sasaran 35%) | Total sumber 11B | Porsi 11B |
| --- | --- | --- | --- | --- | --- | --- |
| Lombok (Markas 5), semua isi ulang | 64% | 25 m (99%) | 1 j 44 m (255%) | 4 j 15 m (716%) | 6 j 23 m (377%) | 1 j 42 m |
| Lombok (Markas 5), 2/3 isi ulang | 64% | 25 m (99%) | 1 j 9 m (170%) | 4 j 15 m (716%) | 5 j 49 m (343%) | 1 j 42 m |
| Sumbawa (Markas 7), semua isi ulang | 56% | 23 m (89%) | 1 j 26 m (211%) | 3 j 43 m (627%) | 5 j 32 m (326%) | 1 j 42 m |
| Sumbawa (Markas 7), 2/3 isi ulang | 56% | 23 m (89%) | 57 m (141%) | 3 j 43 m (627%) | 5 j 3 m (298%) | 1 j 42 m |
| Kaldera Tambora (Markas 9), semua isi ulang | 50% | 21 m (83%) | 1 j 22 m (202%) | 3 j 22 m (567%) | 5 j 5 m (300%) | 1 j 42 m |
| Kaldera Tambora (Markas 9), 2/3 isi ulang | 50% | 21 m (83%) | 55 m (135%) | 3 j 22 m (567%) | 4 j 37 m (273%) | 1 j 42 m |

#### Sisi bangun: sesudah 11B-2 (config)

| Pemain aktif | Bagian "umum" | Paket awal ÷ 7 hari (sasaran 25%) | Kamp (sasaran 40%) | Material (sasaran 35%) | Total sumber 11B | Porsi 11B |
| --- | --- | --- | --- | --- | --- | --- |
| Lombok (Markas 5), semua isi ulang | 64% | 24 m (96%) | 52 m (128%) | 35 m (99%) | 1 j 51 m (110%) | 1 j 42 m |
| Lombok (Markas 5), 2/3 isi ulang | 64% | 24 m (96%) | 35 m (85%) | 35 m (99%) | 1 j 34 m (93%) | 1 j 42 m |
| Sumbawa (Markas 7), semua isi ulang | 56% | 22 m (87%) | 43 m (106%) | 31 m (88%) | 1 j 36 m (95%) | 1 j 42 m |
| Sumbawa (Markas 7), 2/3 isi ulang | 56% | 22 m (87%) | 29 m (70%) | 31 m (88%) | 1 j 22 m (81%) | 1 j 42 m |
| Kaldera Tambora (Markas 9), semua isi ulang | 50% | 20 m (81%) | 41 m (101%) | 29 m (81%) | 1 j 30 m (89%) | 1 j 42 m |
| Kaldera Tambora (Markas 9), 2/3 isi ulang | 50% | 20 m (81%) | 27 m (67%) | 29 m (81%) | 1 j 17 m (75%) | 1 j 42 m |

#### Sisi latih + rawat: sebelum 11B-2

| Pemain aktif | Bagian "umum" | Paket awal ÷ 7 hari (sasaran 25%) | Kamp (sasaran 40%) | Material (sasaran 35%) | Total sumber 11B | Porsi 11B |
| --- | --- | --- | --- | --- | --- | --- |
| Lombok (Markas 5), semua isi ulang | 36% | 20 m (111%) | 1 j 57 m (411%) | 3 j 31 m (848%) | 5 j 48 m (489%) | 1 j 11 m |
| Lombok (Markas 5), 2/3 isi ulang | 36% | 20 m (111%) | 1 j 18 m (274%) | 3 j 31 m (848%) | 5 j 9 m (434%) | 1 j 11 m |
| Sumbawa (Markas 7), semua isi ulang | 44% | 22 m (87%) | 1 j 57 m (288%) | 4 j 3 m (684%) | 6 j 22 m (376%) | 1 j 41 m |
| Sumbawa (Markas 7), 2/3 isi ulang | 44% | 22 m (87%) | 1 j 18 m (192%) | 4 j 3 m (684%) | 5 j 43 m (338%) | 1 j 41 m |
| Kaldera Tambora (Markas 9), semua isi ulang | 50% | 24 m (74%) | 2 j 7 m (248%) | 4 j 24 m (590%) | 6 j 55 m (324%) | 2 j 8 m |
| Kaldera Tambora (Markas 9), 2/3 isi ulang | 50% | 24 m (74%) | 1 j 25 m (165%) | 4 j 24 m (590%) | 6 j 13 m (291%) | 2 j 8 m |

#### Sisi latih + rawat: sesudah 11B-2 (config)

| Pemain aktif | Bagian "umum" | Paket awal ÷ 7 hari (sasaran 25%) | Kamp (sasaran 40%) | Material (sasaran 35%) | Total sumber 11B | Porsi 11B |
| --- | --- | --- | --- | --- | --- | --- |
| Lombok (Markas 5), semua isi ulang | 36% | 19 m (107%) | 59 m (206%) | 20 m (79%) | 1 j 37 m (137%) | 1 j 11 m |
| Lombok (Markas 5), 2/3 isi ulang | 36% | 19 m (107%) | 39 m (137%) | 20 m (79%) | 1 j 18 m (109%) | 1 j 11 m |
| Sumbawa (Markas 7), semua isi ulang | 44% | 21 m (84%) | 58 m (144%) | 24 m (66%) | 1 j 43 m (102%) | 1 j 41 m |
| Sumbawa (Markas 7), 2/3 isi ulang | 44% | 21 m (84%) | 39 m (96%) | 24 m (66%) | 1 j 24 m (83%) | 1 j 41 m |
| Kaldera Tambora (Markas 9), semua isi ulang | 50% | 23 m (72%) | 1 j 3 m (124%) | 26 m (58%) | 1 j 53 m (88%) | 2 j 8 m |
| Kaldera Tambora (Markas 9), 2/3 isi ulang | 50% | 23 m (72%) | 42 m (83%) | 26 m (58%) | 1 j 31 m (72%) | 2 j 8 m |

Di sisi latih + rawat, Lombok tetap di atas porsinya. Waktu latih harian di sana paling kecil, dan Peti Ash Walker berisi banyak percepatan latih/rawat. Isi peti tidak diubah lebih jauh karena: (1) serangan kamp dibatasi stamina, jadi percepatan latih tidak menambah pendapatan raider; (2) di Sumbawa dan Tambora, tempat perang benteng terjadi, angkanya sudah di sekitar porsi.

### Isi peti (diputuskan 2026-11-17 di titik persetujuan kedua, sudah di config)

Syarat: peluang peti tetap naik per level kamp (15% → 80%, ditambah peti kedua 10% mulai lv6). Penyesuaian dilakukan lewat isi dan ukuran peti, bukan dengan meratakan peluang.

| Peti | Sebelum 11B-2 | Sesudah 11B-2 | Nilai harapan sebelum | Nilai harapan sesudah |
| --- | --- | --- | --- | --- |
| Peti Ash Walker | 2 tarikan: speed_any_5m 30, speed_any_15m 15, speed_build_5m 23, speed_train_15m 16, speed_heal_5m 14, speed_any_1h 2 | 1 tarikan: speed_any_5m 30, speed_any_15m 15, speed_build_5m 23, speed_train_15m 16, speed_heal_5m 14, speed_any_1h 2 | bangun 2 m, umum 10 m, latih/rawat 6 m | bangun 1 m, umum 5 m, latih/rawat 3 m |
| Peti Bara Letusan | 3 tarikan, minimal 1 rare: speed_any_15m 25, speed_build_15m 15, speed_train_1h 10, speed_any_1h 10, res_food_m 8, res_obsidian_m 8, res_sulfur_m 6, res_geo_s 10, speed_any_3h 6, speed_any_8h 2 | 2 tarikan, minimal 1 uncommon: speed_any_5m 14, speed_any_15m 21, speed_build_15m 7, speed_train_15m 4, speed_any_1h 6, res_food_m 12, res_obsidian_m 12, res_sulfur_m 9, res_geo_s 15 | bangun 6 m, umum 2 j 4 m, latih/rawat 26 m | bangun 2 m, umum 15 m, latih/rawat 1 m |

- Peti Ash Walker: 1 tarikan, bobot sama. Hasilnya separuh isi, sementara peluang per level tidak berubah.
- Peti Bara Letusan: 2 tarikan dengan minimal 1 item uncommon. Percepatan 3 jam dan 8 jam dihapus, dan Percepatan 1 jam dibuat jarang. Jumlah harapan paket sumber daya per peti tetap 0,96, jadi nilai sumber daya Material tidak turun.
- Percepatan 3 jam dan 8 jam kini tidak punya sumber. Keduanya dicadangkan sebagai calon hadiah 11E.
- Lombok dengan semua isi ulang masih sedikit di atas porsi kamp, karena pemain di sana menyerang kamp termurah paling sering. Kelebihan ini dibiarkan (keputusan 2026-11-17). Total sumber 11B di semua baris 75%–110% dari porsinya.

### Tuas waktu ke Markas 6

Markas 6 di skenario b dan c sekitar 4 jam atau lebih. Tuas tetap diukur sebagai pembanding (skenario c dengan isi peti 11B-2; waktu game):

| Tuas | Kota saja Markas 5 | Kota saja Markas 6 | Kota saja Markas 10 | Kota + kumpul Markas 5 | Kota + kumpul Markas 6 | Kota + kumpul Markas 10 |
| --- | --- | --- | --- | --- | --- | --- |
| T0 c (antrean kedua Markas 4, paket awal penuh) | 4 j 42 m | 8 j 11 m | 91 j 24 m | 1 j 52 m | 3 j 59 m | 61 j 12 m |
| T1 antrean kedua dibuka di Markas 5 | 4 j 42 m | 8 j 11 m | 91 j 24 m | 1 j 52 m | 3 j 59 m | 61 j 12 m |
| T2 antrean kedua dibuka di Markas 6 | 4 j 42 m | 8 j 11 m | 91 j 24 m | 1 j 52 m | 3 j 59 m | 61 j 12 m |
| T3 paket awal: percepatan umum/bangun ½ | 4 j 42 m | 8 j 11 m | 91 j 27 m | 1 j 52 m | 3 j 59 m | 61 j 13 m |
| T4 paket awal tanpa Percepatan 1 jam | 4 j 42 m | 8 j 11 m | 91 j 27 m | 1 j 52 m | 3 j 59 m | 61 j 13 m |
| T5 anggaran harian baru mulai di Markas 6 | 4 j 42 m | 8 j 11 m | 91 j 25 m | 1 j 52 m | 3 j 59 m | 62 j 20 m |
| T6 kombinasi T1 + T3 + T5 | 4 j 42 m | 8 j 11 m | 91 j 25 m | 1 j 52 m | 3 j 59 m | 62 j 21 m |
| T7 paket awal diberikan saat Markas 6 (bukan saat kota dibuat) | 4 j 42 m | 8 j 31 m | 91 j 24 m | 1 j 52 m | 4 j 19 m | 61 j 14 m |

Tuas yang menggeser Markas 6 kota + kumpul ≥ 5 menit: T7. Sampai Markas 6, antrean kedua tidak pernah menjadi pembatas, karena waktu habis untuk menunggu sumber daya. Karena itu membuka antrean kedua lebih lambat (T1, T2) tidak berpengaruh. Paket awal yang lebih kecil (T3, T4) juga tidak berpengaruh, karena isinya tetap cukup untuk upgrade Markas 5 → 6. Anggaran harian di hari pertama terlalu kecil untuk membentuk item utuh, jadi T5 pun tidak berpengaruh. Satu-satunya tuas yang berpengaruh adalah T7: paket awal diberikan saat Markas 6 tercapai. Markas 6 kembali sama dengan skenario b, dan Markas 10 tidak berubah.

**Keputusan (2026-11-17):** tanpa tuas. Markas 6 kota + kumpul di skenario c 3 j 59 m, praktis sama dengan batas ±4 jam, dan ±13% lebih cepat dari skenario a (4 j 34 m). T7 (paket awal saat Markas 6) dicatat di `docs/TODO.md` sebagai cadangan kalau sesi bermain terasa terlalu cepat.

## Perubahan 11B-1b

Angka yang diubah di Fase 11B-1b (varian P5 dari `docs/STUDI_DURASI_11B-1b.md`, rencana di `docs/RENCANA_FASE_11B-1b.txt`). Kolom "sebelum" berasal dari `tools/balance/data/baseline-11b1a.json`, diambil dengan config Fase 11B-1 (2026-11-13). Kolom "sesudah" dihitung dari config saat ini, jadi sudah termasuk perubahan 11B-1c (hadiah kamp lv6–8, lihat bagian "Stamina dan hadiah kamp"). Laporan sebelum perubahan ada di `docs/BALANCING_REPORT_11B1.md`.

| Angka | Sebelum | Sesudah |
| --- | --- | --- |
| Biaya upgrade lv1–5 (semua bangunan) | tetap | tetap |
| Pengali biaya lv6 / 7 / 8 / 9 / 10 (`BUILD_CURVES.cost`) | ×1 | ×1,35 / ×1,83 / ×2,47 / ×3,33 / ×4,50 |
| Pengali durasi lv6 / 7 / 8 / 9 / 10 (`BUILD_CURVES.duration`) | ×1 | ×4,58 / ×8,59 / ×13,94 / ×20,95 / ×30,00 |
| Durasi bangunan produksi, semua level | ×1 | ×6 (di atas kurva) |
| Produksi per jam | tetap | tetap |
| Waktu latih (`MILITARY.trainingTimeMultiplier`) | ×1 | ×4 |
| Waktu rawat (`MILITARY.healingTimeMultiplier`) | ×1 | ×3 |
| Hadiah kamp lv4 / 5 / 6 / 7 / 8 (total) | 17.900 / 27.800 / 42.500 / 62.500 / 88.000 | 18.260 / 29.750 / 35.000 / 42.400 / 46.600 |

**Waktu Markas** (simulasi ekonomi bagian b, TIME_SCALE=1: satu antrean tanpa percepatan, sama dengan skenario a studi. Dengan antrean kedua dan percepatan 11B-2, skenario c studi: 92 j 12 m kota saja, 62 j 26 m kota + kumpul):

|  | Sebelum | Sesudah |
| --- | --- | --- |
| Markas lv5, kota saja | 4 j 47 m | 4 j 50 m |
| Markas lv5, kota + kumpul | 1 j 59 m | 2 j 4 m |
| Markas lv6, kota saja | 7 j 37 m | 8 j 42 m |
| Markas lv6, kota + kumpul | 3 j 36 m | 4 j 34 m |
| Markas lv10, kota saja | 34 j 39 m | 120 j 7 m |
| Markas lv10, kota + kumpul | 18 j 39 m | 90 j 46 m |

**Durasi satu upgrade** (lv1 / lv5 / lv6 / lv8 / lv10, tanpa bonus faksi):

| Bangunan | Sebelum | Sesudah |
| --- | --- | --- |
| Markas | 1 m / 4 m / 6 m / 13 m / 28 m | 1 m / 4 m / 29 m / 3 j 8 m / 14 j 10 m |
| Gudang | < 1 m / 2 m / 3 m / 6 m / 12 m | < 1 m / 2 m / 12 m / 1 j 18 m / 5 j 54 m |
| Barak / Rumah Sakit | < 1 m / 2 m / 3 m / 7 m / 14 m | < 1 m / 2 m / 15 m / 1 j 34 m / 7 j 5 m |
| Ladang Abu | < 1 m / < 1 m / < 1 m / < 1 m / 2 m | 1 m / 2 m / 12 m / 1 j 11 m / 5 j 39 m |
| Sumur Geotermal | < 1 m / 2 m / 2 m / 4 m / 4 m | 2 m / 10 m / 1 j 6 m / 5 j 7 m / 13 j 3 m |

**Biaya satu upgrade Markas** (total 4 sumber daya; "sebelum" lv6+ dihitung balik dari kurva, ±10):

|  | Sebelum | Sesudah |
| --- | --- | --- |
| Markas lv6 | 6.625 | 8.950 |
| Markas lv7 | 10.558 | 19.270 |
| Markas lv8 | 16.913 | 41.700 |
| Markas lv9 | 27.049 | 90.100 |
| Markas lv10 | 43.300 | 194.850 |

**Gudang minimum untuk upgrade Markas berikutnya** (sumber daya terbesar dari biaya, lalu level Gudang yang kapasitasnya memuat biaya itu). Upgrade yang tidak terjangkau dan tidak muat ditolak dengan `warehouse_too_small`:

| Upgrade | Sebelum | Sesudah |
| --- | --- | --- |
| Markas lv1 → lv2 | 480 (lv1) | 480 (lv1) |
| Markas lv2 → lv3 | 770 (lv1) | 770 (lv1) |
| Markas lv3 → lv4 | 1.230 (lv1) | 1.230 (lv1) |
| Markas lv4 → lv5 | 1.970 (lv1) | 1.970 (lv1) |
| Markas lv5 → lv6 | 3.153 (lv1) | 4.260 (lv1) |
| Markas lv6 → lv7 | 5.030 (lv1) | 9.180 (lv1) |
| Markas lv7 → lv8 | 8.051 (lv1) | 19.850 (lv3) |
| Markas lv8 → lv9 | 12.879 (lv2) | 42.900 (lv5) |
| Markas lv9 → lv10 | 20.620 (lv3) | 92.790 (lv7) |

**Hadiah kamp ÷ biaya korban** (campuran rata T1, pasukan minimum; format: hadiah → rasio). Sasaran 10B-2: 2–4×.

|  | Sebelum | Sesudah |
| --- | --- | --- |
| Kamp lv1 | 1.600 → 3,6× | 1.600 → 3,6× |
| Kamp lv2 | 3.300 → 2,5× | 3.300 → 2,5× |
| Kamp lv3 | 6.000 → 2,1× | 6.000 → 2,1× |
| Kamp lv4 | 17.900 → 3,7× | 18.260 → 3,8× |
| Kamp lv5 | 27.800 → 3,4× | 29.750 → 3,6× |
| Kamp lv6 | 42.500 → 3,3× | 35.000 → 2,7× |
| Kamp lv7 | 62.500 → 3,4× | 42.400 → 2,3× |
| Kamp lv8 | 88.000 → 3,9× | 46.600 → 2,1× |

**Hadiah kamp ÷ biaya satu upgrade Markas** pada tahap pemain yang menyerang kamp itu:

|  | Sebelum | Sesudah |
| --- | --- | --- |
| Kamp lv1 ÷ Markas lv4 | 0,65 | 0,65 |
| Kamp lv2 ÷ Markas lv5 | 0,80 | 0,80 |
| Kamp lv3 ÷ Markas lv5 | 1,45 | 1,45 |
| Kamp lv3 ÷ Markas lv6 | 0,91 | 0,67 |
| Kamp lv4 ÷ Markas lv7 | 1,70 | 0,95 |
| Kamp lv5 ÷ Markas lv8 | 1,64 | 0,71 |
| Kamp lv6 ÷ Markas lv8 | 2,51 | 0,84 |
| Kamp lv7 ÷ Markas lv9 | 2,31 | 0,47 |
| Kamp lv8 ÷ Markas lv10 | 2,03 | 0,24 |

Hadiah kamp lv4–7 hanya bisa naik ×1,02–×1,12 sebelum rasio hadiah ÷ korban komposisi terbaik melewati 4× (lv8 sudah 4,2×). Karena itu rasio terhadap biaya Markas di tahap lanjut tetap turun: kedua sasaran tidak bisa dipenuhi bersamaan tanpa mengubah biaya latih atau garnisun kamp (catatan di `docs/TODO.md`).

**Latih dan rawat** (waktu game):

|  | Sebelum | Sesudah |
| --- | --- | --- |
| Latih 100 Infanteri T1 | 10 m | 40 m |
| Latih 100 Infanteri T2 | 15 m | 1 j 0 m |
| Rawat 200 Infanteri T1 | 6 m | 18 m |

## Stamina dan hadiah kamp (11B-1c)

Model profil (`tools/balance/src/sim/profiles.ts`): satu kota di jalur standar, waktu game, tanpa PvP, tanpa persaingan kamp. Raider menyerang kamp di zonanya dengan 1,2× pasukan minimum dan memilih level dengan pendapatan bersih per jam terbesar. Laju serangan = paling kecil dari: march ÷ pulang-pergi (12 petak), 1 ÷ waktu latih ulang korban gugur, 1 ÷ waktu rawat korban luka, dan isi ulang stamina ÷ biaya. Gatherer memakai semua march-nya untuk kumpul. Pendapatan = di luar produksi kota (sama untuk keduanya).

Sasaran: raider ÷ gatherer 1–1,5× di ketiga tahap. Hadiah ÷ korban minimal 2× (10B-2). Batas zona dicek per (level, zona) dengan komposisi paling untung: Lombok 4× (komposisi T1, keputusan C3), Sumbawa 5×, Tambora 6×.

### Sebelum: tanpa stamina

| Tahap | Kamp terbaik (pembatas) | Raider/jam | Gatherer/jam | Raider ÷ gatherer | Stamina penuh | Isi penuh | Habiskan sekali duduk |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Lombok (Markas 5) | lv3 (latih ulang) | 31.143 | 6.096 | 5,11× | tak terbatas | — | — |
| Sumbawa (Markas 7) | lv4 (latih ulang) | 70.873 | 12.674 | 5,59× | tak terbatas | — | — |
| Kaldera Tambora (Markas 9) | lv8 (latih ulang) | 73.539 | 12.674 | 5,80× | tak terbatas | — | — |

### Varian A: biaya 2–55 seperti rencana

Kapasitas 120, isi ulang 12/jam (penuh dalam 10 j 0 m), biaya lv1–8: 2 / 4 / 6 / 10 / 16 / 25 / 38 / 55. Pengali zona Sumbawa 1,00, Tambora 1,00. Hadiah tetap seperti sekarang. Semua syarat: **terpenuhi**.

| Tahap | Kamp terbaik (pembatas) | Raider/jam | Gatherer/jam | Raider ÷ gatherer | Stamina penuh | Isi penuh | Habiskan sekali duduk |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Lombok (Markas 5) | lv3 (stamina) | 8.028 | 6.096 | 1,32× | 20 × lv3 | 10 j 0 m | 2 j 35 m → 80.280 (= 13,17 j kumpul) |
| Sumbawa (Markas 7) | lv6 (stamina) | 18.255 | 12.674 | 1,44× | 4 × lv6 | 10 j 0 m | 2 j 14 m → 152.128 (= 12,00 j kumpul) |
| Kaldera Tambora (Markas 9) | lv6 (stamina) | 18.255 | 12.674 | 1,44× | 4 × lv6 | 10 j 0 m | 2 j 14 m → 152.128 (= 12,00 j kumpul) |

| Kamp | Hadiah | Biaya stamina | Hadiah ÷ korban (pasukan raider) | Terburuk / batas zona | Bersih per stamina |
| --- | --- | --- | --- | --- | --- |
| lv1 Lombok | 1.600 | 2 | 4,15× | 3,60× / 4× | 607 |
| lv2 Lombok | 3.300 | 4 | 2,97× | 2,47× / 4× | 548 |
| lv3 Lombok | 6.000 | 6 | 3,02× | 2,32× / 4× | 669 |
| lv3 Sumbawa | 6.000 | 6 | 3,11× | 2,43× / 5× | 678 |
| lv4 Sumbawa | 18.260 | 10 | 5,05× | 3,99× / 5× | 1.465 |
| lv5 Sumbawa | 29.750 | 16 | 4,94× | 3,98× / 5× | 1.483 |
| lv6 Sumbawa | 47.600 | 25 | 4,97× | 3,98× / 5× | 1.521 |
| lv5 Tambora | 29.750 | 16 | 4,94× | 3,98× / 6× | 1.483 |
| lv6 Tambora | 47.600 | 25 | 4,97× | 3,98× / 6× | 1.521 |
| lv7 Tambora | 70.000 | 38 | 5,02× | 3,99× / 6× | 1.475 |
| lv8 Tambora | 88.000 | 55 | 5,28× | 4,20× / 6× | 1.297 |

### Varian B: biaya rapat 4–20 (5×), hadiah lv6–8 diratakan (DIPILIH, sekarang di config)

Kapasitas 120, isi ulang 12/jam (penuh dalam 10 j 0 m), biaya lv1–8: 4 / 4 / 6 / 10 / 16 / 17 / 19 / 20 (termahal 5,00× termurah). Pengali zona Sumbawa 1,00, Tambora 1,00. Hadiah lv6 / lv7 / lv8: 47.600 → 35.000 / 70.000 → 42.400 / 88.000 → 46.600; lv1–5 tetap. Semua syarat: **terpenuhi**.

| Tahap | Kamp terbaik (pembatas) | Raider/jam | Gatherer/jam | Raider ÷ gatherer | Stamina penuh | Isi penuh | Habiskan sekali duduk |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Lombok (Markas 5) | lv3 (stamina) | 8.028 | 6.096 | 1,32× | 20 × lv3 | 10 j 0 m | 2 j 35 m → 80.280 (= 13,17 j kumpul) |
| Sumbawa (Markas 7) | lv6 (stamina) | 17.952 | 12.674 | 1,42× | 7 × lv6 | 10 j 0 m | 3 j 54 m → 178.024 (= 14,05 j kumpul) |
| Kaldera Tambora (Markas 9) | lv7 (stamina) | 17.963 | 12.674 | 1,42× | 6 × lv7 | 10 j 0 m | 4 j 53 m → 170.652 (= 13,47 j kumpul) |

| Kamp | Hadiah | Biaya stamina | Hadiah ÷ korban (pasukan raider) | Terburuk / batas zona | Bersih per stamina |
| --- | --- | --- | --- | --- | --- |
| lv1 Lombok | 1.600 | 4 | 4,15× | 3,60× / 4× | 304 |
| lv2 Lombok | 3.300 | 4 | 2,97× | 2,47× / 4× | 548 |
| lv3 Lombok | 6.000 | 6 | 3,02× | 2,32× / 4× | 669 |
| lv3 Sumbawa | 6.000 | 6 | 3,11× | 2,43× / 5× | 678 |
| lv4 Sumbawa | 18.260 | 10 | 5,05× | 3,99× / 5× | 1.465 |
| lv5 Sumbawa | 29.750 | 16 | 4,94× | 3,98× / 5× | 1.483 |
| lv6 Sumbawa | 35.000 | 17 | 3,66× | 2,93× / 5× | 1.496 |
| lv5 Tambora | 29.750 | 16 | 4,94× | 3,98× / 6× | 1.483 |
| lv6 Tambora | 35.000 | 17 | 3,66× | 2,93× / 6× | 1.496 |
| lv7 Tambora | 42.400 | 19 | 3,04× | 2,42× / 6× | 1.497 |
| lv8 Tambora | 46.600 | 20 | 2,80× | 2,22× / 6× | 1.497 |

### Pengali zona

Di kedua varian pengali zona Sumbawa dan Tambora menjadi 1,0. Dengan stamina, yang membatasi adalah sasaran raider ≤ 1,5× gatherer, bukan batas zona 5×/6×: pengali Sumbawa atau Tambora di atas ±1,03 langsung membuat raider di atas 1,5×. Batas zona tetap dicek (semua di dalam batas); aturan "+1×" (9a-3) tidak dipakai karena raider tidak pernah di bawah 1×.

### Peti kamp dan anggaran percepatan

Peti Ash Walker sekarang hanya berisi percepatan (paket sumber daya dihapus; nilai harapan sumber daya peti = 0). Nilai harapan percepatan per peti: 9 m. Porsi sumber 11B dari anggaran: 40% × 20% × waktu bangun harian (21 j 10 m/hari, skenario b kota saja) = **1 j 42 m/hari** untuk semua sumber 11B (kamp, Material, paket awal). Raider yang memakai seluruh isi ulang (24 jam):

| Tahap | Serangan/hari | Peti per kemenangan | Percepatan/hari | dari porsi 11B |
| --- | --- | --- | --- | --- |
| Lombok (Markas 5) | 48,00 | 0,25 | 1 j 50 m | 109% |
| Sumbawa (Markas 7) | 16,94 | 0,65 | 1 j 41 m | 100% |
| Kaldera Tambora (Markas 9) | 15,16 | 0,75 | 1 j 45 m | 103% |

Angka di tabel ini dihitung dari config saat ini, jadi sudah memakai Peti Ash Walker 1 tarikan (Fase 11B-2). Dengan 2 tarikan (11B-1c), raider yang memakai seluruh isi ulang mendapat ±2× porsi 11B dari peti kamp saja. Keputusan anggaran dan isi peti ada di bagian "Fase 11B-2" di atas: peluang peti per level tetap, isi peti diperkecil.

### Keputusan (C4, 2026-11-13)

**Varian B dipilih** dan sudah ditulis ke config (`STAMINA.campAttackCost`, `CAMPS.reward` lv6–8, pengali zona 1,0). Alasannya: Pendapatan raider sama (1,3–1,4× gatherer di ketiga tahap) dan semua batas terpenuhi, tetapi stamina penuh cukup untuk 6–20 serangan, bukan 2–4 di Sumbawa/Tambora pada varian A. Sesi bermain terasa lebih wajar. Harganya: hadiah lv6–8 turun 26–47% (rasio terhadap korban 2,8–3,7×, tetap di atas 2×), dan biaya lv1–2 sama-sama 4.

## Catatan: pengumpulan di akhir permainan lemah

Gatherer tahap lanjut (Lanjut (Markas 6+, Sumbawa Barat), 400 infantry T2 + 200 vehicle T2, titik lv5) mendapat ±4.225/jam per march, 12.674/jam dengan semua march di Markas 9 — hampir sama dengan produksi kotanya. Satu hadiah kamp Tambora lv8 (sekarang 46.600) setara ±3,68 jam mengumpulkan. Usulan (TIDAK diterapkan; dampak dari uji "bagaimana jika" di simulasi):

| Usulan | Per march/jam | Semua march (Markas 9)/jam | Satu kamp lv8 = jam kumpul |
| --- | --- | --- | --- |
| Sekarang | 4.225 | 12.674 | 3,68 |
| (a) titik lv7 untuk Markas 8+ (Tambora/Sumbawa Timur) | 5.527 | 16.580 | 2,81 |
| (b) laju naik ×1,25 per level titik (sekarang ×1,15) | 5.819 | 17.457 | 2,67 |
| (c) tahap profil "akhir" dengan pasukan T3 | 4.277 | 12.830 | 3,63 |

Keputusan menunggu sesi bermain dengan angka baru (`docs/TODO.md`). Gatherer yang lebih kuat juga menaikkan batas pendapatan raider (sasaran 1–1,5× gatherer), jadi biaya stamina wajib dihitung ulang kalau usulan (a) atau (b) diterapkan.

## Ringkasan temuan

- **Markas lv5 (aliansi) dan lv6 (migrasi), waktu rilis (TIME_SCALE=1):** dengan kota saja, lv5 dicapai dalam **4 j 50 m** dan lv6 dalam **8 j 42 m**. Dengan kota + satu march kumpul, lv5 dalam **2 j 4 m** dan lv6 dalam **4 j 34 m**. Markas lv10: 120 j 7 m dengan kota saja, 90 j 46 m dengan kumpul (bagian a).
- **Penghambat utama (kota saja):** Pangan 75%, Obsidian 25% dari seluruh waktu tunggu sampai Markas lv10. Porsi waktu menunggu sumber daya (sisanya waktu bangun): Markas lv5 81%, lv6 68%, lv10 19%. Bonus waktu bangun Orde Obsidian terasa sedikit: Markas lv10 6% lebih cepat (112 j 39 m vs 120 j 7 m tanpa faksi) (bagian a).
- **Kumpul dibanding produksi kota:** Awal 1,3×, Menengah 0,9×, Lanjut 0,5× (satu march khas ÷ seluruh produksi kota di tahap itu; bagian e).
- **Pasukan:** T2 memberi 97% power per sumber daya dibanding T1 (bagian b).
- **Komposisi dominan:** pada biaya setara tidak ada; pada power setara tidak ada (bagian c).
- **Kamp Ash Walker:** hadiah ÷ biaya korban pada pasukan minimum 2,1–3,8× (bagian d).
- **Benteng NPC:** dengan serangan 562 unit campuran T2, Sumbawa Barat 2, Sumbawa Timur 3, Kaldera Tambora 8 serangan; dengan 1.127 unit, Sumbawa Barat 1, Sumbawa Timur 1, Kaldera Tambora 3 (bagian f).
- **Material Letusan:** bot pengumpul butuh 27 m untuk muatannya; raider Sumbawa Barat 17 m, jendela 30 m. Perebutan mungkin. (bagian g).
- **Uji bot tanpa --boost-refill:** 3 pergantian pemilik benteng dalam 5 j 1 m waktu game (Fase 8 dengan --boost-refill: 16). Rata-rata benteng dikuasai 56 m, dan Markas rata-rata bot 8,35. Pertempuran di titik Material: 5 (penyerang menang 0). (bagian h).

## Kota v1.1: bangunan produksi ganda (Fase 11A-1)

Sejak v1.1 setiap jenis bangunan produksi punya beberapa plot. Angka per level per instans ada di `packages/shared/src/config/productionTables.ts`, dibuat oleh `npm run balance -- --production-tables`. Acuannya adalah v1.0 (satu bangunan per jenis, `LEGACY_V1_PRODUCTION`). Sejak Fase 11B-1b biaya dan waktu acuan v1.0 diberi kurva yang sama dengan tabel (`BUILD_CURVES`: biaya lv6+, waktu semua level ×6 ditambah kurva lv6+), jadi perbandingan investasi tetap setara.

**Jalur standar:** pada Markas level L, semua plot produksi yang terbuka dibangun sampai level L. Investasi dihitung dari level 1, termasuk bangunan awal yang gratis, baik di v1.0 maupun v1.1.

**Syarat:**
1. Total produksi per sumber daya 0,90–1,10× v1.0.
2. Biaya kumulatif per sumber daya dan total waktu bangun 0,90–1,25× v1.0 sampai Markas 5; mulai Markas 6 syarat ini dilepas (11B-1b) dan diganti 0,75–1,25× acuan berkurva.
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
| 1 | 130 → 130 (×1,00) | 130 → 130 (×1,00) | — | — | 4 m → 4 m (×1,00) |
| 2 | 600 → 586 (×0,98) | 600 → 580 (×0,97) | — | — | 17 m → 17 m (×0,98) |
| 3 | 1.190 → 1.210 (×1,02) | 1.190 → 1.230 (×1,03) | — | — | 32 m → 34 m (×1,05) |
| 4 | 3.980 → 3.893 (×0,98) | 3.980 → 3.914 (×0,98) | 930 → 926 (×1,00) | — | 1 j 27 m → 1 j 26 m (×0,99) |
| 5 | 6.800 → 6.826 (×1,00) | 6.800 → 6.798 (×1,00) | 1.590 → 1.582 (×0,99) | 280 → 276 (×0,99) | 2 j 18 m → 2 j 21 m (×1,02) |
| 6 | 12.890 → 13.006 (×1,01) | 12.890 → 13.018 (×1,01) | 3.010 → 3.002 (×1,00) | 890 → 888 (×1,00) | 7 j 55 m → 7 j 28 m (×0,94) |
| 7 | 26.070 → 24.908 (×0,96) | 26.070 → 25.015 (×0,96) | 6.080 → 6.062 (×1,00) | 2.210 → 2.141 (×0,97) | 23 j 14 m → 20 j 0 m (×0,86) |
| 8 | 54.520 → 49.530 (×0,91) | 54.520 → 49.541 (×0,91) | 12.690 → 11.122 (×0,88) | 5.070 → 4.703 (×0,93) | 59 j 14 m → 48 j 17 m (×0,82) |
| 9 | 116.040 → 113.081 (×0,97) | 116.040 → 113.432 (×0,98) | 26.980 → 27.363 (×1,01) | 11.220 → 11.158 (×0,99) | 137 j 41 m → 126 j 2 m (×0,92) |
| 10 | 249.020 → 232.801 (×0,93) | 249.020 → 233.212 (×0,94) | 57.900 → 51.693 (×0,89) | 24.510 → 23.338 (×0,95) | 300 j 38 m → 264 j 26 m (×0,88) |

Waktu bangun adalah jumlah durasi semua upgrade bangunan produksi (tanpa bonus faksi). Dengan satu antrean, jumlah upgrade yang harus diklik lebih banyak walaupun totalnya hampir sama; antrean kedua menyusul di Fase 11B.

### Tabel per instans

**Ladang Abu** (v1.0 lv1: 600/jam)

| Level | Produksi/jam | Biaya | Waktu |
| --- | --- | --- | --- |
| 1 | 300 | Pangan 25, Obsidian 40 | 1 m |
| 2 | 363 | Pangan 34, Obsidian 55 | 1 m |
| 3 | 370 | Pangan 35, Obsidian 57 | 1 m |
| 4 | 439 | Pangan 53, Obsidian 86 | 1 m |
| 5 | 448 | Pangan 55, Obsidian 89, Geotermal 13 | 2 m |
| 6 | 557 | Pangan 160, Obsidian 260, Geotermal 30 | 12 m |
| 7 | 579 | Pangan 220, Obsidian 350, Geotermal 40 | 23 m |
| 8 | 753 | Pangan 630, Obsidian 1.010, Geotermal 110 | 1 j 11 m |
| 9 | 979 | Pangan 1.430, Obsidian 2.290, Geotermal 230 | 2 j 43 m |
| 10 | 1.273 | Pangan 3.090, Obsidian 4.950, Geotermal 500 | 5 j 39 m |

**Tambang Obsidian** (v1.0 lv1: 650/jam)

| Level | Produksi/jam | Biaya | Waktu |
| --- | --- | --- | --- |
| 1 | 325 | Pangan 40, Obsidian 25 | 1 m |
| 2 | 423 | Pangan 64, Obsidian 40 | 2 m |
| 3 | 549 | Pangan 102, Obsidian 64 | 2 m |
| 4 | 664 | Pangan 131, Obsidian 82 | 2 m |
| 5 | 678 | Pangan 135, Obsidian 85, Geotermal 10 | 3 m |
| 6 | 804 | Pangan 310, Obsidian 190, Geotermal 20 | 13 m |
| 7 | 1.046 | Pangan 690, Obsidian 430, Geotermal 40 | 40 m |
| 8 | 1.067 | Pangan 960, Obsidian 600, Geotermal 60 | 1 j 7 m |
| 9 | 1.326 | Pangan 2.630, Obsidian 1.640, Geotermal 170 | 2 j 58 m |
| 10 | 1.723 | Pangan 6.180, Obsidian 3.870, Geotermal 380 | 7 j 6 m |

**Kilang Sulfur** (v1.0 lv1: 250/jam)

| Level | Produksi/jam | Biaya | Waktu |
| --- | --- | --- | --- |
| 1 | 125 | Pangan 50, Obsidian 50 | 2 m |
| 2 | 163 | Pangan 80, Obsidian 80 | 2 m |
| 3 | 211 | Pangan 128, Obsidian 128 | 3 m |
| 4 | 275 | Pangan 205, Obsidian 205 | 5 m |
| 5 | 332 | Pangan 257, Obsidian 257, Geotermal 32 | 5 m |
| 6 | 339 | Pangan 350, Obsidian 350, Geotermal 40 | 24 m |
| 7 | 402 | Pangan 750, Obsidian 750, Geotermal 90 | 46 m |
| 8 | 410 | Pangan 1.050, Obsidian 1.050, Geotermal 120 | 1 j 18 m |
| 9 | 510 | Pangan 3.340, Obsidian 3.340, Geotermal 340 | 4 j 34 m |
| 10 | 663 | Pangan 7.730, Obsidian 7.730, Geotermal 780 | 10 j 39 m |

**Sumur Geotermal** (v1.0 lv1: 100/jam)

| Level | Produksi/jam | Biaya | Waktu |
| --- | --- | --- | --- |
| 1 | 50 | Pangan 100, Obsidian 100, Sulfur 50 | 2 m |
| 2 | 65 | Pangan 160, Obsidian 160, Sulfur 80 | 3 m |
| 3 | 85 | Pangan 256, Obsidian 256, Sulfur 128 | 5 m |
| 4 | 110 | Pangan 410, Obsidian 410, Sulfur 205 | 7 m |
| 5 | 143 | Pangan 655, Obsidian 655, Sulfur 328, Geotermal 65 | 10 m |
| 6 | 186 | Pangan 1.420, Obsidian 1.420, Sulfur 710, Geotermal 140 | 1 j 6 m |
| 7 | 241 | Pangan 3.060, Obsidian 3.060, Sulfur 1.530, Geotermal 310 | 3 j 0 m |
| 8 | 292 | Pangan 5.070, Obsidian 5.070, Sulfur 2.530, Geotermal 530 | 5 j 7 m |
| 9 | 298 | Pangan 7.130, Obsidian 7.130, Sulfur 3.560, Geotermal 740 | 8 j 6 m |
| 10 | 353 | Pangan 16.210, Obsidian 16.210, Sulfur 8.110, Geotermal 1.680 | 13 j 3 m |

### Waktu balik modal per instans

Biaya satu level (semua sumber daya) ÷ produksi per jam instans di level itu, dalam jam waktu game. Di kurung: rasio terhadap v1.0. Tanda ⚠ = di luar 0,75–1,25× (19 dari 40). Hanya ditandai, tidak diratakan (keputusan 2026-11-12).

| Bangunan | lv1 | lv2 | lv3 | lv4 | lv5 | lv6 | lv7 | lv8 | lv9 | lv10 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Ladang Abu | 0,2 j (×1,00) | 0,2 j (×0,91) | 0,2 j (×0,76) | 0,3 j (×0,79) | 0,4 j (×0,67 ⚠) | 0,8 j (×1,25) | 1,1 j (×1,32 ⚠) | 2,3 j (×2,36 ⚠) | 4,0 j (×3,33 ⚠) | 6,7 j (×4,50 ⚠) |
| Tambang Obsidian | 0,2 j (×1,00) | 0,2 j (×0,99) | 0,3 j (×1,01) | 0,3 j (×0,86) | 0,3 j (×0,72 ⚠) | 0,6 j (×1,11) | 1,1 j (×1,54 ⚠) | 1,5 j (×1,71 ⚠) | 3,3 j (×3,06 ⚠) | 6,1 j (×4,50 ⚠) |
| Kilang Sulfur | 0,8 j (×1,00) | 1,0 j (×1,00) | 1,2 j (×0,99) | 1,5 j (×1,00) | 1,6 j (×0,84) | 2,2 j (×0,92) | 4,0 j (×1,35 ⚠) | 5,4 j (×1,51 ⚠) | 13,8 j (×3,12 ⚠) | 24,5 j (×4,50 ⚠) |
| Sumur Geotermal | 5,0 j (×1,00) | 6,2 j (×1,00) | 7,5 j (×0,99) | 9,3 j (×1,00) | 11,9 j (×1,00) | 19,8 j (×1,35 ⚠) | 33,0 j (×1,82 ⚠) | 45,2 j (×2,03 ⚠) | 62,3 j (×2,28 ⚠) | 119,6 j (×3,55 ⚠) |

Yang menyimpang jauh: Ladang Abu lv5 (×0,67), Ladang Abu lv7 (×1,32), Ladang Abu lv8 (×2,36), Ladang Abu lv9 (×3,33), Ladang Abu lv10 (×4,50), Tambang Obsidian lv5 (×0,72), Tambang Obsidian lv7 (×1,54), Tambang Obsidian lv8 (×1,71), Tambang Obsidian lv9 (×3,06), Tambang Obsidian lv10 (×4,50), Kilang Sulfur lv7 (×1,35), Kilang Sulfur lv8 (×1,51), Kilang Sulfur lv9 (×3,12), Kilang Sulfur lv10 (×4,50), Sumur Geotermal lv6 (×1,35), Sumur Geotermal lv7 (×1,82), Sumur Geotermal lv8 (×2,03), Sumur Geotermal lv9 (×2,28), Sumur Geotermal lv10 (×3,55). Semuanya level di sekitar penambahan plot: investasi kumulatif di sana dibagi ke lebih banyak plot, sehingga satu level instans murah dibanding produksinya. Upgrade itu terasa sangat menguntungkan; amati saat bermain.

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
| **Markas lv2** | 3 m | 0% | tidak ada (langsung terjangkau) | 3 m | tidak ada (langsung terjangkau) | 0% |
| **Markas lv3** | 9 m | 0% | tidak ada (langsung terjangkau) | 9 m | tidak ada (langsung terjangkau) | 0% |
| **Markas lv4** | 1 j 23 m | 80% | Obsidian 100% | 38 m | Obsidian 100% | 55% |
| **Markas lv5** (aliansi) | 4 j 50 m | 81% | Obsidian 100% | 2 j 4 m | Obsidian 89%, Pangan 11% | 57% |
| **Markas lv6** (migrasi) | 8 j 42 m | 68% | Pangan 82%, Obsidian 18% | 4 j 34 m | Pangan 100% | 47% |
| **Markas lv7** | 16 j 27 m | 70% | Pangan 100% | 8 j 27 m | Pangan 100% | 49% |
| **Markas lv8** | 29 j 9 m | 35% | Obsidian 100% | 17 j 55 m | Obsidian 100% | 39% |
| **Markas lv9** | 58 j 6 m | 25% | Pangan 100% | 40 j 14 m | Pangan 100% | 31% |
| **Markas lv10** | 120 j 7 m | 19% | Pangan 100% | 90 j 46 m | Obsidian 100% | 24% |

Per faksi (varian kota saja):

| Faksi | Markas lv5 | Markas lv6 | Markas lv10 |
| --- | --- | --- | --- |
| Tanpa faksi | 4 j 50 m | 8 j 42 m | 120 j 7 m |
| Orde Obsidian | 4 j 49 m | 8 j 38 m | 112 j 39 m |
| Klan Penjaga Bara | 4 j 50 m | 8 j 32 m | 117 j 38 m |
| Serikat Maritim Krakatau | 4 j 50 m | 8 j 42 m | 120 j 7 m |

Level akhir (kota saja): Markas Kaldera 10, Gudang 7, survivor_lodge 1, Tambang Obsidian #1 8, Ladang Abu #1 8, Tambang Obsidian #2 8, Ladang Abu #2 8, Kilang Sulfur #1 8, Kilang Sulfur #2 8, Ladang Abu #3 8, Sumur Geotermal #1 8, Sumur Geotermal #2 8, Tambang Obsidian #3 8, Ladang Abu #4 8, Kilang Sulfur #3 8, Ladang Abu #5 8, Tambang Obsidian #4 8, Kilang Sulfur #4 8, Sumur Geotermal #3 8. Barak dan Rumah Sakit tidak dibangun karena pemain ini tidak bertempur.

## b. Pasukan

Biaya dan waktu melatih 100 unit, dibanding produksi kota.
- "Jam produksi lvN": berapa lama seluruh bangunan produksi pada level N (tanpa faksi) membayar biaya itu, ditentukan oleh sumber daya yang paling lambat.
- "Batch": jumlah latihan pada level Barak minimum untuk tier itu (batas 50 × level Barak per batch).
- Power = ATK + DEF + HP/3 per unit (pasukan tempur saja).

| Unit | Biaya (P / O / S / G) | Latih 100 | Barak | Power | Power per 1.000 SD | Power per menit latih | Jam produksi lv1 | lv5 | lv10 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Penjaga Kaldera T1 | 3.000 / 2.000 / 0 / 0 | 40 m | lv1 (2 batch) | 3.000 | 600 | 75 | 5 j 0 m | 1 j 40 m | 28 m |
| Penjaga Kaldera T2 | 4.700 / 3.100 / 0 / 500 | 1 j 0 m | lv4 (1 batch) | 4.800 | 578 | 80 | — | 2 j 37 m | 44 m |
| Penjaga Kaldera T3 | 7.800 / 5.200 / 0 / 1.500 | 1 j 28 m | lv7 (1 batch) | 7.500 | 517 | 85 | — | 5 j 15 m | 1 j 25 m |
| Rover Abu T1 | 2.500 / 3.500 / 1.000 / 0 | 53 m | lv1 (2 batch) | 3.367 | 481 | 63 | — | 1 j 43 m | 30 m |
| Rover Abu T2 | 3.900 / 5.400 / 1.600 / 500 | 1 j 20 m | lv4 (1 batch) | 5.387 | 473 | 67 | — | 2 j 39 m | 47 m |
| Rover Abu T3 | 6.500 / 9.100 / 2.600 / 1.500 | 1 j 57 m | lv7 (1 batch) | 8.417 | 427 | 72 | — | 5 j 15 m | 1 j 25 m |
| Pelontar Sulfur T1 | 2.000 / 1.500 / 2.500 / 0 | 53 m | lv1 (2 batch) | 3.033 | 506 | 57 | — | 3 j 46 m | 57 m |
| Pelontar Sulfur T2 | 3.100 / 2.300 / 3.900 / 500 | 1 j 20 m | lv4 (1 batch) | 4.853 | 495 | 61 | — | 5 j 52 m | 1 j 28 m |
| Pelontar Sulfur T3 | 5.200 / 3.900 / 6.500 / 1.500 | 1 j 57 m | lv7 (1 batch) | 7.583 | 443 | 65 | — | 9 j 47 m | 2 j 27 m |
| Pengintai Abu T1 | 1.000 / 1.000 / 0 / 0 | 20 m | lv1 (2 batch) | — | — | — | 1 j 40 m | 33 m | 9 m |

Rata-rata per tier (Penjaga, Rover, Pelontar):

| Tier | Power per 1.000 SD | Power per menit latih | Biaya per unit |
| --- | --- | --- | --- |
| T1 | 529 | 65 | 60 |
| T2 | 515 | 69 | 98 |
| T3 | 463 | 74 | 171 |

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
| lv4 | 135 / 4.368 | 139 / 4.328 | 89 / 38 | 4.842 | 18.260 | 3,8× |
| lv5 | 140 / 6.976 | 232 / 7.224 | 152 / 65 | 8.281 | 29.750 | 3,6× |
| lv6 | 220 / 10.944 | 360 / 11.210 | 235 / 100 | 12.771 | 35.000 | 2,7× |
| lv7 | 310 / 16.202 | 535 / 16.658 | 340 / 145 | 18.500 | 42.400 | 2,3× |
| lv8 | 240 / 18.700 | 636 / 19.802 | 417 / 178 | 22.695 | 46.600 | 2,1× |

### Campuran rata T1, 1,5 × pasukan minimum (lebih aman, korban lebih sedikit)

| Level | Garnisun (unit / power) | Pasukan (unit / power) | Korban: terluka / gugur | Biaya korban | Hadiah | Hadiah ÷ biaya korban |
| --- | --- | --- | --- | --- | --- | --- |
| lv1 | 20 / 602 | 26 / 809 | 7 / 2 | 316 | 1.600 | 5,1× |
| lv2 | 45 / 1.390 | 68 / 2.117 | 17 / 7 | 901 | 3.300 | 3,7× |
| lv3 | 80 / 2.480 | 122 / 3.798 | 31 / 14 | 1.732 | 6.000 | 3,5× |
| lv4 | 135 / 4.368 | 208 / 6.475 | 57 / 23 | 3.026 | 18.260 | 6,0× |
| lv5 | 140 / 6.976 | 349 / 10.867 | 94 / 39 | 5.047 | 29.750 | 5,9× |
| lv6 | 220 / 10.944 | 540 / 16.813 | 147 / 62 | 7.952 | 35.000 | 4,4× |
| lv7 | 310 / 16.202 | 802 / 24.972 | 214 / 92 | 11.670 | 42.400 | 3,6× |
| lv8 | 240 / 18.700 | 954 / 29.703 | 256 / 111 | 14.011 | 46.600 | 3,3× |

### Campuran rata T2, pasukan minimum

| Level | Garnisun (unit / power) | Pasukan (unit / power) | Korban: terluka / gugur | Biaya korban | Hadiah | Hadiah ÷ biaya korban |
| --- | --- | --- | --- | --- | --- | --- |
| lv1 | 20 / 602 | 9 / 445 | 2 / 2 | 275 | 1.600 | 5,8× |
| lv2 | 45 / 1.390 | 26 / 1.294 | 16 / 5 | 1.247 | 3.300 | 2,6× |
| lv3 | 80 / 2.480 | 47 / 2.341 | 29 / 11 | 2.465 | 6.000 | 2,4× |
| lv4 | 135 / 4.368 | 85 / 4.236 | 51 / 22 | 4.586 | 18.260 | 4,0× |
| lv5 | 140 / 6.976 | 138 / 6.877 | 90 / 38 | 8.002 | 29.750 | 3,7× |
| lv6 | 220 / 10.944 | 219 / 10.914 | 140 / 60 | 12.545 | 35.000 | 2,8× |
| lv7 | 310 / 16.202 | 325 / 16.197 | 209 / 89 | 18.678 | 42.400 | 2,3× |
| lv8 | 240 / 18.700 | 389 / 19.386 | 252 / 108 | 22.577 | 46.600 | 2,1× |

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
