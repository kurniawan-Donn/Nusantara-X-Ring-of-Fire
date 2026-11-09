# Prompt per Fase — Nusantara X: Ring of Fire

Cara pakai:
1. Pastikan `CLAUDE.md` ada di root folder proyek dan `docs/GDD.md` ada di folder `docs`.
2. Buka Claude Code di folder proyek. Salin **satu** prompt fase, tempel, lalu kirim.
3. Claude Code akan membuat rencana dulu. Baca, setujui atau koreksi, baru biarkan ia menulis kode.
4. Setelah fase selesai: uji manual di browser sesuai instruksinya, lalu simpan progres dengan git (`git add . && git commit -m "Fase X selesai"`).
5. Jangan lompat fase. Jika ada bug, selesaikan dulu sebelum lanjut.

Tips: jika percakapan Claude Code sudah sangat panjang, mulai sesi baru di awal fase berikutnya. CLAUDE.md dan GDD akan menjaga konteksnya.

---

## Fase 0 — Fondasi proyek

```
Baca CLAUDE.md dan docs/GDD.md. Kita mulai Fase 0: fondasi proyek.

Tujuan: monorepo TypeScript yang bisa dijalankan, tanpa fitur game.

Kerjakan:
- Inisialisasi git (jika belum) dan .gitignore.
- npm workspaces: packages/shared, apps/server, apps/client, tools/bots (kosong dulu).
- packages/shared: struktur folder config/, formulas/, types/, map/; fungsi scaleDuration() yang membaca TIME_SCALE; satu test Vitest contoh.
- apps/server: Fastify + Socket.IO + Prisma (SQLite) dengan endpoint GET /health dan event socket "ping" -> "pong". File .env.example berisi DATABASE_URL, TIME_SCALE=1, PORT, NODE_ENV.
- apps/client: Vite + React + Phaser. Satu scene Phaser yang menggambar grid isometrik 12x12 placeholder (petak belah ketupat), overlay React kecil yang menampilkan status koneksi server. Setup i18next dengan locales id.json dan en.json serta tombol ganti bahasa.
- apps/client/src/assets/manifest.ts sebagai satu-satunya tempat mendaftarkan aset.
- Script root: dev (server + client bersamaan), test, typecheck, lint.
- Perbarui bagian "Perintah" di CLAUDE.md.

Jangan kerjakan: login, bangunan, atau logika game apa pun.

Selesai jika: npm run dev membuka halaman berisi grid isometrik, status "Terhubung" dari server, tombol ganti bahasa bekerja, npm test dan npm run typecheck lulus.

Buat rencana dulu dan tunggu persetujuan saya.
```

---

## Fase 1 — Akun, pemain, faksi

```
Baca ulang GDD bagian 3 (Faksi) dan 4 (nilai awal sumber daya). Kita kerjakan Fase 1.

Kerjakan:
- Skema Prisma: Player (username unik, passwordHash, faction, language, isBot, createdAt), City (milik Player, posisi peta x/y nullable dulu, zona), Resources (food, obsidian, sulfur, geothermal, lastUpdatedAt).
- Register & login dengan username + password (bcrypt/argon2), sesi berbasis token (JWT di cookie httpOnly). Validasi dengan zod.
- Setelah register: layar pilih faksi (3 kartu, teks dari i18n), lalu kota dibuat dengan sumber daya awal sesuai GDD.
- Ganti faksi sekali gratis (simpan flag).
- Bahasa pilihan pemain disimpan di database dan dipakai saat login.
- Socket.IO hanya menerima koneksi dengan token valid.
- Config faksi di packages/shared/src/config/factions.ts.

Jangan kerjakan: produksi sumber daya, bangunan, peta.

Selesai jika: saya bisa daftar, pilih faksi, keluar, masuk lagi, dan melihat nama, faksi, serta sumber daya awal di HUD. Test untuk validasi input dan alur auth.

Buat rencana dulu.
```

