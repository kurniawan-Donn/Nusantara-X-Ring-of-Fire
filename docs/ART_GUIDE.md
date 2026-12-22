# Panduan gaya visual — Nusantara X: Ring of Fire

Acuan gaya untuk semua aset kota (Fase Aset-0, 2026-12-22). Geometri file (kanvas, jangkar, kamera, batas tinggi) ada di `docs/ASSET_SPEC.md`, cara merender di `docs/ASSET_PIPELINE.md`, dan lisensi di `docs/ASSET_CREDITS.md`. Contoh acuan: **Markas Kaldera** (`tools/render/recipes/hq_lv*.json`, disetujui 2026-12-22; ciri yang diulang di bangunan lain ada di §11).

Urutan produksi: Aset-0 (panduan ini + Markas) → Aset-1 (bangunan produksi) → Aset-2 (bangunan lain + perancah) → Aset-3 (tanah kota + ikon 2D). Lihat `docs/TODO.md` § "Produksi aset kota".

## 1. Prinsip

- **Low-poly stylized**, sisi datar (flat shading), tanpa tekstur foto. Semua material diganti ke **palet** oleh resep (§2). Bentuk dibangun dari 3–5 massa besar, lalu detail kecil sebagai bumbu.
- **Nusantara pasca-letusan:** 300 tahun setelah "Malam Abadi", penyintas membangun ulang dari batu vulkanik, kayu, ijuk, dan logam sisa. Siluet harus terbaca Nusantara: **atap tumpang/pelana curam beratap ijuk**, **rumah panggung**, **batu andesit/tufa** seperti candi, terasering. Model sumber bergaya abad pertengahan Eropa boleh dipakai sebagai **bagian**, asal siluet akhirnya tidak terbaca kastel atau lumbung Barat (kerucut merah, silo).
- **Dilarang di gambar:** teks dan huruf, emoji, bendera negara, lambang agama, dan lambang yang dilindungi (**palang merah, bulan sabit merah, kristal merah**). Rumah Sakit memakai lambang sendiri (§7).
- **Tanpa bloom, kabut volumetrik, atau transparansi.** Render dan uji halo tidak mendukungnya. Cahaya = material emisi, uap = gumpalan low-poly opaque.

## 2. Palet

Nama warna di `RENDER.palette` (`tools/render/src/spec.ts`). Resep hanya memakai nama ini (dicek `validateRecipe`).

| Kelompok | Warna | Pemakaian |
|---|---|---|
| Tanah abu | `ash_soil` #6f6253, `ash_soil_dark` #4f453b, `ash_soil_light` #8a7c69 | lantai, ladang, karung |
| Batu vulkanik | `basalt` #4a4540, `basalt_dark` #34302c, `tuff` #8f826e, `tuff_dark` #6c604f, `stone` #8a8378, `stone_dark` #5f5950 | andesit (gelap) untuk fondasi dan level tinggi, tufa (hangat) untuk dinding level menengah |
| Obsidian | `obsidian` #5a4a7a, `obsidian_dark` #3a2f52, `obsidian_glass` #2c2638 | kristal tambang, atap dan aksen level 7–10. `obsidian` (ungu jenuh) hanya untuk kristal, bukan dinding (terlalu "kue tart" di Markas percobaan) |
| Kayu dan ijuk | `wood` #6b5038, `wood_dark` #4a3626, `ijuk` #3b3028, `ijuk_light` #5a4a3a | rangka, tiang, atap ijuk |
| Kain | `cloth` #b8ab92, `cloth_dark` #8c7f68 | tenda, lapak, karung pasir |
| Atap genteng | `roof` #7a3f2a | jarang; genteng tanah liat untuk rumah biasa, bukan atap utama |
| Logam | `metal` #6e6f73 | pipa, turbin, rangka bor |
| Belerang dan uap | `sulfur` #c9b23a, `sulfur_dark` #8f7d24, `steam` #c9c4bb | Kilang Sulfur, semburan uap |
| Kehidupan | `moss` #6f8a4a, `moss_dark` #4f6636, `leaf_med` #5f9a4e | tanaman yang tumbuh lagi, lambang Rumah Sakit |
| Panas bumi (emisi) | `glow_ember` #ff8a2e, `glow_hot` #ffc46b, `ember` #e0702a, `ember_dark` #a8481c | retakan bara, lentera, mahkota menara (lihat §3) |

