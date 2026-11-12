# Spesifikasi aset kota — Nusantara X: Ring of Fire

Dokumen acuan untuk semua gambar kota (Fase 11A-2) dan untuk script render Blender (11A-3). Kode tidak perlu diubah selama file mengikuti spesifikasi ini: **mengganti aset = mengganti file PNG**.

- Daftar file dan angka per entri ada di `apps/client/src/assets/manifest.ts` (`cityAssets`). Itu satu-satunya tempat path aset ditulis.
- Kepatuhan file diperiksa `apps/client/test/cityAssets.test.ts`:
  - ukuran PNG sesuai manifest dan berupa pangkat dua;
  - format RGBA 8-bit tanpa interlace;
  - puncak gambar ±12 px dari `height`;
  - tidak ada path aset di luar manifest.
- Placeholder dibuat oleh `npm run assets:placeholders -w @nusantarax/client` (`apps/client/scripts/make-city-placeholders.ts`) dari entri manifest yang sama.

## 1. Satuan dan proyeksi

| Hal | Nilai |
|---|---|
| Proyeksi | Isometrik 2:1 (diamond). Utara = kanan atas layar (arah Tambora), timur = kanan bawah. |
| Petak dasar | 64×32 px (1×) / **128×64 px (2×)** |
| Skala dunia | 1 petak = **1 unit Blender (BU)** |
| Resolusi file | Semua file **2×**, ditampilkan dengan skala 0,5. Tetap tajam sampai zoom 1,5×. |
| Zoom kota | 0,6–1,5× |
| Mipmap | Semua tekstur kota memakai mipmap trilinear dan wrap `CLAMP_TO_EDGE`, diaktifkan per tekstur di `BootScene`. Phaser 4 hanya membuat mipmap untuk tekstur yang **lebar dan tingginya pangkat dua**, jadi semua kanvas berukuran pangkat dua. |

## 2. Sprite plot (bangunan, reruntuhan, penanda, alas tanah)

Plot 2×2 dan 3×3 memakai **kanvas dan jangkar yang sama**:

| Plot | Alas diamond (1× / 2×) | Kanvas (1× / 2×) | Jangkar (1× / 2×) |
|---|---|---|---|
| 2×2 | 128×64 / 256×128 | 256×256 / **512×512** | (128, 192) / **(256, 384)** |
| 3×3 (Markas) | 192×96 / 384×192 | 256×256 / **512×512** | (128, 192) / **(256, 384)** |

- **Jangkar = titik tengah alas diamond.** Jangkar diletakkan tepat di pusat plot.
- **Ruang di dalam kanvas 2×:**
  - 384 px di atas jangkar (6 tinggi petak) untuk bangunan tinggi;
  - 128 px di bawah jangkar;
  - 128 px di kiri dan kanan alas 2×2 untuk bayangan (64 px untuk 3×3).
- **`height` (manifest)** = jarak dari jangkar ke puncak gambar yang terlihat, dalam px 2×. Label diletakkan tepat di atasnya dan area klik naik setinggi itu. Kalau tinggi gambar baru berbeda, ubah angka `height` di manifest.
  - Nilai bangunan sekarang per rentang level 1–3 / 4–6 / 7–10: **2×2: 110 / 170 / 250**, **3×3: 170 / 240 / 330**.
  - Reruntuhan 60. Perancah 161 (2×2) / 227 (3×3).
  - Penanda dan alas tanah: 64 (2×2) / 96 (3×3).
- **Varian level:** setiap bangunan punya satu gambar per rentang level (`LEVEL_BANDS`: 1–3, 4–6, 7–10). Rentang lain bisa ditambah di manifest, asal tetap menutup level 1–10 tanpa celah.
- **Reruntuhan** (bangunan versi mendatang) memakai kanvas dan jangkar plot 2×2.
- **Penanda plot** (`markers/`) digambar di atas alas, di bawah bangunan:
  - `empty`: kosong, siap dibangun;
  - `locked`: terkunci Markas;
  - `buildable`: sorotan mode bangun;
  - `hover`, `selected`: cincin;
  - `construction`: perancah, digambar **di depan** bangunan.
- **Alas tanah** (`ground/`): satu per distrik (`center`, `north`, `east`, `south`, `west`) dan per ukuran.

## 3. Ikon status

| Hal | Nilai |
|---|---|
| Kanvas | **64×64 (2×)**, jangkar di tengah (32, 32) |
| Ukuran di layar | 14 px (`cityAssets.label.iconSize`), tetap di semua zoom |
| Jenis | `locked` (gembok), `construction` (palu), `buildable` (tanda tambah), `ruin` (tiang patah) |

Ikon dipakai di label dan lencana. **Jangan memakai emoji**, karena tampilannya berbeda antar sistem operasi di canvas.

## 4. Latar kota

| Hal | Nilai |
|---|---|
| Ukuran total | 2048×1024 (1×) / **4096×2048 (2×)** |
| Potongan | 4 file **2048×1024 (2×)**: `bg_0_0`, `bg_1_0` (atas), `bg_0_1`, `bg_1_1` (bawah); `bg_<kolom>_<baris>` |
| Titik asal | Pojok atas petak (0,0) di **(1024, 128) (1×) / (2048, 256) (2×)** dari pojok kiri atas latar |
| Dunia kota | x −1024…1024, y −128…896 (px 1×). Grid 24×24 ada di x ±768 dan y 0…768. Kamera dibatasi tepi latar. |
| Isi | Tanah per distrik, cincin Tembok (petak 0 dan 23), jalan keliling (1 dan 22), jalan utara-selatan (kolom 10–13), jalan gerbang barat (baris 10–12), dan tanah tandus di luar tembok. |

