# Spesifikasi aset kota — Nusantara X: Ring of Fire

Gaya visual (palet, material, varian level, siluet) ada di `docs/ART_GUIDE.md`.

Dokumen acuan untuk semua gambar kota (Fase 11A-2) dan untuk script render Blender (11A-3). Kode tidak perlu diubah selama file mengikuti spesifikasi ini: **mengganti aset = mengganti file**. Cara merender ada di `docs/ASSET_PIPELINE.md`; angka render (kamera, cahaya, palet) tersimpan sebagai data di `tools/render/src/spec.ts`.

- Daftar file dan angka per entri ada di `apps/client/src/assets/manifest.ts` (`cityAssets`). Itu satu-satunya tempat path aset ditulis.
- **Data per sprite diukur dari file**, tidak diisi manual. `apps/client/src/assets/city-art.meta.json` ditulis oleh pipeline render dan script placeholder, berisi tinggi di atas jangkar, kotak gambar, bayangan, dan sumber. Manifest membaca `height` dari file ini (Fase 11A-3).
- Kepatuhan file diperiksa `apps/client/test/cityAssets.test.ts`:
  - ukuran file sesuai manifest dan berupa pangkat dua;
  - PNG RGBA 8-bit tanpa interlace, hanya berisi chunk IHDR/IDAT/IEND;
  - metadata cocok dengan file (tinggi dan kotak gambar);
  - 2 px di tepi kanvas kosong (bayangan tidak terpotong), tidak ada halo, dan bayangan jatuh ke kanan bawah;
  - latar cocok dengan tata letak (`layoutHash`);
  - anggaran ukuran: sprite ≤ 400 KB, potongan latar ≤ 4 MB, total ≤ 32 MB;
  - tidak ada path aset di luar manifest.
- Placeholder dibuat oleh `npm run assets:placeholders -w @nusantarax/client` (`apps/client/scripts/make-city-placeholders.ts`) dari entri manifest yang sama.

## 1. Satuan dan proyeksi

| Hal | Nilai |
|---|---|
| Proyeksi | Isometrik 2:1 (diamond). Utara = kanan atas layar (arah Tambora), timur = kanan bawah. |
| Petak dasar | 64×32 px (1×) / **128×64 px (2×)** |
| Skala dunia | 1 petak = **1 unit Blender (BU)** |
| Resolusi file | Semua file **2×**, ditampilkan dengan skala 0,5. Tetap tajam sampai zoom 1,5×. |
| Zoom kota | 0,6–1,5×; zoom terjauh dinamis agar area terlihat tidak melebihi latar (§4) |
| Mipmap | Semua tekstur kota memakai mipmap trilinear dan wrap `CLAMP_TO_EDGE`, diaktifkan per tekstur di `BootScene`. Phaser 4 hanya membuat mipmap untuk tekstur yang **lebar dan tingginya pangkat dua**, jadi semua kanvas berukuran pangkat dua. |
| Koordinat Blender | Kolom petak (x) = +X Blender, baris petak (y) = −Y Blender, atas = +Z. Titik petak (x, y) = Blender (x, −y, 0). Diverifikasi render kalibrasi dengan selisih ±1 px. |

## 2. Sprite plot (bangunan, reruntuhan, penanda)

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
- **`height`** = jarak dari jangkar ke puncak gambar yang terlihat (alpha > 6 %), dalam px 2×. Label diletakkan tepat di atasnya dan area klik naik setinggi itu. Angka ini **diukur otomatis** dari file dan disimpan di `city-art.meta.json`, jadi tidak ada angka tinggi yang diisi manual.
- **Varian level:** setiap bangunan punya satu gambar per rentang level (`LEVEL_BANDS`: 1–3, 4–6, 7–10). Rentang lain bisa ditambah di manifest, asal tetap menutup level 1–10 tanpa celah.
- **Reruntuhan** (bangunan versi mendatang) memakai kanvas dan jangkar plot 2×2.
- **Penanda plot** (`markers/`) digambar di atas latar, di bawah bangunan:
  - `empty`: kosong, siap dibangun;
  - `locked`: terkunci Markas;
  - `buildable`: sorotan mode bangun;
  - `hover`, `selected`: cincin;
  - `construction`: perancah, digambar **di depan** bangunan.
