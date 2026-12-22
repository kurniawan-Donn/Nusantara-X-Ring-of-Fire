# Alur aset kota (Blender) — Nusantara X: Ring of Fire

Panduan langkah demi langkah untuk merender gambar kota dari model 3D (Fase 11A-3). Angka geometri (kanvas, jangkar, kamera, cahaya) ada di `docs/ASSET_SPEC.md`, dan lisensi model di `docs/ASSET_CREDITS.md`.

**Alur singkat:** model sumber (di luar repo) → resep JSON → Blender tanpa layar (`-b`) → PNG mentah → normalisasi dan ukur (TypeScript) → `apps/client/public/assets/city/**` + `city-art.meta.json` → manifest → tampil di kota. **Kode game tidak berubah.**

## 1. Persiapan (sekali)

| Hal | Nilai |
|---|---|
| Versi Blender | **5.3.0** (dipakai untuk semua render di repo). Versi lain tetap jalan, tetapi script memberi **peringatan jelas** di awal dan akhir log, dan versinya tercatat di metadata (`source`). Hasil bisa berbeda dari file yang sudah di-commit. |
| `BLENDER_PATH` | Path `blender.exe`, misalnya `C:\Program Files\Blender Foundation\Blender 5.3\blender.exe` |
| `NX_ASSETS_SRC` | Folder model sumber, misalnya `C:\data\assets-src` (isi: `kenney/…`, `quaternius/…`) |
| Git LFS | `git lfs install` sekali per komputer. Semua gambar di `apps/client/public/assets/city/**` (PNG, WebP, JPG) disimpan di LFS (`.gitattributes`). |

Kedua variabel bisa diisi di env proses atau di `tools/render/.env.local` (di-ignore git):

```
BLENDER_PATH=C:\Program Files\Blender Foundation\Blender 5.3\blender.exe
NX_ASSETS_SRC=C:\data\assets-src
```

Tidak ada file `.blend` template. Scene dibangun ulang oleh script dari `--factory-startup` setiap job, jadi preferensi Blender lokal tidak berpengaruh.

## 2. Perintah

| Perintah | Isi |
|---|---|
| `npm run render:assets` | Semua: setiap resep di `tools/render/recipes/`, dan latar (`background`). Hasil ke `build/render/out/default/` (tidak terpasang). |
| `npm run render:assets -- ruin ash_farm_lv1-3 --install` | Render resep tertentu lalu **pasang** ke client dan metadata. |
| `npm run render:assets -- background --install` | Latar kota: tanah, jalan, alas plot, dan properti (±10 menit di CPU). |
| `npm run render:assets -- background --preview --tag coba` | Pratinjau latar: setengah ukuran, sedikit sampel (±2,5 menit), hanya untuk dilihat. |
| `npm run render:assets -- background --install-only --tag coba` | Pasang latar yang sudah dirender di folder `coba`. Ditolak kalau `layoutHash`-nya berbeda dari tata letak sekarang. |
| `npm run render:assets -- calibrate` | Render kalibrasi: belah ketupat 2×2/3×3 di sprite dan semua plot di latar harus jatuh di posisi game (toleransi ±1 px). Jalankan setelah mengubah kamera atau proyeksi. |
| `npm run render:assets -- inspect:<resep>` | Daftar ukuran dan nama material setiap model di resep, tanpa render. Dipakai saat menulis resep baru. |
| `npm run render:assets -- <resep> --tag coba --sun-elevation 45` | Render percobaan ke folder `coba` dengan sudut matahari lain (perbandingan). |
| `npm run render:assets -- <resep> --tag coba --install-only` | Pasang hasil render yang sudah ada di folder `coba` tanpa merender ulang. |
| `npm run render:compare -- build/render/raw/A build/render/raw/B` | Uji reprodusibilitas: bandingkan dua render mentah (lihat §6). |
| `npm run render:contact -- [--out file.png] [hq ash_farm path.png …]` | Lembar kontak: sprite berwarna di atas warna tanah dan siluet hitam pada zoom terjauh (0,78), satu kolom per sprite, urutan kolom di `.txt` di sampingnya. Tanpa argumen: semua sprite bangunan terpasang (`docs/ART_GUIDE.md` §8). |