**Porsi warna per bangunan:** ±60% netral (tanah, batu, kayu), ±30% warna khas bangunan, ≤10% aksen (bara atau emisi). Warna khas membuat bangunan sejenis cepat dikenali: Ladang = tanah dan lumut, Tambang = ungu obsidian, Kilang = kuning belerang, Sumur = logam dan uap, Pasar = kain dan bara, Rumah Sakit = kain krem dan hijau daun.

## 3. Material

| Material | Cara di resep | Catatan |
|---|---|---|
| Batu, kayu, ijuk, kain, logam | warna palet biasa (Principled, kasar) | semua sama-sama matte |
| Kaca vulkanik | `obsidian_glass` | tetap matte (tanpa pantulan), dibaca dari warnanya |
| Emisi (panas bumi) | item `shape` dengan `"emit": <kekuatan>` (1,5–2,5) | **Hanya lv7–10**, kecuali lentera/api kecil di lv1–6 (≤ 2 titik). Jangan di tepi siluet: piksel emisi di tepi terhitung halo (uji ≤ 0,5%). Taruh di permukaan yang menghadap kamera atau sedikit tertanam. |
| Uap | `sphere` warna `steam`, 2–3 gumpalan mengecil ke atas | opaque, tanpa transparansi |

## 4. Tingkat detail

- Zoom terjauh di 1280 px ±0,78: 1 petak ≈ 50 px layar, jadi **detail < 0,15 petak (±7 px) hilang**. Bentuk utama harus terbaca dari 3–5 massa.
- Detail kecil (peti, ember, batu, merlon) hanya untuk zoom 1,0–1,5 dan tidak boleh mengubah siluet.
- Jangan menumpuk banyak objek kecil berbeda warna di satu sisi. Gambar jadi "berisik" di zoom terjauh.

## 5. Tiga varian level

Berlaku untuk semua bangunan (`LEVEL_BANDS` 1–3 / 4–6 / 7–10):

| Varian | Karakter | Material | Tinggi | Siluet |
|---|---|---|---|---|
| **lv1–3 darurat** | dibangun cepat dari yang ada | kayu, kain, karung, batu kasar bertumpuk | rendah | tidak simetris, satu massa utama |
| **lv4–6 kokoh** | permukiman yang menetap | fondasi andesit, dinding tufa, atap ijuk lengkap | sedang | rapi dan simetris, tambah satu massa |
| **lv7–10 megah** | pusat kekuatan panas bumi | andesit gelap + obsidian, aksen bara/emisi, uap | tertinggi | paling ramai, puncak bercahaya |

Setiap varian harus **menaikkan tinggi atau menambah massa** sehingga kemajuan terlihat tanpa membaca label. Bentuk penanda (§8) tetap sama di ketiga varian. Contoh: Markas tetap cincin + menara pusat, hanya material dan tingginya yang naik.

## 6. Cahaya, bayangan, tinggi

Ringkasan `docs/ASSET_SPEC.md` §5 dan §6. Angka resmi tetap di sana dan di `tools/render/src/spec.ts`.

- Kamera ortografik 30° elevasi / 45° putar; 1 petak = 1 BU; kanvas 512×512, jangkar (256, 384); 1 BU vertikal ≈ 78 px file.
- **Matahari 55°** dari kiri atas layar. Sisi kiri bawah (selatan) terang sedang, sisi kanan bawah (timur) gelap, atap paling terang. Bayangan jatuh ke kanan bawah, panjang ≈ 0,70 × tinggi.
- **2 px tepi kanvas harus kosong** (bayangan tidak terpotong) dan halo ≤ 0,5% (dicek test).
- Batas tinggi (BU): plot 2×2 selebar plot 2,76, menara tengah 4,19; plot 3×3 selebar plot 1,33, cincin tengah (setengah sisi 1,1) 2,48, menara tengah (setengah sisi 0,5) 4,19.
- **Markas wajib bertingkat:** tembok luar rendah, cincin tengah, menara pusat tertinggi.

**Arah yang terlihat.** Kamera melihat sisi **selatan** (+y, kiri bawah layar) dan **timur** (+x, kanan bawah). Sisi barat (kiri atas) dan utara (kanan atas) membelakangi kamera. Pintu, gerbang, dan papan penanda bangunan diletakkan di sisi yang terlihat, kecuali ada alasan tata letak.

