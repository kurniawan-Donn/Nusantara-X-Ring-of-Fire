# Kredit aset — Nusantara X: Ring of Fire

Semua model 3D sumber berlisensi **CC0** (domain publik) atau setara. Model sumber **tidak** disimpan di repository. Model berada di `NX_ASSETS_SRC` (di komputer pengembang: `C:\data\assets-src\`), dan hanya hasil render yang masuk repo. Cara memakainya ada di `docs/ASSET_PIPELINE.md`.

Kredit tidak diwajibkan oleh CC0, tetapi tetap dicatat di sini sebagai penghargaan dan untuk audit lisensi.

| Paket | Pembuat | Versi | Lisensi | Sumber | Bukti lisensi | Dicek |
|---|---|---|---|---|---|---|
| Nature Kit | Kenney (www.kenney.nl) | 2.1 | CC0 1.0 | https://kenney.nl/assets/nature-kit | `kenney/Nature Kit/License.txt` di dalam paket | 2026-11-12 |
| Survival Kit | Kenney (www.kenney.nl) | 2.0 | CC0 1.0 | https://kenney.nl/assets/survival-kit | `kenney/kenney_survival-kit/License.txt` di dalam paket | 2026-11-12 |
| Medieval Village MegaKit (Standard) | Quaternius | Standard (gratis) | CC0 1.0 | https://quaternius.com | `quaternius/medieval_village_megakitstandard/License_Standard.txt` di dalam paket | 2026-11-12 |
| City Kit (Industrial) | Kenney (www.kenney.nl) | 2.0 (dibuat 31-08-2026) | CC0 1.0 | https://kenney.nl/assets/city-kit-industrial (dicek pemilik di browser; halaman menolak pengambilan otomatis) | `kenney/kenney_city-kit-industrial_2.0/License.txt` di dalam paket | 2026-12-22 |
| Fantasy Town Kit | Kenney (www.kenney.nl) | 2.0 (dibuat 03-08-2025) | CC0 1.0 | https://kenney.nl/assets/fantasy-town-kit; CC0 juga tercatat di https://opengameart.org/content/fantasy-town-kit dan https://kenney.nl/support (semua aset di halaman aset Kenney CC0), dicek pemilik di browser | `kenney/kenney_fantasy-town-kit_2.0/License.txt` di dalam paket | 2026-12-22 |
| LowPoly Farm Buildings | Quaternius | — | CC0 1.0 | https://quaternius.itch.io/lowpoly-farm-buildings | Unduhan paket **tidak** berisi file lisensi. Halaman itch.io menyatakan "CC0 License" dengan tautan ke CC0 1.0. Salinan halaman disimpan sebagai `quaternius/Farm Buildings by Quaternius/LICENSE-itchio-page.html`, dengan catatan di `LICENSE.txt` di folder yang sama. | 2026-11-12 |

**Folder lain di `NX_ASSETS_SRC` yang tidak dipakai** (dicatat 2026-12-22): `quaternius/Medieval Village MegaKit[Standard]/` (salinan kedua MegaKit yang sama, hanya normal map berbeda; resep memakai `quaternius/medieval_village_megakitstandard/`) dan `quaternius/Characters - Fantasy Races Kit[Standard]/` (karakter, tidak dibutuhkan v1.1). Keduanya tidak dipakai di resep mana pun. **LowPoly Farm Buildings** (baris di tabel paket) juga tidak dipakai lagi sejak Fase Aset-1: prototipe Ladang Abu lv7–10 (`Silo`, `SmallBarn`) diganti lumbung primitif. Baris paketnya tetap ada untuk audit gambar lama di riwayat Git. Kalau nanti dipakai, buktikan dan catat lisensinya dulu seperti paket di atas.

## Pemakaian per aset (Fase 11A-3)

| Aset game | Resep | Model |
|---|---|---|
| Ladang Abu lv1–3 (Fase Aset-1) | `tools/render/recipes/ash_farm_lv1-3.json` | Primitif prosedural (lumbung panggung beratap tumpang ijuk). Nature Kit: `crops_dirtRow`, `crops_wheatStageA`, `fence_simpleLow`. Survival Kit: `tent-canvas-half`, `bucket`, `tool-hoe`. |
| Ladang Abu lv4–6 (Fase Aset-1) | `tools/render/recipes/ash_farm_lv4-6.json` | Primitif prosedural (teras dua undak, lumbung beratap ijuk, karung). Nature Kit: `crops_dirtRow`, `crops_leafsStageB`, `crops_wheatStageB`, `fence_simpleLow`. Survival Kit: `barrel`. |
| Ladang Abu lv7–10 (Fase Aset-1) | `tools/render/recipes/ash_farm_lv7-10.json` | Primitif prosedural (teras tiga undak, lumbung beratap tumpang dua tingkat, saluran air hangat bercahaya, rumah kaca obsidian). Nature Kit: `crops_dirtRow`, `crops_cornStageC`, `crops_wheatStageB`, `fence_simpleLow`. Survival Kit: `barrel`. |
| Tambang Obsidian lv1–3 (Fase Aset-1) | `tools/render/recipes/obsidian_mine_lv1-3.json` | Primitif prosedural (undakan galian terbuka, kristal obsidian, rel dan gerobak). Survival Kit: `tool-pickaxe`, `box-large-open`. |
| Tambang Obsidian lv4–6 (Fase Aset-1) | `tools/render/recipes/obsidian_mine_lv4-6.json` | Primitif prosedural (undakan, kristal, rel, gerobak, gubuk sortir beratap ijuk). Survival Kit: `box-large`. |
| Tambang Obsidian lv7–10 (Fase Aset-1) | `tools/render/recipes/obsidian_mine_lv7-10.json` | Primitif prosedural (undakan basal, urat kristal bercahaya, singkapan kristal, ban berjalan, corong, rel, dua gerobak). Survival Kit: `workbench-grind`. |
| Kilang Sulfur lv1–3 (Fase Aset-1) | `tools/render/recipes/sulfur_refinery_lv1-3.json` | Primitif prosedural (tungku, cerobong, kolam sulfur). Survival Kit: `barrel`, `tool-shovel`. |
| Kilang Sulfur lv4–6 (Fase Aset-1) | `tools/render/recipes/sulfur_refinery_lv4-6.json` | Primitif prosedural (rumah tungku beratap ijuk, kolam sulfur, cerobong batu, pipa). **City Kit (Industrial): `chimney-medium`.** Survival Kit: `barrel`. |
| Kilang Sulfur lv7–10 (Fase Aset-1) | `tools/render/recipes/sulfur_refinery_lv7-10.json` | Primitif prosedural (alas andesit berundak, tanur dengan mulut bercahaya, kolam sulfur, uap). **City Kit (Industrial): `chimney-medium` (2×), `detail-tank`.** Survival Kit: `barrel`. |
| Sumur Geotermal lv1–3 (Fase Aset-1) | `tools/render/recipes/geothermal_well_lv1-3.json` | Primitif prosedural (menara bor kayu, lubang uap). Survival Kit: `fence`, `bucket`, `resource-wood`. |
| Sumur Geotermal lv4–6 (Fase Aset-1) | `tools/render/recipes/geothermal_well_lv4-6.json` | Primitif prosedural (menara bor kayu bertingkat, lubang uap, gubuk pompa beratap ijuk, pipa). Survival Kit: `fence`, `barrel`. |
| Sumur Geotermal lv7–10 (Fase Aset-1) | `tools/render/recipes/geothermal_well_lv7-10.json` | Primitif prosedural (menara bor baja, turbin daur ulang, pipa dengan sambungan bercahaya, uap). **City Kit (Industrial): `detail-tank`.** |
| Gudang lv1–3 (Fase Aset-2) | `tools/render/recipes/warehouse_lv1-3.json` | Primitif prosedural (atap pelana ijuk di atas tiang, peti dan karung). Survival Kit: `box`, `box-large`, `barrel`. Nature Kit: `fence_simpleLow`. |
| Gudang lv4–6 (Fase Aset-2) | `tools/render/recipes/warehouse_lv4-6.json` | Primitif prosedural (rumah tufa beratap pelana ijuk, pintu). **Fantasy Town Kit: `cart`.** Survival Kit: `box`, `box-large`, `barrel`. |
| Gudang lv7–10 (Fase Aset-2) | `tools/render/recipes/warehouse_lv7-10.json` | Primitif prosedural (alas dan dinding andesit, dua atap pelana, pintu bercahaya, peti logam). **Fantasy Town Kit: `cart-high`.** Survival Kit: `box-large`, `barrel`. |
| Pondok Penyintas lv1–3 (Fase Aset-2) | `tools/render/recipes/survivor_lodge_lv1-3.json` | Primitif prosedural (rumah panggung beratap pelana ijuk, lentera). **Fantasy Town Kit: `stairs-wood`.** Survival Kit: `bucket`, `campfire-pit`. |
| Pondok Penyintas lv4–6 (Fase Aset-2) | `tools/render/recipes/survivor_lodge_lv4-6.json` | Primitif prosedural (rumah panggung besar, beranda, jemuran, lentera). **Fantasy Town Kit: `stairs-wood`, `lantern`.** Survival Kit: `campfire-pit`. |
| Pondok Penyintas lv7–10 (Fase Aset-2) | `tools/render/recipes/survivor_lodge_lv7-10.json` | Primitif prosedural (tiga rumah panggung, atap tengah curam, jembatan, lentera bercahaya). **Fantasy Town Kit: `stairs-wood`, `lantern`.** Survival Kit: `campfire-pit`. |
| Pasar Bara lv1–3 (Fase Aset-2) | `tools/render/recipes/ember_market_lv1-3.json` | Primitif prosedural (atap kain miring, tungku persegi). **Fantasy Town Kit: `stall`.** Survival Kit: `box-large`, `barrel`. |
| Pasar Bara lv4–6 (Fase Aset-2) | `tools/render/recipes/ember_market_lv4-6.json` | Primitif prosedural (empat atap kain berwarna, tungku persegi di tengah). **Fantasy Town Kit: `stall`, `banner-red`.** Survival Kit: `barrel`. |
| Pasar Bara lv7–10 (Fase Aset-2) | `tools/render/recipes/ember_market_lv7-10.json` | Primitif prosedural (alas berundak, pendopo beratap tumpang dua tingkat, tiga atap kain, tungku bercahaya). **Fantasy Town Kit: `stall`, `lantern`, `banner-red`.** |
| Barak lv1–3 (Fase Aset-2) | `tools/render/recipes/barracks_lv1-3.json` | Primitif prosedural (dua tenda pelana, rak tombak). Survival Kit: `campfire-pit`. |
| Barak lv4–6 (Fase Aset-2) | `tools/render/recipes/barracks_lv4-6.json` | Primitif prosedural (barak kayu memanjang beratap ijuk, rak tombak, sasaran latihan). **Fantasy Town Kit: `banner-red`.** Nature Kit: `fence_simpleLow`. |
| Barak lv7–10 (Fase Aset-2) | `tools/render/recipes/barracks_lv7-10.json` | Primitif prosedural (barak batu memanjang, menara jaga, rak tombak, sasaran latihan). **Fantasy Town Kit: `banner-red`.** |
| Rumah Sakit Lapangan lv1–3 (Fase Aset-2) | `tools/render/recipes/field_hospital_lv1-3.json` | Primitif prosedural (tenda krem, lambang daun obat). Survival Kit: `bedroll`, `box-large`, `bucket`. |
| Rumah Sakit Lapangan lv4–6 (Fase Aset-2) | `tools/render/recipes/field_hospital_lv4-6.json` | Primitif prosedural (tenda krem memanjang, tandu, lambang daun obat). Survival Kit: `box-large`, `barrel`. |
| Rumah Sakit Lapangan lv7–10 (Fase Aset-2) | `tools/render/recipes/field_hospital_lv7-10.json` | Primitif prosedural (bangsal kayu beratap ijuk, tenda, kolam air panas persegi, uap, lambang daun obat). Survival Kit: `box-large`. |
| Perancah 2x2 (Fase Aset-2) | `tools/render/recipes/construction_2x2.json` | Primitif prosedural (tiang, papan, palang silang). Survival Kit: `resource-planks`, `bucket`. |
| Perancah 3x3 (Fase Aset-2) | `tools/render/recipes/construction_3x3.json` | Primitif prosedural (tiang, papan, palang silang). Survival Kit: `resource-planks`, `bucket`. |
| Reruntuhan (semua bangunan versi mendatang) | `tools/render/recipes/ruin.json` | Medieval Village MegaKit: `Floor_UnevenBrick`, `Wall_UnevenBrick_Window_Wide_Round`, `Corner_Exterior_Brick`, `Prop_Brick1`. Nature Kit: `log`, `rock_largeA`, `rock_tallA`, `rock_smallFlatA`. |
| Markas Kaldera lv1–3 (Fase Aset-0) | `tools/render/recipes/hq_lv1-3.json` | Primitif prosedural (bibir batu, menara jaga, atap tumpang ijuk, karung, lentera). Nature Kit: `rock_largeA`. Survival Kit: `fence-fortified`, `tent-canvas`, `campfire-pit`, `box-large`. |
| Markas Kaldera lv4–6 (Fase Aset-0) | `tools/render/recipes/hq_lv4-6.json` | Primitif prosedural (tembok berundak, menara gerbang, cincin tengah, keep, atap tumpang ijuk). Nature Kit: `rock_largeA`. |
| Markas Kaldera lv7–10 (Fase Aset-0) | `tools/render/recipes/hq_lv7-10.json` | Hanya primitif prosedural (undakan andesit, retakan bara, menara beratap tumpang obsidian, pipa dan uap). |
| Latar kota (batu di luar tembok) | job `background` | Nature Kit: `rock_smallA–C`, `rock_smallFlatA–B`, `rock_largeB`, `stump_old`. Tanah, jalan, fondasi tembok, dan alas plot dibuat oleh script, bukan model atau tekstur dari luar. |
| Latar kota (properti di dalam tembok, Fase Aset-3) | job `background`, `tools/render/src/props.ts` | **Fantasy Town Kit: `cart`, `lantern` (padam).** Survival Kit: `resource-planks`, `signpost`, `box`, `barrel`. Nature Kit: `log_stack`, `stump_old`, `plant_bush`, `stone_smallA`, `stone_smallD`, `grass_leafs`. |
| Ikon 2D dari Blender (13: item dan HUD kecuali `survivor`, Fase Aset-3) | `tools/render/recipes/icons/*.json` | Hanya primitif prosedural. Tidak ada model atau gambar dari luar, dan tidak ada gambar AI. |
| Ikon 2D dari SVG (5: `locked`, `construction`, `buildable`, `ruin`, `survivor`, Fase Aset-3) | `tools/render/icons/*.svg` | Digambar sendiri untuk proyek ini. |

Semua warna diganti ke palet game oleh script (`RENDER.palette` di `tools/render/src/spec.ts`). Beberapa bentuk dipotong oleh script (dinding runtuh), dan tidak ada model yang diedit manual.

## Menambah paket baru

1. Pastikan lisensinya CC0 atau setara (bebas dipakai komersial, tanpa kewajiban atribusi yang mengikat).
2. Simpan file lisensinya di samping paket di `NX_ASSETS_SRC`. Kalau paket tidak menyertakan lisensi, simpan salinan halaman sumber yang menyatakannya, beserta tanggal pengecekan.
3. Tambahkan baris di tabel di atas sebelum hasil render di-commit.