Folder kerja (semua di-ignore git): `build/render/raw/<tag>/<job>/` berisi output Blender mentah, `blender.log`, dan `info.json`; `build/render/out/<tag>/` berisi file yang sudah dinormalisasi beserta `*.meta.json`.

## 3. Menambah model atau bangunan baru

1. **Lisensi:** pastikan CC0, simpan bukti lisensi di samping paket, dan catat di `docs/ASSET_CREDITS.md`.
2. **Letakkan paket** di `NX_ASSETS_SRC`.
3. **Tulis resep** `tools/render/recipes/<nama>.json`:

```json
{
  "name": "ash_farm_lv4-6",
  "key": "cityart.b.ash_farm.4",
  "also": [],
  "items": [
    { "model": "kenney/Nature Kit/Models/GLTF format/crops_dirtRow.glb",
      "copies": [{ "at": [-0.45, 0.5] }, { "at": [0.45, 0.5], "rot": 90 }],
      "scale": 0.9,
      "materials": { "dirt": "ash_soil", "dirtDark": "ash_soil_dark" } }
  ]
}
```

| Kolom | Arti |
|---|---|
| `key` | Kunci sprite di manifest (`cityart.b.<bangunan>.<level awal rentang>`, `cityart.ruin.<kunci>`). |
| `also` | Kunci lain yang memakai gambar yang sama (misalnya satu reruntuhan untuk semua bangunan versi mendatang). |
| `at` | Posisi pusat model dalam **petak relatif ke pusat plot**: x ke timur (kanan bawah layar), y ke selatan (kiri bawah layar). Plot 2×2 = −1…1, plot 3×3 = −1,5…1,5. |
| `copies` | Beberapa salinan model yang sama (`at`, `rot`, opsional `scale`, `sink`, `tilt`, `cut`). |
| `scale` / `fit` / `height` | Skala tetap; atau sisi XY terbesar = `fit` petak; atau tinggi = `height` BU. Paket Kenney sudah 1 petak = 1 unit. |
| `rot` | Putaran di sumbu Z (derajat). |
| `materials` | Pola nama material (wildcard, huruf besar/kecil diabaikan, akhiran `.001` dibuang) → nama warna di palet. |
| `default` | Warna palet untuk material yang tidak cocok dengan pola mana pun (kosong = material asli dipertahankan). |
| `sink` | Bagian tinggi yang dibenamkan ke bawah tanah. |
| `tilt` | Putaran X/Y dalam derajat `[x, y]` (benda roboh). Untuk `shape` juga (Fase Aset-1, maks ±80°): +x memiringkan puncak ke selatan petak, +y ke timur. |
| `z` | Tinggi dasar (BU). Untuk `shape` sejak Aset-0; untuk `model` sejak Aset-1 (mengangkat model ke atas teras). Juga per salinan di `copies`. |
| `cut` | `[tinggi BU, miring X, miring Y]`: model dipotong miring di ketinggian itu (dinding runtuh). |
| `shape` | **Pengganti `model`** (Fase Aset-0, `blender/nx_shapes.py`): primitif prosedural `ring`, `cylinder`, `box`, `gable`, `sphere`. Ukuran dalam petak; `z` = tinggi dasar; `color` (wajib) dan `roofColor` (`gable`) = nama palet. Sudut dalam ruang petak: 0° timur, 90° selatan, 180° barat, 270° utara. |
| `emit` | Untuk `shape`: `true` atau kekuatan (1,5–2,5) = material emisi dari warna palet (cahaya panas bumi, `docs/ART_GUIDE.md` §3). |

Kolom per bentuk:

| Bentuk | Kolom |
|---|---|
| `ring` | `r` [dalam, luar], `h`, `seg`, `gap` [arah°, lebar°] (celah gerbang), `taper` (puncak sisi luar menyempit), `jitter` (tinggi puncak acak ±, PRNG ber-seed), `merlons` {`count`, `size`, `h`} |
| `cylinder` | `r`, `h`, `seg`, `top` (jari-jari atas; 0 = kerucut), `tip` (kerucut di atas) |
| `box` | `size` [x, y], `h`, `taper` |
| `gable` | `size` [x, y], `h` (dinding), `roof` (tinggi bubungan), `overhang`, `roofColor`; bubungan searah x petak |
| `sphere` | `r`, `squash` (faktor Z), `seg` (subdivisi icosphere) |