**Gerbang Markas** (keputusan saat tinjauan Aset-0): jalan gerbang kota datang dari **barat** (baris 10–12, kiri atas layar), dan jalan utara–selatan (kolom 10–13) menyentuh sisi **selatan** Markas (kiri bawah). Dua versi dirender untuk ditinjau: (a) gerbang barat sejajar jalan gerbang, (b) gerbang selatan yang terlihat dan sejajar jalan selatan. **Dipilih (b) selatan untuk ketiga varian** (tinjauan 2026-12-22): versi barat tertutup tembok sehingga Markas terbaca sebagai cincin tanpa pintu. Di resep, celah gerbang = `gap: [90, …]` (90° = selatan).

## 7. Arah visual per bangunan

| Bangunan | lv1–3 | lv4–6 | lv7–10 | Penanda bentuk (§8) |
|---|---|---|---|---|
| **Markas Kaldera** (3×3) | bibir batu kasar, palisade dan karung di celah gerbang, menara jaga kayu beratap ijuk dua tumpang, tenda | tembok tufa berundak di bibir kaldera, menara gerbang, cincin tengah, keep tufa beratap tumpang ijuk tiga tingkat | tiga undakan andesit dengan retakan bara, menara pusat beratap tumpang obsidian dengan sela bercahaya dan mahkota bara, pipa uap | cincin + satu menara tertinggi |
| **Ladang Abu** | baris tanah abu dan tunas, lumbung panggung kecil, tenda kain | teras dua undak, **lumbung panggung beratap ijuk** | teras tiga undak, lumbung dua tumpang, **rumah kaca kaca vulkanik**, saluran air hangat bercahaya | baris datar bergaris + lumbung panggung kecil |
| **Tambang Obsidian** | galian terbuka dangkal di sudut belakang (dua undakan), tumpukan kristal ungu, rel dan gerobak, beliung | **galian terbuka berundak** berbentuk L (tiga undakan), singkapan kristal kecil di undakan atas, gubuk sortir beratap ijuk, gerobak | galian dalam berdinding basal (empat undakan) dengan urat kristal bercahaya, singkapan kristal besar, ban berjalan dan corong, dua gerobak | galian berundak bersisi lurus + singkapan kristal ungu (rendah dan melebar, **tanpa menara**) |
| **Kilang Sulfur** | kolam belerang kuning, tungku kecil, cerobong pendek | kolam + rumah tungku beratap ijuk + **cerobong** batu, pipa | alas andesit berundak, tanur bara besar, dua cerobong, tangki | cerobong tinggi tipis + kolam kuning |
| **Sumur Geotermal** | lubang semburan uap, menara bor kayu kecil, pagar | **menara bor** kayu bertingkat, gubuk pompa | menara bor baja, turbin daur ulang + pipa bercahaya | rangka bor terbuka + gumpalan uap |
| **Gudang** | tumpukan peti di bawah atap pelana ijuk di atas tiang | rumah tufa persegi **beratap pelana curam tahan abu** (tepi lebar), gerobak | gudang besar batu andesit, dua atap sejajar, peti logam, pintu bercahaya | balok besar beratap pelana |
| **Pondok Penyintas** | satu rumah panggung kecil berlentera dengan tangga | **rumah panggung** kayu besar dengan beranda, tangga, jemuran | tiga rumah panggung tersambung jembatan kayu, atap rumah tengah paling curam dan tinggi | rumah di atas tiang |
| **Pasar Bara** | satu lapak kain dan tungku | beberapa **lapak beratap kain** miring, **tungku bara** di tengah | tiga lapak + pendopo beratap tumpang ijuk dua tingkat di alas berundak, tungku bara besar | beberapa atap kain kecil miring berwarna |
| **Barak** | lapangan tanah dengan tenda | **lapangan latihan**, **rak tombak**, barak memanjang beratap ijuk | barak batu, menara jaga kecil | lapangan kosong + bangunan memanjang |
| **Rumah Sakit Lapangan** | tenda perawatan kain krem | **tenda perawatan** memanjang, tandu, peti obat | bangsal kayu beratap ijuk + tenda, kolam air panas penyembuh | tenda kubah/memanjang krem |
| **Perancah** (penanda `construction`) | tiang kayu, papan, tali | sama untuk 2×2 dan 3×3 | — | rangka kotak terbuka di depan bangunan |

