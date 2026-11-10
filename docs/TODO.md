# TODO — Nusantara X: Ring of Fire

Catatan pekerjaan yang ditunda. Perbarui setiap akhir fase.

## Sebelum online

Wajib diselesaikan sebelum server bisa diakses orang lain (VPS / internet).

- [ ] **Rate limiting login & register.** Batasi percobaan per IP dan per username (mis. `@fastify/rate-limit`), plus jeda/kunci sementara setelah gagal berulang. Saat ini belum ada sama sekali.
- [ ] **`npm audit`.** Fase 0 mencatat 10 kerentanan tingkat *moderate* dari dependensi. Tinjau, perbarui, atau dokumentasikan yang tidak berdampak.
- [ ] **Review keamanan auth**, minimal:
  - Cookie `nx_session`: `Secure` hanya aktif saat `NODE_ENV=production`, jadi pastikan server dilayani lewat HTTPS. Atur juga `trustProxy` Fastify jika berada di belakang reverse proxy.
  - CSRF: saat ini hanya mengandalkan `SameSite=Lax` dan body JSON (Fastify menolak `text/plain` dan form). Pertimbangkan token CSRF atau cek header `Origin`.
  - CORS & Socket.IO: dev memakai proxy same-origin tanpa CORS. Set origin eksplisit jika client dan server dipisah domain.
  - `JWT_SECRET`: wajib minimal 32 karakter dan dibuat acak per lingkungan. Siapkan cara rotasinya (rotasi = semua sesi keluar).
  - Logout menaikkan `tokenVersion`, sehingga **semua** sesi pemain di semua perangkat ikut keluar. ✅ Dikonfirmasi sebagai perilaku MVP (2026-11-09). Jika nanti perlu logout per perangkat, butuh tabel sesi.
  - Masa berlaku sesi 7 hari tanpa refresh token. Tinjau ulang durasinya.
  - Aturan password (saat ini minimal 8 karakter). Pertimbangkan cek password umum/bocor.
  - Header keamanan (mis. `@fastify/helmet`), batas ukuran body, dan log yang tidak mencatat password/token.
- [ ] **Database.** SQLite cocok untuk lokal. Evaluasi backup dan konkurensi sebelum online.
- [ ] **March pemain lain:** kirim hanya segmen jalur yang berada di petak terungkap, karena jalur lengkap bisa dilihat lewat devtools (celah curang).

## Keputusan desain yang perlu dikonfirmasi (DESIGN-TODO)

- [x] **Zona awal kota** — diputuskan di Fase 4: acak di Lombok Barat **dan** Timur (`WORLD.cityPlacement.startingZones`).
- [ ] **Konsumsi Pangan oleh pasukan** — ditunda sesuai GDD §6 (bukan MVP).

Disetujui di Fase 2 (sudah dicatat di GDD, komentar `DESIGN-TODO` tetap di kode sebagai penanda balancing):
- [x] Biaya Geotermal level ≥ 5 dibulatkan ke 10 terdekat — `config/economy.ts`.
- [x] Refund batal 50% dibulatkan ke bawah dan boleh melebihi kapasitas — `config/economy.ts`.
- [x] Kapasitas gudang hanya membatasi produksi, tidak memotong — `formulas/resources.ts`.
- [x] Durasi dibulatkan ke detik utuh sebelum TIME_SCALE — `formulas/buildings.ts`.
- [x] TIME_SCALE mempercepat produksi juga.
- [x] Efek Barak (batch 50×n) dan Rumah Sakit (200×n) — dipakai sejak Fase 3 (`config/military.ts`).

Disetujui di Fase 3 (dicatat di GDD §6):
- [x] Tier mengalikan ATK/DEF/HP/angkut, bukan kecepatan; Pengintai hanya T1; power hanya pasukan tempur sehat.
- [ ] **Balancing:** pengali waktu latih per tier (T2 ×1.5, T3 ×2.2) — `config/units.ts` (`DESIGN-TODO`).
- [x] Biaya rawat dibulatkan ke atas per jenis unit; waktu rawat dibulatkan ke detik (min 1 dtk) — `config/military.ts`.
- [x] Tempat tidur dipakai pasukan yang sedang dirawat; kelebihan terluka dibagi proporsional, sisanya gugur — `formulas/units.ts`.