Resep diperiksa `validateRecipe` (`tools/render/src/recipe.ts`) sebelum Blender dijalankan: setiap item punya tepat satu dari `model`/`shape`, kolom bentuk lengkap, dan semua warna ada di palet.

4. **Cek:** jalankan `npm run render:assets -- inspect:<nama>`, lalu `npm run render:assets -- <nama>`, dan lihat hasilnya di `build/render/out/default/`. Log mencetak ukuran file, tinggi, sisa alpha di tepi (harus 0), halo, dan arah bayangan.
5. **Pasang:** `npm run render:assets -- <nama> --install`. File ditimpa di folder aset, dan `city-art.meta.json` diperbarui (tinggi di atas jangkar, kotak gambar, bayangan, sumber).
6. **Uji:** `npm test -w @nusantarax/client`. Test aset memeriksa ukuran, format, metadata = file, tepi kanvas bersih, halo, arah bayangan, hash tata letak latar, dan anggaran ukuran. Lalu lihat di game (§7).
7. **Commit hanya di titik penting** (aset siap ditinjau), bukan setiap percobaan, karena setiap versi PNG menambah isi LFS.

Bangunan yang belum punya varian level baru cukup memakai resep untuk rentangnya. Rentang yang tidak punya resep tetap memakai placeholder (`npm run assets:placeholders -w @nusantarax/client` tidak menimpa file hasil render; `--force` menimpa semua).

## 4. Batas tinggi (matahari 55°, kanvas 512)

Bayangan tidak boleh terpotong tepi kanvas (dicek otomatis). Batas tinggi per bentuk ada di `docs/ASSET_SPEC.md` §5, dan dihitung oleh `tools/render/src/shadowFit.ts`.

## 5. Latar, tanah, dan alas plot

- **`background`** merender seluruh latar 4096×2048 **sekali**. Isinya:
  - tanah dan jalan di dalam tembok menurut `CITY_GROUND` (`packages/shared/src/config/cityLayout.ts`), dilukis `tools/render/blender/nx_ground_tex.py`;
  - fondasi tembok;
  - alas di setiap plot yang terlihat;
  - properti kecil (`tools/render/src/props.ts`);
  - batu di luar tembok, ditempatkan dengan PRNG ber-seed.
- Setelah render, TypeScript menambahkan **kabut abu di tepi** (`tools/render/src/fog.ts`), memotongnya menjadi 4 potongan sesuai manifest, menulis PNG, lalu mengubahnya ke **WebP q90** dengan encoder Blender.
- Laporan ukuran dan galat ada di `build/render/out/<tag>/background/report.json`:
  - ukuran PNG, WebP lossy, dan WebP lossless;
  - galat WebP per potongan;
  - lompatan di setiap sambungan dibandingkan dengan sekitarnya.
- **Tekstur tanah (Aset-3)** dibuat dengan numpy di dalam Blender, tanpa file gambar dari luar: satu gambar warna dan satu gambar tinggi, 96 px per petak, ber-seed.
  - Setiap distrik punya butiran sendiri. Batas distrik lebar dan berkelok (`DISTRICT_SOFT`, `DISTRICT_WAVE`), batas jalan sempit (`ROAD_SOFT`, `ROAD_WAVE`) supaya jalan tetap terbaca.
  - Alas plot memakai tekstur yang sama, dicampur 60% warna distrik dan sedikit lebih terang.
- **Properti** ditempatkan `groundProps()` dengan PRNG ber-seed (`PROP_RULES.seed`): jumlah per distrik, jarak ke plot dan jalan, tinggi maksimum 0,7 BU. Aturannya diuji di `tools/render/test/props.test.ts`; Blender berhenti kalau model lebih lebar dari `radius` yang tercatat.
  - Properti selalu di belakang sprite bangunan, karena ikut dibakar ke latar.
  - Tidak ada properti yang menyala. Lentera sengaja padam.