---

## Fase 2 — Kota, sumber daya, bangunan

```
Baca GDD bagian 4 dan 5. Kita kerjakan Fase 2.

Kerjakan:
- Config 8 bangunan di packages/shared (biaya dasar, waktu dasar, produksi, syarat Markas) dan rumus biaya/waktu/produksi/kapasitas gudang sebagai pure function + test Vitest.
- Perhitungan sumber daya lazy (lastUpdatedAt) dibatasi kapasitas gudang, termasuk bonus faksi.
- Upgrade bangunan: validasi biaya & syarat di server, satu antrean, timer pakai scaleDuration(). Job scheduler server memproses upgrade yang selesai dan mengirim event socket ke pemain.
- Tampilan kota isometrik 12x12 dengan slot bangunan dari config; bangunan placeholder berupa balok berlabel + angka level; klik bangunan membuka panel React (info, biaya, waktu, tombol upgrade, alasan jika tidak bisa).
- HUD sumber daya yang naik secara halus di client (prediksi lokal), dikoreksi oleh server.
- Antrean pembangunan dengan hitung mundur.

Jangan kerjakan: pasukan, peta dunia.

Selesai jika: dengan TIME_SCALE=10 saya bisa upgrade Ladang Abu, melihat produksi Pangan naik, tidak bisa upgrade melebihi Markas, dan semua rumus lulus test.

Buat rencana dulu.
```

---

## Fase 3 — Pasukan & rumah sakit

```
Baca GDD bagian 6. Kita kerjakan Fase 3.

Kerjakan:
- Config 4 unit (T1, plus aturan T2/T3) di packages/shared; tabel keunggulan.
- Skema: Troops per kota (unitType, tier, count, wounded).
- Latih pasukan di Barak: batas batch, biaya, waktu, buka tier sesuai level Barak; satu antrean latihan; job scheduler menyelesaikannya.
- Rumah Sakit: kapasitas terluka, sembuhkan dengan biaya 50% dan waktu 30% dari latih.
- Panel Barak dan Rumah Sakit di UI; total kekuatan (power) di HUD.
- Endpoint dev sementara untuk menambah pasukan terluka (agar Rumah Sakit bisa diuji).

Jangan kerjakan: pertempuran, march.

Selesai jika: saya bisa melatih ketiga jenis pasukan T1, melihat T2 terbuka di Barak level 4, dan menyembuhkan pasukan terluka. Test untuk biaya, waktu, dan power.

Buat rencana dulu.
```

---

## Fase 4 — Peta dunia isometrik & Kabut Abu

```
Baca GDD bagian 8. Kita kerjakan Fase 4.

Kerjakan:
- Generator peta di packages/shared/src/map: 160x64 petak dari seed + masker bentuk Lombok, Selat Alas, Sumbawa; zona; jenis petak; 3 pasang dermaga; Gunung Rinjani, Danau Segara Anak, Kaldera Tambora. Hasil deterministik dan diuji (contoh: petak dermaga ada, laut tidak tersambung tanpa dermaga).
- Saat pemain baru dibuat, kotanya ditempatkan di petak kosong acak di zona awal Lombok.
- Objek dinamis di database: titik sumber daya (level per zona sesuai GDD) dan Benteng Wilayah. Seeder untuk mengisi peta.
- Scene peta dunia isometrik di Phaser: hanya menggambar petak yang terlihat di kamera (culling), geser dengan drag, zoom dengan scroll, klik petak menampilkan info (zona, jenis, objek). Tombol pindah antara Kota dan Peta.
- Kabut Abu: data petak terungkap per pemain (bitset), radius 10 di sekitar kota. Petak tertutup digambar gelap tanpa objek.
- Warna placeholder per jenis petak, didaftarkan lewat manifest.

Jangan kerjakan: march, pertempuran.

Selesai jika: peta tampil lancar (tanpa patah-patah saat digeser), kota saya terlihat di Lombok, area di luar radius tertutup kabut, dan test generator lulus.

Buat rencana dulu.
```

