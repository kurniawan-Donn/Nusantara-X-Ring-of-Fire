# Changelog

Semua perubahan penting pada Nusantara X: Ring of Fire dicatat di sini.

Format mengikuti [Keep a Changelog](https://keepachangelog.com/id-ID/1.1.0/), dan versi mengikuti [Semantic Versioning](https://semver.org/lang/id/). Aturan kapan memakai patch, minor, atau major untuk game ini ada di `docs/RELEASE.md`.

## [Unreleased]

### Balancing
- Hadiah kamp Ash Walker level 5–8 kini berisi lebih banyak Sulfur dan Energi Geotermal (20% dan 10%), dengan jumlah total yang sama. Berburu di Sumbawa dan Tambora jadi lebih sepadan dengan mengumpulkan sumber daya.
- Hadiah misi Bab, misi harian, dan Pencapaian ditetapkan (kandidat "sedang"): hadiah sekali dari misi Bab dan Pencapaian dibagi dua dari angka awal, dan tonggak harian 80 poin kini juga memberi Ramuan Stamina Kecil. Kemajuan ke Markas 10 tetap sesuai anggaran percepatan sejak 11B-2.

### Ditambahkan
- Misi bertahap per Bab (Bab 1–6, dari "Keluar dari Bunker" sampai "Bayang Tambora"): setiap Bab berisi 4–6 misi yang aktif bersamaan, dengan teks cerita singkat dan hadiah Bab.
  - Misi wajib membuka Bab berikutnya; misi opsional (pindah ke zona perang, aliansi, berburu atau mengumpulkan saja, Pasar) bisa dikerjakan kapan saja.
  - Pelacak misi di HUD menyorot misi yang paling sejalan dengan saran upgrade, dengan tombol "Pergi" (ke bangunan, panel latih/rawat, Aliansi, atau kamp/titik sumber daya terdekat di peta) dan "Klaim".
  - Tombol "Misi" dengan lencana hadiah yang bisa diambil, panel Bab, dan pemberitahuan saat misi selesai.
  - Kemajuan dihitung dari data permainan yang tersimpan, jadi tidak hilang saat server mati. Misi hitungan (kamp, kumpul, latih, …) hanya menghitung sejak Babnya terbuka.
  - Hadiah berisi Penyintas yang tidak muat di Pondok tidak hilang: klaim ditolak sampai Pondok dinaikkan.
  - Kota lama: misi dan Bab yang sudah terpenuhi sebelum fitur ini ditandai selesai tanpa hadiah.
  - Bot penguji mengklaim hadiah misi; Panel Dev bisa menyelesaikan atau mereset misi, membuka Bab, dan menampilkan data yang dihitung.
- Pencapaian (tab "Pencapaian" di panel Misi): Pembangun, Pemburu Abu, Pemburu Puncak, Penyelamat, Pengumpul, dan Pedagang Bara, masing-masing dengan beberapa tingkat dan hadiah item. Dihitung dari seluruh riwayat akun yang tersimpan. Bot penguji mengklaim tingkat yang tercapai.
- Misi harian (tab "Harian" di panel Misi): 7 misi per hari (umum, pemburu, pengumpul) dengan poin, reset pukul 00.00 WIB.
  - Tonggak 20/40/60/80/100 poin memberi item. Tonggak yang tercapai tapi lupa diambil diberikan otomatis setelah reset.
  - Pemain yang hanya berburu atau hanya mengumpulkan tetap bisa mencapai 100 poin, walau melewatkan satu misi kecil.
  - Bot penguji mengklaim tonggak harian; Panel Dev bisa memilih ulang misi harian dan maju ke hari game berikutnya.
- Pasar Bara (plot Pusat, terbuka saat Markas mencapai level tertentu): tukar kelebihan satu sumber daya dengan sumber daya yang kurang, dengan pedagang NPC.
  - Kurs mengikuti nilai sumber daya; biaya turun dan kuota harian naik per level Pasar. Kuota dihitung dalam nilai per hari game dan direset pukul 00.00 WIB.
  - Tukar yang hasilnya tidak muat di Gudang ditolak dengan jumlah maksimum yang muat; stok di atas kapasitas boleh dijual. Tidak ada lingkaran tukar yang menguntungkan.
  - Panel Pasar: pilih jual/terima, jumlah (geser atau ketik), kurs, biaya, hasil, sisa kuota dan hitung mundur reset, "Isi maksimum yang muat", "Isi untuk kebutuhan berikutnya", dan 5 tukar terakhir.
  - Kartu tukar di antrean bangun, misalnya "Tukar 40 Geotermal → 243 Pangan · cukup untuk Pondok Penyintas → lv5", yang membuka panel Pasar sudah terisi. Saran tidak pernah menjual yang dibutuhkan upgrade berikutnya dan sesudahnya.
  - Kartu saran upgrade untuk membangun Pasar, menaikkan Pasar yang tertinggal dari Markas, dan saat kuota hari ini hampir habis.
  - Bot penguji menukar lewat saran yang sama dan menaikkan Pasar; Panel Dev bisa mengatur level Pasar, mereset kuota hari ini, dan melihat ledger tukar.
- Saran upgrade di antrean bangun yang kosong: paling banyak dua kartu per antrean, misalnya "Ladang Abu #3 → lv5 · Pangan paling kurang untuk Markas 8", dengan kekurangan biayanya. Klik kartu memfokuskan kamera dan membuka panel plot. Saran bisa disembunyikan, dan pilihannya diingat per pemain.
- Peluang menang di panel serang (kamp, kota, benteng): Mustahil, Sulit, Sedang, atau Mudah, dengan perkiraan gugur dan terluka. Kamp memakai garnisun publik per level; kota dan benteng hanya memakai laporan intai terakhirmu untuk target yang sama, dengan usia data dan peringatan jika lebih dari 2 jam waktu game. Tanpa laporan: "tidak diketahui, intai dulu".
- Panel benteng menampilkan "dikuasai sejak … (X jam lalu)", juga untuk penanda benteng di dalam Kabut Abu.
- Banner serangan masuk punya tombol "Ke kota" dan "Tarik pasukan" (menarik semua march yang belum pulang setelah konfirmasi; garnisun benteng tetap), baris "N march di luar", dan warna mendesak saat serangan tiba kurang dari 1 menit.
- Penyintas dan Pondok Penyintas:
  - Pondok berdiri di plot Pusat; kota baru mulai dengan Pondok lv1 dan 2 Penyintas, dan setiap kota lama mendapat Pondok lv1 dan 4 Penyintas sekali;
  - Penyintas datang sendiri sampai separuh kapasitas Pondok, diselamatkan dari kamp Ash Walker, dan ditemukan saat mengumpulkan; kelebihan di atas kapasitas ditolak dan dicatat di laporan;
  - pekerja di bangunan produksi menambah produksi instans itu; di Barak mempercepat latihan, di Rumah Sakit mempercepat perawatan;
  - Penyintas yang menganggur mempercepat pembangunan;
  - bonus waktu dikunci saat antrean mulai;
  - "Atur otomatis" dengan prioritas bawaan "Paling kurang untuk Markas berikutnya" (pekerja ke sumber daya yang paling lama ditunggu Markas), Seimbang, Militer, atau satu sumber daya, dan opsi menyisakan tukang; pilihannya diingat per kota;
  - opsi "Atur ulang otomatis" per kota: penugasan dihitung ulang saat Penyintas bertambah, Markas naik level, atau bangunan dengan slot kerja selesai di-upgrade; menyala untuk kota baru (2 Penyintas awal langsung bekerja), mati untuk kota lama agar penugasan manual tidak ditimpa;
  - panel Pondok Penyintas (jumlah, kedatangan berikutnya, bonus tukang, Atur otomatis, daftar bangunan dengan slot) dengan petunjuk jika penugasan jauh dari prioritas terpilih;
  - baris pekerja "Pekerja 1/2 [−][+]" beserta efeknya di panel bangunan;
  - "Penyintas 12/30" di ringkasan kota, dengan penanda jika ada Penyintas menganggur sementara slot kerja kosong;
  - Penyintas yang diselamatkan, ditemukan, atau ditolak tampil di laporan pertempuran dan kumpul.
- Panel Dev: tambah/kurangi Penyintas, atur kedatangan berikutnya, atur pekerja per bangunan, lihat ledger Penyintas.
- Bot penguji memakai "Atur otomatis" bawaan dengan "Atur ulang otomatis", dan menaikkan Pondok saat kedatangan alami berhenti.
- Antrean bangun kedua:
  - terbuka permanen saat Markas mencapai level 4 (kota yang Markasnya sudah level 4 atau lebih langsung mendapatkannya);
  - kedua antrean berjalan bersamaan, tetapi tidak boleh mengerjakan bangunan yang sama;
  - batas level tetap memakai level Markas saat ini.
- Percepatan di antrean bangun, latih, dan rawat:
  - pilih item sendiri dengan pratinjau sisa waktu, atau "Pakai otomatis" dengan mode "Selesaikan" atau "Tanpa pemborosan";
  - pilihan otomatis dihitung server dan dikonfirmasi lebih dulu;
  - peringatan kalau banyak waktu yang terbuang;
  - klik ganda tidak memakai item dua kali.
- "Selesaikan gratis" untuk bangunan dengan sisa 5 menit waktu game atau kurang.
- HUD menampilkan dua slot antrean bangun (slot kedua terkunci sampai Markas level 4). Notifikasi selesai menyebut "(dipercepat)" atau "(selesai gratis)".
- Panel Dev: atur sisa waktu antrean dan buka/tutup antrean bangun kedua.
- Bot penguji:
  - builder memakai antrean kedua, selalu menekan "Selesaikan gratis", dan mempercepat upgrade Markas yang lama;
  - semua bot memakai paket sumber daya dan membuka peti hanya saat perlu;
  - builder menabung untuk upgrade Markas berikutnya (tanpa `--boost`, latihan dan upgrade lain tidak lagi menghabiskan sumber daya Markas).
- Penanda benteng yang menembus Kabut Abu:
  - posisi dan nama ketiga Benteng Wilayah selalu terlihat di peta dunia dan minimap, juga dari Lombok;
  - benteng yang masih berkabut tampil tersamar, dengan warna pemilik kalau zonanya sudah dikuasai;
  - panelnya menampilkan nama, zona, "Dikuasai [TAG]" atau "Belum dikuasai", bonus zona, status "Belum diintai", dan tombol Intai;
  - garnisun dan penjaga NPC tetap baru terlihat setelah benteng diintai.
- Label benteng kini berukuran tetap di layar pada semua zoom peta.
- Stamina untuk menyerang kamp Ash Walker:
  - terisi ulang seiring waktu sampai batas maksimum;
  - setiap serangan kamp memakai stamina sesuai level kamp;
  - stamina dikembalikan kalau serangan tidak sempat bertempur (kamp sudah hilang, atau march dipanggil pulang);
  - serangan ke pemain dan benteng, kumpul, dan intai tidak memakai stamina.
- HUD menampilkan stamina dan kapan penuh lagi. Panel kirim march menampilkan biaya stamina dan alasan penolakan jika stamina kurang.
- Ramuan Stamina Kecil dan Ramuan Stamina di inventori.
- Inventori item: tombol Inventori di HUD dengan lencana item baru, tab per kategori (Percepatan, Sumber daya, Peti), detail item, pakai atau buka dengan jumlah pilihan, dan isi peti yang langsung ditampilkan.
- Item pertama:
  - percepatan umum, bangun, latih, dan rawat (dipakai di antrean mulai fase berikutnya);
  - paket sumber daya kecil dan sedang;
  - Peti Ash Walker dan Peti Bara Letusan.
- Sumber item:
  - peti dari kemenangan atas kamp Ash Walker (15–80% menurut level);
  - Peti Bara Letusan dari membawa pulang atau merebut Material Letusan.
  - Item yang didapat tercantum di laporan.
- Paket awal untuk akun baru, dan Paket Pembaruan v1.1 sekali untuk setiap akun lama, dengan laporan "Item diterima" dan notifikasi saat masuk.
- Panel Dev: tambah dan hapus item per akun, beri paket awal, dan lihat ledger item.
- Kota baru berukuran 24×24 petak dengan 30 plot bertipe di lima distrik (Pusat, Utara, Timur, Selatan, Barat). Markas 3×3 di tengah, dan cincin tepi dikosongkan untuk Tembok v1.3.
- Bangunan produksi ganda: hingga 5 Ladang Abu, 4 Tambang Obsidian, 4 Kilang Sulfur, dan 3 Sumur Geotermal. Plotnya terbuka berpasangan seiring level Markas.
- Plot bangunan versi berikutnya tampil sebagai reruntuhan dengan nama dan keterangan: Pondok Penyintas, Pasar Bara, Kandang Kavaleri, Lapangan Panah, Menara Pengintai, Pusat Riset, Kedutaan, Balai Pahlawan.
- Tampilan kota baru yang bisa dijelajahi:
  - geser dengan drag dan zoom ke arah kursor (0,6–1,5×), dibatasi tepi kota;
  - tombol "Ke Markas";
  - kota dibuka berpusat di Markas (zoom 1,0 di layar 1280 px, 0,8 di ±1000 px).
- Status plot yang jelas: kosong, terkunci, reruntuhan, sedang dibangun (perancah, bilah progres, sisa waktu), dan bangunan. Ada juga tooltip, cincin hover dan terpilih, serta panel sesuai status.
- "Mode bangun" untuk menyorot semua plot kosong yang siap dibangun.
- Ringkasan kota di HUD per jenis bangunan ("dibangun/terbuka", plus "maks N" kalau masih ada plot yang belum terbuka). Klik satu jenis untuk melihat plot berikutnya.
- Gambar bangunan berbeda per rentang level (1–3, 4–6, 7–10), plus alas tanah per distrik, reruntuhan, dan latar kota (masih placeholder).
- Laporan "Kompensasi pembaruan kota" untuk kota yang produksinya turun setelah pembaruan.
- Panel Dev: status plot, atur level per plot, dan "Isi semua plot".
- Gambar kota pertama hasil render 3D (prototipe gaya). Isinya:
  - Ladang Abu level 1–3 dan 7–10;
  - reruntuhan untuk semua bangunan versi mendatang;
  - alas plot;
  - latar kota lengkap dengan tanah per distrik, jalan, fondasi Tembok, dan batu di luar tembok;
  - kabut abu yang memudarkan tepi latar.
- Alat render aset kota untuk pengembang: `npm run render:assets` (Blender), `npm run render:compare`, panduan di `docs/ASSET_PIPELINE.md`, dan kredit model CC0 di `docs/ASSET_CREDITS.md`.

### Diubah
- Ikon item, status plot, dan HUD (18 ikon) kini bergambar akhir, menggantikan placeholder: jam pasir percepatan dengan palu, tombak, atau daun obat; sumber daya; Ramuan Stamina; Peti Abu dan Peti Bara; Penyintas, Pasar, dan misi; serta gembok, palu, tanda tambah, dan pilar patah di kota.
- Tanah kota di dalam tembok kini bertekstur: setiap distrik punya ciri sendiri (lempeng batu, kerikil obsidian, tanah retak, lumut, tanah terinjak) dengan batas yang lembut, jalan batu dengan bekas roda, dan benda kecil di tepi jalan seperti gerobak, kayu, peti, dan lentera padam.
- Gambar baru Markas Kaldera untuk tiga rentang level: kamp darurat dengan menara jaga (lv1–3), benteng tufa dengan menara beratap tumpang ijuk (lv4–6), dan benteng andesit berundak dengan sela bara dan atap kaca obsidian (lv7–10). Gerbang menghadap jalan selatan.
- Gambar baru bangunan produksi untuk tiga rentang level, menggantikan balok placeholder dan prototipe Ladang Abu lama:
  - Ladang Abu: baris tanaman dengan lumbung panggung beratap ijuk, lalu teras berundak dan rumah kaca kaca vulkanik;
  - Tambang Obsidian: galian terbuka berundak dengan tumpukan kristal ungu, rel, dan gerobak, makin dalam dan bercahaya di level tinggi;
  - Kilang Sulfur: kolam belerang kuning dengan tungku dan cerobong, lalu tanur bara dengan dua cerobong;
  - Sumur Geotermal: lubang uap dengan menara bor kayu, lalu menara bor baja dengan turbin.
- Gambar baru untuk bangunan kota lainnya, juga tiga rentang level, sehingga semua bangunan kini punya gambar final:
  - Gudang: tumpukan peti beratap ijuk, lalu rumah tufa beratap curam, lalu gudang andesit beratap ganda;
  - Pondok Penyintas: rumah panggung dengan tangga dan lentera, lalu tiga rumah panggung yang tersambung jembatan;
  - Pasar Bara: lapak beratap kain berwarna dan tungku bara, lalu pendopo beratap tumpang;
  - Barak: tenda dan rak tombak, lalu barak memanjang dengan lapangan latihan dan menara jaga;
  - Rumah Sakit Lapangan: tenda krem berlambang daun obat, lalu bangsal kayu dengan kolam air panas.
- Perancah baru berupa rangka terbuka: bangunan yang sedang di-upgrade tetap terlihat di belakangnya.
- Peta jalan versi diperbarui: militer baru, Tembok, dan Menara Pengintai di v1.3, riset v1.4, Kedutaan v1.5, Balai Pahlawan v1.6. Keterangan reruntuhan di kota mengikuti nomor versi baru.
- Laporan intai kota kini mencatat kota yang diintai, sehingga peluang menang hanya memakai laporan untuk kota yang sama.
- Membatalkan antrean bangun kini per antrean. Percepatan yang sudah dipakai tidak dikembalikan; sumber daya tetap kembali 50%.
- "Pakai otomatis" tidak lagi meminta konfirmasi ulang kalau waktu berjalan membuat pilihan item sama atau lebih hemat dari pratinjau. Konfirmasi ulang hanya diminta kalau dibutuhkan item lain atau lebih banyak item.
- Upgrade yang biayanya melebihi kapasitas Gudang kini ditolak dengan pesan "Kapasitas Gudang kurang: naikkan Gudang ke level X" dan tombol "Buka Gudang" (hanya jika sumber daya belum cukup).
- Bot pembangun menaikkan Gudang lebih dulu saat upgrade berikutnya tidak muat di Gudang.
- Barak lama kini menempati plot Barak Tombak di distrik barat.
- Kota lama dipindah otomatis ke tata letak baru saat server start. Bangunan lama menempati plot #1, plot tambahan yang sudah terbuka langsung diisi, dan produksi per sumber daya tetap 0,99–1,10× dari sebelumnya.
- Kota baru mulai dengan Ladang Abu #1 dan Tambang Obsidian #1. Ladang Abu #2 dan Tambang Obsidian #2 kosong dan siap dibangun.
- Bot penguji memilih antara membangun plot baru dan menaikkan bangunan yang ada, dengan Ladang Abu lebih dulu.
- Gambar kota kini dimuat dari file PNG sesuai `docs/ASSET_SPEC.md`, sehingga aset final cukup mengganti file. Tekstur kota memakai mipmap agar halus saat zoom jauh; peta dunia tidak terpengaruh.
- Zoom kota terjauh kini menyesuaikan ukuran layar, sehingga pinggir latar tidak pernah terlihat sebagai pita gelap. Di layar kecil batasnya tetap 0,6, sedangkan di 1280×800 menjadi ±0,78.
- Kedutaan (reruntuhan v1.5) dipindah dari jalan utara di depan Markas ke distrik Utara, sehingga tidak ada lagi plot yang menutup jalan.
- Semua bayangan di kota mengikuti matahari setinggi 55°. Gambar sementara Markas level 7–10 kini bertingkat (tembok rendah, cincin, menara) supaya bayangannya tidak terpotong.
- Latar kota hasil render disimpan sebagai WebP q90: 160 KB untuk keempat potongan, sedangkan PNG 4,9 MB. Unduhan di 10 Mbps sekitar 0,13 detik (PNG sekitar 4 detik), dan decode di Chrome 52 ms (PNG 74 ms). Total aset kota sekarang 1,0 MB (placeholder sebelumnya 0,7 MB).
- Performa dengan aset hasil render (Chrome 1920×935, kota penuh level 10, geser dan zoom selama 10 detik): rata-rata 59,9 FPS, minimum 59 per detik, frame terlama 33 ms.
- Performa (pane browser aplikasi, kota penuh level 10): geser dan zoom kota rata-rata 60 FPS di 1280 px dan ±1000 px. Peta dunia tetap 60 FPS sebelum dan sesudah perubahan.

### Diperbaiki
- Tukar di Pasar Bara dan migrasi ke Sumbawa menampilkan konfirmasi berhasil; item yang sudah habis tidak lagi menampilkan peringatan kapasitas; angka lencana di tombol Misi dan Inventori yang aktif terbaca.
- Tombol "Pergi" pada misi memberi tahu kalau belum ada kamp, titik sumber daya, atau Material yang terlihat; sebelumnya tidak terjadi apa-apa.
- Panel kirim pasukan tertutup saat petak lain diklik, jadi tidak lagi menunjuk sasaran yang lama.
- Teks yang keliru: "(mulai Fase 3)" dan "(mulai Fase 5)" di Barak, Rumah Sakit, dan Pengintai dihapus; isi Peti Ash Walker dan Peti Bara Letusan sesuai isinya; panel serang dan laporan menjelaskan bahwa pasukan terluka gugur kalau tidak ada tempat tidur di Rumah Sakit.
- Laporan hadiah misi harian menampilkan teks yang benar (sebelumnya muncul kunci mentah `reports.itemGrant.daily`).
- Peta dunia terbuka di kotamu setelah migrasi atau ganti akun, bukan di posisi kamera sebelumnya.
- Pemberitahuan lama (bangunan selesai, tahap letusan, hadiah) tidak muncul lagi setiap kali berpindah antara Kota dan Peta.
- Kabut yang dibuka march yang sedang bergerak disimpan sekali per pemain, bukan sekali per march, jadi server lebih ringan saat banyak march.
- Bot pengumpul dan penyerang membangun setiap jenis bangunan produksi yang belum mereka punya, termasuk Sumur Geotermal.
- Bintik kasar di tepi distrik Utara kota hilang: kerikilnya berhenti sebelum warna tanahnya memudar.
- Bangunan di belakang bangunan tinggi bisa diklik di bagian yang terlihat (misalnya Gudang di belakang Markas): klik kini mengikuti gambar, bukan kotak di sekitarnya.
- Kota tidak lagi tampil sebagai kotak hijau saat halaman dimuat ulang: ada layar memuat dengan kemajuan, dan tombol "Coba lagi" kalau sebagian gambar gagal dimuat.
- Build produksi tidak lagi memuat Panel Dev: sebelumnya ia ikut membaca mode development dari berkas pengaturan server.
- Server tidak lagi macet beberapa menit setelah lama mati: siklus letusan yang tidak berakibat apa-apa dilompati, dan semua ketertinggalan dikejar sebelum server menerima pemain. Mati 30 hari di TIME_SCALE 10 kini siap dalam hitungan detik; hasil bagi pemain tetap sama.
- Bot pembangun mengikuti saran upgrade yang sama dengan yang dilihat pemain dan kini mencapai Markas 9 dalam uji bot 60 menit TIME_SCALE 60 (sebelumnya 8).
- Label kota tidak lagi saling menumpuk.
  - Di semua zoom setiap plot hanya menampilkan lencana kecil: angka level, atau ikon untuk terkunci, sedang dibangun, kosong, dan reruntuhan.
  - Nama dan detail muncul saat plot disorot atau dipilih.
  - Tombol baru "Tampilkan nama" di toolbar kota menyalakan semua nama sekaligus, dan pilihannya diingat per pemain.
  - Lencana selalu berada di atas puncak bangunannya, sehingga tidak tertutup bangunan di depannya.

### Balancing
- Pasar Bara (laporan balancing "Fase 11D: Pasar Bara", kandidat Sedang):
  - plot Pasar terbuka di Markas 5;
  - nilai sumber daya Pangan 1 / Obsidian 0,74 / Sulfur 1,5 / Geotermal 8,3;
  - biaya tukar 30% di lv1 turun ke 15% di lv10; kuota harian 4.000 → 80.000 nilai per hari game;
  - saran tukar membeli sumber daya yang paling lama ditunggu walaupun sumber daya lain juga kurang, dan selalu menutup penuh kekurangannya;
  - kartu Pasar di saran upgrade tepat di bawah Markas (bangun dan "tertinggal dari Markas"), kuota habis tetap rendah.
  - Hasil simulasi: Markas 10 builder 9,5% lebih cepat dari 11C, Pangan 61–64% waktu tunggu (sebelumnya builder 87%), Pasar paling banyak 10% pendapatan.
- Urutan saran upgrade mengikuti pemain rajin: Pondok saat kedatangan alami berhenti, plot produksi baru, bangunan produksi yang tertinggal, Gudang untuk Markas, lalu Markas. Kartu Markas tidak lagi turun peringkat karena kekurangan yang lama, dan saran di bawah Markas menunggu sampai Markas dibangun. Pemain yang mengikuti saran kini sama cepat dengan pemain rajin di simulasi (laporan balancing "Saran upgrade"); sebelumnya Markas didahulukan sehingga produksi tertinggal.
- Penyintas (laporan balancing "Fase 11C"):
  - biaya Pondok Penyintas sekitar seperempat basis Barak (Pangan 40 / Obsidian 30 di lv1), karena Pondok bersaing dengan Markas untuk sumber daya dan antrean;
  - bonus produksi per pekerja +9%;
  - penyelamatan per kemenangan kamp lv1–8 menjadi 0,03 / 0,03 / 0,05 / 0,10 / 0,19 / 0,30 / 0,38 / 0,45, dan temuan saat kumpul min(0,3, muatan ÷ 55.000), sehingga separuh atas kapasitas Pondok terisi dalam ±1,5–2 hari bermain aktif dan Penyintas jarang ditolak karena Pondok penuh.
- Isi peti disesuaikan dengan anggaran percepatan (laporan balancing "Fase 11B-2"):
  - Peti Ash Walker berisi 1 item (sebelumnya 2); peluang mendapat peti per level kamp tidak berubah;
  - Peti Bara Letusan berisi 2 item (sebelumnya 3) dengan minimal 1 item uncommon, tanpa percepatan 3 jam dan 8 jam, dan percepatan 1 jam lebih jarang; paket sumber dayanya rata-rata tetap.
- Produksi, biaya, dan waktu bangun bangunan produksi kini per instans dari tabel. Jika semua plot yang terbuka dibangun sampai level Markas, total produksi tetap 0,93–1,10× dan total investasi 0,91–1,13× dari v1.0.
- Level tinggi kini lebih lama dan lebih mahal untuk semua bangunan (level 1–5 tidak berubah):
  - durasi level 6–10 ×4,6 / ×8,6 / ×13,9 / ×20,9 / ×30 (Markas lv10: 28 menit → 14 j 10 m);
  - biaya level 6–10 ×1,35 / ×1,83 / ×2,47 / ×3,33 / ×4,5 (Markas lv10: 43.300 → 194.850);
  - bangunan produksi ×6 lebih lama di semua level (level 1–5: 1–10 menit);
  - produksi per jam tidak berubah.
- Waktu latih ×4 dan waktu rawat ×3 (100 Infanteri T1: 10 → 40 menit).
- Hadiah kamp Ash Walker lv4–7 naik menjadi 18.260 / 29.750 / 47.600 / 70.000 (lv1–3 dan lv8 tetap).
- Gudang menjadi bagian jalur: upgrade Markas ke lv8 / lv9 / lv10 butuh Gudang lv3 / lv5 / lv7.
- Upgrade, latihan, dan perawatan yang sedang berjalan saat pembaruan tetap selesai pada waktu lamanya.
- Biaya stamina serangan kamp lv1–8: 4 / 4 / 6 / 10 / 16 / 17 / 19 / 20. Stamina maksimum 120, terisi 12 per jam (penuh dalam 10 jam).
- Hadiah kamp Ash Walker lv6 / lv7 / lv8 menjadi 35.000 / 42.400 / 46.600 (sebelumnya 47.600 / 70.000 / 88.000), supaya serangan kamp level tinggi tidak jauh lebih menguntungkan per stamina.
- Peti Ash Walker kini hanya berisi percepatan (paket sumber daya dihapus).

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
