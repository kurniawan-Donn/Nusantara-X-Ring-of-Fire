# Konteks Proyek — Nusantara X: Ring of Fire

Tempel seluruh isi file ini di awal chat baru (Claude di browser) agar diskusi langsung nyambung.
Dokumen acuan lengkap ada di repository: `CLAUDE.md`, `docs/GDD.md`, `docs/TODO.md`, `CHANGELOG.md`, `docs/BALANCING_REPORT.md`, `docs/CARA_MENJALANKAN.md`, `docs/RELEASE.md`.

---

## 1. Tentang game

- **Genre:** Classic 4X Strategy / March-Battle SLG, terinspirasi Kingshot dan Dark War (tanpa unsur survival).
- **Platform:** browser desktop (lebar minimum 1280 px). Dua bahasa: Indonesia (default) dan Inggris.
- **Lore:** 300 tahun setelah supererupsi berantai Cincin Api (Toba, Tambora, Samalas, Krakatau) dan "Malam Abadi", penyintas keluar dari bunker dan gua untuk merebut kembali "Nusantara Baru". Musuh NPC: **Ash Walkers** (manusia termutasi belerang).
- **Faksi:** Orde Obsidian (teknokrat bunker), Klan Penjaga Bara (suku pemuja gunung), Serikat Maritim Krakatau (pelaut dan pedagang).
- **Sumber daya:** Pangan, Obsidian, Sulfur, Energi Geotermal.
- **Peta MVP:** Lombok (zona awal aman) dan Sumbawa (zona perang: Sumbawa Barat, Sumbawa Timur, Kaldera Tambora), dipisah Selat Alas dengan 3 pasang dermaga. Grid 160×64 petak isometrik.
- **Fitur pembeda:** event **Kemarahan Cincin Api** (letusan berkala di Tambora yang melukai march di area, lalu memunculkan titik Material Letusan untuk diperebutkan).

## 2. Status saat ini

- **v1.0.0 (MVP) sudah dirilis** di repository GitHub private `kurniawan-Donn/Nusantara-X-Ring-of-Fire`, dengan CI dan rilis otomatis lewat GitHub Actions.
- Isi MVP: akun & faksi, kota dengan 8 bangunan, 4 sumber daya, pasukan 3 jenis + pengintai (T1–T3) dan rumah sakit, peta dunia isometrik dengan Kabut Abu, march (kumpul, intai, serang, garnisun), pertempuran otomatis, kamp Ash Walker, perisai, aliansi (chat, kabut bersama), migrasi ke Sumbawa, perebutan Benteng Wilayah dengan bonus zona, event letusan, bot penguji, panel developer, alat simulasi balancing.
- Balancing sudah diterapkan (Fase 10B-2) berdasarkan simulasi dan uji bot.
- Masukan bermain pemilik: game terasa menarik, tetapi **bagian kota terlalu sederhana**.

## 3. Teknologi (jangan diganti)

- TypeScript strict di semua bagian, monorepo npm workspaces: `packages/shared`, `apps/server`, `apps/client`, `tools/bots`, `tools/balance`, `tools/release`.
- **Client:** Vite + **Phaser 4** (tampilan kota dan peta) + React (UI/HUD) + i18next.
- **Server:** Node.js + Fastify (REST) + Socket.IO (real-time) + Prisma + SQLite (WAL). PostgreSQL direncanakan saat online.
- **Prinsip inti:** server otoritatif; semua angka game di `packages/shared/src/config/`; waktu berbasis timestamp dengan catch-up global; `TIME_SCALE` untuk mempercepat dunia saat development; semua teks lewat i18n; semua aset lewat `apps/client/src/assets/manifest.ts`.
- Petak isometrik **64×32 piksel** (rasio 2:1), orientasi diamond (utara = kanan atas layar).

## 4. Keputusan untuk pengembangan berikutnya

- **Tanpa monetisasi** untuk sekarang. Timer dan item percepatan dirancang tanpa tekanan berbayar.
- **Tidak online di tengah jalan.** Pengembangan sistem berlanjut dulu; persiapan online (PostgreSQL, hosting, keamanan) dikerjakan setelahnya. Pengujian tetap seorang diri + bot.
- **Urutan versi (disepakati):**

| Versi | Fokus | Isi utama (rancangan awal) |
|---|---|---|
| **v1.1** (berjalan) | Kota lebih dalam | 11A–11E selesai (plot kota, item dan percepatan, Penyintas, bantuan keputusan, Pasar Bara, quest/misi harian/Pencapaian); berikutnya **produksi aset kota** (Aset-0, Aset-1, dan Aset-2 selesai 2026-12-22; berikutnya Aset-3), lalu persiapan rilis v1.1.0 (11F) |
| v1.2 | Peta dunia | Perluasan dan visual peta dunia, kapasitas zona migrasi (wajib sebelum online) |
| v1.3 | Militer baru + pertahanan | Kavaleri, Pemanah, Tombak; barak terpisah per jenis; varian pasukan per faksi; Menara Pengintai; Tembok |
| v1.4 | Riset | Pusat Riset dengan pohon ekonomi, militer, pertahanan |
| v1.5 | Aliansi lanjutan + Kedutaan | Rally, bantuan aliansi, teknologi aliansi, boss "Titan Abu", monster bertingkat, sistem benteng baru, Kedutaan |
| v1.6 | Hero | Balai Pahlawan, koleksi hero, level, skill, pemimpin march |
| v1.7 | Event & peringkat | Event berkala, papan peringkat, hadiah |