**Lambang Rumah Sakit:** **daun obat** (`leaf_med`, tiga helai) atau **bara berbentuk hati** (`glow_ember`), dipasang di kain tenda yang menghadap kamera. Jangan memakai palang dalam warna apa pun.

## 8. Aturan siluet

- Setiap bangunan punya **satu penanda bentuk** (kolom terakhir tabel §7) yang tidak dimiliki bangunan lain, dan penanda itu tetap ada di ketiga varian level.
- **Uji siluet:** `npm run render:contact` (tools/render) membuat lembar kontak warna dan siluet hitam dari sprite terpasang. Di siluet yang diperkecil ke ukuran zoom terjauh, dua bangunan tidak boleh tertukar.
- Hanya Markas yang boleh memiliki menara tertinggi di kota. Bangunan 2×2 tetap di bawah ±3 BU kecuali penandanya memang tinggi dan tipis (cerobong Kilang, rangka bor Sumur). Sprite lain selalu lebih rendah dari Markas lv7–10 (303 px).
- **Bentuk cincin dan lubang bundar hanya untuk Markas** (keputusan tinjauan Aset-1, 2026-12-22). Bangunan lain memakai tepi lurus. Lingkaran batu + rangka katrol terbaca sebagai sumur air tradisional, jadi Tambang lama tertukar dengan Sumur Geotermal. Lubang uap kecil Sumur dan kolam Kilang boleh bundar karena hanya detail rendah di dalam plot, bukan bentuk utama.
- **Varian level lebih tinggi tidak boleh lebih pendek dari varian sebelumnya** (keputusan tinjauan Aset-2, 2026-12-22). Naik level harus selalu terlihat maju, walaupun massanya sudah bertambah ke samping. Dikunci oleh `apps/client/test/cityAssets.test.ts`, bersama aturan bahwa tidak ada bangunan yang lebih tinggi dari Markas lv7–10.
- Bangunan yang memang rendah dan melebar (Ladang, Tambang) **tidak diberi menara** untuk mengejar tinggi; tinggi di bawah target rencana diterima. Penandanya dibuat terbaca lewat warna dan massa (kristal ungu, baris tanaman).

## 9. Inventaris dan kebutuhan model

Diperbarui setiap fase aset. **Status 2026-12-22 (Aset-2).**

### 9.1 Sprite yang dibutuhkan v1.1

| Kelompok | Jumlah | Status |
|---|---|---|
| Bangunan × 3 rentang level | 10 × 3 = 30 | **Render final semua (30):** Markas (Aset-0); Ladang Abu, Tambang Obsidian, Kilang Sulfur, Sumur Geotermal (Aset-1); Gudang, Pondok Penyintas, Pasar Bara, Barak, Rumah Sakit Lapangan (Aset-2). |
| Penanda plot (`empty`, `locked`, `buildable`, `hover`, `selected`, `construction` = perancah) × 2 ukuran | 12 | perancah: render final (Aset-2). Sisanya (10) sorotan datar dari script placeholder |
| Reruntuhan bangunan versi mendatang | 1 gambar untuk 7 kunci | render 11A-3; file reruntuhan `ember_market` dan `survivor_lodge` dihapus di Aset-2 karena keduanya sudah menjadi bangunan |
| Latar kota (tanah, jalan, alas plot, properti) | 4 potongan | render Aset-3, disetujui 2026-12-22 (§14) |
| Ikon 2D: status kota 4, item 11, HUD 3 | 18 | render final (Aset-3, disetujui 2026-12-22, §15) |

### 9.2 Model per bangunan

TERSEDIA = sudah ada di `NX_ASSETS_SRC`. KURANG = saran paket CC0 untuk **diunduh pemilik** (Claude tidak mengunduh). Bentuk khas Nusantara (atap tumpang/ijuk, cincin kaldera, kristal, uap) dibuat dengan **primitif prosedural** resep (`shape`), jadi tidak butuh paket.