- **Setelah memindah plot, mengubah `CITY_GROUND`, atau mengubah properti, latar wajib dirender ulang.** Test aset gagal kalau `layoutHash` di metadata berbeda dari tata letak sekarang.
- Perubahan di `nx_ground_tex.py`, `nx_ground.py`, atau palet **tidak** mengubah `layoutHash`, jadi render ulang latar harus diingat sendiri.

## 5b. Ikon 2D (Fase Aset-3)

```
npm run render:icons -- [nama…] [--tag x] [--preview] [--install | --install-only | --contact-only]
```

- **Sumber:** resep `tools/render/recipes/icons/<nama>.json` (Blender) **atau** `tools/render/icons/<nama>.svg`, dengan nama sama seperti kunci manifest. Berkas berawalan `_` (`_hourglass`, `_hammer`) adalah lapisan bersama. Nama dengan akhiran (`locked_blender`) adalah varian pembanding dan tidak pernah dipasang.
- **Resep:** `frame` = `width`, `z`, `elevation` (15–30°); `layers` dari belakang ke depan, masing-masing `items` (primitif §3) atau `use`, dengan `at` [kanan, atas], `roll`, dan `scale` di bidang layar. `_hourglass` membawa `frame` sendiri dan tidak boleh digeser.
- **Proses:** tiap lapisan dirender 1024×1024 dengan cahaya khusus ikon, diberi garis tepi, ditumpuk, lalu diperkecil tepat 16× ke 64×64. Angkanya di `tools/render/src/iconSpec.ts`, terpisah dari `spec.ts`, jadi `layoutHash` latar tidak berubah.
- **SVG** hanya boleh berisi `g`, `polygon`, `circle`, `rect` dengan `fill="#rrggbb"` dan viewBox 64×64; setiap `<g>` = satu lapisan.
- **`--preview`** (256 px) untuk mencari bentuk; tidak bisa dipasang. Render penuh ±0,5–2 menit per ikon, tergantung jumlah lapisan.
- **Lembar kontak** pada ukuran tampil: `build/render/contact/icons-<tag>.png`.
- `--install` menulis PNG ke client dan mencatat sumbernya di `city-art.meta.json` (`icons`). `assets:placeholders` tidak menimpa ikon yang tercatat, kecuali dengan `--force`.

## 6. Reprodusibilitas

Render ulang dengan input yang sama harus **identik secara visual**. Kriteria (`VISUAL_MATCH` di `tools/render/src/compare.ts`):

- ≥ 99,9 % nilai kanal (termasuk alpha) berselisih ≤ 2/255;
- rata-rata selisih ≤ 0,25/255.

Perbandingan dilakukan pada **output Blender mentah** (sebelum normalisasi dan sebelum kompresi WebP):

```
npm run render:assets -- --tag ulang
npm run render:compare -- build/render/raw/default build/render/raw/ulang
```

Untuk mendukung kriteria ini:

- **Cycles:**
  - render di CPU;
  - seed tetap, adaptive sampling mati, jumlah thread tetap;
  - satu tile untuk seluruh frame;
  - denoise OIDN.
- **File PNG:** dinormalisasi tanpa metadata waktu atau teks (hanya chunk IHDR/IDAT/IEND, filter dan zlib tetap), jadi piksel yang sama selalu menghasilkan byte yang sama.

## 7. Memeriksa di game

- Jalankan `npm run dev`, buka kota, lalu pakai "Isi semua plot" di Panel Dev.
- Periksa di zoom 0,6 (atau zoom minimum di layar itu), 1,0, dan 1,5, pada lebar ±1280 dan ±1000 px:
  - ketajaman;
  - jangkar di tengah alas;
  - alas latar sejajar dengan plot;
  - arah bayangan;
  - label terbaca;
  - tidak ada halo;
  - tidak ada garis di sambungan latar.
- Panel Dev → FPS: harus ≥ 50 saat geser dan zoom.

## 8. Penyimpanan aset (keputusan 2026-11-12)

- **Git LFS** untuk `apps/client/public/assets/city/**/*.{png,webp,jpg}`.
  - Kuota GitHub Free: 10 GiB penyimpanan dan 10 GiB bandwidth per bulan. Kalau kuota habis tanpa metode pembayaran, akses LFS diblokir.
  - CI melakukan checkout tanpa LFS, memulihkan `.git/lfs` dari cache (kunci = daftar ID objek LFS), lalu `git lfs pull`. Jadi bandwidth hanya terpakai saat aset berubah.
