# Changelog

Semua perubahan penting pada Nusantara X: Ring of Fire dicatat di sini.

Format mengikuti [Keep a Changelog](https://keepachangelog.com/id-ID/1.1.0/), dan versi mengikuti [Semantic Versioning](https://semver.org/lang/id/). Aturan kapan memakai patch, minor, atau major untuk game ini ada di `docs/RELEASE.md`.

## [Unreleased]

## [1.1.2] - 2026-12-25

### Diperbaiki
- Server bisa berhenti memproses march kalau banyak anggota satu aliansi membuka kabut pada saat yang sama. Petak yang baru terbuka sekarang dikirim sekali ke setiap anggota.

## [1.1.1] - 2026-12-25

### Ditambahkan
- Misi wajib "Bangun Rumah Sakit Lapangan" di Bab 2, tampil sebelum misi kamp. Kalau Bab 2-mu sedang terbuka dan Rumah Sakit sudah ada, misinya langsung selesai dan hadiahnya bisa diklaim. Bab yang sudah selesai tidak berubah.
- Panel serang memberi peringatan merah kalau pasukan terluka tidak akan mendapat tempat tidur, dengan tombol "Buka Rumah Sakit".

### Diubah
- Peluang menang dijelaskan dengan kalimat, misalnya "Sulit: pasti menang, tetapi sekitar 60% pasukan menjadi korban".
- Pelacak misi selalu menampilkan misi wajib, dengan satu misi opsional di baris kecil di bawahnya.
- "Pergi" pada misi kamp memilih kamp dengan level terendah, lalu yang terdekat.
- "Pergi" menutup panel Misi. Misi percepatan juga punya tombol "Pergi".
- Panel Misi menjelaskan bahwa aksi sebelum Bab terbuka tidak dihitung.
- Durasi percepatan tampil di sudut ikonnya, dan kartu saran tampak seperti tombol.
- Tombol di Pasar Bara yang tidak bisa dipakai menampilkan alasannya.
- "Terluka" di HUD membuka tab perawatan di Rumah Sakit.
- Laporan intai menyebut daerah yang terbuka dan jumlah petak barunya.
- "Peti Obsidian" berganti nama menjadi "Paket Obsidian", karena isinya langsung sumber daya. Penulisan level seragam: "Lv 4".

### Diperbaiki
- Perisai dan pemberitahuan letusan memakai waktu nyata, sama seperti hitung mundur di HUD.
- Pencarian aliansi tidak lagi menulis "tidak ada yang cocok" saat memang belum ada aliansi.
- Penjelasan Power tidak lagi berupa rumus.

### Balancing
- Misi Bab 2 "Latih 100 pasukan" menjadi 50, misi Bab 3 "4 Penyintas bekerja" menjadi 3, dan misi Bab 4 "Rumah Sakit lv 6" menjadi lv 3. Kalau kemajuanmu sudah melewati target baru, misinya langsung selesai.

## [1.1.0] - 2026-12-23

Versi 1.1 membuat kota lebih dalam: 30 plot bangunan dengan gambar baru, dua antrean bangun, Penyintas, Pasar Bara, dan misi yang menuntun dari Markas 1. **Kota lama dipindah otomatis ke tata letak baru saat server start.** Kalau produksinya turun, kota itu mendapat kompensasi sekali.

### Ditambahkan

**Kota**
- Kota 24×24 petak dengan 30 plot di lima distrik, yang terbuka seiring level Markas. Plot bangunan versi berikutnya tampil sebagai reruntuhan.
- Bangunan produksi ganda: hingga 5 Ladang Abu, 4 Tambang Obsidian, 4 Kilang Sulfur, dan 3 Sumur Geotermal.
- Kota bisa digeser dan diperbesar, dengan tombol "Ke Markas", "Mode bangun" (menyorot plot kosong), dan "Tampilkan nama", serta ringkasan kota di HUD.
- Gambar baru untuk semua bangunan dalam tiga rentang level (1–3, 4–6, 7–10), tanah per distrik, perancah, dan 18 ikon.

**Antrean dan percepatan**
- Antrean bangun kedua, terbuka permanen di Markas 4.
- Percepatan untuk antrean bangun, latih, dan rawat: pilih sendiri, atau "Pakai otomatis" ("Selesaikan" atau "Tanpa pemborosan").
- "Selesaikan gratis" untuk bangunan dengan sisa 5 menit waktu game atau kurang.

**Inventori dan item**
- Inventori berisi percepatan, paket sumber daya, Ramuan Stamina, dan peti. Item didapat dari kamp Ash Walker, Material Letusan, dan misi.
- Paket awal untuk akun baru, dan Paket Pembaruan v1.1 sekali untuk setiap akun lama.

**Stamina**
- Serangan ke kamp Ash Walker memakai stamina, yang terisi ulang seiring waktu. Stamina kembali kalau serangan tidak sempat bertempur. Kumpul, intai, dan serangan ke pemain atau benteng tidak memakai stamina.

**Penyintas**
- Pondok Penyintas menampung Penyintas yang datang sendiri, diselamatkan dari kamp, atau ditemukan saat mengumpulkan. Kota baru mulai dengan 2 Penyintas, kota lama mendapat 4.
- Penyintas yang bekerja menambah produksi atau mempercepat latihan dan perawatan. Yang menganggur mempercepat pembangunan.
- "Atur otomatis" membagi pekerja menurut prioritas, dan "Atur ulang otomatis" mengulanginya saat keadaan kota berubah.

**Pasar Bara**
- Terbuka di Markas 5: tukar kelebihan satu sumber daya dengan yang kurang, dengan biaya dan kuota harian yang membaik per level Pasar.
- Kartu saran menawarkan tukar yang menutup kekurangan untuk upgrade berikutnya.

**Misi**
- Misi bertahap Bab 1–6 dengan cerita, hadiah, pelacak di HUD, dan tombol "Pergi".
- Misi harian: 7 misi, lima tonggak hadiah, reset pukul 00.00 WIB. Tonggak yang lupa diambil diberikan otomatis.
- Pencapaian bertingkat: Pembangun, Pemburu Abu, Pemburu Puncak, Penyelamat, Pengumpul, dan Pedagang Bara.
- Kota lama: misi yang sudah terpenuhi sebelum pembaruan ditandai selesai tanpa hadiah.

**Bantuan keputusan**
- Saran upgrade di antrean bangun yang kosong, lengkap dengan alasan dan kekurangan biayanya.
- Peluang menang di panel serang (Mustahil, Sulit, Sedang, Mudah) dengan perkiraan korban. Kota dan benteng memakai laporan intaimu sendiri.
- Benteng Wilayah selalu terlihat di peta dan minimap walau tertutup kabut, dengan warna pemilik dan "dikuasai sejak". Garnisunnya baru terlihat setelah diintai.
- Banner serangan masuk punya tombol "Ke kota" dan "Tarik pasukan".

**Untuk pengembang**
- Alur aset Blender dan SVG (`npm run render:assets`, `npm run render:icons`), panduan di `docs/ASSET_PIPELINE.md`.
- Panel Dev untuk plot, antrean, item, stamina, Penyintas, Pasar, dan misi. Bot penguji memakai hampir semua sistem v1.1.
- Metrik tick server dirinci per fase.

### Diubah
- Barak lama menempati plot Barak Tombak di distrik barat.
- Membatalkan antrean bangun kini per antrean. Percepatan yang sudah dipakai tidak dikembalikan; sumber daya tetap kembali 50%.
- Upgrade yang biayanya melebihi kapasitas Gudang ditolak dengan pesan yang menyebut level Gudang yang dibutuhkan dan tombol "Buka Gudang".
- Label benteng berukuran tetap di semua zoom peta.
- Peta jalan versi: militer baru, Tembok, dan Menara Pengintai di v1.3, riset v1.4, Kedutaan v1.5, Balai Pahlawan v1.6.

### Balancing

**Bangunan**
- Produksi per jam seluruh kota hampir sama dengan v1.0 (0,93–1,10×) kalau semua plot yang terbuka dibangun sampai level Markas.
- Level 6–10 lebih lama (×4,6 sampai ×30) dan lebih mahal (×1,35 sampai ×4,5). Markas lv10: 28 menit → 14 j 10 m, dan 43.300 → 194.850 sumber daya.
- Bangunan produksi ×6 lebih lama di semua level (level 1–5: 1–10 menit).
- Upgrade Markas ke lv8 / lv9 / lv10 butuh Gudang lv3 / lv5 / lv7.

**Pasukan dan kamp**
- Waktu latih ×4 dan waktu rawat ×3 (latih 100 Infanteri T1: 10 → 40 menit).
- Hadiah kamp lv4–8 menjadi 18.260 / 29.750 / 35.000 / 42.400 / 46.600. Hadiah lv5–8 berisi 20% Sulfur dan 10% Geotermal.
- Stamina maksimum 120, terisi 12 per jam. Biaya serangan kamp lv1–8: 4 / 4 / 6 / 10 / 16 / 17 / 19 / 20.

**Pasar dan Penyintas**
- Biaya Pasar 30% di lv1 turun ke 15% di lv10; kuota 4.000 → 80.000 nilai per hari game.
- Setiap pekerja menambah 9% produksi bangunannya.

Upgrade, latihan, dan perawatan yang sedang berjalan saat pembaruan tetap selesai pada waktu lamanya.

### Diperbaiki
- Server tidak lagi macet beberapa menit setelah lama mati: ketertinggalan dikejar dalam hitungan detik sebelum pemain diterima, dengan hasil yang sama.
- Ada layar memuat dengan kemajuan dan tombol "Coba lagi", menggantikan kotak hijau saat halaman dimuat ulang.
- Bangunan di belakang bangunan tinggi bisa diklik di bagian yang terlihat.
- Pemberitahuan lama tidak muncul lagi setiap kali berpindah antara Kota dan Peta.
- Peta terbuka di kotamu setelah migrasi atau ganti akun, bukan di posisi kamera sebelumnya.
- Panel kirim pasukan tertutup saat petak lain diklik, jadi tidak lagi menunjuk sasaran yang lama.
- "Pergi" pada misi memberi tahu kalau belum ada kamp, titik sumber daya, atau Material yang terlihat.
- Tukar di Pasar Bara dan migrasi ke Sumbawa menampilkan konfirmasi berhasil.
- Teks yang keliru di Barak, Rumah Sakit, Pengintai, peti, dan laporan hadiah harian. Panel serang dan laporan kini menjelaskan bahwa pasukan terluka gugur kalau tidak ada tempat tidur di Rumah Sakit.
- Build produksi tidak lagi memuat Panel Dev.

## [1.0.0] - 2026-11-12

Rilis pertama: MVP lengkap (Fase 0–10B-2).

### Kota & ekonomi
- Akun dengan pilihan tiga faksi (Orde Obsidian, Klan Penjaga Bara, Serikat Maritim Krakatau), masing-masing dengan bonus sendiri; faksi bisa diganti sekali gratis.
- Kota isometrik dengan delapan bangunan: Markas Kaldera, Ladang Abu, Tambang Obsidian, Kilang Sulfur, Sumur Geotermal, Gudang, Barak, dan Rumah Sakit Lapangan.
- Empat sumber daya dengan produksi berbasis waktu (tetap berjalan saat offline), kapasitas dan jumlah terlindung di Gudang, serta antrean bangunan dengan batal dan refund.

### Pasukan
- Infanteri, Kendaraan, Artileri (keunggulan segitiga), dan Pengintai, dengan tier T1–T3.
- Antrean latihan di Barak, serta tempat tidur dan antrean perawatan di Rumah Sakit Lapangan.

### Peta & Kabut Abu
- Peta isometrik Lombok–Sumbawa yang dibuat secara deterministik dari seed: medan, zona, landmark, dan dermaga.
- Kabut Abu per pemain yang terbuka oleh kota, march, dan intai, serta dibagi dengan anggota aliansi.
- Titik sumber daya berlevel yang muncul kembali setelah habis.

### March
- March kumpul, intai, serang, dan garnisun dengan pathfinding A* dan penyeberangan dermaga.
- Panggil pulang, laporan (kumpul, intai, pertempuran), dan batas march bersamaan per level Markas.

### Pertempuran
- Pertempuran berbasis ronde dengan korban terluka dan gugur, serta jarahan di atas jumlah terlindung.
- Kamp Ash Walker [NPC] level 1–8 dengan hadiah.
- Serangan antarpemain hanya di zona perang Sumbawa; perisai dan banner serangan masuk.

### Aliansi & benteng
- Aliansi (buat, gabung, terima, keluar, keluarkan, bubar) dengan chat real-time dan badge belum dibaca.
- Migrasi gratis ke Sumbawa di Markas level 6.
- Tiga Benteng Wilayah dengan garnisun NPC, garnisun pemain, dan bonus zona untuk aliansi pemilik.

### Event letusan
- "Kemarahan Cincin Api": letusan berkala di Kaldera Tambora dengan peringatan, korban per menit, jeda pengumpulan, dan penalti produksi.
- Material Letusan yang diperebutkan setelah letusan, beserta efek visual dan notifikasi global.

### Bot
- Bot penguji berlabel (builder, gatherer, raider) yang memakai API seperti pemain biasa, lengkap dengan aliansi, perebutan benteng, chat, dan perilaku saat letusan.

### Alat dev
- Panel Dev: sumber daya, selesaikan timer, pindah kota, lawan uji, perisai, kamp, letusan, aliansi bot, pemilik benteng, FPS, dan metrik server.
- Reset dunia dev yang mempertahankan akun tertentu (`npm run db:reset-world`).
- Tata letak HUD dengan laci, banner koneksi ulang, audit i18n otomatis, serta dua bahasa (Indonesia dan Inggris).
- Versi game ditampilkan di layar masuk dan HUD, dan ikut di `GET /health`.

### Balancing
- Alat simulasi dan laporan balancing (`npm run balance`), dengan uji bot 30 menit.
- Penerapan balancing 10B-2:
  - laju kumpul 2.500/jam;
  - Tambang Obsidian 650/jam;
  - biaya Rover Abu 25/35/10;
  - pengali biaya T2 ×1,55 dan T3 ×2,6;
  - garnisun NPC benteng diperkuat;
  - hadiah kamp level 1–3 dinaikkan;
  - jendela Material Letusan 30 menit.
