# TODO — Nusantara X: Ring of Fire

Catatan pekerjaan yang ditunda, dikelompokkan menurut kapan dikerjakan. Perbarui setiap akhir fase. Item yang selesai pindah ke bagian **Selesai** di bawah.

## v1.1 — Kota lebih dalam

**Fase 11A-1 (2026-11-12):** plot kota 24×24 dan bangunan produksi ganda (data, server, migrasi, balancing). Rincian di GDD §5 dan laporan balancing bagian "Kota v1.1".

**Lanjutan v1.1:**
**Fase 11A-2 (2026-11-12):** tampilan kota baru (kamera geser/zoom, label terbaca, status plot, ringkasan kota, aset berbasis file). Rincian di GDD §5 "Tampilan kota" dan `docs/ASSET_SPEC.md`.

**Fase 11A-3 (2026-11-12):** alur aset Blender (`tools/render`, `docs/ASSET_PIPELINE.md`), matahari 55°, Git LFS, latar WebP dengan kabut tepi, zoom minimum dinamis, Kedutaan dipindah dari jalan utara.

- [x] **Label berdekatan** (diperbaiki setelah 11A-3): sekarang lencana di semua zoom, nama hanya saat disorot atau dipilih, plus tombol "Tampilkan nama". Saat "Tampilkan nama" aktif, nama di kota penuh masih bisa bertumpuk; itu pilihan pemain.
- [ ] **Ringkasan kota dengan alat dev:** level per plot yang diatur Panel Dev bisa membuat "dibangun" lebih besar dari "terbuka" (misalnya 4/2 setelah Markas diturunkan). Hanya terjadi lewat alat dev.
- [x] **Fase 11B-1b (2026-11-13):** penyeimbangan durasi dan biaya level tinggi (varian P5: biaya lv6–10 hingga ×4,5, durasi hingga ×30, produksi ×6, latih ×4, rawat ×3), hadiah kamp lv4–7, alasan `warehouse_too_small`, bot menaikkan Gudang. Rincian di GDD §5 "Kurva level tinggi", laporan balancing "Perubahan 11B-1b", `docs/RENCANA_FASE_11B-1b.txt`, `docs/STUDI_DURASI_11B-1b.md` (historis: dibuat dengan config 11B-1).
- [x] **Hadiah kamp (keputusan 11B-1c, 2026-11-13):** tiga opsi di bawah ditutup. Garnisun tidak diubah; masalahnya frekuensi serangan, jadi ditambah Stamina (varian B). Batas rasio per zona (Lombok 4×, Sumbawa 5×, Tambora 6×) dipertahankan sebagai plafon, dan pengali zona 1,0. Peti kamp hanya berisi percepatan.
- [x] **Peti kamp dan anggaran percepatan (diputuskan 2026-11-17, Fase 11B-2):** anggaran P2/P3 ditetapkan. Isi peti diubah: Peti Ash Walker 1 tarikan dengan peluang drop per level tetap; Peti Bara 2 tarikan, minimal 1 uncommon, tanpa 3 j dan 8 j, 1 j jarang. Kelebihan di Lombok dibiarkan. Rincian di laporan balancing "Fase 11B-2".
- [x] **Pengumpulan di akhir permainan (ditutup 2026-11-17, tidak diubah):** pembagian peran disengaja: berburu kamp untuk sesi aktif (dibatasi stamina), mengumpulkan untuk penghasilan saat pemain tidak aktif. Usulan (a) titik lv7 untuk Markas 8+ dan (b) laju ×1,25 per level titik tidak diterapkan. Catatan bermain: di Sumbawa berburu kamp terasa lebih menguntungkan, dan mengumpulkan tetap berguna saat game ditinggal.
- [x] ~~`DESIGN-TODO` **Hadiah kamp vs biaya Markas (11B-1b):** batas hadiah ≤ 4× biaya korban hanya mengizinkan ×1,02–×1,12 untuk lv4–7, sehingga hadiah ÷ biaya satu upgrade Markas di tahap pemain turun dari 1,6–2,5 menjadi 0,5–1,1. Pilihan untuk dibahas di 11B-2: menaikkan garnisun kamp lv4–8 (korban lebih besar, hadiah boleh naik), melonggarkan batas 4× untuk kamp Sumbawa/Tambora, atau menambah hadiah item (peti) alih-alih sumber daya.~~ Ditutup oleh keputusan 11B-1c (Stamina).
- [ ] **Ramuan stamina sebagai hadiah 11E** (Fase 11B-1c): `stamina_s` / `stamina_m` belum ada di peti, paket, atau loot. Calon hadiah quest dan misi harian; nilai stamina yang diberikan per hari harus masuk perhitungan anggaran 11E bersama percepatan (stamina setara serangan kamp tambahan, jadi juga setara pendapatan raider).
- [ ] **11E: hadiah saat menyelesaikan bangunan dan membunuh monster** (ide 2026-11-16): bagian dari quest dan misi harian. Hadiahnya (sumber daya, percepatan, stamina) masuk anggaran 11E yang sama dengan ramuan stamina di atas.
- [ ] **Ukur FPS peta dengan penanda benteng** (dilewati di fase penanda, 2026-11-17): pada sesi uji browser berikutnya, dengan panel browser **terlihat** (panel tersembunyi membatasi frame), buka Panel Dev → FPS dan baca `window.__nxFps` saat menggeser peta di sekitar penanda. Pembanding: 59,9 FPS (11A-3).
- [ ] **Warna pemilik pada penanda tersamar** (fase penanda): sekarang hanya diuji lewat test unit (`apps/client/test/mapMarkers.test.ts`). Cek di browser saat ada benteng yang berpindah kepemilikan di dunia dev: penanda berkabut berwarna sekutu/musuh di peta dan minimap, panel "Dikuasai [TAG]".
- [ ] **Penanda peta: dermaga Selat Alas** (kandidat berikutnya untuk lapisan penanda, `config/mapMarkers.ts` + gaya `world.marker` di manifest). Sekarang hanya benteng.
- [ ] **Tampilan data intai lama belum dibuat** (keputusan 2026-11-16): petak yang terbuka tetap terbuka, jadi benteng hanya punya dua keadaan (terbuka, atau tertutup "Belum diintai"). Tampilan "data terakhir + usia data" baru diperlukan kalau kabut suatu saat bisa menutup kembali (badai abu, letusan). Sudah ada satu kasus tertutup lagi: pemain yang keluar dari aliansi kembali ke kabutnya sendiri; benteng itu memakai keadaan tertutup biasa.
- [x] **Bot run 11B-2 (TIME_SCALE 60, 2026-11-17):** 20 bot baru tanpa `--boost`, 60 menit nyata (±60 jam waktu game), server kedua (port 3100) dengan salinan dev.db yang di-reset ke dunia bersih.
  - Server: 0 error, 1 tick lambat (253 ms).
  - Fitur terpakai: antrean kedua (semua kota terbuka; 28 siklus dengan dua slot sibuk), selesai gratis 10×, pakai otomatis untuk Markas 15× (1.775 menit game: 5 m ×31, bangun 15 m ×23, umum 15 m ×21, 1 j ×16), 82 paket, 20 peti.
  - Markas akhir: builder 8 (semua), gatherer 6, raider 6. Simulasi skenario c: Markas 9 setelah 60 jam. Builder kurang satu level karena bot hanya melakukan satu aksi per siklus 5–15 detik nyata (= 5–15 menit game di TIME_SCALE 60). Gatherer dan raider berhenti di Markas 6 karena strateginya (Markas hanya naik di langkah umum sampai 6).
  - Dua run sebelumnya gagal sebagai pembanding: builder macet di Markas 4. Penyebabnya bot lama melatih pasukan dan menaikkan bangunan lain dengan sumber daya yang dibutuhkan Markas. Selama ini hal itu tertutup oleh `--boost`. Sudah diperbaiki (`spendableAfterHqReserve`, `chooseBuilderUpgrade`, `msUntilFreeFinish`).