- **Normalisasi lossless:** PNG 8-bit RGBA, tanpa metadata. Latar opaque disimpan sebagai **WebP q90**.
- **Anggaran ukuran** (dicek test aset): sprite ≤ 400 KB per file, potongan latar ≤ 4 MB, total kota ≤ 32 MB.
- **Commit hasil render hanya di titik penting.** Percobaan tetap di `build/render` (di-ignore).
- Model sumber dan file `.blend` tidak masuk repo (lihat `docs/ASSET_CREDITS.md`).

## 9. Hasil prototipe Fase 11A-3 (2026-11-12)

Pembaruan Aset-3 (2026-12-22): sprite alas plot (10 file) dihapus, latar WebP q90 menjadi 250 KB (4 potongan 57–67 KB), dan render latar menjadi ±10 menit. Dua render penuh identik byte demi byte, kalibrasi ≤ 1 px, galat WebP rata-rata ≤ 0,59/255 (maksimum 25), dan lompatan di sambungan ≤ 2,52/255 (sekitarnya ≤ 1,77). Angka di bawah adalah keadaan 11A-3.

**Waktu render** (CPU, Blender 5.3.0):
- sprite: ±50–60 detik per resep;
- 10 alas plot: ±50 detik;
- latar 4096×2048: ±6 menit.

**Ukuran file:**

| Aset | Ukuran |
|---|---|
| Ladang Abu lv1–3 / lv7–10 | 50 KB / 68 KB |
| Reruntuhan | 33 KB per file. Dipakai oleh 9 kunci, tetapi isinya identik, jadi Git dan LFS hanya menyimpannya sekali. |
| Alas plot | 10 file, total 294 KB |
| **Total aset kota** | **1,0 MB** (placeholder sebelumnya 0,7 MB) |

**Latar, WebP vs PNG** (4 potongan 2048×1024):

| Format | Ukuran | Unduh 10 Mbps | Unduh 50 Mbps | Decode (Chrome, `createImageBitmap`) |
|---|---|---|---|---|
| PNG ternormalisasi | 4.886 KB | ±4 s | ±0,8 s | ±74 ms |
| WebP q90 (dipakai) | 160 KB | ±0,13 s | ±0,03 s | ±52 ms |
| WebP lossless | 3.574 KB | ±2,9 s | ±0,6 s | — |

Untuk WebP q90:
- galat rata-rata ±0,5/255 per kanal, maksimum 19–25;
- lompatan di sambungan naik ±0,6/255 dibanding PNG, dan tidak terlihat di zoom terjauh, 1,0, dan 1,5.

**Reprodusibilitas:** dua render lengkap identik sampai ke piksel (17 file mentah, selisih 0) dan ke byte (26 file akhir: PNG dan WebP).

**FPS** (Chrome 1920×935, kota penuh level 10, geser lalu zoom selama 10 detik dengan event pointer sintetis):
- rata-rata 59,9;
- minimum 59 per detik;
- frame terlama 33 ms.

**Tangkapan layar:** `build/render/screens/final/` (di-ignore git):
- 1280×800 di zoom 1,0, 1,5, dan terjauh (0,78);
- 1000×600 di zoom 0,8, 1,0, 1,5, dan terjauh (0,6).

## 10. Masalah yang pernah terjadi

| Gejala | Penyebab | Penanganan di script |
|---|---|---|
| Alpha samar (1–9) di seluruh kanvas sprite, sehingga tepi kanvas tidak bersih | Derau shadow catcher Cycles | Alpha ≤ 8 (3 %) dibuat transparan saat normalisasi |
| Warna gelap bergeser saat konversi WebP (57 → 44) | Blender 5 memakai view transform **AgX** secara default | Job konversi memaksa view transform `Standard` |
| Kekhawatiran garis di sambungan latar | Tile Cycles 2048 px tepat di sambungan potongan | Satu tile untuk seluruh frame; laporan sambungan di `report.json` |
| Dinding hilang saat dipotong dengan Boolean | Mesh terbuka (tidak manifold) | Potongan memakai bisect bmesh lalu lubangnya ditutup |
