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

## Fase 5 — March (catatan untuk nanti)

- [ ] `revealArea(db, playerId, tiles, size)` / `revealCircle(...)` di `apps/server/src/world/fog.ts` siap dipakai. Fungsi ini mengembalikan **hanya** petak yang baru terbuka, jadi cukup kirim selisihnya ke client.
- [ ] Scene peta sudah mendukung pembaruan kabut per chunk: kirim fog baru lewat `worldBridge.view`, dan hanya lapisan kabut chunk yang berubah yang digambar ulang. Perlu event socket (mis. `world:fog`) supaya client tidak perlu GET ulang.
- [ ] Pathfinding A* (4/8 arah, biaya petak dari `config/terrain.ts`, laut hanya lewat pasangan dermaga).
- [ ] Regenerasi titik sumber daya yang habis (seeder saat ini hanya mengisi kekurangan saat server start).

## Fase 6 — Pertempuran (catatan untuk nanti)

- [ ] `addWounded(tx, cityId, units)` di `apps/server/src/city/military.ts` siap dipakai. Pemanggil harus sudah mengurangi pasukan yang bertempur dan memanggil `catchUpCity` lebih dulu di transaksi yang sama.

## Fase 10 — Rapikan

- [ ] **HUD di jendela kecil.** Pada viewport kecil (mis. ±530×400 px, seperti pane preview) panel HUD kiri (pemain/koneksi/bahasa) dan panel sumber daya + antrean menutupi sebagian besar grid kota. Panel bangunan juga menutup hampir seluruh layar. Usulan: HUD kiri bisa dilipat/ringkas, panel sumber daya satu baris ringkas, kamera kota memperhitungkan area yang tertutup HUD, dan panel bangunan berupa laci yang bisa ditutup sebagian. Ditemukan saat uji Fase 2 (2026-11-09).

- [ ] **Peta dunia di jendela kecil:** minimap disembunyikan di bawah 720 px, dan panel info petak menutupi sebagian peta. Rapikan bersama HUD kota.
- [ ] **Memori tekstur peta:** tiap chunk punya tekstur medan (±1024×512) dan tekstur kabut setengah resolusi. Kalau semua 40 chunk terlihat (zoom paling jauh), totalnya sekitar 100 MB memori GPU. Pertimbangkan resolusi tekstur medan yang lebih rendah saat zoom jauh, atau melepas chunk yang lama tidak terlihat.

## Tahap aset (grafis pengganti placeholder)

Semua lewat `apps/client/src/assets/manifest.ts`, tanpa mengubah logika.

- [ ] **Gaya visual Kabut Abu:** abu-abu kecokelatan bertekstur (gumpalan abu/asap halus, sedikit bergerak), bukan warna gelap polos. Tepinya lembut di batas petak terungkap. Kabut tetap berupa lapisan terpisah per chunk.
- [ ] **Ikon titik sumber daya:** lebih besar dan berbeda bentuk per jenis (mis. Pangan = petak ladang, Obsidian = kristal hitam, Sulfur = gundukan kuning, Geotermal = lubang uap), ditambah penanda level yang terbaca di zoom sedang.

## Catatan teknis

- Prisma dikunci di 7.x. Jangan naik ke 8 sebelum versi stabil rilis.
- TypeScript dikunci di 6.0.x sampai typescript-eslint mendukung TypeScript 7.
