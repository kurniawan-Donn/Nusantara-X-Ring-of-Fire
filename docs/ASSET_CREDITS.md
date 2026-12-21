# Kredit aset — Nusantara X: Ring of Fire

Semua model 3D sumber berlisensi **CC0** (domain publik) atau setara. Model sumber **tidak** disimpan di repository. Model berada di `NX_ASSETS_SRC` (di komputer pengembang: `C:\data\assets-src\`), dan hanya hasil render yang masuk repo. Cara memakainya ada di `docs/ASSET_PIPELINE.md`.

Kredit tidak diwajibkan oleh CC0, tetapi tetap dicatat di sini sebagai penghargaan dan untuk audit lisensi.

| Paket | Pembuat | Versi | Lisensi | Sumber | Bukti lisensi | Dicek |
|---|---|---|---|---|---|---|
| Nature Kit | Kenney (www.kenney.nl) | 2.1 | CC0 1.0 | https://kenney.nl/assets/nature-kit | `kenney/Nature Kit/License.txt` di dalam paket | 2026-11-12 |
| Survival Kit | Kenney (www.kenney.nl) | 2.0 | CC0 1.0 | https://kenney.nl/assets/survival-kit | `kenney/kenney_survival-kit/License.txt` di dalam paket | 2026-11-12 |
| Medieval Village MegaKit (Standard) | Quaternius | Standard (gratis) | CC0 1.0 | https://quaternius.com | `quaternius/medieval_village_megakitstandard/License_Standard.txt` di dalam paket | 2026-11-12 |
| LowPoly Farm Buildings | Quaternius | — | CC0 1.0 | https://quaternius.itch.io/lowpoly-farm-buildings | Unduhan paket **tidak** berisi file lisensi. Halaman itch.io menyatakan "CC0 License" dengan tautan ke CC0 1.0. Salinan halaman disimpan sebagai `quaternius/Farm Buildings by Quaternius/LICENSE-itchio-page.html`, dengan catatan di `LICENSE.txt` di folder yang sama. | 2026-11-12 |

**Folder lain di `NX_ASSETS_SRC` yang tidak dipakai** (dicatat 2026-12-22): `quaternius/Medieval Village MegaKit[Standard]/` (salinan kedua MegaKit yang sama, hanya normal map berbeda; resep memakai `quaternius/medieval_village_megakitstandard/`) dan `quaternius/Characters - Fantasy Races Kit[Standard]/` (karakter, tidak dibutuhkan v1.1). Keduanya tidak dipakai di resep mana pun. Kalau nanti dipakai, buktikan dan catat lisensinya dulu seperti paket di atas.

## Pemakaian per aset (Fase 11A-3)

| Aset game | Resep | Model |
|---|---|---|
| Ladang Abu lv1–3 | `tools/render/recipes/ash_farm_lv1-3.json` | Nature Kit: `crops_dirtRow`, `crops_wheatStageA`, `fence_simpleLow`. Survival Kit: `structure-canvas`, `bucket`, `tool-hoe`, `barrel`. |
| Ladang Abu lv7–10 | `tools/render/recipes/ash_farm_lv7-10.json` | LowPoly Farm Buildings: `Silo`, `SmallBarn`. Nature Kit: `crops_dirtDoubleRow`, `crops_cornStageD`, `crops_wheatStageB`, `fence_simple`. Survival Kit: `barrel`, `resource-wood`. |
| Reruntuhan (semua bangunan versi mendatang) | `tools/render/recipes/ruin.json` | Medieval Village MegaKit: `Floor_UnevenBrick`, `Wall_UnevenBrick_Window_Wide_Round`, `Corner_Exterior_Brick`, `Prop_Brick1`. Nature Kit: `log`, `rock_largeA`, `rock_tallA`, `rock_smallFlatA`. |
| Markas Kaldera lv1–3 (Fase Aset-0) | `tools/render/recipes/hq_lv1-3.json` | Primitif prosedural (bibir batu, menara jaga, atap tumpang ijuk, karung, lentera). Nature Kit: `rock_largeA`. Survival Kit: `fence-fortified`, `tent-canvas`, `campfire-pit`, `box-large`. |
| Markas Kaldera lv4–6 (Fase Aset-0) | `tools/render/recipes/hq_lv4-6.json` | Primitif prosedural (tembok berundak, menara gerbang, cincin tengah, keep, atap tumpang ijuk). Nature Kit: `rock_largeA`. |
| Markas Kaldera lv7–10 (Fase Aset-0) | `tools/render/recipes/hq_lv7-10.json` | Hanya primitif prosedural (undakan andesit, retakan bara, menara beratap tumpang obsidian, pipa dan uap). |
| Latar kota (batu di luar tembok) | job `background` | Nature Kit: `rock_smallA–C`, `rock_smallFlatA–B`, `rock_largeB`, `stump_old`. Tanah, jalan, fondasi tembok, dan alas plot dibuat oleh script, bukan model. |

Semua warna diganti ke palet game oleh script (`RENDER.palette` di `tools/render/src/spec.ts`). Beberapa bentuk dipotong oleh script (dinding runtuh), dan tidak ada model yang diedit manual.

## Menambah paket baru

1. Pastikan lisensinya CC0 atau setara (bebas dipakai komersial, tanpa kewajiban atribusi yang mengikat).
2. Simpan file lisensinya di samping paket di `NX_ASSETS_SRC`. Kalau paket tidak menyertakan lisensi, simpan salinan halaman sumber yang menyatakannya, beserta tanggal pengecekan.
3. Tambahkan baris di tabel di atas sebelum hasil render di-commit.