Garis grid **tidak** digambar di latar. Garis grid digambar scene dan hanya muncul di mode bangun atau saat ada plot terpilih.

**Aturan sambungan potongan latar** (perbaikan Fase 11A-2; dulu terlihat garis tipis di sambungan):
- **Render latar sekali utuh (4096×2048), lalu potong.** Jangan render potongan secara terpisah, karena cahaya, noise, dan bayangan bisa berbeda di tepinya.
- Potongan **bersebelahan persis**: tanpa celah, tanpa tumpang tindih, ukuran tetap 2048×1024.
- **Tepi potongan harus penuh dan opaque** (alpha 255), tanpa transparansi atau bingkai di pinggir.
- **Engine memaksa `CLAMP_TO_EDGE`** pada semua tekstur kota (`game/textureMipmaps.ts`).
  - Phaser memberi tekstur pangkat dua mode `REPEAT`. Dengan filter linear dan mipmap, piksel tepi satu potongan tercampur dengan tepi seberangnya, dan itulah sumber garis tadi.
  - Jangan mengubah wrap kembali ke `REPEAT` untuk tekstur kota.
- Setelah mengganti latar, cek sambungan (vertikal di tengah dan horizontal) di zoom **0,6, 1,0, dan 1,5**.

## 5. Cahaya, bayangan, kedalaman

- **Cahaya** dari kiri atas layar: azimut barat laut layar, elevasi 45°.
  - Sisi kiri (barat daya) terang sedang.
  - Sisi kanan (tenggara) gelap.
  - Atap paling terang.
- **Bayangan jatuh ke kanan bawah layar** (arah petak +x / timur), sama untuk semua aset dan tetap di dalam kanvas.
- **Urutan kedalaman** diatur scene menurut y jangkar (makin bawah makin depan), lalu x. Gambar tidak perlu memperhitungkan tumpang tindih dengan plot lain.

## 6. Kamera Blender

| Hal | Nilai |
|---|---|
| Jenis | Ortografik |
| Rotasi | X = **60°** (elevasi 30°), Y = 0°, Z = **45°**. Elevasi 30° tepat menghasilkan diamond 2:1, karena sin 30° = 0,5. |
| Ortho scale (sprite) | **5,657 BU** untuk kanvas 512 px (= 512 / 128 × √2) |
| Shift | `shift_x` 0, **`shift_y` 0,25**, supaya pusat alas (titik asal objek di 0,0,0) jatuh di jangkar (256, 384) |
| Resolusi | 512×512, skala 100% |
| Ortho scale (latar) | **45,25 BU** untuk 4096 px, lalu dipotong menjadi 4 bagian 2048×1024 |
| Tinggi | 1 BU vertikal ≈ 78,4 px di file 2× |
| Objek | Pusat alas plot di (0, 0, 0). Plot 2×2 = 2×2 BU, 3×3 = 3×3 BU. |

## 7. Format dan penamaan file

- **Format:**
  - PNG, **RGBA 8-bit**, tanpa interlace, latar transparan (`Film > Transparent`), straight alpha (bukan premultiplied);
  - view transform **Standard** (bukan Filmic/AgX) agar warna mudah diprediksi;
  - tanpa metadata warna khusus (sRGB).
- **Lokasi:** `apps/client/public/assets/city/`

| Jenis | Nama file |
|---|---|
| Bangunan | `buildings/<kunci>_lv<min>-<max>@2x.png` (misalnya `ash_farm_lv7-10@2x.png`) |
| Reruntuhan | `ruins/<kunci>@2x.png` |
| Penanda | `markers/<jenis>_<2x2\|3x3>@2x.png` |
| Alas tanah | `ground/<distrik>_<2x2\|3x3>@2x.png` |
| Ikon | `icons/<jenis>@2x.png` |
| Latar | `background/bg_<kolom>_<baris>@2x.png` |

Kunci bangunan: `hq`, `ash_farm`, `obsidian_mine`, `sulfur_refinery`, `geothermal_well`, `warehouse`, `barracks`, `field_hospital`. Kunci reruntuhan: `FUTURE_BUILDING_KEYS` di `packages/shared/src/config/cityLayout.ts`.

## 8. Menambah atau mengganti aset

1. **Mengganti gambar:** timpa file dengan nama yang sama, lalu jalankan `npm test -w @nusantarax/client`. Kalau tinggi gambar berubah, sesuaikan `height` entri itu di `manifest.ts`.
2. **Varian level baru:** ubah `LEVEL_BANDS` (atau daftar varian satu bangunan) dan `BUILDING_HEIGHT` di `manifest.ts`, lalu tambahkan filenya.
3. **Bangunan atau jenis baru:**
   - tambahkan kuncinya di shared;
   - entri `cityAssets` akan ikut terbentuk dari daftar kunci;
   - buat filenya (atau jalankan `assets:placeholders` untuk placeholder), lalu jalankan test.
4. **Jangan** menulis path aset di luar `manifest.ts` (test menolak).