- [x] **FPS kota 11B-2 (2026-11-17):** diukur di Chrome 1745×850, 10 detik geser + zoom per putaran: antrean kosong 59,7 / 60,0; dua antrean berjalan 60,0 / 60,1; dua antrean + pemilih percepatan terbuka 60,1 (acuan 11A-3: 59,9). Pengukuran lewat panel Browser aplikasi tidak bisa dipakai, karena panel tersembunyi atau diubah ukurannya membatasi frame.
- [ ] **Bot gatherer tanpa Sumur Geotermal:** strategi gatherer tidak membangun Sumur Geotermal, jadi Markas 5 (200 Geotermal) hanya tercapai lewat Material Letusan atau paket. Perilaku bot lama; tinjau saat bot diperbarui.
- [ ] **Pantau di sesi bermain:** latih ×4 / rawat ×3 (ritme benteng, pulih 3–4 jam), Gudang lv7 sebelum Markas lv10, porsi waktu antrean 40–60% (kota saja) dan 50–70% (kota + kumpul). Bot run 11B-2: 195 kalah / 133 menang, dan 2 benteng direbut.
- [ ] `DESIGN-TODO` `warehouse_too_small` hanya dipakai saat upgrade belum terjangkau; stok di atas kapasitas (paket, K2) tetap boleh membayar biaya yang lebih besar dari Gudang.
- [ ] 11B: inventori dan sumber item selesai di 11B-1 (2026-11-13), penyeimbangan durasi di 11B-1b (2026-11-13). Fitur 11B-2 (antrean kedua, percepatan, selesai gratis, pakai otomatis, Panel Dev, bot) selesai 2026-11-17 (rencana `docs/RENCANA_FASE_11B-2.txt`). Yang tersisa: angka isi peti (persetujuan) dan uji bot TIME_SCALE 60. Sesudahnya 11C Penyintas + Pondok Penyintas, 11D Pasar Bara, 11E quest dan misi harian. Plot Pondok dan Pasar sudah ada (reruntuhan `{ version: '1.1' }`); ganti `unlock` ke `{ hqLevel }` saat bangunannya dibuat.
- [ ] **Cadangan tuas Markas 6 — T7 (keputusan 2026-11-17: tanpa tuas):** skenario c kota + kumpul 3 j 59 m, b 4 j 19 m, a 4 j 34 m. Kalau sesi bermain dengan antrean kedua terasa terlalu cepat, berikan paket awal saat Markas 6 (bukan saat kota dibuat). Tuas ini membuat Markas 6 sama dengan skenario b, dan Markas 10 tidak berubah. Tuas lain (antrean kedua di Markas 5/6, paket awal lebih kecil, anggaran awal lebih kecil) terbukti tidak berpengaruh.
- [x] **`plan_changed` di TIME_SCALE tinggi (11B-2):** diperbaiki 2026-11-17. Pilihan server yang sama dengan atau lebih hemat dari pratinjau langsung dipakai. Konfirmasi ulang hanya diminta kalau pilihan baru memakai item lain atau lebih banyak item.
- [ ] **11E: Percepatan 3 j dan 8 j sebagai calon hadiah** (Fase 11B-2): sejak isi Peti Bara diubah, keduanya tidak punya sumber. Masukkan ke hadiah quest dan misi harian 11E dalam anggaran 60% bagian 11E (laporan balancing "Fase 11B-2").
- [ ] **Satu antrean, lebih banyak upgrade:** total waktu bangun bangunan produksi tetap ±v1.0, tetapi jumlah upgrade yang harus diklik 2–5× lebih banyak sampai antrean kedua (11B). Amati saat bermain.
- [ ] **Balik modal di sekitar penambahan plot** (8 dari 40 level instans < 0,75× v1.0, misalnya Kilang Sulfur lv8 ×0,61): sengaja tidak diratakan (keputusan 2026-11-12). Amati apakah upgrade itu terasa terlalu murah.
- [ ] Produksi ×0,93 di level tepat sebelum plot ketiga terbuka (Ladang M2, Tambang M4, Kilang M5, Sumur M8). Konsekuensi syarat monoton; kota lama di posisi itu dibayar kompensasi sekali saat migrasi.
- [ ] `DESIGN-TODO`: distrik Pusat Riset, Kedutaan, dan Balai Pahlawan (ditetapkan di peta 11A-1).

- [ ] **Fase 11C (Penyintas):** 11C-1 selesai 2026-11-17, angka final kandidat C 2026-11-18 (commit `balance:`; laporan "Fase 11C"), 11C-2 selesai 2026-11-18 (UI, "Atur ulang otomatis", bot). Hasil C bergantung pada prioritas "Paling kurang untuk Markas berikutnya": di simulasi builder/raider 5–9% lebih cepat ke Markas 10, gatherer ±0%. Amati di sesi bermain apakah bonusnya terasa dan apakah pemain mengganti prioritas ke Seimbang (yang kembali lebih lambat).
- [x] **FPS kota 11C-2: belum diukur, diukur ulang di 11F sebelum rilis v1.1.0.** Alasan dilewati (keputusan 2026-11-20): perubahan 11C-2 sebagian besar panel React, dan FPS kota stabil sekitar 60 sejak 11A-3. **Selesai (11F, 2026-12-23):** 60 FPS, lihat `docs/LAPORAN_BERMAIN_11F.md`.
- [ ] **Pantau tick scheduler:** sempat 331 ms di uji bot TIME_SCALE 60 11C-2 (di atas ambang `SLOW_TICK_MS` 200 ms; 5 tick lambat dalam 60 menit; run pertama maks 380 ms). Uji bot 11C-UI: 8 tick lambat, maks 750 ms (server dev lain berjalan bersamaan di mesin yang sama). Pantau di uji bot berikutnya; kalau naik terus, ukur `tickPhases` (`GET /api/dev/metrics`).
- [x] **Bot run 11C-2 (TIME_SCALE 60, 2026-11-18):** 20 bot baru tanpa `--boost`, `--peaceful`, 60 menit nyata, server kedua (port 3100) dengan salinan dev.db yang di-reset ke dunia bersih, seed `11c2`.
  - Server: 0 error, 5 tick lambat (maks 331 ms).
  - Semua bot menyalakan "Atur ulang otomatis" dengan prioritas bawaan; di akhir run SEMUA Penyintas bekerja di setiap kota.
  - Penyintas akhir: builder 5–6 (Pondok lv4–5, Markas 8), gatherer 9–12 (Pondok lv5, Markas 6; 5–9 dari temuan), raider 5–7 (Pondok lv4–6, Markas 6–7; 0–2 dari kamp). Ditolak karena Pondok penuh: 5.
  - Run pertama (sebelum perbaikan) menemukan bahwa gatherer dan raider tidak pernah menaikkan Pondok (tetap lv1, 29 ditolak). Diperbaiki: aturan Pondok untuk semua bot.
  - Builder menahan Pondok di lv4–5 (di bawah Markas − 1) karena menabung untuk Markas; Markas akhir sama dengan run 11B-2 (8).
  - Raider sedikit mendapat Penyintas dari kamp karena kebanyakan kalah (191 kalah / 128 menang, perilaku bot lama).
- [x] **Fase 11C-UI (2026-11-20):** saran upgrade, peluang menang, "dikuasai sejak", banner serangan diperkuat, nomor versi baru (rencana `docs/RENCANA_FASE_11C-UI.txt`).
  - Uji bot pembanding (TIME_SCALE 60, 60 menit, dunia bersih, seed `11c2`, sama dengan run 11C-2): bot builder yang mengikuti saran berhenti di Markas 7 (run 11C-2: Markas 8 untuk semua builder; upgrade 963 vs 1.242, percepatan Markas 6 vs 15). Bot builder sempat dikembalikan ke urutan lama.
  - Penyebab ditemukan di simulasi (laporan balancing "Saran upgrade", 2026-11-20): Markas mendahului produksi, kartu Markas kena penalti kekurangan lalu turun di bawah kartu produksi yang memakai slot, kartu di bawah Markas memakai slot dan percepatan, Gudang terlalu awal. Skor diseimbangkan dan aturan mengikuti saran (`pickSuggestion`) dibuat bersama; pengikut saran kini sama cepat dengan pemain rajin.
  - Uji bot ulang (2026-11-20, TIME_SCALE 60, 60 menit, dunia bersih, seed `11c2`, HANYA server uji yang berjalan): bot builder memakai `recommendUpgrades` + `pickSuggestion` → **semua builder Markas 9** (urutan lama: 8; saran sebelum penyeimbangan: 7), 16 instans produksi, dua antrean bangun sibuk 1.091 siklus (sebelumnya 32). Server 0 error.