- **Alas tanah** bukan sprite. Alas setiap plot yang terlihat **dibakar ke latar** (§4). Sprite `ground/` dihapus di Aset-3 karena hanya menumpuk gambar yang sama.

## 3. Ikon status

| Hal | Nilai |
|---|---|
| Kanvas | **64×64 (2×)**, jangkar di tengah (32, 32) |
| Ukuran di layar | 14 px (`cityAssets.label.iconSize`), tetap di semua zoom |
| Jenis | `locked` (gembok), `construction` (palu), `buildable` (tanda tambah), `ruin` (pilar patah dan balok) |

- **Sumber:** SVG datar di `tools/render/icons/`, dijadikan PNG oleh `npm run render:icons`. Ikon item dan HUD memakai alur yang sama (`docs/ASSET_PIPELINE.md` §5b).
- Setiap ikon punya tepat satu sumber, dicatat di bagian `icons` pada `city-art.meta.json`. Test: `apps/client/test/iconAssets.test.ts` (64×64, tanpa metadata, tepi 1 px bersih, ≤ 16 KB).

Ikon dipakai di label dan lencana. **Jangan memakai emoji**, karena tampilannya berbeda antar sistem operasi di canvas.

## 4. Latar kota

| Hal | Nilai |
|---|---|
| Ukuran total | 2048×1024 (1×) / **4096×2048 (2×)** |
| Potongan | 4 file **2048×1024 (2×)**: `bg_0_0`, `bg_1_0` (atas), `bg_0_1`, `bg_1_1` (bawah); `bg_<kolom>_<baris>` |
| Format | Latar opaque, jadi hasil render disimpan sebagai **WebP q90** (`@2x.webp`; dicatat di `background.format` metadata). Placeholder tetap PNG. |
| Titik asal | Pojok atas petak (0,0) di **(1024, 128) (1×) / (2048, 256) (2×)** dari pojok kiri atas latar |
| Dunia kota | x −1024…1024, y −128…896 (px 1×). Grid 24×24 ada di x ±768 dan y 0…768. Kamera dibatasi tepi latar. |
| Isi | Diambil dari `CITY_GROUND` (`packages/shared/src/config/cityLayout.ts`): tanah per distrik, fondasi Tembok rendah (cincin petak 0 dan 23), jalan keliling (1 dan 22), jalan utara-selatan (kolom 10–13), jalan gerbang barat (baris 10–12), alas di setiap plot yang terlihat, properti kecil di tepi jalan (`tools/render/src/props.ts`, tinggi ≤ 0,7 BU, tidak menyala), dan tanah tandus berbatu di luar tembok. Tidak ada bangunan, dan tidak ada plot di atas jalan (`validateCityGround`). |
| Tepi | **Kabut abu yang disengaja**: 420 px terluar (2×) memudar ke warna kanvas `#15130f` dengan garis kabut bergelombang (`tools/render/src/fog.ts`). |
| Zoom minimum | Dinamis (`minZoomFor` di `game/cityCamera.ts`): area yang terlihat tidak pernah lebih lebar atau lebih tinggi dari latar (2048×1024 px 1×). Di layar kecil batasnya tetap 0,6; di 1280×800 menjadi 0,78. **Latar tidak diperbesar.** |

Garis grid **tidak** digambar di latar. Garis grid digambar scene dan hanya muncul di mode bangun atau saat ada plot terpilih.

