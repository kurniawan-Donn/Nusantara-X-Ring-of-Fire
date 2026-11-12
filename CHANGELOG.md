# Changelog

Semua perubahan penting pada Nusantara X: Ring of Fire dicatat di sini.

Format mengikuti [Keep a Changelog](https://keepachangelog.com/id-ID/1.1.0/), dan versi mengikuti [Semantic Versioning](https://semver.org/lang/id/). Aturan kapan memakai patch, minor, atau major untuk game ini ada di `docs/RELEASE.md`.

## [Unreleased]

### Ditambahkan
- Kota baru berukuran 24×24 petak dengan 30 plot bertipe di lima distrik (Pusat, Utara, Timur, Selatan, Barat). Markas 3×3 di tengah, dan cincin tepi dikosongkan untuk Tembok v1.2.
- Bangunan produksi ganda: hingga 5 Ladang Abu, 4 Tambang Obsidian, 4 Kilang Sulfur, dan 3 Sumur Geotermal. Plotnya terbuka berpasangan seiring level Markas.
- Plot bangunan versi berikutnya tampil sebagai reruntuhan dengan nama dan keterangan: Pondok Penyintas, Pasar Bara, Kandang Kavaleri, Lapangan Panah, Menara Pengintai, Pusat Riset, Kedutaan, Balai Pahlawan.
- Panel "Daftar plot" sementara di HUD kota, sampai tampilan kota baru selesai.
- Laporan "Kompensasi pembaruan kota" untuk kota yang produksinya turun setelah pembaruan.
- Panel Dev: status plot dan atur level per plot.

### Diubah
- Barak lama kini menempati plot Barak Tombak di distrik barat.
- Kota lama dipindah otomatis ke tata letak baru saat server start. Bangunan lama menempati plot #1, plot tambahan yang sudah terbuka langsung diisi, dan produksi per sumber daya tetap 0,99–1,10× dari sebelumnya.
- Kota baru mulai dengan Ladang Abu #1 dan Tambang Obsidian #1. Ladang Abu #2 dan Tambang Obsidian #2 kosong dan siap dibangun.
- Bot penguji memilih antara membangun plot baru dan menaikkan bangunan yang ada, dengan Ladang Abu lebih dulu.

### Balancing
- Produksi, biaya, dan waktu bangun bangunan produksi kini per instans dari tabel. Jika semua plot yang terbuka dibangun sampai level Markas, total produksi tetap 0,93–1,10× dan total investasi 0,91–1,13× dari v1.0.
- Biaya dan waktu Markas, Gudang, Barak, dan Rumah Sakit tidak berubah.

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