- [ ] **Saran upgrade di sesi bermain** (11C-UI): amati apakah urutan baru terasa wajar (produksi dulu, Markas sesudahnya).
- [ ] **11E: kemajuan quest dari data tersimpan** (keputusan K5, 11C): event bus `survivor_rescued` / `survivor_found` / `survivor_assigned` / `pondok_upgraded` hanya ada di memori dan dikirim setelah commit. Event bisa hilang kalau server mati tepat setelah commit. Kemajuan quest harus dihitung dari ledger, level bangunan, dan laporan; event hanya pemicu pembaruan.
- [ ] **Gambar reruntuhan Pondok** (`ruins/survivor_lodge@2x.png`) tidak dipakai lagi sejak Pondok menjadi bangunan (11C). Hapus atau pakai ulang di render berikutnya. Gambar Pondok sendiri masih placeholder.
- [x] **Fase 11D Pasar Bara (2026-11-26):** tukar NPC, hari game 00.00 WIB (`GameClock`), saran tukar, kandidat **Sedang** + aturan penghambat (laporan balancing "Fase 11D: Pasar Bara"; rencana `docs/RENCANA_FASE_11D.txt`).
- [x] **Bot run 11D (TIME_SCALE 60, 2026-11-26):** 20 bot baru tanpa `--boost`, `--peaceful`, 60 menit nyata, server uji port 3100 dengan salinan dev.db yang di-reset ke dunia bersih, seed `11d2`.
  - Server: 0 error. Bot: tidak ada `market_blocked`. 16 tolakan lain adalah balapan waktu yang sudah ada sebelumnya (`march_blocked:nothing_to_attack` 13, `occupied` 1, `speedup_blocked:queue_finished` 2).
  - Markas akhir: builder 9 (semua 8, sama dengan 11C-UI), gatherer 6, raider 6–8.
  - Pasar: builder lv7, 44 tukar di 8 kota (nilai 211.029; ke Pangan 22, ke Obsidian 22); gatherer lv4, 10 tukar di 4 kota (38.242; semua ke Pangan); raider lv4–5, 2 tukar di 1 kota (9.412; ke Geotermal).
  - **Tick scheduler:** 64 tick lambat, terlama 2.368 ms, tetapi hampir semuanya pada 09.55–10.20, saat server dev utama, uji browser, `npm test`, typecheck, dan `vite build` juga berjalan di mesin yang sama. Jendela bersih 10.20–10.55 (hanya server uji): 6 tick lambat, terlama 411 ms (sebelum 11D: 366 ms). **Belum bersih: ulangi di 11F** dengan hanya server uji yang berjalan.
- [x] **Fase 11E-1 (2026-12-10):** mesin kemajuan (data tersimpan = sumber kebenaran), Bab 1–6, pelacak dan panel, migrasi kota lama, bot klaim. Hadiah SEMENTARA sampai 11E-3. Uji browser akun baru dari awal sampai Bab 2 selesai.
- [ ] **11E: tujuan yang terikat nama wilayah (v1.2):** tujuan memakai tingkat zona, tetapi judul/cerita Bab 6 "Bayang Tambora" dan Bab 4 "Seberang Selat" menyebut tempat. Tinjau saat peta berubah di v1.2.
- [x] **11E-3: dampak poin harian ke anggaran hadiah** (dilaporkan di bagian "Fase 11E-3", 2026-12-12): poin harian dinaikkan supaya profil murni mencapai 115–120 (sebelumnya lebih rendah), jadi tonggak 100 lebih sering tercapai. Simulasi anggaran 11E-3 harus menghitung tonggak per profil dengan angka ini dan melaporkan dampaknya (catatan 2026-12-12).
- [ ] **Variasi misi harian bersama (v1.7 atau setelah umpan balik bermain):** kumpulan misi bersama hanya tiga (upgrade, latih, percepatan), jadi ketiganya muncul setiap hari dan misi harian bisa terasa berulang. Tambah variasi di v1.7 (event) atau setelah ada umpan balik bermain (catatan 2026-12-10, 11E-2).
- [ ] **11E: Pencapaian monster** (perburuan bertingkat, Titan Abu) → v1.5.
- [ ] **Sebelum online: pembersihan laporan.** Kemajuan quest dan Pencapaian seumur akun membaca `Report`; kalau laporan lama dihapus, simpan ringkasan per pemain lebih dulu.
- [ ] **Pengikut saran dengan Pasar sedikit lebih lambat dari pemain rajin** (diterima 2026-11-26): paling buruk kota + kumpul + Penyintas Markas 6 ≈ +5%, kota + Penyintas Markas 6 +1,4%; Markas 10 ≤ 1%. Penyebab: kartu tukar menyisakan biaya tujuan DAN langkah sesudahnya (tambahan 3 brief 11D). Tukar sebagian memperbaikinya tetapi mendorong Sedang melewati sasaran. Amati di sesi bermain apakah kartu tukar terasa terlalu hati-hati.
- [ ] **Amati "kumpul lalu jual"** (11D): Geotermal bernilai 8,3 Pangan, jadi kumpul Geotermal lalu dijual sangat menguntungkan; yang membatasi hanya kuota harian (lv10: 80.000 nilai ≈ 9.600 Geotermal per hari game).
- [x] **FPS kota 11D: belum diukur, diukur di 11F** (keputusan 2026-11-26), termasuk dengan panel Pasar terbuka. **Selesai (11F, 2026-12-23):** 60 FPS, lihat `docs/LAPORAN_BERMAIN_11F.md`.
- [ ] **Gambar reruntuhan Pasar** (`ruins/ember_market@2x.png`) tidak dipakai lagi sejak Pasar menjadi bangunan (11D). Gambar Pasar sendiri masih placeholder.

## Catatan sesi Markas 6 → 9 (2026-11-17, dipetakan di 11C-UI)

- [ ] **Pengumpulan akhir permainan** tidak diubah: peran builder/gatherer/raider sengaja berbeda (keputusan 11C, laporan balancing "Fase 11C").
- [ ] **Pemain menghindari Material Letusan** karena takut kota diserang saat pasukan di luar. 11C-UI menambah "Tarik pasukan" dan "N march di luar" di banner. Masukan lanjutan: Tembok + Menara Pengintai (v1.3) dan bala bantuan aliansi (v1.5).
- [ ] **Perburuan monster bertingkat dan induk monster lewat rally aliansi:** v1.5, bersama boss Titan Abu.
- [ ] **Perluasan dan visual peta dunia** (peta terasa sesak, garis grid terlihat): v1.2, termasuk kapasitas zona migrasi (wajib sebelum online).
- [ ] **Benteng: bertahan 10 menit dan "berkuasa sampai kapan"** → v1.5 (11C-UI hanya menampilkan "dikuasai sejak").
- [ ] **Indikator peluang menang** (11C-UI) ditinjau ulang saat perombakan militer v1.3: rumus skenario, ambang label 20% / 50%.

## Produksi aset kota (sebelum 11F, keputusan 2026-12-22)

Sebelum 11F dan rilis v1.1.0, aset kota diproduksi dulu. Setiap fase dimulai dengan rencana dan berhenti untuk ditinjau. Rincian per aset di bagian "Tahap aset" di bawah.

1. [x] **Aset-0:** arah visual (`docs/ART_GUIDE.md`), inventaris model, templat prompt ikon 2D, dan **Markas Kaldera** lv1–3 / 4–6 / 7–10 sebagai acuan gaya.
2. [x] **Aset-1:** bangunan produksi: Ladang Abu, Tambang Obsidian, Kilang Sulfur, Sumur Geotermal (× 3 rentang level). Disetujui 2026-12-22; Tambang diubah dari lubang bundar + derek menjadi galian terbuka berundak setelah tinjauan pertama.
3. [x] **Aset-2:** Gudang, Pondok Penyintas, Pasar Bara, Barak, Rumah Sakit Lapangan (× 3 rentang level), dan perancah (penanda `construction`). Disetujui 2026-12-22; atap tengah Pondok lv7–10 dinaikkan (141 → 160 px) supaya tidak lebih pendek dari lv4–6.
4. [x] **Aset-3:** dua bagian.
   - [x] **3a, tanah kota:** tekstur per distrik, jalan, alas plot, properti tepi jalan, dan penghapusan sprite `ground/`. Disetujui 2026-12-22.
   - [x] **3b, ikon 2D** (status kota, item, HUD): 18 ikon dari Blender dan SVG, bukan gambar AI. Disetujui 2026-12-22; Peti Bara, reruntuhan, dan misi diperbaiki setelah tinjauan. Bilah sumber daya HUD tetap memakai penanda 10 px.

Catatan dari tinjauan Aset-0 (2026-12-22):
- [x] **Siluet Markas lv4–6 dan lv7–10 mirip** (cincin + menara tumpang). Tidak masalah karena keduanya varian bangunan yang sama, tetapi lembar kontak Aset-1 dan Aset-2 harus memastikan Markas tidak tertukar dengan bangunan lain (§8 ART_GUIDE).
- [x] **Reruntuhan `ember_market` dan `survivor_lodge` tidak terpakai:** file dan metadatanya dihapus di Aset-2.

Catatan dari tinjauan Aset-1 (2026-12-22):
- [x] **Aset-3: bangunan produksi level rendah mengisi sebagian kecil plot** (Tambang dan Kilang lv1–3). Ditinjau di 3a dengan kota level 2: plotnya tidak lagi terlihat kosong, jadi tidak perlu properti tambahan.
- [x] **Train Kit (rel tambang):** tidak diperlukan (ditinjau di 3a); rel dan gerobak tetap dari primitif.