| Bangunan | Tersedia | Kurang (saran) |
|---|---|---|
| Markas | primitif (cincin, menara, tumpang); Nature Kit `rock_largeA`; Survival Kit `fence-fortified`, `tent-canvas`, `campfire-pit`, `box-large` | — (selesai di Aset-0). Opsional: Kenney **Castle Kit** |
| Ladang Abu | Nature Kit `crops_*`, `fence_*`; Survival Kit; primitif untuk lumbung panggung dan rumah kaca | — (selesai di Aset-1) |
| Tambang Obsidian | Survival Kit `tool-pickaxe`, `box-large*`, `workbench-grind`; primitif undakan, kristal, rel, gerobak | — (selesai di Aset-1, tanpa Space Kit dan Train Kit) |
| Kilang Sulfur | City Kit (Industrial) `chimney-medium`, `detail-tank`; Survival Kit `barrel`, `tool-shovel`; primitif kolam, tungku, cerobong | — (selesai di Aset-1) |
| Sumur Geotermal | City Kit (Industrial) `detail-tank`; Survival Kit `fence`, `barrel`, `bucket`; primitif menara bor, turbin, uap | — (selesai di Aset-1) |
| Gudang | Survival Kit `box*`, `barrel`; Nature Kit `fence_simpleLow`; Fantasy Town Kit `cart`, `cart-high`; primitif | — (selesai di Aset-2) |
| Pondok Penyintas | Fantasy Town Kit `stairs-wood`, `lantern`; Survival Kit `campfire-pit`, `bucket`; primitif rumah panggung | — (selesai di Aset-2) |
| Pasar Bara | Fantasy Town Kit `stall`, `lantern`, `banner-red`; Survival Kit `box-large`, `barrel`; primitif atap kain, tungku, pendopo | — (selesai di Aset-2, tanpa Food Kit) |
| Barak | Fantasy Town Kit `banner-red`; Nature Kit `fence_simpleLow`; Survival Kit `campfire-pit`; primitif tenda, rak tombak, sasaran, menara jaga | — (selesai di Aset-2, tanpa Weapons Pack) |
| Rumah Sakit | Survival Kit `bedroll`, `box-large`, `barrel`, `bucket`; primitif tenda, lambang daun, kolam, bangsal | — (selesai di Aset-2) |
| Perancah | Survival Kit `resource-planks`, `bucket`; primitif rangka | — (selesai di Aset-2) |

Nama paket di kolom "Kurang" perlu dicek isinya saat mengunduh. Setelah paket masuk, `npm run render:assets -- inspect:<resep>` mencetak ukuran dan material modelnya. Layanan AI gambar-ke-3D (KONTEKS §5) tetap jadi cadangan untuk objek khas yang tidak ada di paket CC0, dengan syarat lisensinya jelas boleh dipakai komersial.

### 9.3 Daftar periksa paket baru (sebelum dipakai di resep)

1. [ ] **Lisensi CC0 dicek di halaman paket** (kenney.nl / quaternius.com / itch.io), bukan hanya dari nama paket. Catat URL dan tanggal cek.
2. [ ] **Bukti lisensi disimpan di samping paket** di `NX_ASSETS_SRC`: file `License.txt` dari paket. Kalau paket tidak menyertakannya, simpan salinan halaman sumber yang menyatakan CC0 (`LICENSE-<sumber>-page.html`) beserta `LICENSE.txt` berisi catatan URL dan tanggal, seperti `quaternius/Farm Buildings by Quaternius/`.
3. [ ] Paket diletakkan di `NX_ASSETS_SRC/<pembuat>/<nama paket>/` dan format GLB/glTF dipakai bila ada.
4. [ ] Baris baru di tabel paket `docs/ASSET_CREDITS.md` **sebelum** hasil render di-commit (paket, pembuat, versi, lisensi, sumber, bukti, tanggal cek).
5. [ ] `inspect:` dijalankan untuk model yang akan dipakai, lalu nama material dipetakan ke palet (tidak ada material asli yang tersisa kecuali sengaja).
6. [ ] Baris pemakaian per aset di `docs/ASSET_CREDITS.md` diperbarui di commit aset yang sama.

## 10. Alur kerja per bangunan

1. Baca §7 dan §8 untuk bangunan itu; cek model di §9.
2. Tulis resep `tools/render/recipes/<kunci>_lv<min>-<max>.json` (model + `shape`). `npm run render:assets -- inspect:<resep>` untuk ukuran.
3. Render ke tag percobaan: `npm run render:assets -- <resep> --tag coba`. Cek log: tinggi, `border alpha 0`, halo ≤ 0,005, bayangan ke kanan bawah.
4. Bandingkan di lembar kontak (`npm run render:contact`) dengan Markas dan bangunan lain; cek siluet.
5. Pasang (`--install-only --tag coba`), `npm test -w @nusantarax/client`, lihat di game di zoom terjauh, 1,0, dan 1,5.
6. Kredit (`docs/ASSET_CREDITS.md`), CHANGELOG, commit di titik penting saja (LFS).