**Aturan sambungan potongan latar** (perbaikan Fase 11A-2; dulu terlihat garis tipis di sambungan):
- **Render latar sekali utuh (4096×2048), lalu potong.** Jangan render potongan secara terpisah, karena cahaya, noise, dan bayangan bisa berbeda di tepinya.
- Potongan **bersebelahan persis**: tanpa celah, tanpa tumpang tindih, ukuran tetap 2048×1024.
- **Tepi potongan harus penuh dan opaque** (alpha 255), tanpa transparansi atau bingkai di pinggir.
- **Format lossy (WebP):**
  - Setiap potongan dikompres terpisah dari PNG yang sudah dipotong, jadi tepi dua potongan bisa sedikit berbeda.
  - Pipeline mengukur lompatan di setiap sambungan sebelum dan sesudah kompresi (`report.json`). Di q90 kenaikannya kurang dari 1/255 rata-rata dan tidak terlihat di zoom 0,6, 1,0, dan 1,5.
  - Jangan memakai kualitas di bawah 85 tanpa cek ulang.
- **Engine memaksa `CLAMP_TO_EDGE`** pada semua tekstur kota (`game/textureMipmaps.ts`).
  - Phaser memberi tekstur pangkat dua mode `REPEAT`. Dengan filter linear dan mipmap, piksel tepi satu potongan tercampur dengan tepi seberangnya, dan itulah sumber garis tadi.
  - Jangan mengubah wrap kembali ke `REPEAT` untuk tekstur kota.
- Setelah mengganti latar, cek sambungan (vertikal di tengah dan horizontal) di zoom **0,6, 1,0, dan 1,5**.

## 5. Cahaya, bayangan, kedalaman

- **Matahari:**
  - datang dari kiri atas layar (arah petak −x);
  - **elevasi 55°** (diputuskan 2026-11-12, Fase 11A-3);
  - kekuatan 4, sudut 3° (tepi bayangan lembut).
- **Cahaya pengisi:**
  - dari arah petak +y (selatan), tanpa bayangan;
  - elevasi 35°, kekuatan 1,2;
  - ditambah cahaya langit abu hangat 0,35.
- **Hasil pencahayaan:**
  - sisi kiri (barat daya) terang sedang;
  - sisi kanan (tenggara) gelap;
  - atap paling terang.
- **Bayangan:**
  - jatuh ke kanan bawah layar (arah petak +x / timur);
  - panjangnya = tinggi / tan 55° ≈ 0,70 × tinggi;
  - dirender lewat shadow catcher di latar transparan;
  - **tidak boleh terpotong tepi kanvas** (2 px tepi harus kosong; dicek test);
  - derau shadow catcher (alpha ≤ 8) dibuang saat normalisasi.

**Batas tinggi di kanvas 512 dengan matahari 55°.** Bangunan dianggap balok di tengah plot, tinggi diukur dari tanah, dihitung oleh `tools/render/src/shadowFit.ts`:

| Ukuran plot | Bagian bangunan | Setengah sisi (petak) | Tinggi maksimal |
|---|---|---|---|
| 2×2 | selebar plot | 1,0 | 2,76 BU (216 px) |
| 2×2 | sedikit lebih kecil dari plot | 0,8 | 3,33 BU (261 px) |
| 2×2 | menara di tengah | 0,5 / 0,25 | 4,19 BU (328 px) / 4,66 BU (365 px) |
| 3×3 | selebar plot | 1,5 | 1,33 BU (104 px) |
| 3×3 | sedikit lebih kecil dari plot | 1,32 | 1,85 BU (145 px) |
| 3×3 | cincin tengah | 1,1 | 2,48 BU (194 px) |
| 3×3 | menara di tengah | 0,5 / 0,25 | 4,19 BU (328 px) / 4,66 BU (365 px) |

- **Markas wajib bertingkat:** tembok luar rendah, cincin di tengah, dan menara pusat yang tinggi.
  - Arah desain **Markas Kaldera**: benteng yang mengikuti bentuk bibir kaldera (tembok melingkar yang rendah dan berundak) dengan menara pusat.
  - Placeholder lv7–10 sudah bertingkat: tembok 44 px, cincin 112 px, menara sampai ±330 px.
- **Cadangan jika Markas final kurang megah:** plot 3×3 boleh memakai **kanvas 1024×1024** dengan jangkar (512, 640).
  - Dengan kanvas ini, Markas placeholder lv7–10 muat di elevasi matahari berapa pun ≥ 30°.
  - Biayanya ±4 MB memori GPU per tekstur (3 varian ≈ +13 MB), dan ukuran file lebih besar.
  - Scene sudah membaca kanvas dan jangkar per sprite, jadi perubahannya cukup di data manifest dan test.
