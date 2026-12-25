# Rancangan v1.2: Peta dunia Kaldera

Disusun 2026-12-25 dari rancangan chat desain dan keputusan pemilik. Koreksi a–e sudah dimasukkan.
Kalau berbeda dengan `docs/RENCANA_V1.2.md` §1, keputusan di sana yang berlaku.

Tanda **[usulan]** = belum diputuskan, boleh diusulkan ulang di fase yang disebut.

## 1. Prinsip

- Peta persegi dengan cincin konsentris. Makin dekat pusat, makin berharga dan makin berbahaya.
- Nama, lore, dan susunan wilayah asli Nusantara Baru. Tidak meniru nama atau tata letak game lain.
- Tempat ibadah tidak dipakai sebagai benteng atau sasaran serangan.
- Tidak ada zona aman. Perlindungan pemain lewat perisai.
- Target 500–750 pemain per server.

**Lore:** letusan berantai mengangkat dasar laut dan menimbun selat dengan abu, sehingga pulau-pulau menyatu. Selat lama menjadi lembah kering. Pusatnya Kaldera Tambora.

## 2. Ukuran dan tingkat wilayah

- 288×288 petak, dibagi 12×12 blok berukuran 24×24 petak.
- Satu blok = satu wilayah dengan satu benteng. Pengecualian: ibu kota memakai 2×2 blok di tengah (48×48 petak).
- Total 140 wilayah + 1 ibu kota.

| Tingkat | Letak (cincin blok dari luar) | Jumlah | Tema | Benteng |
|---|---|---|---|---|
| 1 | cincin 1 (terluar) | 44 | Tepian Abu | Pos Jaga |
| 2 | cincin 2 | 36 | Dataran Lumut | Kampung Kubu |
| 3 | cincin 3 | 28 | Lembah Selat (bekas selat kering) | Kubu Batu |
| 4 | cincin 4 | 20 | Lereng Belerang | Puri Obsidian |
| 5 | cincin 5, selain blok tingkat 6 | 8 | Kawah Bara | Menara Bara |
| 6 | cincin 5, satu blok per sisi | 4 | Danau Tiga Warna | Balai Kawah |
| 7 | pusat | 1 | Kaldera Tambora | Takhta Kaldera |

- Cincin 5 berisi 12 blok: 4 sudut dan 2 per sisi. Tingkat 6 mengambil satu blok di tiap sisi dengan pola putar, supaya keempat arah setara.
- Nama wilayah memakai nama tempat di Nusantara, misalnya Lembah Selat Alas, Lembah Selat Sape, Lereng Rinjani. Daftar lengkap **[usulan, 12B]**.
- Tidak ada laut di dalam peta. Tepi luar boleh berupa hiasan yang tidak bisa dimasuki.

## 3. Aturan wilayah di v1.2

- Tingkat 1–6 terbuka dan bisa direbut dengan aturan perebutan yang ada sekarang.
- Kaldera Tambora tampil tetapi tertutup. March boleh melintasinya, tetapi ia tidak bisa menjadi tujuan, tidak ada kota, titik sumber daya, atau kamp di dalamnya.
- **Batas:** satu aliansi memiliki paling banyak 5 wilayah.
- **Syarat tingkat:** untuk merebut wilayah tingkat T (2–6), aliansi harus memiliki minimal satu wilayah tingkat T−1. Dicek saat march serang dikirim dan saat tiba. Tingkat 1 tanpa syarat.
- Aliansi boleh melepas wilayah miliknya. Melepas wilayah lama tidak membatalkan kepemilikan wilayah yang lebih tinggi. **[usulan, 12E]**
- Apakah wilayah harus bertetangga dengan wilayah milik sendiri: belum diputuskan. Graf ketetanggaan disiapkan sejak 12B. **[12E]**
- Buff per tingkat menggantikan bonus zona lama. Isi dan angkanya **[usulan, 12E]**, disimulasikan sebelum dikunci.
- Wilayah milik aliansi membuka kabut bagi seluruh anggotanya.
- Batas anggota aliansi tetap 20, ditinjau di v1.5.

## 4. Gerbang penempatan kota

| Tingkat | Siapa yang boleh menempatkan kota (v1.2) |
|---|---|
| 1–3 | semua pemain |
| 4–6 | Markas 6 ke atas |
| 7 | tidak ada |

- Gerbang tidak berjadwal di v1.2. Pembukaan bertahap baru ada bersama musim (v1.5).
- Reset musim v1.5 memindahkan kota tingkat 4–6 ke tingkat 2–3, dan ke tingkat 1 jika penuh. Tingkat 1–3 harus selalu sanggup menampungnya. Dihitung dan diuji di 12B.

## 5. Penempatan pemain baru

- Peta dibagi 8 sektor berbentuk irisan dari pusat.
- Pemain baru dan bot mengisi satu sektor dulu, di tingkat 1–2, sampai kepadatan 40%, lalu pindah ke sektor berikutnya. Tujuannya peta tidak terasa kosong saat pemain masih sedikit.
- Setelah semua sektor mencapai 40%: putaran kedua di tingkat 1–2 sampai 60%, lalu tingkat 3 sampai 60%. Kalau semua penuh, pendaftaran ditolak dengan pesan yang jelas.
- Kota ditempatkan dekat kota aktif lain dengan jarak minimum.
- Perkiraan kebutuhan: satu kota sekitar 25 petak (5×5), sekitar 55% luas peta bisa ditempati kota. Dicek di 12B.