## 11. Acuan gaya: Markas Kaldera (disetujui 2026-12-22)

Markas lv1–3 / 4–6 / 7–10 (Fase Aset-0) adalah acuan untuk semua bangunan berikutnya. Bandingkan setiap bangunan baru dengan ketiga Markas di lembar kontak (§8) sebelum dipasang.

**Dua ciri Nusantara yang bisa diulang:**

- **Meru (atap tumpang bertingkat).** Tumpukan atap limas yang makin kecil ke atas, dipisah leher kayu pendek (`wood_dark`), diakhiri puncak runcing (`tip`).
  - Di resep: `cylinder` dengan `top` < `r` untuk tiap tingkat, `seg` 4 (persegi, diputar 45°) atau 8 (segi delapan). Tiap tingkat berikutnya ±0,73× jari-jari tingkat di bawahnya.
  - Bahan: `ijuk` di lv1–6, `obsidian_glass` di lv7–10 (leher boleh `glow_ember` di lv7–10).
  - Jumlah tingkat: **tiga tingkat hanya untuk Markas.** Bangunan lain paling banyak dua tingkat (Pondok, Pasar, menara gerbang kecil) atau satu atap pelana/limas.
- **Punden berundak (undakan konsentris).** Alas berundak yang makin kecil ke atas, seperti candi atau teras bibir kaldera.
  - Di resep: `ring` atau `cylinder` bertumpuk dengan `taper`; undakan bawah `basalt`/`basalt_dark`, dinding atas `tuff`/`tuff_dark`.
  - Dipakai untuk alas bangunan penting (Pasar, Rumah Sakit lv7–10, Gudang lv7–10) dan untuk Ladang Abu sebagai terasering datar. Alas berundak tetap di bawah ±0,4 BU, kecuali di Markas.

**Pola kenaikan level (ikuti di semua bangunan):**

| | lv1–3 | lv4–6 | lv7–10 |
|---|---|---|---|
| Bahan utama | kayu, kain, batu kasar, ijuk | tufa terang (`tuff`), andesit (`basalt`) di alas, ijuk | andesit gelap (`basalt_dark`, `tuff_dark`), logam, kaca obsidian |
| Cahaya | satu lentera atau api kecil (boleh) | sela jendela sempit | retakan dan sela bara yang terlihat, tetap di dalam siluet |
| Massa | 1–2 massa rendah, banyak properti kecil | 3 massa jelas, rapi | 3–4 massa, undakan tambahan, detail industri (pipa, uap) |

**Hal yang dipelajari dari Markas:**

- Bara di tepi luar siluet terhitung halo (uji gagal). Letakkan garis bara sedikit ke dalam dari tepi, atau di muka depan (retakan, sela).
- Bola atau mahkota di puncak atap harus menempel (z = puncak atap tingkat atas), jangan melayang.
- Lebih banyak tufa terang di lv4–6 membuat sprite tetap terbaca di latar tanah gelap. Andesit gelap di lv7–10 perlu sela bara agar tidak tenggelam.
- Pintu, gerbang, dan papan diletakkan di sisi selatan atau timur (§6).

## 12. Bangunan produksi (Aset-1, disetujui 2026-12-22)

Penanda siluet yang disetujui (lembar kontak bersama Markas, zoom terjauh):

| Bangunan | Siluet | Tinggi lv1–3 / 4–6 / 7–10 (px file) |
|---|---|---|
| Markas (acuan) | kubah berundak bundar + menara tumpang | sampai 303 |
| Ladang Abu | petak datar bergaris + lumbung panggung kecil | 96 / 129 / 163 |
| Tambang Obsidian | blok galian berundak rendah + duri kristal yang membesar per level | 79 / 123 / 165 |
| Kilang Sulfur | cerobong padat (satu, lalu dua) | 150 / 191 / 242 |
| Sumur Geotermal | menara bor berkisi terbuka | 116 / 190 / 257 |

**Opsi resep baru** (detail di `docs/ASSET_PIPELINE.md`):