- **Urutan kedalaman** diatur scene menurut y jangkar (makin bawah makin depan), lalu x. Gambar tidak perlu memperhitungkan tumpang tindih dengan plot lain.

## 6. Kamera Blender

| Hal | Nilai |
|---|---|
| Jenis | Ortografik |
| Rotasi | X = **60°** (elevasi 30°), Y = 0°, Z = **45°**. Elevasi 30° tepat menghasilkan diamond 2:1, karena sin 30° = 0,5. |
| Ortho scale (sprite) | **5,657 BU** untuk kanvas 512 px (= 512 / 128 × √2) |
| Shift | `shift_x` 0, **`shift_y` 0,25**, supaya pusat alas (titik asal objek di 0,0,0) jatuh di jangkar (256, 384) |
| Resolusi | 512×512, skala 100% |
| Ortho scale (latar) | **45,25 BU** untuk 4096 px, dirender **sekali utuh** lalu dipotong menjadi 4 bagian 2048×1024 |
| Render | Cycles CPU, 128 sampel (latar 64), seed tetap, tanpa adaptive sampling, satu tile untuk seluruh frame, denoise OIDN, view transform **Standard** |
| Tinggi | 1 BU vertikal ≈ 78,4 px di file 2× |
| Objek | Pusat alas plot di (0, 0, 0). Plot 2×2 = 2×2 BU, 3×3 = 3×3 BU. |

## 7. Format dan penamaan file

- **Format:**
  - PNG **RGBA 8-bit**, tanpa interlace, latar transparan (`Film > Transparent`), straight alpha (bukan premultiplied);
  - hanya berisi chunk IHDR/IDAT/IEND, dinormalisasi oleh `tools/render/src/png.ts` (piksel yang transparan penuh bernilai RGB 0);
  - latar: WebP q90 (opaque);
  - view transform **Standard** (bukan Filmic/AgX) agar warna mudah diprediksi;
  - tanpa metadata warna khusus (sRGB).
- **Lokasi:** `apps/client/public/assets/city/`

| Jenis | Nama file |
|---|---|
| Bangunan | `buildings/<kunci>_lv<min>-<max>@2x.png` (misalnya `ash_farm_lv7-10@2x.png`) |
| Reruntuhan | `ruins/<kunci>@2x.png` |
| Penanda | `markers/<jenis>_<2x2\|3x3>@2x.png` |
| Ikon | `icons/<jenis>@2x.png` |
| Latar | `background/bg_<kolom>_<baris>@2x.webp` (placeholder: `.png`) |

Kunci bangunan: `hq`, `ash_farm`, `obsidian_mine`, `sulfur_refinery`, `geothermal_well`, `warehouse`, `barracks`, `field_hospital`, `survivor_lodge`, `ember_market` (`BUILDING_KEYS` di shared). Kunci reruntuhan: `FUTURE_BUILDING_KEYS` di `packages/shared/src/config/cityLayout.ts`.

## 8. Menambah atau mengganti aset

1. **Mengganti gambar:**
   - Pakai pipeline render (`docs/ASSET_PIPELINE.md`). Pipeline menimpa file dan memperbarui metadata.
   - Setelah itu jalankan `npm test -w @nusantarax/client`.
   - File yang dibuat dengan cara lain harus mengisi entrinya di `city-art.meta.json` dengan alat ukur yang sama (`measureSprite`).
2. **Varian level baru:** ubah `LEVEL_BANDS` (atau daftar varian satu bangunan) di `manifest.ts`, lalu tambahkan filenya.
3. **Bangunan atau jenis baru:**
   - tambahkan kuncinya di shared;
   - entri `cityAssets` akan ikut terbentuk dari daftar kunci;
   - buat filenya (atau jalankan `assets:placeholders` untuk placeholder), lalu jalankan test.
4. **Jangan** menulis path aset di luar `manifest.ts` (test menolak).