Disetujui di Fase 4 (dicatat di GDD §8):
- [x] Orientasi isometrik diamond (utara = kanan atas layar), kabut radius Euclidean, aturan jarak kota, zona Tambora = flood fill semenanjung, tiga landmark fiktif.
- [ ] **Balancing:** jumlah/isi/bobot titik sumber daya per zona — `config/world.ts` (`resourceNodes`, `DESIGN-TODO`).

Disetujui di Fase 5 (dicatat di GDD §9):
- [x] Hasil kumpul masuk gudang saat march pulang; jumlah ditetapkan saat tiba = min(angkut, sisa titik saat tiba).
- [x] Satu march per titik (`occupied`); titik habis muncul lagi di zona yang sama setelah 10 menit.
- [x] Maksimal 2 march (intai ikut dihitung); pasukan di luar keluar dari daftar kota; power menghitung semuanya.
- [x] Panggil pulang kapan saja kecuali yang sudah kembali (`already_returning`).
- [ ] **Balancing:** laju kumpul 6.000/jam × 1,15^(level−1) — `config/march.ts` (`DESIGN-TODO`).
- [ ] **Balancing:** kecepatan dasar 4 petak/menit, radius kabut jalur 3 / intai 6 — `config/march.ts`.

## Fase 5 — catatan teknis

- [x] `revealArea` / `revealCircle` dipakai untuk kabut sepanjang jalur dan tujuan intai; selisihnya dikirim lewat event `world:fog`.
- [x] Pathfinding A* (8 arah, laut hanya lewat pasangan dermaga) di `packages/shared/src/map/path.ts`.
- [x] Regenerasi titik sumber daya yang habis (`NodeRespawn` + `processRespawns`).
- [ ] Objek peta milik pemain lain (march, titik baru) di layar Peta diperbarui lewat poll 10 detik + refresh setelah event, belum push. Pertimbangkan event `world:objects` saat ada banyak pemain.
- [x] Penyelesaian march dicek per kota setiap detik — diganti di Fase 6 oleh catch-up global (lihat di bawah).
- [x] Pertempuran untuk merebut titik yang ditempati — selesai di Fase 6 (zona perang saja).

Disetujui di Fase 6 (dicatat di GDD §7, §9, §10, §13):
- [x] Pengintai tidak bertempur; march serang tanpa pengintai; seri setelah 6 ronde = pihak bertahan menang; terluka dibulatkan per kelompok.
- [x] Pertempuran saat tiba, urut `endsAt` lalu `id`; pihak bertahan = pasukan sehat di kota saat itu.
- [x] Terluka penyerang masuk Rumah Sakit saat pulang; terluka pihak bertahan langsung.
- [x] Jarahan proporsional di atas jumlah terlindung, sampai sisa kapasitas angkut.
- [x] Titik yang ditempati hanya bisa diserang di zona perang; sisa muatan pengumpul tetap di titik.
- [x] Perisai penyerang hilang saat march serang ke pemain **dikirim**.
- [ ] **Balancing:** garnisun, hadiah, dan jumlah kamp Ash Walker per zona — `config/camps.ts` (`DESIGN-TODO`).
- [ ] **Balancing:** garnisun benteng di laporan intai masih placeholder (`FORTRESS_GARRISON`) sampai serangan benteng di Fase 7.
- [ ] **Konfirmasi:** pengumpul yang diserang memakai persentase terluka pihak bertahan (60%); pengumpul yang masih berangkat tidak bisa diserang (serangan batal).
- [x] Terluka penyerang yang gugur karena Rumah Sakit penuh saat pulang dilaporkan lewat laporan `hospital_full` (Fase 7A).
- [ ] **Konfirmasi:** notifikasi "serangan masuk" hanya untuk kota, belum untuk march pengumpul yang menjadi target.