---

## Fase 5 — March & pengumpulan

```
Baca GDD bagian 8 (kecepatan, laut, dermaga) dan 9. Kita kerjakan Fase 5.

Kerjakan:
- Pathfinding A* di packages/shared dengan biaya petak, aturan laut hanya lewat dermaga pasangan, dan bonus faksi. Diuji.
- Skema March (pemilik, jenis, pasukan, jalur, startsAt, endsAt, status, muatan).
- Kirim march: pilih pasukan, validasi jumlah, maksimal 2 march. Jenis di fase ini: Kumpul, Intai, Kembali.
- Pengumpulan di titik sumber daya sesuai laju GDD, berhenti saat penuh/habis, lalu otomatis kembali.
- Intai: membuka kabut radius 6 di tujuan dan menghasilkan laporan intai.
- Jalur march membuka kabut radius 3.
- Client menganimasikan march sepanjang jalur berdasarkan waktu; event socket saat tiba/selesai.
- Daftar march aktif di HUD dan halaman Laporan (kumpul & intai).

Jangan kerjakan: pertempuran, aliansi.

Selesai jika: saya bisa mengirim pasukan mengumpulkan Obsidian, melihatnya berjalan di peta, pulang membawa muatan; dan pengintai bisa menyeberang lewat dermaga ke Sumbawa.

Buat rencana dulu.
```

---

## Fase 6 — Pertempuran, Ash Walker, perisai

```
Baca GDD bagian 7, 10, dan 13 (NPC). Kita kerjakan Fase 6.

Kerjakan:
- Rumus pertempuran sesuai GDD sebagai pure function di packages/shared, dengan test lengkap (segitiga keunggulan, batas 6 ronde, penentuan pemenang, korban, persentase terluka per situasi, jarahan).
- Kamp Ash Walker berlabel NPC, level 1–8, garnisun dari config, muncul kembali 10 menit setelah dikalahkan, hadiah sumber daya.
- March jenis Serang ke kamp dan ke kota pemain. Serangan antarpemain ditolak di Lombok.
- Perisai pendatang (aturan GDD) dan hilang jika menyerang.
- Laporan pertempuran untuk kedua pihak (ronde ringkas, korban, terluka, jarahan) dengan teks i18n.
- Pasukan terluka masuk Rumah Sakit sesuai kapasitas.

Jangan kerjakan: aliansi, benteng, event letusan.

Selesai jika: saya bisa menyerang kamp Ash Walker, menang/kalah sesuai komposisi pasukan, melihat laporan yang masuk akal, dan semua test rumus lulus.

Buat rencana dulu.
```

---

## Fase 7 — Aliansi, wilayah, migrasi

```
Baca GDD bagian 10 dan 11. Kita kerjakan Fase 7.

Kerjakan:
- Aliansi: buat (syarat & biaya), gabung (permintaan/terbuka), keluar, keluarkan anggota, peran Ketua/Anggota, maksimal 20.
- Chat aliansi real-time sederhana via Socket.IO.
- Kabut Abu dibagi antar anggota aliansi.
- Migrasi ke Sumbawa di Markas lv6 (sekali gratis), plus perisai pendatang.
- Benteng Wilayah: garnisun NPC awal, march Serang dan Garnisun, pengambilalihan sesuai GDD, bonus zona untuk anggota.
- Peta menampilkan warna wilayah aliansi dan tag aliansi di atas kota.
- Panel Aliansi di UI.

Jangan kerjakan: bot penguji, event letusan.

Selesai jika: saya bisa membuat aliansi, migrasi ke Sumbawa, merebut Benteng Sumbawa Barat, dan melihat bonusnya aktif.

Buat rencana dulu.
```

---

## Fase 8 — Bot penguji & panel developer

