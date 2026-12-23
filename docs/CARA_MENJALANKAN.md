# Cara menjalankan — Nusantara X: Ring of Fire

Panduan menjalankan game di komputer sendiri (development lokal), memakai Panel Dev, dan menjalankan bot penguji.

## 1. Kebutuhan

- **Node.js 22 atau lebih baru** (diuji dengan Node 24) dan **npm 10+** (diuji dengan npm 11).
- Windows, macOS, atau Linux. Tidak perlu database terpisah, karena SQLite disimpan sebagai berkas `apps/server/dev.db`.
- Browser desktop modern dengan WebGL (Chrome, Edge, Firefox). Tampilan disiapkan untuk lebar minimal 1280 px. Di bawah itu HUD tetap bisa dipakai karena panel bisa dilipat dan digulir.

## 2. Instalasi

```bash
npm install
```

Perintah ini memasang dependensi semua workspace, membuat `apps/server/.env` dari `.env.example` kalau belum ada (lengkap dengan `JWT_SECRET` acak), dan menjalankan `prisma generate`. Perintah ini juga membuat `.claude/launch.json` dari `.claude/launch.example.json` kalau belum ada.

**Konfigurasi preview aplikasi Claude (`.claude/launch.json`).** Berkas ini lokal per mesin dan di-ignore git, sama seperti `.env`. Contohnya ada di `.claude/launch.example.json` (`dev` = `npm run dev`). Konfigurasi khusus mesin ditambahkan hanya di berkas lokal. Contohnya: kalau `npm` di PATH runner preview memakai Node lain dari yang dipakai untuk `npm install` (modul native `better-sqlite3` gagal dimuat), tambahkan konfigurasi dengan `runtimeExecutable` berisi path lengkap `npm` dari Node yang benar. Perubahan yang berguna untuk semua orang masuk ke berkas contoh.

## 3. Berkas `.env` (`apps/server/.env`)

Berkas ini tidak di-commit. Isinya:

| Variabel | Arti | Bawaan |
|---|---|---|
| `DATABASE_URL` | Lokasi database SQLite, relatif ke `apps/server` | `file:./dev.db` |
| `TIME_SCALE` | **Kecepatan dunia.** Waktu game = waktu nyata × `TIME_SCALE`. Semua durasi (bangunan, latihan, march, letusan) dibagi angka ini, dan produksi dikali angka ini. `1` = waktu nyata; untuk uji lokal biasanya `10` atau `60`. Nilai yang tidak valid diganti `1` dengan peringatan di log. | `1` |
| `SERVER_PORT` | Port HTTP + Socket.IO server. Proxy Vite membaca berkas yang sama. Sengaja bukan `PORT`, karena alat preview menyuntikkan `PORT` untuk client. | `3000` |
| `NODE_ENV` | `development` mendaftarkan endpoint `/api/dev/*` (Panel Dev, bot). `production` menyalakan cookie `Secure`. `test` dipakai test otomatis. | `development` |
| `JWT_SECRET` | Kunci tanda tangan sesi, minimal 32 karakter. Dibuat acak otomatis. Mengganti nilainya membuat semua sesi keluar. | (acak) |

Contoh TIME_SCALE:

| `TIME_SCALE` | Siklus letusan Tambora (60 menit game) | Letusan (10 menit game) |
|---|---|---|
| `1` | 60 menit nyata | 10 menit |
| `10` | 6 menit nyata | 1 menit |
| `60` | 1 menit nyata | 10 detik |

Setelah mengubah `.env`, mulai ulang `npm run dev`.

## 4. Perintah sehari-hari