## Fase 6 — catatan teknis

- [ ] **Risiko performa catch-up global.** Sejak Fase 6, `catchUpMarches` memproses event march jatuh tempo milik **seluruh dunia** (urut `endsAt`, `id`), karena pertempuran menyentuh kota dan march pemain lain. Di setiap request hal ini hanya berjalan kalau ada event jatuh tempo (cek cepat berindeks `March.endsAt <= now`), tetapi request yang kebetulan menemukan banyak event akan memprosesnya semua di dalam satu transaksi SQLite (yang serial). Aman untuk lokal (satu orang + bot). Sebelum online/beban bot besar: ukur waktu transaksi, pertimbangkan batas jumlah event per request (sisanya diserahkan ke scheduler), atau antrean worker tunggal.
- [ ] Kabut jalur march yang sedang bergerak: request hanya memproses march milik peminta; scheduler memproses semua march bergerak setiap detik. Tinjau kalau jumlah march besar.
- [ ] Notifikasi ke pemain lain (pihak bertahan, pengumpul yang diserang) dikirim setelah commit lewat `buildNotices` / `sendNotices` (`march/notify.ts`), dengan state kota dibaca di transaksi yang sama.
- [ ] Penempatan kamp tidak deterministik dari seed (berbeda dengan titik sumber daya). Kalau nanti perlu reproduksi peta lengkap, pindahkan ke rencana berbasis seed (dan naikkan `generatorVersion`).
- [x] `addWounded` dipakai untuk pihak bertahan (saat pertempuran) dan penyerang (saat pulang).

## Fase 7 — catatan

- [ ] **Cache kabut gabungan per aliansi** kalau pemeriksaan visibilitas menjadi berat. Saat ini `loadVisibleFog` menggabungkan bitset semua anggota (≤ 20 × 1.280 byte) setiap kali dibaca. Ini dipanggil di `GET /api/world` dan setiap kali march dikirim.
- [ ] Room Socket.IO aliansi disinkronkan saat koneksi dibuat dan saat keanggotaan berubah (`setAllianceRoom`). Kalau nanti ada beberapa proses server, perlu adapter Socket.IO (mis. Redis).
- [ ] Badge tab Aliansi menghitung pesan dan perubahan sejak tab terakhir dibuka, dan hanya disimpan di client (hilang saat reload).
- [x] Bonus zona dan garnisun saat anggota keluar/dikeluarkan/aliansi bubar (Fase 7B: `settleCities` + `recallGarrisons`).
- [ ] **Balancing:** garnisun NPC benteng, waktu pulih/kembali, kapasitas garnisun, dan bonus zona (`config/fortress.ts`, `DESIGN-TODO`).
- [x] Saat benteng direbut, terluka penyerang langsung masuk Rumah Sakit kotanya (tidak menunggu garnisun pulang). ✅ Dikonfirmasi pengguna (2026-11-10).
- [x] Bonus kumpul ditetapkan saat march tiba di titik; bonus kecepatan hanya untuk march yang dikirim setelah zona dikuasai. ✅ Dikonfirmasi pengguna (2026-11-10).
- [ ] Perubahan kepemilikan benteng dan keanggotaan menjalankan `catchUpCity` untuk semua anggota terdampak di dalam transaksi yang sama. Aman untuk lokal (≤ 20 anggota); tinjau kalau aliansi atau jumlah benteng bertambah.
- [ ] `catchUpCity` dan `readCityState` sekarang membaca keanggotaan + benteng milik aliansi di setiap panggilan (bonus produksi). Pertimbangkan cache kalau terasa berat.
- [ ] March garnisun menyimpan `endsAt` = 9999-12-31 sebagai penanda "tidak pernah jatuh tempo". Kalau nanti ada query lintas waktu, ganti dengan kolom khusus.
- [x] Jalur march garnisun yang sudah menetap tidak lagi digambar (Fase 8).

## Fase 8 — catatan