```
Baca GDD bagian 13. Kita kerjakan Fase 8.

Kerjakan:
- tools/bots: program Node yang membuat N akun bot (isBot=true, nama berawalan [BOT]) dan menjalankannya memakai API & socket yang sama seperti client.
- Strategi bot: builder, gatherer, raider, dengan jeda acak agar terlihat alami. Opsi agar bot membuat aliansi "[BOT] Bara Hitam" dan merebut benteng.
- Konfigurasi lewat argumen: jumlah bot, campuran strategi, durasi.
- Panel developer (hanya NODE_ENV=development): tambah sumber daya, selesaikan semua timer, munculkan kamp, picu letusan (siapkan tombolnya untuk fase 9), pindahkan kota, buat N bot.
- Label [BOT] dan [NPC] terlihat jelas di peta dan laporan.
- Log ringkas aktivitas bot di terminal.

Selesai jika: npm run bots -- --count 20 menjalankan 20 bot selama 30 menit tanpa error server, peta terlihat hidup, dan saya bisa berperang melawan aliansi bot.

Buat rencana dulu.
```

---

## Fase 9 — Event "Kemarahan Cincin Api"

```
Baca GDD bagian 12. Kita kerjakan Fase 9.

Kerjakan:
- Scheduler event letusan berkala di area Tambora (interval & durasi dari config, lewat scaleDuration).
- Tahap peringatan (notifikasi + petak area berkedip), tahap letusan (efek sesuai GDD), tahap setelah letusan (6 titik Material Letusan sementara).
- Efek visual placeholder: lapisan merah/oranye semi-transparan dan partikel abu sederhana.
- Tombol "picu letusan" di panel developer bekerja.
- Test untuk efek ke march, pengumpulan, dan produksi.

Selesai jika: dengan TIME_SCALE=60 saya bisa melihat siklus peringatan → letusan → Material Letusan, dan march di area kehilangan pasukan sesuai aturan.

Buat rencana dulu.
```

---

## Fase 10 — Rapikan, i18n, alat balancing

```
Kita kerjakan Fase 10 (penyempurnaan MVP).

Kerjakan:
- Periksa seluruh teks UI: tidak ada teks hardcoded, terjemahan id dan en lengkap.
- Skrip simulasi balancing di tools/: simulasikan progres pemain selama X jam (waktu skala) dan pertempuran berbagai komposisi; keluarkan tabel ringkas.
- Tangani error dengan rapi di UI (pesan dari i18n), loading state, reconnect socket otomatis.
- Profil performa peta dunia dengan 50 bot aktif; perbaiki jika FPS turun.
- Tulis docs/CARA_MENJALANKAN.md (instalasi, perintah, panel developer, menjalankan bot).
- Daftar bug & DESIGN-TODO yang tersisa di docs/TODO.md.

Selesai jika: MVP bisa dimainkan dari daftar akun sampai merebut benteng melawan bot, dalam dua bahasa, tanpa error di console.

Buat rencana dulu.
```

---

## Prompt bantuan (kapan saja)

**Saat ada bug:**
```
Ada bug: [jelaskan apa yang terjadi dan apa yang seharusnya terjadi]. Langkah mereproduksi: [langkah]. Pesan error: [tempel]. Cari penyebabnya dulu dan jelaskan sebelum memperbaiki.
```

**Saat ingin mengganti angka game:**
```
Ubah [nilai] di config menjadi [nilai baru] dan perbarui docs/GDD.md agar tetap sinkron. Jalankan test.
```

**Saat ingin mengganti placeholder dengan aset asli:**
```
Saya menaruh aset di apps/client/public/assets/[folder]. Daftarkan di manifest.ts untuk menggantikan placeholder [nama]. Jangan ubah logika game.
```

**Saat kembali setelah lama tidak membuka proyek:**
```
Baca CLAUDE.md, docs/GDD.md, dan docs/TODO.md (jika ada). Ringkas status proyek dan fase berikutnya.
```
