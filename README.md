# Nusantara X: Ring of Fire

Game strategi 4X / March-Battle SLG berbasis browser desktop, bertema pasca-bencana vulkanik. Pemain membangun kota di **Nusantara Baru**, melatih pasukan, menembus Kabut Abu, lalu bersama aliansi merebut benteng di zona perang. Semua itu berlangsung di bawah ancaman letusan berkala dari Kaldera Tambora.

Peta MVP: **Lombok** (zona awal yang aman) dan **Sumbawa** (zona perang), dipisah Selat Alas.

## Lore singkat

Cincin Api Pasifik mengalami supererupsi berantai: Toba, Tambora, Samalas, dan Krakatau meletus dalam satu dekade. Dunia tenggelam dalam **Malam Abadi**, musim dingin vulkanik selama ratusan tahun.

Tiga ratus tahun kemudian abu menipis. Daratan telah menjadi Nusantara Baru: magma beku, terumbu yang terangkat, pantai yang bergeser. Para penyintas keluar dari bunker dan gua vulkanik untuk merebut kembali tanah yang subur di dekat panas bumi. Mereka bersaing dengan sesama manusia dan dengan **Ash Walker**, manusia yang termutasi gas belerang.

## Fitur MVP (v1.0.0)

- **Kota & ekonomi:** delapan bangunan di grid isometrik, empat sumber daya (Pangan, Obsidian, Sulfur, Energi Geotermal), dan produksi berbasis waktu yang tetap berjalan saat offline.
- **Tiga faksi:** Orde Obsidian, Klan Penjaga Bara, dan Serikat Maritim Krakatau, masing-masing dengan bonusnya sendiri.
- **Pasukan:** Infanteri, Kendaraan, Artileri, dan Pengintai dengan tier T1–T3, keunggulan segitiga, serta Barak dan Rumah Sakit Lapangan.
- **Peta dunia & Kabut Abu:** peta isometrik yang dibuat dari seed, kabut per pemain yang dibagi dalam aliansi, dermaga, dan landmark.
- **March:** kumpul, intai, serang, dan garnisun, dengan pathfinding A* serta panggil pulang.
- **Pertempuran:** kamp Ash Walker [NPC], serangan antarpemain di zona perang, jarahan, korban terluka, dan perisai.
- **Aliansi & benteng:** chat aliansi, migrasi ke Sumbawa, Benteng Wilayah dengan garnisun, dan bonus zona.
- **Event "Kemarahan Cincin Api":** letusan berkala, korban per menit, dan Material Letusan yang diperebutkan.
- **Dua bahasa:** Indonesia (default) dan Inggris.
- **Alat pengembangan:** bot penguji (ditandai sebagai bot), Panel Dev, dan simulasi serta laporan balancing.

Rincian desain ada di [`docs/GDD.md`](docs/GDD.md), dan riwayat perubahan di [`CHANGELOG.md`](CHANGELOG.md).

## Stack teknologi

- **TypeScript** (strict) di semua bagian, monorepo **npm workspaces**.
- **Server:** Node.js, Fastify (REST), Socket.IO (event real-time), Prisma 7 + SQLite, game loop/scheduler. Server otoritatif.
- **Client:** Vite, React (UI/HUD), Phaser 4 (tampilan isometrik), i18next.
- **Bersama:** tipe, konfigurasi game, rumus murni, dan pathfinding di `packages/shared`.
- **Test:** Vitest. **CI:** GitHub Actions.

## Menjalankan secara lokal

Butuh Node.js 24 (lihat `.nvmrc`).

```bash
npm install
npm run dev
```

Buka http://localhost:5173. Server berjalan di http://127.0.0.1:3000.

Panduan lengkap (`.env`, `TIME_SCALE`, Panel Dev, bot, reset database, masalah umum) ada di [`docs/CARA_MENJALANKAN.md`](docs/CARA_MENJALANKAN.md).

Perintah lain: `npm test`, `npm run typecheck`, `npm run lint`, `npm run bots`, `npm run balance`. Alur rilis versi baru ada di [`docs/RELEASE.md`](docs/RELEASE.md).

## Struktur folder

```
apps/
  client/         Vite + React + Phaser (UI, scene kota dan peta)
  server/         Fastify + Socket.IO + Prisma (API, scheduler, database)
packages/
  shared/         tipe, config angka game, rumus, generator peta, pathfinding
tools/
  bots/           bot penguji yang memakai API seperti pemain
  balance/        simulasi dan laporan balancing
  release/        script rilis (npm run release)
docs/             GDD, panduan menjalankan, TODO, laporan balancing, alur rilis
.github/workflows CI dan rilis otomatis
```

## Status proyek

MVP (Fase 0–10, **v1.0.0**) dan "Kota lebih dalam" (Fase 11, **v1.1.0**) sudah dirilis. Pengembangan masih lokal, tanpa server online, dan diuji oleh satu orang bersama bot. Pekerjaan berikutnya dan daftar wajib sebelum online ada di [`docs/TODO.md`](docs/TODO.md).

## Hak cipta

Proyek ini **private**. Hak cipta dilindungi; seluruh kode, desain, dan aset adalah milik pemilik repository. Proyek ini **bukan open source** dan tidak disertai lisensi apa pun. Dilarang menyalin, mendistribusikan, atau memakai isinya tanpa izin tertulis.