Hasil uji beban (2026-11-10): `npm run bots -- --count 20 --mix builder:6,gatherer:8,raider:6 --alliances 2 --boost --boost-refill --duration 30m`, TIME_SCALE=10.
- **Run pertama** (tanpa optimasi SQLite) dihentikan di menit ke-13. Tick scheduler rata-rata ±50 ms, maks 837 ms, dengan 7 tick lambat. Penyebabnya journal SQLite bawaan (fsync setiap commit) dan satu transaksi per kota.
- **Run kedua** (WAL + `synchronous=NORMAL` + satu transaksi per tick):
  - Tick rata-rata 10–20 ms. Maks selama beban **193 ms**, dan **0 tick lambat** setelah server restart.
  - Satu-satunya tick lambat (215 ms) terjadi di tick pertama setelah server start, saat memproses tumpukan event selama server mati.
  - Request ±220/menit; catch-up global rata-rata 5–12 ms (maks 156 ms).
  - Server sempat restart sekali di menit ke-5 karena `node --watch` bereaksi saat berkas `tools/bots` diedit selama run (10 error `network` di bot, pulih sendiri).
- [ ] **Jangan mengedit berkas proyek saat uji beban berjalan:** di Windows, `node --watch` me-restart server juga untuk perubahan di luar graf modul server.

- [ ] **Perilaku bot:** raider sering menjarah kota bot lain yang belum punya pasukan (banyak `defended_city_lost` per menit). Sudah dibatasi power minimum 600 dan jeda 3 menit per target; tinjau lagi kalau mengganggu pengujian.
- [x] **Perilaku bot:** beberapa bot berebut titik kumpul yang sama (`march_blocked:occupied`) karena peta bot hanya dimuat ulang tiap 3 siklus. Gatherer sekarang memuat ulang peta tepat sebelum memilih titik; sisa tabrakan (dua bot di detik yang sama) masih mungkin dan tidak berbahaya.
- [ ] **Log server:** Fastify mencatat setiap request (`logger: true`); dengan 20 bot itu ±300 request/menit dan baris `warn` tick lambat cepat tergeser. Pertimbangkan level log `warn` untuk request saat uji bot.
- [ ] **Sebelum online:** SQLite WAL + `synchronous=NORMAL` bisa kehilangan transaksi terakhir saat listrik padam (tidak merusak file). Tinjau bersama rencana database.

- [x] **Notifikasi "serangan masuk" ke benteng aliansi** untuk semua anggota aliansi pemilik (Fase 8).

## Fase 9 — catatan

Hasil uji (2026-11-10):
- **Browser, TIME_SCALE=60:** siklus peringatan → letusan → Material → tenang berjalan otomatis.
  - March kumpul 300 infanteri di titik dalam area: kumpul berhenti 10 detik, kehilangan 54 unit (≈ 300 × (1 − 0,98¹⁰)) yang pulang sebagai terluka, dan mendapat laporan "Korban letusan".
  - Hasil kumpul dibatasi kapasitas tersisa (2.460, bukan 3.000).
  - Tombol "Picu letusan" (dengan/tanpa "Lewati peringatan") bekerja.
- **Bot, 20 bot, TIME_SCALE=10, 13 menit (3 letusan):** tidak ada laporan korban letusan untuk bot. Ada 13 march kumpul Material (5 dipulangkan karena Material hilang) dan 15 serangan ke pengumpul Material.
  - Pada run TIME_SCALE=60 (6 menit), hanya 1 march bot terkena letusan: serangan yang dikirim saat tahap Material dan masih di jalan ketika letusan berikutnya mulai (diperbolehkan).