- `tilt: [x°, y°]` untuk `shape` (±80°): memiringkan primitif. +x memiringkan puncak ke selatan petak, +y ke timur. Dipakai untuk kaki menara bor, kaki derek, kristal miring, dan ban berjalan.
- `z` untuk `model`: mengangkat model (BU), misalnya tanaman dan lumbung di atas teras.
- Warna palet `glow_crystal` (ungu): urat dan sela kristal obsidian yang bercahaya.

**Hal yang dipelajari:**

- Lantai tipis (`floor`) yang lebih terang dari tanah dibaca uji bayangan sebagai bayangan ke arah yang salah. Ladang lv1–3 dibuat tanpa lantai.
- Cerobong Kilang lv7–10 sempat lebih tinggi dari Markas (305 px). Cek tinggi di log render sebelum memasang.
- Kristal kecil hilang di zoom terjauh. Tumpukan kristal dibuat besar dan ditaruh di tengah plot, bukan di tepi.
- Bangunan produksi level rendah (Tambang dan Kilang lv1–3) hanya mengisi sebagian kecil plot. Setelah tanah kota diperbaiki (Aset-3), plotnya tidak lagi terlihat kosong, jadi tidak ditambah properti.

## 13. Bangunan kota lain dan perancah (Aset-2, disetujui 2026-12-22)

| Bangunan | Siluet | Tinggi lv1–3 / 4–6 / 7–10 (px file) |
|---|---|---|
| Gudang | balok pelana masif dengan tepi atap lebar; lv7–10 dua atap sejajar | 109 / 129 / 156 |
| Pondok Penyintas | rumah pelana di atas tiang dengan tangga; lv7–10 tiga rumah, atap tengah curam | 110 / 147 / 160 |
| Pasar Bara | beberapa atap kain datar miring yang terpisah; lv7–10 ditambah pendopo tumpang | 96 / 100 / 131 |
| Barak | bangunan rendah memanjang di belakang lapangan kosong; lv7–10 menara jaga | 78 / 106 / 131 |
| Rumah Sakit Lapangan | tenda prisma krem memanjang; lv7–10 bangsal dan tenda | 70 / 82 / 116 |
| Perancah 2×2 / 3×3 | rangka terbuka di dua sisi depan | 100 / 147 |

**Pasangan yang sempat berisiko tertukar, dan pembedanya:**

| Pasangan | Pembeda yang harus dijaga |
|---|---|
| Pondok vs lumbung Ladang Abu (sama-sama bertiang) | Pondok: rumah memanjang beratap **pelana** `ijuk` gelap, tangga, beranda, lentera, tanpa tanaman. Lumbung: kecil, persegi, atap **limas/tumpang** `ijuk_light`, di tengah baris tanaman berpagar. |
| Gudang vs Barak (sama-sama beratap pelana ijuk) | Gudang: masif, mengisi plot, peti dan gerobak di depan. Barak: rendah dan memanjang di sisi belakang, lapangan kosong, rak tombak, sasaran, panji; lv7–10 menara jaga. |
| Pasar vs Rumah Sakit (sama-sama kain) | Pasar: atap kain **datar miring berwarna** (bara, belerang, hijau) di atas tiang. Rumah Sakit: tenda **prisma krem** sampai ke tanah dengan lambang daun obat. |
| Gudang lv1–3 dan Barak lv1–3 vs tenda Rumah Sakit | Krem terang (`cloth`) sebagai bidang besar hanya untuk Rumah Sakit. Gudang lv1–3 dan tenda Barak memakai `ijuk_light`. |

**Hal yang dipelajari:**

- Perancah digambar di depan bangunan, jadi hanya sisi selatan dan timur yang diberi rangka, tanpa dinding dan atap. Diuji di atas Markas dan Pondok yang sedang di-upgrade: bangunannya tetap terlihat.
- Rangka 3×3 harus ditarik ±0,3 BU ke dalam plot; kalau tidak, bayangannya menyentuh tepi kanvas.
- Palang silang di sisi timur memakai arah `tilt` yang berlawanan dari sisi selatan supaya tetap di dalam petak rangkanya.
- Lambang daun Rumah Sakit hanya terbaca di zoom dekat. Itu diterima: di zoom terjauh pembedanya warna tenda.
- Model Fantasy Town Kit memakai satu material `colormap`, jadi satu model hanya bisa satu warna palet. Atap kain lapak dibuat dari primitif.

## 14. Tanah kota (Aset-3, disetujui 2026-12-22)