| Perintah | Fungsi |
|---|---|
| `npm run dev` | Menjalankan server (http://127.0.0.1:3000, `node --watch` + tsx) dan client Vite (http://localhost:5173). Sebelum start otomatis `prisma generate` + `prisma migrate deploy`. Buka **http://localhost:5173**. |
| `npm test` | Semua test (shared, server, client, bot). |
| `npm test -w @nusantarax/server` | Test satu workspace (juga `@nusantarax/shared`, `@nusantarax/client`, `@nusantarax/bots`). |
| `npm run typecheck` | Cek tipe TypeScript semua workspace. |
| `npm run lint` | ESLint seluruh repo. |
| `npm run bots -- [opsi]` | Bot penguji (lihat bagian 6). |
| `npm run db:migrate -w @nusantarax/server -- --name <nama>` | Membuat migrasi baru setelah mengubah `schema.prisma`. |
| `npm run db:studio -w @nusantarax/server` | Prisma Studio untuk melihat isi database. |

Test client berisi audit i18n (`apps/client/test/i18n.test.ts`). Test ini gagal kalau ada kunci id/en yang tidak sinkron, kunci yang dipakai tapi tidak ada, kunci yang tidak terpakai, atau teks UI yang ditulis langsung di komponen.

## 5. Panel Dev

Tombol **DEV** di kiri bawah hanya muncul di build development (`npm run dev`), dan endpoint-nya hanya ada saat `NODE_ENV=development`. Di mode lain semua `/api/dev/*` menjawab 404.

| Bagian | Alat |
|---|---|
| **Kota & server** | **FPS** (rata-rata, minimum per detik, dan frame terlama selama 5 detik terakhir) untuk mengukur kelancaran sendiri, misalnya di Chrome biasa: buka Panel Dev, lalu geser dan zoom peta.<br>**Selesaikan semua timer**: antrean bangunan, latihan, dan perawatan kota saya (march tidak).<br>**Picu letusan**: mulai tahap peringatan sekarang, atau langsung letusan dengan "Lewati peringatan". Ditolak saat peringatan atau letusan sedang berjalan.<br>Tahap letusan saat ini dan hitung mundurnya.<br>**Munculkan kamp** Ash Walker di petak X/Y dengan level tertentu.<br>**Metrik server**: request per menit, tick scheduler, catch-up global, march aktif, jumlah pemain dan bot. |
| **Pindah kota saya** | Ke petak X/Y (aturan penempatan tetap berlaku) atau ke zona tertentu. Ditolak kalau ada march di luar. |
| **Lawan uji [BOT]** | Membuat akun bot berisi kota di zona tertentu dengan pasukan dan sumber daya. **Lihat** di peta, atau **Masuk sebagai** bot itu (hanya akun bot). |
| **Perisai** | Pasang perisai (menit) atau hapus, untuk kota saya atau kota lain. |
| **Level Markas** | Atur level Markas kota saya (1–10). |
| **Aliansi bot** | Membuat aliansi berisi N bot, opsional langsung menguasai benteng dengan garnisun. |
| **Pemilik benteng** | Pasang pemilik benteng berdasarkan tag aliansi, atau kosongkan untuk netral (garnisun NPC penuh). |

Di HUD kanan (khusus dev) juga ada tombol **DEV: +10.000 semua sumber daya**.

**Mengukur FPS di Chrome biasa:** jalankan `npm run dev` (dan bot kalau ingin beban), buka http://localhost:5173, masuk, pilih tab **Peta**, buka **DEV**, lalu geser dan zoom selama beberapa detik. Angka di baris FPS berlaku untuk 5 detik terakhir; di bawah 50 ditandai merah.

## 6. Bot penguji

Bot adalah program terpisah (`tools/bots`) yang bermain lewat API publik seperti pemain biasa. Akunnya ditandai `[BOT]` di UI. Kredensial bot disimpan di `tools/bots/.bots.local.json` (tidak di-commit) dan dipakai ulang di run berikutnya.

Jalankan `npm run dev` lebih dulu, lalu di terminal lain:

```bash
npm run bots -- --count 12 --mix builder:4,gatherer:5,raider:3 --alliances 2 --boost
```

| Opsi | Arti |
|---|---|
| `--count N` | Jumlah bot (bawaan 10). Kalau dipakai bersama `--mix`, jumlahnya harus sama. |
| `--mix builder:N,gatherer:N,raider:N` | Pembagian strategi: **builder** membangun, **gatherer** mengumpulkan (dan memprioritaskan Material Letusan), **raider** melatih pasukan, menyerang kamp, pemain, benteng, dan pengumpul Material. |
| `--alliances N` atau `--alliances "Nama A,Nama B"` | Bot membentuk aliansi (nama bawaan: Bara Hitam, Lidah Api, …), merebut benteng, dan menulis di chat aliansi. |
| `--duration 30m` | Berhenti setelah waktu tertentu (`s`, `m`, `h`). Tanpa opsi ini bot berjalan sampai Ctrl+C. |
| `--peaceful` | Tidak menyerang pemain manusia (hanya NPC dan bot lain). |
| `--boost` | Memberi sumber daya awal sekali (lewat endpoint dev). |
| `--boost-refill` | Mengisi ulang sumber daya tiap 5 menit kalau ada yang di bawah 20.000. |
| `--seed TEKS` | Benih pilihan acak bot (run bisa diulang). |
| `--server URL` | Alamat server (bawaan `http://127.0.0.1:3000`). |
| `--credentials FILE` | Berkas akun bot (bawaan `tools/bots/.bots.local.json`), relatif ke folder tempat `npm` dijalankan. Berkas baru = akun bot baru (misalnya untuk uji yang harus dimulai dari nol). |

Contoh:

```bash
# Dunia ramai, kamu tidak diserang bot:
npm run bots -- --count 12 --mix builder:4,gatherer:5,raider:3 --alliances 2 --boost --peaceful

# Uji beban 30 menit (TIME_SCALE=10), bot cepat kuat dan sering merebut benteng:
npm run bots -- --count 20 --mix builder:6,gatherer:8,raider:6 --alliances 2 --boost --boost-refill --duration 30m

# Bisa diulang dengan benih yang sama:
npm run bots -- --count 6 --mix raider:6 --seed uji1 --duration 10m
```

Setiap menit bot mencetak ringkasan: aksi per jenis, error per kode API, kejadian (pertempuran, benteng), aksi yang dilewati (`lewati`, misalnya `eruption_area` saat bot menghindari letusan), request per menit, dan power total. Ctrl+C menghentikan bot dengan rapi dan mencetak ringkasan akhir.

Bermain sendiri sambil bot berjalan: masuk dengan akunmu di browser seperti biasa. Kalau kotamu sudah di Sumbawa dan bot dijalankan tanpa `--peaceful`, raider bisa menyerangmu, dan banner "Serangan masuk" akan muncul.

## 7. Laporan balancing

```bash
npm run balance
```

Perintah ini menjalankan simulasi atas rumus dan config game, tanpa server: progres ekonomi, pasukan, pertempuran, kamp, pengumpulan, benteng, dan Material Letusan. Hasilnya ditulis ke `docs/BALANCING_REPORT.md`, termasuk ringkasan temuan dan usulan perubahan angka (tidak ada yang diterapkan otomatis). Semua waktu di laporan adalah waktu game pada TIME_SCALE=1.

Bagian h (uji bot) memakai data dari uji 30 menit:

```bash
npm run balance:botrun -- --minutes 30
```

Syaratnya `npm run dev` berjalan dengan `TIME_SCALE=10`. Script ini:
- menetralkan ketiga benteng;
- menjalankan 20 bot baru dengan `--boost` saja (akun dan aliansi terpisah dari bot biasa);
- membaca `dev.db` read-only setiap 5 detik untuk mencatat pemilik benteng;
- menulis `tools/balance/data/botrun.json`.

Setelah itu jalankan `npm run balance` lagi. Jangan mengedit berkas selama 30 menit itu.

## 8. Reset database

### Reset dunia, akun tertentu tetap ada (Fase 10B-2)

Untuk mulai bermain lagi dari dunia bersih tanpa akun uji dan bot lama, tetapi tanpa mendaftar ulang. Hentikan `npm run dev` dan bot dulu (skrip menolak jalan kalau server masih menjawab).

```bash
# Simulasi: hanya menampilkan apa yang akan dihapus
npm run db:reset-world -w @nusantarax/server -- --keep dony
```

```bash
# Akun dony tetap dengan kota, bangunan, sumber daya, dan pasukannya
npm run db:reset-world -w @nusantarax/server -- --keep dony --yes
```

```bash
# Akun dony tetap (username + password), tetapi mulai dari awal: pilih faksi lagi, kota baru
npm run db:reset-world -w @nusantarax/server -- --keep dony --fresh --yes
```

Yang dilakukan skrip (`apps/server/scripts/reset-dev-world.mjs`, satu transaksi):
- cadangan `apps/server/dev.db.bak-<waktu>` dibuat lebih dulu;
- semua pemain selain `--keep` dihapus (bot dan akun uji, beserta kota, march, kabut, dan laporannya);
- semua aliansi dihapus, dan ketiga benteng kembali netral dengan garnisun NPC penuh;
- titik sumber daya, kamp Ash Walker, dan siklus letusan dihapus. Server mengisinya ulang dan menjadwalkan letusan baru saat start berikutnya;
- march akun yang dipertahankan langsung selesai: pasukan (dan terlukanya) kembali ke kota, muatan hilang. Laporannya dikosongkan;
- `--fresh` juga menghapus kota dan kabut akun itu, serta membuka lagi pilihan faksi dan migrasi gratis;
- berkas kredensial bot (`tools/bots/.bots.local.json`, `tools/balance/data/bots-*.local.json`) dihapus, kecuali dengan `--keep-bot-files`.

Opsi lain: `--keep a,b` untuk beberapa akun, `--db FILE` untuk berkas database lain. Ganti `TIME_SCALE` di `apps/server/.env` (mis. `TIME_SCALE=3`) sebelum `npm run dev`. Sesi login tetap berlaku.

### Pembaruan kota v1.1 (Fase 11A-1)

Sebelum menjalankan v1.1 pertama kali pada dunia v1.0, hentikan server dan cadangkan `dev.db` (beserta `-wal` dan `-shm`). Semua migrasi v1.1 diterapkan otomatis.

Saat `npm run dev` pertama kali setelah pembaruan, migrasi `city_plots` diterapkan ke `dev.db` dan server memindahkan semua kota lama ke tata letak plot 24×24 (log `cities moved onto the plot layout`). Untuk melihat hasilnya lebih dulu tanpa menyentuh `dev.db`, uji pada salinan (server harus mati agar salinan konsisten):

```bash
# Dari folder apps/server: salin database beserta berkas WAL-nya (nama ketiganya ikut diganti),
# lalu terapkan migrasi ke salinan. Berkas *.db di-ignore git.
mkdir -p ../../tmp-db
cp dev.db ../../tmp-db/copy.db
cp dev.db-wal ../../tmp-db/copy.db-wal 2>/dev/null
cp dev.db-shm ../../tmp-db/copy.db-shm 2>/dev/null
DATABASE_URL="file:../../tmp-db/copy.db" npx prisma migrate deploy
# Produksi per kota sebelum/sesudah dan kompensasi (menolak berkas bernama dev.db)
npm run db:check-layout -- --db ../../tmp-db/copy.db
```

Kota yang produksinya tetap kurang dari 0,99× mendapat kompensasi sekali dan laporan "Kompensasi pembaruan kota".

### Hapus semua data

Hentikan `npm run dev` (dan bot), lalu pilih salah satu:

```bash
# Hapus semua data dan terapkan ulang migrasi (dari folder apps/server):
cd apps/server
npx prisma migrate reset --force
```

atau hapus berkas `apps/server/dev.db`, `dev.db-wal`, dan `dev.db-shm`, lalu jalankan `npm run dev` (migrasi dijalankan otomatis).

Saat start, server mengisi ulang benteng, titik sumber daya, dan kamp, serta menjadwalkan letusan pertama. **Hapus juga `tools/bots/.bots.local.json`** kalau database direset. Kalau tidak dihapus, bot akan mendaftar ulang sendiri saat login gagal, dan itu pun tidak apa-apa.

## 9. Masalah umum

**Port bentrok (`EADDRINUSE`).** Ada proses lain di port 3000 atau 5173, misalnya `npm run dev` lama yang masih berjalan.
- Hentikan proses itu. Di Windows PowerShell: `Get-NetTCPConnection -LocalPort 3000 | Select OwningProcess`, lalu `Stop-Process -Id <pid>`.
- Atau ganti `SERVER_PORT` di `.env`.

**Server restart sendiri saat bot berjalan.** Server dijalankan dengan `node --watch`. Di Windows, mengedit berkas proyek apa pun selama `npm run dev` berjalan bisa membuat server restart. Bot akan mencatat beberapa error `network` lalu pulih sendiri. **Jangan mengedit berkas selama uji beban atau pengukuran.** Di browser, banner "Koneksi ke server terputus" muncul selama server mati, dan client menyambung ulang serta memuat ulang data secara otomatis.

**Migrasi atau `prisma generate`.**
- Setelah `git pull` yang membawa migrasi baru, cukup jalankan `npm run dev`: migrasi dan generate berjalan otomatis.
- Prisma 7 tidak menjalankan `generate` setelah `migrate dev`. Kalau membuat migrasi sendiri, jalankan `npx prisma generate` di `apps/server` (atau `npm run dev`).
- Error tipe seperti "property … does not exist on PrismaClient" biasanya berarti client belum di-generate ulang.

**Checksum migrasi berbeda / `prisma migrate dev` minta reset (CRLF vs LF).** Prisma menyimpan sha256 isi `migration.sql` di tabel `_prisma_migrations` saat migrasi diterapkan. Repository dan CI selalu memakai LF (`.gitattributes`: `*.sql text eol=lf`). Kalau berkas migrasi di working tree pernah tersimpan dengan CRLF (misalnya ditulis alat Windows) lalu diterapkan ke `dev.db`, checksum di `dev.db` tidak cocok dengan berkas LF. Akibatnya `prisma migrate dev` menganggap migrasi itu diubah dan meminta reset.
- Sekarang `predev` dan `db:migrate` menjalankan `scripts/check-migrations-eol.mjs` lebih dulu, dan menolak berkas migrasi yang mengandung CRLF. Test server memeriksa hal yang sama.
- Perbaikan manual kalau sudah terlanjur (pernah terjadi di Fase 11B-2 pada `20261117090000_build_queues`):
  1. Hentikan `npm run dev`, lalu buat cadangan `dev.db` (beserta `-wal`/`-shm`).
  2. Pastikan berkasnya LF: `git add --renormalize apps/server/prisma/migrations` lalu `git checkout -- apps/server/prisma/migrations`, atau ubah ke LF di editor.
  3. Bandingkan checksum: `sha256sum apps/server/prisma/migrations/<nama>/migration.sql` dengan `SELECT migration_name, checksum FROM _prisma_migrations` (Prisma Studio atau `better-sqlite3`).
  4. Kalau yang berbeda hanya baris akhir (isi SQL sama), samakan checksum di `dev.db`: `UPDATE _prisma_migrations SET checksum = '<sha256 LF>' WHERE migration_name = '<nama>';`. Jangan lakukan ini kalau isi SQL-nya memang berbeda; dalam kasus itu, buat migrasi baru.

**`database is locked` saat membuat migrasi.** Dev server memegang database (mode WAL). Hentikan `npm run dev`, jalankan migrasi, lalu nyalakan lagi.

**Server lama siap setelah beberapa hari mati.** Server mengejar semua kejadian yang tertunda sebelum menerima pemain, jadi `/health` baru menjawab setelah itu selesai. Biasanya hanya hitungan detik.

**"Versi peta berbeda" di layar Peta.** Client dan server memakai versi generator peta yang berbeda (misalnya server lama masih berjalan). Mulai ulang `npm run dev` dan muat ulang halaman.

**Test lambat atau timeout.** Test server memakai database template yang dibuat sekali per run (`apps/server/src/test/globalSetup.ts`) dan pemanasan per berkas, sehingga batas bawaan 5 detik cukup. Jangan menjalankan test bersamaan dengan uji beban bot, karena CPU penuh membuat test pertama di tiap berkas melambat.