Catatan dari tinjauan Aset-3 bagian 3a (2026-12-22):
- [x] **Bintik di tepi distrik Utara:** cek di zoom 1,0. Kalau terlihat kasar, turunkan kontras kerikil dan serpihannya (`tools/render/blender/nx_ground_tex.py`, bagian "North"), lalu render ulang latar. **Selesai (11F):** kerikil berhenti sebelum warna tanah memudar.
- [x] **Gudang hampir tertutup Markas lv7–10:** pastikan bagian Gudang yang terlihat tetap bisa diklik. Dicek di 11F. **Selesai (11F):** klik mengikuti gambar.

Tidak dikerjakan di tahap ini: pasukan (v1.3) dan peta dunia (v1.2). **11F, termasuk pengukuran FPS kota dan peta, dikerjakan setelah Aset-3 selesai**, supaya FPS diukur dengan aset final.

## 11F — Persiapan rilis v1.1.0 (setelah produksi aset kota)

**Prioritas (ditemukan di Aset-3 bagian 3b, 2026-12-22):**
- [x] **PRIORITAS: server macet saat mengejar kejadian tertunda.** Server uji dengan salinan `dev.db` yang 10 hari tidak dijalankan (TIME_SCALE 10) memblokir proses: tick scheduler 61–91 detik berturut-turut, dan `GET /health` tidak menjawab selama itu (Blender juga sedang merender di mesin yang sama, jadi angkanya bukan ukuran bersih). Pecah catch-up menjadi potongan kecil yang memberi giliran ke request, dan ukur ulang dengan hanya server uji.
- [x] **PRIORITAS: kotak hijau saat memuat ulang halaman.** Beberapa detik pertama, latar, penanda, dan ikon kota tampil sebagai kotak hijau (tekstur belum ada), lalu normal; semua berkas berstatus 200. Scene kota mulai sebelum `BootScene` selesai memuat. Dugaan (belum dipastikan): efek pergantian tampilan di `PhaserGame.tsx` memanggil `scene.start` begitu `game.isBooted`. Terlihat di mode dev; cek juga di build produksi.
- [x] **PRIORITAS: test balance melewati batas 5 detik saat beberapa suite berjalan bersamaan.** Empat test (`market11d`, `quests11e`, `recommend11cui`, `rewards11e`) gagal karena batas waktu saat suite shared, bots, dan release berjalan paralel; 46/46 lulus saat dijalankan sendiri. Tangani bersama butir "Test server melewati batas 5 detik" di bawah.
  - Selesai: simulasi yang sama dihitung sekali (hasil identik), pekerja per suite dibatasi, database test tanpa sinkron disk, test besar dipecah. Batas 5 detik tidak dinaikkan. Bukti: 5/5 `npm test` berurutan dan 5/5 semua suite bersamaan.

**Lainnya:**

- [x] Ukur ulang FPS kota (tertunda sejak 11C-2) dan peta dunia di Chrome. **Selesai (11F, 2026-12-23):** 60 FPS, lihat `docs/LAPORAN_BERMAIN_11F.md`.
- [x] **Klik Gudang di belakang Markas lv7–10:** bagian Gudang yang terlihat harus tetap membuka panel Gudang, di zoom terjauh, 1,0, dan 1,5 (catatan tinjauan 3a).
- [x] **WAJIB sebelum rilis v1.1.0: ukur FPS kota** (tertunda sejak 11C-2, lalu 11D dan 11E, keputusan 2026-12-03), termasuk dengan panel Pasar terbuka dan panel quest terbuka, panel browser terlihat. **Selesai (11F, 2026-12-23):** 60 FPS, lihat `docs/LAPORAN_BERMAIN_11F.md`.
- [x] **Bot run 11E-1 (TIME_SCALE 60, 2026-12-12):** 20 bot baru, `--peaceful`, 60 menit, dunia bersih, HANYA server uji (port 3100), seed `11e3`.
  - Server: 0 error (log level 50: 0, respons 5xx: 0). Penolakan aturan di sisi bot: 25 (`nothing_to_attack` 18, `occupied` 5, `invalid_target` 2).
  - Bab: semua 20 bot menyelesaikan Bab 1–3 (builder 8/8, gatherer 6/6, raider 6/6); 1 raider juga Bab 4. 381 klaim, 21 latihan untuk quest builder.
  - Tick terlama 211 ms (1 tick > 200 ms). Evaluasi quest: 13.467 kali, rata-rata 6 ms, maks 45 ms.
  - Run pertama (Kamis) menemukan builder/gatherer murni tertahan di Bab 2 → kamp dan kumpul Bab 2 serta Penyintas kamp/kumpul Bab 3 dijadikan opsional; builder melatih untuk quest wajib.
- [x] **Tick scheduler naik:** terlama 588 ms di uji bot 11E-1 (Kamis 2026-12-10, run terputus di menit 45, hanya server uji; 11 tick > 200 ms), naik dari 366 ms di 11C-UI. Selidiki di 11F (fase tick, evaluasi quest yang dijadwalkan, catch-up) bersama hasil uji bot 11E-1 yang lengkap. **Diselidiki (11F):** terlama 336 ms dalam uji 2 jam. Sasaran 200 ms tidak tercapai (2 dari 7.119 tick).
- [x] **Test server melewati batas 5 detik saat berjalan paralel** (11D: satu test server, `city/layout.test.ts`; 11E-1: test chat aliansi `routes/alliance.test.ts`, 6,0 s). Keduanya lolos saat dijalankan sendiri (chat: 1,5 s). **Aset-0 (2026-12-22):** test client `cityAssets.test.ts` ("every sprite has measured metadata…") juga melewati 5 detik (5,3–6,7 s) saat Blender merender di latar; lolos saat diulang tanpa beban. Selidiki dan buat stabil (misalnya batasi paralelisme test server di `vitest.config` atau naikkan batas waktu hanya untuk test yang memang berat) supaya CI tidak gagal acak. **Selesai (11F bagian C):** test server terlama saat bersamaan 2,5 s (sebelumnya 6,0 s).
- [x] **Uji bot 11F (TIME_SCALE 60, Rabu 2026-12-23, 16.58–18.58):** 20 bot baru, 2 jam penuh, dunia bersih, hanya server uji (port 3101), seed `11f`.
  - Server: 0 error (log level 50: 0, respons 5xx: 0) dari 45.052 request. Penolakan aturan: 30.
  - Markas: builder 10 (8/8), gatherer 6 (6/6), raider 7–8. Sumur Geotermal gatherer lv6 (sebelumnya tidak pernah dibangun).
  - Tick: 7.119, median 32 ms, p99 127 ms, terlama 336 ms; 2 tick > 200 ms (336 dan 201). **Sasaran "terlama < 200 ms" belum tercapai.** Tick 336 ms bertumpuk dengan 4 evaluasi quest dan satu pembersihan memori 82 ms di proses yang sama. Tidak memburuk selama 2 jam.
  - Tidak dipakai bot: ramuan stamina, march garnisun (garnisun hanya dari penyerang yang merebut benteng), Bab 5–6 sampai selesai (builder/gatherer berhenti di Bab 4: bot tidak menaikkan Rumah Sakit ke lv6 atau, untuk gatherer, Markas ke 7). Diuji di sesi bermain 11F.
  - Benteng: 402 serangan bot, 2 perebutan; 283 di antaranya ke Tambora tanpa hasil.
- [ ] **Tinjau ulang batas pengikut** bersama-sama: pengikut quest kota saja di Markas 8 tepat +2,0% dari pengikut saran (batas 2%, laporan "Fase 11E-1"), dan celah pengikut saran setelah Pasar (Markas 6 sampai ±5%, keputusan 2026-11-26).
- [x] Ulangi pengukuran tick 11D tanpa beban lain (run 2026-11-26 tercampur uji browser dan build; jendela bersih: terlama 411 ms). **Selesai:** lihat uji 2 jam di bawah.
- [x] Uji performa tick scheduler dengan HANYA server uji yang berjalan (server dev utama dimatikan): tick terlama 331 ms di 11C-2 dan 750 ms di 11C-UI, keduanya saat server dev utama juga berjalan. **Uji pertama hanya dengan server uji (2026-11-20): 5 tick lambat, terlama 366 ms**, jadi bukan hanya akibat server kedua. Sasaran: di bawah `SLOW_TICK_MS` (200 ms); ukur `tickPhases` (`GET /api/dev/metrics`) selama uji bot untuk mencari fase yang lambat. **Selesai:** lihat uji 2 jam di bawah.

## Usulan dari sesi bermain 11F (diterapkan di v1.1.1, 2026-12-24)

Rincian dan gambar ada di `docs/LAPORAN_BERMAIN_11F.md`. Usulan 1–20 sudah dikerjakan (nomor 19 hanya berupa penjelasan di panel Misi).