## 6. Objek di peta

- Level kamp dan titik sumber daya mengikuti tingkat wilayah: tingkat 1 kamp lv1–2, sampai tingkat 6 kamp lv7–8. Tabel tengahnya **[usulan, 12B]**.
- Jarak rata-rata dari kota ke titik dan kamp terdekat harus setara dengan peta sekarang, supaya keseimbangan kumpul, kamp, dan stamina tidak berubah.
- **Letusan:** pusatnya Kaldera Tambora. Area dampak mencakup tingkat 5–6. Material Letusan muncul di tingkat 4–5.
- Karena kota kini bisa berada di area letusan, penalti produksi −50% yang selama ini tidak pernah berlaku akan benar-benar terasa. Diperiksa ulang di 12G.

## 7. March

- Garis lurus, kecepatan tetap 4 petak per menit.
- Pengali medan berlaku sepanjang garis, supaya bonus Klan Penjaga Bara tetap berarti.
- Lava dan danau boleh dilintasi dengan pengali 0,5, tetapi tidak bisa ditempati.
- Radius kabut yang terbuka di sepanjang jalur: 4 petak (sekarang 3). **[usulan, 12B]**
- Tabel waktu tempuh ada di `docs/RENCANA_V1.2.md` §2.

## 8. Perisai dan batas serangan

| Aturan | Isi |
|---|---|
| Perisai pemula | 72 jam waktu game sejak kota dibuat, tanpa syarat Markas. Kota lama mendapatnya saat dipindah ke peta baru |
| Perisai harian | 8 jam, gratis sekali per hari game, dinyalakan manual |
| Item perisai | 8 jam dan 24 jam, langka |
| Perisai setelah kalah | 8 jam; kalah lagi dalam 24 jam setelah perisai itu habis: 24 jam |
| Jeda | 2 jam setelah perisai habis sebelum perisai harian atau item bisa dipakai. Tidak berlaku untuk perisai setelah kalah |
| Batas selisih | hanya kota dengan Markas ≥ Markas penyerang − 2; menyerang ke atas bebas; balasan 24 jam tanpa batas |

- **Berakhir saat pemain:** menyerang kota pemain, menyerang atau menggarnisun benteng pemain, menyerang march pengumpul, atau mengintai kota pemain. UI memberi peringatan sebelum aksi dikirim.
- **Tidak berakhir saat:** berburu kamp, mengumpulkan, atau relokasi.
- Perisai melindungi kota saja. March di peta tetap bisa diserang.

## 9. Relokasi

| Jenis | Aturan | Sumber |
|---|---|---|
| Pemula | titik bebas yang boleh ditempati; berlaku 7 hari game | gratis, sekali |
| Acak | titik acak di tingkat yang boleh ditempati | gratis, jeda 24 jam game |
| Aliansi | ke wilayah milik aliansi sendiri | item Panji Aliansi |
| Terarah | titik mana pun yang sah | item Batu Penunjuk |

- Ditolak kalau ada march aktif atau ada serangan yang sedang menuju kota.
- Jeda umum 6 jam game antar relokasi.
- Relokasi menggantikan migrasi Lombok → Sumbawa.

## 10. Bonus Serikat Maritim (pengganti sementara)

Laut hilang, jadi pelaut kini menjadi kafilah darat. Menggantikan bonus lama:

- biaya Pasar Bara −3 poin persentase;
- kapasitas angkut +15%;
- jeda relokasi −25%.

Ditinjau bersama pasukan khas faksi di v1.3.

## 11. Perpindahan dari peta lama

- Semua kota pindah ke tingkat 1–2 lewat penempatan per sektor, dengan bangunan, pasukan, item, Penyintas, dan progres misi utuh.
- March dan garnisun dipulangkan dulu. Tidak ada pasukan yang hilang.
- Benteng lama dihapus, semua benteng baru mulai netral.
- Kabut di-reset karena geografinya baru. Benteng wilayah selalu terlihat sebagai landmark.
- Setiap pemain lama mendapat satu relokasi pemula gratis dan perisai pemula 72 jam.
- Misi Bab 4 tentang zona perang menjadi "tempati wilayah tingkat 3 atau lebih tinggi" (tetap opsional). Yang sudah menyelesaikannya tidak terdampak.

## 12. Disiapkan untuk versi berikutnya (JANGAN dikerjakan di v1.2)

**v1.3:** jangkauan Menara Pengintai dihitung untuk skala peta ini.

**v1.5:** perebutan lengkap dan siklus musim 14 hari.

| Hari | Peristiwa |
|---|---|
| 1–2 | fase membangun, benteng dijaga pemberontak |
| 3 / 4 / 5 | tingkat 1 / 2 / 3 dibuka |
| 7 / 9 / 10 | tingkat 4 / 5 / 6 dibuka |
| 11 | tiga aliansi teratas ditetapkan |
| 12–13 | perebutan Kaldera Tambora, bertahan 10 menit |
| 14 | penobatan, hadiah, lalu semua wilayah di-reset |

- Pemenang: Datu Kaldera, dibantu Patih, Tumenggung, Syahbandar, dan Bendahara. Gelar dan buff bertahan sampai ibu kota berikutnya ditetapkan.
- Saat reset, kota di tingkat 4–6 dipindah ke tingkat 2–3 (jika penuh, ke tingkat 1) dan pemiliknya mendapat satu relokasi terarah gratis.
- Kota, pasukan, item, dan Penyintas tidak di-reset.