## 5. Arah visual (disepakati)

- **Gaya:** stylized low-poly isometrik, palet Nusantara Baru: tanah abu kecokelatan, oranye bara/magma, ungu obsidian, hijau lumut yang tumbuh kembali.
- **Pendekatan: 3D pre-rendered.** Bangunan, pasukan, monster, dan medan memakai **model 3D** yang **dirender ke gambar 2D di Blender** dari sudut isometrik tetap (kedalaman, cahaya, dan bayangan ikut terekam). Phaser menampilkannya sebagai sprite. Animasi pasukan/monster berupa deretan gambar (sprite sheet). Engine tetap Phaser; tidak memakai 3D real-time.
- **Antarmuka 2D:** menu, ikon sumber daya, potret hero, dan peta dunia tetap elemen 2D agar ringan.
- **Sumber aset:** paket 3D low-poly gratis berlisensi bebas (misalnya Kenney, Quaternius), layanan AI gambar-ke-3D untuk objek khas yang tidak tersedia, dan gambar AI untuk potret hero, ilustrasi, ikon, dan latar menu.
- **Blender sudah diunduh** di komputer pemilik. Proses render akan diotomatisasi dengan script yang dibuat Claude Code (kamera isometrik tetap, cahaya seragam, skala sesuai petak 64×32).
- Opsi masa depan: satu layar khusus (misalnya detail hero) memakai Three.js agar model bisa diputar.

## 6. Cara kerja dengan Claude Code

- Pekerjaan dibagi per fase. Untuk setiap fase: kirim prompt, Claude Code membuat **rencana dulu**, rencana diperiksa (sering dibahas di chat browser), disetujui atau dikoreksi, baru kode ditulis.
- Setiap fase diakhiri: test, typecheck, lint, uji di browser, perbarui GDD/CLAUDE.md/TODO.md, lalu commit.
- Fase besar dipecah (misalnya 7A/7B) dengan commit di antaranya.
- Mulai sesi Claude Code baru di awal fase besar; konteks tersimpan di CLAUDE.md dan dokumen `docs/`.
- **Aturan sejak v1.0.0:** setiap perubahan penting menambah entri di `[Unreleased]` CHANGELOG.md pada commit yang sama. Awalan commit: `feat:`, `fix:`, `balance:`, `docs:`, `chore:`, `refactor:` + deskripsi singkat bahasa Indonesia.
- **Rilis:** `npm run release -- <patch|minor|major>` (script tidak push sendiri), lalu push branch dan tag; GitHub Actions membuat halaman Release otomatis.
- Bot untuk mengisi dunia saat bermain: `npm run bots -- --count 12 --mix builder:4,gatherer:5,raider:3 --alliances 2 --boost --peaceful`.
- Akun pemain utama: `dony` (jangan disentuh oleh pengujian otomatis).

## 7. Catatan penting dari TODO

- **Wajib sebelum online:** kapasitas zona migrasi (Sumbawa Barat penuh di sekitar 50 kota), jalur march lawan di dalam kabut masih terkirim lengkap ke client, rate limiting login, review keamanan auth, `npm audit`, pindah ke PostgreSQL.
- **Balancing untuk diamati:** Pangan menjadi penghambat 100% pada pemain tanpa kumpul; rasio kumpul di tahap Lanjut hanya 0,5× produksi kota; perisai setelah benteng direbut (belum diterapkan).
- **Teknis:** ukuran bundle client 2,3 MB (Phaser); gaya visual Kabut Abu dan ikon titik sumber daya menunggu tahap aset.

## 8. Langkah berikutnya

**Produksi aset kota sebelum 11F (keputusan 2026-12-22).** Alur aset Blender sudah terbukti di Fase 11A-3 (`docs/ASSET_PIPELINE.md`). Urutannya:

1. **Aset-0:** panduan gaya (`docs/ART_GUIDE.md`), inventaris model, templat prompt ikon 2D, dan Markas Kaldera (3 varian level) sebagai acuan gaya. **Selesai 2026-12-22** (gerbang menghadap selatan; meru dan punden berundak sebagai ciri yang diulang, ART_GUIDE §11).
2. **Aset-1:** Ladang Abu, Tambang Obsidian, Kilang Sulfur, Sumur Geotermal (selesai 2026-12-22).
3. **Aset-2:** Gudang, Pondok Penyintas, Pasar Bara, Barak, Rumah Sakit Lapangan, perancah (selesai 2026-12-22).
4. **Aset-3:** tanah kota dan ikon 2D.

Pasukan (v1.3) dan peta dunia (v1.2) tidak termasuk. **11F (termasuk pengukuran FPS kota dan peta) dikerjakan setelah aset selesai**, lalu rilis v1.1.0.
