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

- [ ] **Zona awal kota** — `packages/shared/src/config/zones.ts`. GDD hanya menyebut semua faksi mulai di Lombok, jadi kota baru diletakkan di `lombok_west` dengan posisi peta `x/y = null`. Penempatan di peta sebenarnya dikerjakan di Fase 4 (Lombok Barat saja, atau Barat/Timur acak?).
- [ ] **Konsumsi Pangan oleh pasukan** — ditunda sesuai GDD §6 (bukan MVP).

Disetujui di Fase 2 (sudah dicatat di GDD, komentar `DESIGN-TODO` tetap di kode sebagai penanda balancing):
- [x] Biaya Geotermal level ≥ 5 dibulatkan ke 10 terdekat — `config/economy.ts`.
- [x] Refund batal 50% dibulatkan ke bawah dan boleh melebihi kapasitas — `config/economy.ts`.
- [x] Kapasitas gudang hanya membatasi produksi, tidak memotong — `formulas/resources.ts`.
- [x] Durasi dibulatkan ke detik utuh sebelum TIME_SCALE — `formulas/buildings.ts`.
- [x] TIME_SCALE mempercepat produksi juga.
- [ ] Efek Barak (batch 50×n) dan Rumah Sakit (200×n) baru tampil sebagai info; dipakai di Fase 3.

## Catatan teknis

- Prisma dikunci di 7.x. Jangan naik ke 8 sebelum versi stabil rilis.
- TypeScript dikunci di 6.0.x sampai typescript-eslint mendukung TypeScript 7.