- [x] **Misi wajib Rumah Sakit di Bab 4:** diturunkan dari lv6 ke lv3 (2026-12-25; ID `c4_hospital_6` tetap). Pengikut quest kembali di bawah batas 2% di Markas 6/8/10, dan kedua pengecualian test dihapus.
- [x] **Tempo ke Markas 6: tidak diubah** (2026-12-25). Campuran 2 j 20 m, di bawah batas 3 j 30 m. Semua tuas yang cukup kuat memperlambat builder murni dari 7 j 49 m ke 10 j atau lebih.
- [ ] **Penyintas ketiga menahan Bab 3** (ditunda 2026-12-25): "3 Penyintas bekerja" adalah misi wajib terakhir, karena Penyintas ketiga baru datang setelah 3 jam waktu game dan 5 kemenangan kamp tidak memberi satu pun. Ide: 1 Penyintas sebagai hadiah penutup Bab 2 (periksa `lodge_full`: hadiah ditolak utuh kalau Pondok penuh).
- [ ] **Studi sebelum angka v1.2 dikunci: Markas 10 terlalu cepat.** Profil campuran mencapai Markas 10 dalam 38 j 25 m (39 j 2 m setelah Rumah Sakit lv3), padahal sasaran lama 2,5–4 hari. Builder murni 77 j 41 m (3,2 hari), sudah di dalam sasaran. Tabel lengkap ada di `docs/BALANCING_REPORT.md`, bagian "Studi sebelum angka v1.2 dikunci" (`tools/balance/src/mixed111.ts`).
  - Uraian awal, tambahan waktu ke Markas 10 kalau satu sumber dimatikan: hadiah misi +20%, pengumpulan +20%, kamp +16%, item percepatan +6%, Pasar +0,4%, bonus Penyintas ±0%. Tanpa keenamnya 98 jam. Angkanya tidak boleh dijumlahkan.
  - Penyebab: sejak Markas 8 campuran menunggu antrean 90–100% waktunya, jadi sumber dayanya berlebih. Memotong kamp dan kumpul ×0,5 sejak Markas 8 hanya menambah 3,5 jam.
  - Usulan yang tidak memperlambat builder: durasi Markas lv9–10 lebih lama dengan biaya lebih murah. Durasi ×2 dan biaya ×0,3 → campuran 58 j (2,4 hari), builder +1,1%. Durasi ×1,5 dan biaya ×0,6 → campuran 49 j, builder −2,5%. Durasi ×2 saja memperlambat builder 24%.
  - Yang masih harus dikerjakan: uji dengan kartu saran dan syarat Gudang memakai biaya baru, tuas pada hadiah misi, dan keputusan apakah sasaran 2,5–4 hari masih berlaku.
- [ ] **Belum teruji di sesi bermain:** march garnisun, Material Letusan, bergabung ke aliansi lain, Ramuan Stamina, Bab 4–6, diserang pemain lain.

## v1.2 — Peta dunia

- [ ] **Perluasan dan visual peta dunia:** peta lebih luas, garis grid tidak menonjol, kapasitas zona migrasi (wajib sebelum online). Perluasan ke Flores dan pulau lain tetap jalur tersendiri sebelum online.

## v1.3 — Militer baru dan pertahanan (rancangan; sebelumnya v1.2)

- [ ] **Slot kerja Penyintas di v1.3:** setiap Barak terpisah (Tombak, Kavaleri, Panah) mendapat slot sendiri. Tembok dan Menara Pengintai menjadi kandidat slot. Profesi Penyintas di v1.4.

- [ ] **Tiga jenis pasukan baru:** Kavaleri (penunggang hewan mutasi), Pemanah (panah obsidian), Tombak. Segitiga keunggulan **Kavaleri > Pemanah > Tombak > Kavaleri**.
- [ ] **Barak terpisah per jenis,** masing-masing dengan antrean latih sendiri: Barak Tombak (plot `spear_barracks`, tempat Barak v1.1 sekarang), Kandang Kavaleri (`cavalry_stable`), Lapangan Panah (`archery_range`). Usulan konversi Barak v1.1 ada di GDD §5.
- [ ] **Varian pasukan per faksi** dengan tier.
- [ ] **Unit Pengintai dihapus,** diganti **Menara Pengintai** (`scout_tower`, slot intai 1–4) yang digabung dengan fungsi Menara Pengawas: peringatan serangan dan jarak pandang Kabut Abu.
- [ ] **Tembok** di cincin tepi kota (petak 0 dan 23 sudah dikosongkan di `CITY_LAYOUT`).
- [ ] **Alur intai di panel penanda benteng** (penanda menembus Kabut Abu): tombol Intai di panel benteng "Belum diintai" sekarang membuka kirim march Pengintai. Saat unit Pengintai diganti Menara Pengintai, alur ini perlu disesuaikan (slot intai menara, bukan march).
- [ ] **Pertempuran terasa kurang seru** (masukan bermain 2026-11-16): masukan untuk perombakan militer v1.3.
- [ ] **Bonus kurs Pasar untuk Serikat Maritim Krakatau** (dari brief 11D): ditinjau bersama pasukan faksi v1.3. Pasar 11D sengaja tanpa bonus faksi.

## v1.4 dan sesudahnya (ide yang sudah dipetakan; nomor versi diperbarui di 11C-UI, 2026-11-20)

- [ ] **v1.4: Pusat Riset** (sebelumnya v1.3), termasuk calon bonus selesai gratis.
- [ ] **v1.5 (bersama rally): rancangan awal sistem perebutan benteng baru** (sebelumnya v1.4).
  - Benteng dibuka berkala dan awalnya dijaga pemberontak lemah.
  - Penguasa harus bertahan 10 menit; hitungan diulang setiap kali benteng direbut pihak lain. Panel benteng menampilkan "berkuasa sampai kapan".
  - Pemenang menguasai benteng selama 2 hari dengan hadiah dan buff.
  - Jenis benteng berbeda memberi hadiah dan buff berbeda.
  - **PERTANYAAN TERBUKA:** durasi jendela perebutan.
  - Kepemilikan zona tetap publik (GDD §8), karena sistem ini membutuhkannya.
- [ ] **v1.5: jenis monster lebih banyak,** perburuan bertingkat, induk monster lewat rally, boss Titan Abu (sebelumnya v1.4/v1.6).
- [ ] **v1.5: kirim sumber daya antaranggota aliansi** (di luar lingkup Pasar Bara 11D, yang hanya berdagang dengan NPC). Pasar antarpemain tidak direncanakan.
- [ ] **v1.5 (aliansi lanjutan, keputusan K4 11C-UI): pertimbangkan berbagi laporan intai antaranggota aliansi** untuk indikator peluang menang. Sekarang laporan bersifat pribadi walau kabut dibagi.
- [ ] **v1.5: Kedutaan** (sebelumnya v1.4). **v1.6: Hero** (sebelumnya v1.5). **v1.7: event dan peringkat** (sebelumnya v1.6), termasuk event letusan dikaitkan dengan event lain.

## Fase 10B (balancing)

Angka game hanya diubah di `packages/shared/src/config/`. Laporan terbaru: [`docs/BALANCING_REPORT.md`](BALANCING_REPORT.md) (`npm run balance`); laporan sebelum penerapan: [`docs/BALANCING_REPORT_10B1.md`](BALANCING_REPORT_10B1.md).

**Fase 10B-2 (2026-11-10):** usulan 10B-1 diterapkan kecuali #1 (Material tetap level 8) dan #4 (perisai setelah direbut). Rinciannya di bagian "Perubahan 10B-2" dan "Status usulan Fase 10B-1" laporan.