Tanah adalah latar bagi bangunan: kontrasnya selalu lebih rendah daripada bangunan, dan tidak ada yang menyala.

| Bagian | Ciri |
|---|---|
| Pusat | tanah padat dengan sisa lempeng tufa |
| Utara | abu dan kerikil gelap, serpihan obsidian ungu kecil |
| Timur | tanah merah dengan retakan kering, tanpa bara |
| Selatan | bercak lumut tidak beraturan di tanah abu |
| Barat | tanah terinjak dengan kerikil lepas |
| Jalan utama | lempeng batu tidak rata, sebagian tertimbun abu, sedikit lebih terang dari distrik; bekas roda di jalan gerbang barat |
| Jalan lingkar | tanah padat dengan dua bekas roda |
| Alas plot | bingkai batu; isinya tekstur distrik yang ditenangkan dan sedikit lebih terang |

**Aturan:**

- **Cahaya bara hanya untuk bangunan lv7–10.** Lentera di tepi jalan padam, dan retakan di Timur tidak menyala.
- Batas antar distrik lembut dan berkelok; batas jalan tetap tegas supaya jalan terbaca di zoom terjauh.
- Properti (gerobak, kayu, peti, tong, batu, semak) kecil, berwarna kayu, batu, atau lumut, dan tidak pernah di atas plot. Properti tidak boleh menyerupai bangunan atau penanda yang bisa diklik.
- Setelah mengubah tanah, periksa atap ijuk gelap (Gudang, Pondok, Barak) di zoom terjauh: atapnya harus tetap terpisah dari tanah.

## 15. Ikon 2D (Aset-3 bagian 3b, disetujui 2026-12-22)

18 ikon 64×64: 13 dari Blender, 5 dari SVG datar. Cara membuat: `docs/ASSET_PIPELINE.md` §5b.

| Ikon | Sumber | Kamera | Bentuk |
|---|---|---|---|
| `speedup_any`, `_build`, `_train`, `_heal` | Blender | 15° | jam pasir yang sama persis; palu, tombak, atau daun obat di kanan bawah |
| `resource_food` | Blender | 30° | keranjang butir krem dengan dua umbi |
| `resource_obsidian` | Blender | 15° | tiga kristal tinggi, tepi ungu terang |
| `resource_sulfur` | Blender | 15° | gumpalan kristal rendah dan lebar di atas batu |
| `resource_geothermal` | Blender | 30° | lubang batu berisi bara dan kepulan uap |
| `stamina` | Blender | 15° | labu tanah liat dengan gelang bara dan sumbat daun |
| `chest_ash` | Blender | 25° | peti kayu berpita besi, abu di atas tutup |
| `chest_ember` | Blender | 25° | peti obsidian dengan retakan bara bergerigi dan bercabang |
| `market` | Blender | 15° | meja dengan atap kain bergaris |
| `quest` | Blender | 15° | lontar: gulungan atas bertali bara, lembar terbuka ke bawah |
| `survivor` | SVG | datar | tudung krem, wajah gelap polos, satu lentera |
| `locked`, `construction`, `buildable`, `ruin` | SVG | datar | gembok, palu, tanda tambah, pilar patah dan balok |

**Aturan:**

- **Nilai di ukuran tampil:** item 24–40 px (dipotong bundar, bingkai 2 px), HUD 16–20 px, status kota 14 px. Bentuk yang hanya terbaca saat diperbesar harus disederhanakan.
- Kamera 15°, boleh sampai 30° kalau isinya terbaca dari atas. Kedua peti memakai sudut yang sama.
- Keempat jam pasir harus sama persis di luar benda tambahannya (dijaga test). Palu di `construction` meniru palu `speedup_build`.
- Garis tepi #15130f per lapisan: item 3%, HUD 5%, status kota 7% lebar ikon. Di panel gelap garis ini tidak terlihat, jadi siluet harus dibawa sisi yang terang.
- Retakan bara tidak boleh berupa garis lurus yang bersilangan (terbaca sebagai pita kado).
- `locked` dan `ruin` harus berbeda siluet di 14 px (dijaga test). `buildable` tidak merah dan tidak putih, supaya tidak terbaca sebagai palang medis.
- **Bilah sumber daya HUD tetap memakai penanda warna 10 px** (keputusan 2026-12-22): di 16–18 px ikon `resource_*` kehilangan warna pembedanya.