Catatan:
- [ ] **Raider ke Material sering terlambat:** ke-15 serangan ke pengumpul Material batal `target_gone`, karena pengumpul lawan sudah selesai sebelum raider dari Sumbawa Barat tiba. Pertimbangkan perkiraan waktu selesai kumpul di data peta, atau raider yang berjaga dekat kaldera saat tahap Material.
- [ ] **Kota di dalam area letusan** hampir tidak mungkin dengan aturan penempatan sekarang (jarak dari landmark Tambora). Penalti produksi −50% diuji di test server saja.
- [ ] **Baris `Eruption` lama tidak dihapus** (dipakai untuk produksi kota yang lama tidak aktif). Tambahkan pembersihan, misalnya hapus yang lebih tua dari `lastUpdatedAt` kota tertua.
- [ ] **Server mati lama di TIME_SCALE tinggi:** setiap siklus terlewat diproses (14 kejadian per siklus). Batas 10.000 kejadian per panggilan catch-up, dan sisanya diteruskan di tick berikutnya. Ukur waktunya kalau downtime panjang.
- [ ] **Partikel abu** memakai tekstur titik sederhana dari manifest; ganti di tahap aset.
- [ ] **Durasi test server** sekitar 55–80 detik. Banyak test menyiapkan SQLite dan peta sendiri, dan beberapa melewati batas bawaan Vitest 5 detik saat berjalan paralel. `apps/server/vitest.config.ts` sekarang memberi 20 detik. Pertimbangkan fixture database bersama (template DB yang disalin) kalau makin lambat.

## Fase 10 — Rapikan

- [ ] **HUD di jendela kecil.** Pada viewport kecil (mis. ±530×400 px, seperti pane preview) panel HUD kiri (pemain/koneksi/bahasa) dan panel sumber daya + antrean menutupi sebagian besar grid kota. Panel bangunan juga menutup hampir seluruh layar. Usulan: HUD kiri bisa dilipat/ringkas, panel sumber daya satu baris ringkas, kamera kota memperhitungkan area yang tertutup HUD, dan panel bangunan berupa laci yang bisa ditutup sebagian. Ditemukan saat uji Fase 2 (2026-11-09).

- [ ] **Peta dunia di jendela kecil:** minimap disembunyikan di bawah 720 px, dan panel info petak menutupi sebagian peta. Rapikan bersama HUD kota.
- [ ] **Panel kirim march + daftar march** pada lebar ±1000 px menumpuk dengan HUD sumber daya dan panel info petak. Rapikan bersama HUD (ditemukan saat uji Fase 5).
- [ ] **Banner "Serangan masuk"** di tengah atas menumpuk sebagian bar sumber daya pada lebar ±1000 px, dan Panel Dev menutup panel kanan. Rapikan bersama HUD (ditemukan saat uji Fase 6).
- [ ] **Benteng terlalu sering berganti pemilik:** benteng berganti pemilik 16 kali dalam 30 menit saat uji bot dengan `--boost-refill`. Ulangi tanpa `--boost-refill`; jika masih terlalu sering, perkuat garnisun NPC dan/atau pertimbangkan perisai singkat setelah benteng direbut.
- [ ] **Memori tekstur peta:** tiap chunk punya tekstur medan (±1024×512) dan tekstur kabut setengah resolusi. Kalau semua 40 chunk terlihat (zoom paling jauh), totalnya sekitar 100 MB memori GPU. Pertimbangkan resolusi tekstur medan yang lebih rendah saat zoom jauh, atau melepas chunk yang lama tidak terlihat.

## Tahap aset (grafis pengganti placeholder)

Semua lewat `apps/client/src/assets/manifest.ts`, tanpa mengubah logika.

- [ ] **Gaya visual Kabut Abu:** abu-abu kecokelatan bertekstur (gumpalan abu/asap halus, sedikit bergerak), bukan warna gelap polos. Tepinya lembut di batas petak terungkap. Kabut tetap berupa lapisan terpisah per chunk.
- [ ] **Ikon titik sumber daya:** lebih besar dan berbeda bentuk per jenis (mis. Pangan = petak ladang, Obsidian = kristal hitam, Sulfur = gundukan kuning, Geotermal = lubang uap), ditambah penanda level yang terbaca di zoom sedang.

## Catatan teknis

- Prisma dikunci di 7.x. Jangan naik ke 8 sebelum versi stabil rilis.
- TypeScript dikunci di 6.0.x sampai typescript-eslint mendukung TypeScript 7.