**Untuk diamati saat bermain:**
- [ ] Rasio kumpul tahap Lanjut 0,5x produksi kota. Amati saat bermain apakah pengumpulan di zona perang masih terasa sepadan.
- Pangan sebagai penghambat 100% (varian kota saja) dipindah ke "Setelah MVP".
- [ ] **Perisai singkat setelah benteng direbut** (usulan 10B-1 #4, tidak diterapkan): uji ulang. Di uji bot 10B-2, Sumbawa Barat masih berganti pemilik 3 kali (dikuasai 27 m – 1 j 48 m) dengan 30 serangan.
- [ ] **Raider tidak pernah menang di titik Material:** 5 pertempuran, penyerang menang 0. Bisa karena pilihan pasukan raider bot, bukan angka game. Amati saat bermain.

**Hasil uji bot 10B-2** (20 bot, `--boost` saja, 30 menit nyata = 5 j waktu game, dunia bersih; laporan bagian h):
- Pergantian pemilik: Sumbawa Barat 3 (30 serangan, 3 berhasil), Tambora 0 (11 serangan), Sumbawa Timur 0 (tidak diserang). Sebelumnya (10B-1): 4, semuanya Sumbawa Barat.
- Material Letusan: 36 laporan kumpul titik lv8 di area letusan (4 terpotong karena Material hilang), 5 pertempuran di titik Material (10B-1: tidak terjadi, semua serangan batal `target_gone`).
- Markas rata-rata 8,35 (10B-1: 7,6): builder dan raider 9–10, gatherer 6 (satu aksi per siklus dipakai untuk kumpul).
- Run pertama langsung di `dev.db` tidak terpakai: Sumbawa Barat sudah penuh oleh 47 kota bot lama, sehingga semua migrasi ditolak `placement_failed`. Uji bot berikutnya sebaiknya memakai dunia bersih (`db:reset-world` pada salinan, server kedua dengan `--server`/`--db`).

**Masih dari 10B-1:**
- [ ] **Raider menjarah kota bot yang lemah:** banyak `defended_city_lost` per menit. Sudah dibatasi power minimum 600 dan jeda 3 menit per target; tinjau lagi bersama angka pertempuran.
- Kapasitas zona migrasi dipindah ke "Setelah MVP" (wajib sebelum online).

**Angka yang masih perlu ditinjau:**
- [ ] Pengali waktu latih per tier (T2 ×1,5, T3 ×2,2) — `config/units.ts`.
- [ ] Jumlah, isi, dan bobot titik sumber daya per zona — `config/world.ts` (`resourceNodes`).
- [ ] Kecepatan dasar 4 petak/menit, radius kabut jalur 3 / intai 6 — `config/march.ts`.
- [ ] Garnisun dan jumlah kamp Ash Walker per zona, hadiah lv4–8 — `config/camps.ts`.
- [ ] Waktu pulih/kembali garnisun NPC, kapasitas garnisun, dan bonus zona — `config/fortress.ts`.
- [ ] Jumlah dan isi Material Letusan (6 titik, 60.000, Obsidian/Geotermal 50:50), korban 2%/menit, produksi −50% — `config/eruption.ts`.

**Keputusan desain yang perlu dikonfirmasi:**
- [ ] Pengumpul yang diserang memakai persentase terluka pihak bertahan (60%). Pengumpul yang masih berangkat tidak bisa diserang (serangan batal).
- [ ] Notifikasi "serangan masuk" ada untuk kota dan benteng aliansi, tetapi belum untuk march pengumpul yang menjadi target.

## Sebelum online

- [ ] **Perluasan peta ke Flores dan pulau lain** (jalur tersendiri, ide 2026-11-16): dikerjakan terpisah dari versi fitur, sebelum online. Menyentuh generator (`WORLD.generatorVersion`), zona, dermaga, benteng, dan penanda peta.
- [ ] **Ledger Penyintas** (Fase 11C) juga tumbuh terus, walau kedatangan alami hanya satu baris per catch-up. Tentukan retensinya bersama ledger item.
- [ ] **Ledger item tumbuh terus** (Fase 11B-1): tabel `ItemLedger` dan `ItemOperation` tidak pernah dipangkas. Tentukan retensi atau arsip, misalnya ringkasan per bulan, sebelum online.

Wajib diselesaikan sebelum server bisa diakses orang lain (VPS / internet). Lihat juga **Kapasitas zona migrasi** di "Setelah MVP".

**Keamanan:**
- [ ] **Rate limiting login & register.** Batasi percobaan per IP dan per username (mis. `@fastify/rate-limit`), plus jeda/kunci sementara setelah gagal berulang. Saat ini belum ada sama sekali.
- [ ] **`npm audit`.** Fase 0 mencatat 10 kerentanan tingkat *moderate* dari dependensi. Tinjau, perbarui, atau dokumentasikan yang tidak berdampak.
- [ ] **Review keamanan auth**, minimal:
  - Cookie `nx_session`: `Secure` hanya aktif saat `NODE_ENV=production`, jadi pastikan server dilayani lewat HTTPS. Atur juga `trustProxy` Fastify jika berada di belakang reverse proxy.
  - CSRF: saat ini hanya mengandalkan `SameSite=Lax` dan body JSON (Fastify menolak `text/plain` dan form). Pertimbangkan token CSRF atau cek header `Origin`.
  - CORS & Socket.IO: dev memakai proxy same-origin tanpa CORS. Set origin eksplisit jika client dan server dipisah domain.
  - `JWT_SECRET`: wajib minimal 32 karakter dan dibuat acak per lingkungan. Siapkan cara rotasinya (rotasi = semua sesi keluar).
  - Masa berlaku sesi 7 hari tanpa refresh token. Tinjau ulang durasinya.
  - Aturan password (saat ini minimal 8 karakter). Pertimbangkan cek password umum/bocor.
  - Header keamanan (mis. `@fastify/helmet`), batas ukuran body, dan log yang tidak mencatat password/token.
- [ ] **March pemain lain:** kirim hanya segmen jalur yang berada di petak terungkap, karena jalur lengkap bisa dilihat lewat devtools (celah curang).

**Database dan beban:**
- [ ] **Database.** SQLite cocok untuk lokal. Evaluasi backup dan konkurensi. WAL + `synchronous=NORMAL` bisa kehilangan transaksi terakhir saat listrik padam (tidak merusak file).
- [ ] **Risiko performa catch-up global.** `catchUpMarches` memproses event march dan letusan jatuh tempo milik **seluruh dunia** dalam satu transaksi SQLite. Aman untuk lokal (satu orang + 30 bot). Untuk beban lebih besar: ukur waktu transaksi, batasi jumlah event per request (sisanya untuk scheduler), atau antrean worker tunggal.
- [ ] Kabut jalur march yang bergerak: request hanya memproses march milik peminta; scheduler memproses semua march bergerak setiap detik. Tinjau kalau jumlah march besar.
- [ ] **Cache kabut gabungan per aliansi** kalau pemeriksaan visibilitas menjadi berat (`loadVisibleFog` menggabungkan ≤ 20 bitset setiap kali dibaca).
- [ ] `catchUpCity`/`readCityState` membaca keanggotaan, benteng milik aliansi, dan jendela letusan di setiap panggilan. Pertimbangkan cache kalau terasa berat.
- [ ] Perubahan kepemilikan benteng dan keanggotaan menjalankan `catchUpCity` untuk semua anggota terdampak dalam satu transaksi. Tinjau kalau aliansi atau jumlah benteng bertambah.
- [ ] **Log server:** Fastify mencatat setiap request (`logger: true`); dengan 30 bot itu ±450 request/menit. Pakai level `warn` untuk request di lingkungan beban.
- [ ] Room Socket.IO aliansi disinkronkan di satu proses (`setAllianceRoom`). Beberapa proses server memerlukan adapter Socket.IO (mis. Redis).

## Tahap aset

Grafis pengganti placeholder. Semua lewat `apps/client/src/assets/manifest.ts`, tanpa mengubah logika.

- [ ] **Gaya visual Kabut Abu:** abu-abu kecokelatan bertekstur (gumpalan abu/asap halus, sedikit bergerak), bukan warna gelap polos. Tepinya lembut di batas petak terungkap. Kabut tetap berupa lapisan terpisah per chunk.
- [ ] **Ikon titik sumber daya:** lebih besar dan berbeda bentuk per jenis (mis. Pangan = petak ladang, Obsidian = kristal hitam, Sulfur = gundukan kuning, Geotermal = lubang uap), ditambah penanda level yang terbaca di zoom sedang.
- [ ] **Partikel abu letusan** dan **ikon Material Letusan** (bintang) masih placeholder dari manifest.
- [x] **Resolusi render kota:** ditetapkan di `docs/ASSET_SPEC.md` (Fase 11A-2): file 2×, kanvas 512×512 untuk plot 2×2 dan 3×3, jangkar (256, 384), latar 4096×2048 dalam 4 potongan, kamera Blender ortografik 60°/45°.
- [x] **11A-3 — prototipe alur aset** (2026-11-12): `tools/render` (Blender 5.3 tanpa layar + TypeScript), resep JSON, kalibrasi, metadata sprite otomatis, uji reprodusibilitas. Ladang Abu lv1–3 dan lv7–10, satu reruntuhan untuk semua bangunan versi mendatang, alas plot, dan latar kota terpasang lewat manifest tanpa mengubah kode game. Lihat `docs/ASSET_PIPELINE.md`.
- [ ] **Aset kota yang dibutuhkan v1.1** (semua lewat `npm run render:assets`, batas tinggi di ASSET_SPEC §5):
  - ~~Markas Kaldera lv1–3 / 4–6 / 7–10~~ selesai di Aset-0 (2026-12-22);
  - ~~Gudang, Pondok Penyintas, Pasar Bara, Barak, Rumah Sakit Lapangan × 3 rentang level, dan perancah~~ selesai di Aset-2 (2026-12-22);
  - ~~Ladang Abu, Tambang Obsidian, Kilang Sulfur, Sumur Geotermal × 3 rentang level~~ selesai di Aset-1 (2026-12-22);
  - reruntuhan khas per bangunan versi mendatang (sekarang satu gambar untuk semua);
  - penanda plot (masih gambar script placeholder);
  - ~~ikon status, item, dan HUD~~ selesai di Aset-3 bagian 3b (2026-12-22).
- [x] **Tanah di dalam tembok (script latar):** selesai di Aset-3 bagian 3a (2026-12-22). Sebelumnya berupa bidang warna rata per distrik. Diperbaiki di `tools/render/blender/nx_ground.py` dengan:
  - variasi tekstur per distrik (abu berbutir, kerikil obsidian, lumut, retakan);
  - peralihan lembut antar distrik, bukan batas petak yang tajam;
  - properti kecil di tepi jalan (batu, tiang, gerobak, semak kering) yang ditempatkan dengan PRNG ber-seed.
  - Area di luar tembok (tanah tandus berbatu) sudah bagus dan bisa jadi acuan gaya.
  - Jaga agar alas plot tetap sejajar (kalibrasi) dan jalan tetap terbaca.
- [x] **Arahan desain Ladang Abu final** (selesai di Aset-1: lumbung panggung, teras, rumah kaca vulkanik): bentuk yang sesuai lore Nusantara Baru, misalnya lumbung panggung beratap ijuk, terasering tanah abu, atau rumah kaca dari kaca vulkanik. Hindari lumbung dan silo bergaya Barat seperti prototipe 11A-3 (model Quaternius Farm Buildings).
- [x] **Hapus sprite `ground/` dari scene kota:** selesai di Aset-3 bagian 3a (2026-12-22); tangkapan layar sebelum dan sesudahnya sama.
- [ ] **Cadangan kanvas 1024 untuk Markas:** kalau Markas final bertingkat di kanvas 512 terasa kurang megah, pakai kanvas 1024×1024 khusus plot 3×3 (ASSET_SPEC §5).
- [x] **Cara menyimpan aset final** (diputuskan 2026-11-12, Fase 11A-3): Git LFS untuk `apps/client/public/assets/city/**` plus normalisasi lossless dan anggaran ukuran, latar sebagai WebP q90, CI dengan cache LFS, model sumber di luar repo. Detail di `docs/ASSET_PIPELINE.md` §8. Catatan lama: agar riwayat git tidak membengkak, misalnya **Git LFS** untuk `apps/client/public/assets/**` (PNG final bisa beberapa MB per versi) dan file sumber **`.blend` di luar repository utama** (repo aset terpisah atau penyimpanan cloud), dengan script render yang menulis langsung ke folder `public/assets`. Placeholder sekarang ±0,7 MB, masih aman di git biasa. Perhatikan juga CI: `actions/checkout` perlu `lfs: true` kalau LFS dipakai.
- [ ] **Atlas tekstur kota:** 63 tekstur 512×512 dengan mipmap ≈ 60 MB memori GPU. Kalau aset final bertambah, kemas ke atlas 2048×2048 (padding antar frame agar mipmap tidak bocor).

## Setelah MVP

**Masukan bermain dan temuan 10B-2 (v1.0.0):**
- [ ] **Kompleksitas kota:** bagian kota terasa sederhana. Sedang dikerjakan di v1.1 (lihat bagian "v1.1 — Kota lebih dalam"); 11A-1 sudah menambah plot dan bangunan produksi ganda.
- [ ] **Pangan menjadi penghambat 100% pada varian kota saja:** tanpa kumpul, seluruh waktu tunggu sampai Markas lv10 disebabkan Pangan (laporan balancing, usulan berikutnya #1). Belum diubah; putuskan setelah bermain di TIME_SCALE=3 (produksi Ladang Abu, atau porsi Pangan di biaya bangunan).
- [ ] **Kapasitas zona migrasi — wajib sebelum online:** migrasi selalu ke Sumbawa Barat, dan dengan ±50 kota zona itu penuh sehingga migrasi ditolak `placement_failed` (terlihat di uji bot 10B-2). Perlu zona cadangan atau aturan jarak yang lebih longgar (`DESIGN-TODO` di `config/alliance.ts`).
- [ ] **Ukuran bundle client:** `vite build` menghasilkan satu chunk ±2,3 MB (±615 KB gzip), sebagian besar Phaser. Pertimbangkan pemecahan chunk (`import()` untuk scene/Phaser) sebelum online.

- [ ] **Konsumsi Pangan oleh pasukan** — ditunda sesuai GDD §6.
- [ ] **Kota di dalam area letusan:** aturan penempatan sekarang (jarak dari landmark Tambora) membuat kota hampir tidak mungkin berada di radius 12. Penalti produksi −50% sengaja dipertahankan untuk peta masa depan (GDD §12) dan diuji di test server.
- [ ] **Push objek peta:** objek milik pemain lain di layar Peta diperbarui lewat poll 10 detik + refresh setelah event. Pertimbangkan event `world:objects` saat ada banyak pemain.
- [ ] **Memori tekstur peta:** tiap chunk punya tekstur medan (±1024×512) dan tekstur kabut setengah resolusi; semua 40 chunk ≈ 100 MB memori GPU. Sejak Fase 10A chunk dibuat bertahap dan dipanaskan di latar belakang. Pelepasan chunk yang lama tidak terlihat atau tekstur beresolusi rendah saat zoom jauh belum dikerjakan.
- [ ] Penempatan kamp tidak deterministik dari seed (berbeda dengan titik sumber daya). Kalau perlu reproduksi peta lengkap, pindahkan ke rencana berbasis seed (dan naikkan `generatorVersion`).
- [ ] March garnisun menyimpan `endsAt` = 9999-12-31 sebagai penanda "tidak pernah jatuh tempo". Kalau nanti ada query lintas waktu, ganti dengan kolom khusus.
- [ ] **Server mati lama di TIME_SCALE tinggi:** setiap siklus letusan yang terlewat diproses (14 kejadian per siklus; batas 10.000 kejadian per catch-up, sisanya di tick berikutnya). Ukur kalau downtime panjang.
- [ ] Logout per perangkat (sekarang logout mengeluarkan semua sesi; dikonfirmasi sebagai perilaku MVP 2026-11-09) butuh tabel sesi.
- [ ] Test server butuh ±30–40 detik. Kalau tumbuh jauh, pertimbangkan `pool: 'threads'` atau berbagi lebih banyak fixture.
- [ ] **Pemeliharaan dependensi:** Prisma dikunci di 7.x (jangan naik ke 8 sebelum stabil). TypeScript dikunci di 6.0.x sampai typescript-eslint mendukung TypeScript 7.

## Selesai

**Fase 11A-2 (2026-11-12):**
- [x] Scene kota 24×24: kamera geser/zoom ke kursor (0,6–1,5×), dibatasi tepi latar, "Ke Markas", ambang drag 6 px. Fungsi murni kamera dan geometri diuji (`cityCamera.ts`, `cityGeometry.ts`).
- [x] Label tajam (devicePixelRatio, ukuran layar tetap), lencana di bawah zoom 0,8, ikon status berupa sprite. Catatan "label kecil" 11A-1 selesai.
- [x] Lima status plot dengan tooltip dan panel sesuai status, hover/terpilih, mode bangun, ringkasan kota. Panel "Daftar plot" dihapus.
- [x] Aset kota berbasis file lewat manifest (2×, pangkat dua, mipmap per tekstur kota saja), placeholder PNG dari script, `docs/ASSET_SPEC.md`. Uji penggantian file (Ladang Abu lv7–10) berhasil tanpa perubahan kode.
- Hasil FPS (pane browser aplikasi, Chromium, dpr 1, kota penuh level 10; rata-rata / minimum per detik / frame terlama): kota 1280×800 geser 60,2 / 60 / 17 ms dan zoom 60,2 / 60 / 17 ms; kota 1000×800 geser dan zoom 60,2 / 60 / 17 ms. Peta dunia sebelum perubahan: 1280 geser 60,2 / 60 / 17 ms dan zoom 59,4 / 56 / 50 ms; 1000 geser dan zoom 60,2 / 60 / 17 ms. Peta dunia sesudah: 1280 geser 60,2 / 60 / 17 ms dan zoom 60,2 / 59 / 17 ms; 1000 geser dan zoom 60,2 / 60 / 17 ms.

**Fase 11A-1 (2026-11-12):**
- [x] Tata letak kota 24×24 dengan 30 plot bertipe (Markas 3×3, plot 2×2), distrik, reruntuhan bangunan v1.1–v1.6 (nomor versi 11C-UI), cincin Tembok kosong, validasi saat test dan start.
- [x] Bangunan per plot (`Building.plotId`, antrean memakai `buildingId`), endpoint bangun di plot dan tingkatkan per instans, Panel Dev untuk level per plot.
- [x] Tabel produksi/biaya/waktu per instans dari `tools/balance` (jadwal plot berpasangan); semua syarat terpenuhi.
- [x] Migrasi kota v1.0 dengan produksi lama sampai waktu migrasi dan kompensasi sekali. Salinan `dev.db`: 33 kota dalam 0,99–1,10×, tanpa kompensasi (dony: Pangan ×1,03).
- [x] Bot builder/gatherer/raider memilih antara membangun plot baru dan menaikkan instans (Ladang dulu).
- Hasil uji bot (20 bot, TIME_SCALE=10, 60 menit nyata, server kedua di salinan `dev.db`): 17.312 request, 0 error server; aksi `build` 278 dan `upgrade` 2.205 tanpa satu pun tolakan bangunan. Markas rata-rata 8,5, dan builder mengisi semua plot produksi (5/4/4/3). Error bot hanya `placement_failed` 325 (migrasi ke Sumbawa Barat yang padat, lihat "Kapasitas zona migrasi"; akhirnya 20/20 pindah) dan 11 `march_blocked` karena balapan.

**Fase 10B-2 (2026-11-10):**
- [x] Laju kumpul 2.500/jam, Tambang Obsidian 650/jam, Rover 25/35/10, biaya T2 ×1,55 dan T3 ×2,6, garnisun NPC benteng ×3,5 / ×3 / ×4, hadiah kamp lv1–3 1.600 / 3.300 / 6.000, jendela Material 30 menit; Material tetap level 8 (alasan di GDD).
- [x] Tidak ada komposisi dominan lagi (sebelumnya Rover T1 pada biaya sama). T2 97% dan T3 87% power per sumber daya dibanding T1.
- [x] Perebutan Material terjadi di uji bot (5 pertempuran); Sumbawa Barat butuh ±10 serangan per perebutan.
- [x] Skrip reset dunia dev yang mempertahankan akun tertentu (`npm run db:reset-world`).

**Fase 10B-1 (2026-11-10):**
- [x] Alat simulasi `tools/balance` dan laporan balancing dengan 9 usulan.

**Fase 10A (2026-11-10):**
- [x] HUD dan panel tidak lagi menumpuk: kolom kiri (navigasi, pemain) dan kolom kanan (peringatan, HUD kota, laci) dengan slot tetap. Semua panel samping menjadi laci dengan tombol lipat dan tutup, dan bisa digulir. Di bawah 720 px kolom bertumpuk. Kamera kota dan peta memperhitungkan lebar HUD.
- [x] Peta di jendela kecil, panel kirim march + daftar march di ±1000 px, banner "Serangan masuk" (sekarang di atas kolom kanan), dan Panel Dev yang menutup panel kanan.
- [x] Tombol tutup/kembali yang kadang tidak ada: layar Laporan dan Aliansi punya "Kembali ke permainan" (dan Esc); semua laci punya tombol tutup.
- [x] Badge tab Aliansi disimpan di server (`AllianceMember.chatReadAt`): chat orang lain yang belum dibaca + permintaan bergabung (khusus ketua). Bertahan setelah reload. `alliance:changed` hanya berupa toast.
- [x] Error selalu lewat i18n (fallback ke pesan umum kelompoknya, bukan teks mentah), status loading, dan reconnect socket otomatis dengan banner + hitungan percobaan dan muat ulang data.
- [x] Audit i18n otomatis (`apps/client/test/i18n.test.ts`); 3 kunci tidak terpakai dihapus.
- [x] FPS peta diukur (30 bot, TIME_SCALE=10) dan pembuatan chunk dibatasi per frame + dipanaskan di latar belakang; penghitung FPS di Panel Dev.
- [x] Test server memakai database template (dibuat sekali per run) dan pemanasan per berkas; batas waktu bawaan 5 detik cukup lagi (`vitest.config.ts` tanpa timeout khusus). Parameter argon2 murah hanya lewat opsi test.
- [x] Baris `Eruption` lama dihapus saat siklus selesai, kecuali yang masih dibutuhkan kota atau pengumpul di area.

**Hasil uji Fase 10A:** 30 bot, TIME_SCALE=10, sekitar 420–460 request/menit dan 36–50 march aktif.
- Diukur di pane browser aplikasi pada 1280×800, dengan wheel dan drag yang disimulasikan di dalam halaman.
- Diam: 60 FPS.
- Geser: 60 FPS (minimum 60).
- Zoom keluar-masuk: 60 FPS.
- Zoom jauh pertama kali: sebelum perbaikan rata-rata 53,7 FPS dengan frame terlama 67 ms; sesudah 56,8 FPS dengan frame terlama 33 ms.

**Fase 9:**
- [x] Event "Kemarahan Cincin Api": jadwal, korban per menit (pecahan dibawa), jeda kumpul, batas angkut, Material Letusan, notifikasi, visual, tombol dev, dan perilaku bot.
- Hasil uji: siklus otomatis di TIME_SCALE=60. March 300 infanteri kehilangan 54 unit (≈ 300 × (1 − 0,98¹⁰)), hasil kumpul dibatasi kapasitas tersisa. Bot (20, TIME_SCALE=10, 3 letusan) tidak terkena letusan; 13 march kumpul Material.

**Fase 8:**
- [x] Bot penguji, metrik server, Panel Dev, notifikasi serangan ke benteng untuk semua anggota aliansi pemilik, jalur garnisun yang menetap tidak digambar.
- [x] Gatherer memuat ulang peta tepat sebelum memilih titik (tabrakan `occupied` berkurang).
- Hasil uji beban 30 menit (20 bot, TIME_SCALE=10): setelah WAL + `synchronous=NORMAL` + satu transaksi per tick, tick rata-rata 10–20 ms, maksimum 193 ms, 0 tick lambat. Run pertama (tanpa optimasi) dihentikan karena tick sampai 837 ms.
- Catatan: jangan mengedit berkas proyek saat uji beban berjalan, karena di Windows `node --watch` me-restart server (lihat `docs/CARA_MENJALANKAN.md`).

**Fase 7:**
- [x] Bonus zona dan garnisun saat anggota keluar/dikeluarkan/aliansi bubar (`settleCities` + `recallGarrisons`).
- [x] Saat benteng direbut, terluka penyerang langsung masuk Rumah Sakit kotanya. ✅ Dikonfirmasi pengguna (2026-11-10).
- [x] Bonus kumpul ditetapkan saat march tiba; bonus kecepatan hanya untuk march yang dikirim setelah zona dikuasai. ✅ Dikonfirmasi pengguna (2026-11-10).
- [x] Laporan `hospital_full` untuk terluka penyerang yang gugur karena Rumah Sakit penuh saat pulang.

**Fase 6:**
- [x] Pengintai tidak bertempur; seri setelah 6 ronde = pihak bertahan menang; terluka dibulatkan per kelompok.
- [x] Pertempuran saat tiba, urut `endsAt` lalu `id`; terluka penyerang masuk Rumah Sakit saat pulang, terluka pihak bertahan langsung.
- [x] Jarahan proporsional di atas jumlah terlindung; titik yang ditempati hanya bisa diserang di zona perang; perisai penyerang hilang saat march serang ke pemain dikirim.
- [x] `addWounded` dipakai untuk pihak bertahan dan penyerang.

**Fase 5:**
- [x] Kabut jalur dan tujuan intai (`revealArea`/`revealCircle` + `world:fog`), A* 8 arah dengan dermaga, regenerasi titik yang habis, pertempuran merebut titik (Fase 6).
- [x] Hasil kumpul masuk gudang saat pulang; satu march per titik; maksimal 2 march (3 dari Markas lv6); panggil pulang kapan saja kecuali yang sudah kembali.

**Fase 2–4 (disetujui dan dicatat di GDD):**
- [x] Zona awal kota acak di Lombok Barat dan Timur.
- [x] Biaya Geotermal level ≥ 5 dibulatkan ke 10; refund batal 50% dibulatkan ke bawah; kapasitas gudang hanya membatasi produksi; durasi dibulatkan ke detik sebelum TIME_SCALE; TIME_SCALE mempercepat produksi; efek Barak dan Rumah Sakit.
- [x] Tier mengalikan ATK/DEF/HP/angkut; Pengintai hanya T1; power hanya pasukan tempur sehat; biaya dan waktu rawat dibulatkan; tempat tidur dipakai pasukan yang sedang dirawat.
- [x] Orientasi isometrik diamond, kabut radius Euclidean, aturan jarak kota, zona Tambora = flood fill semenanjung, tiga landmark fiktif.
