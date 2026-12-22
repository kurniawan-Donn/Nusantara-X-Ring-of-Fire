# Templat prompt ikon 2D (untuk Fase Aset-3)

> **TIDAK DIPAKAI (keputusan 2026-12-22):** ikon v1.1 dirender dengan Blender dan SVG lewat `npm run render:icons`, bukan layanan gambar AI. Lihat `docs/ART_GUIDE.md` §15 dan `docs/ASSET_PIPELINE.md` §5b. Dokumen ini disimpan sebagai arsip.

Semua ikon 2D (status kota, item, HUD) dibuat dengan **gambar AI** dari templat ini, supaya seragam. Dibuat di Aset-0 (2026-12-22) dan dipakai di Aset-3. Palet dan larangan mengikuti `docs/ART_GUIDE.md`; ukuran file mengikuti manifest (`apps/client/src/assets/manifest.ts`).

## 1. Spesifikasi file

| Hal | Nilai |
|---|---|
| Hasil AI | **1024×1024**, PNG, **latar transparan** (atau latar polos satu warna yang dibuang saat pasca-produksi bila layanan tidak mendukung transparan) |
| File game | **64×64 (2×)**, PNG RGBA 8-bit, jangkar di tengah (32, 32); diperkecil dan dinormalisasi oleh script (`tools/render/src/png.ts`) |
| Ukuran di layar | ikon status kota **14 px**; ikon item dan HUD 24–32 px |
| Isi kanvas | satu objek di tengah, mengisi ±80% kanvas, sisa tepi ±10% kosong |
| Lokasi | `apps/client/public/assets/city/icons/`, `.../items/`, `.../hud/` (nama sesuai manifest) |

**Uji keterbacaan:** setiap ikon dilihat di 14 px dan 24 px di atas latar HUD gelap (#15130f) dan latar panel terang. Kalau bentuknya tidak bisa dibedakan dari ikon lain di 14 px, sederhanakan.

## 2. Blok gaya (tempel di AWAL setiap prompt)

```
Game UI icon, stylized semi-flat low-poly look matching an isometric post-volcanic
Indonesian ("Nusantara") strategy game. Single object centered, 3/4 view from slightly
above, soft light from the upper left, simple cel shading with 2-3 tones per surface,
thin dark outline (#15130f, about 3% of the icon width), bold readable silhouette,
minimal small details. Palette: volcanic ash brown #6f6253, basalt #4a4540,
warm tuff #8f826e, ember orange #e0702a / glow #ff8a2e, obsidian purple #5a4a7a,
moss green #6f8a4a, thatch brown #3b3028, cloth cream #b8ab92, sulfur yellow #c9b23a.
Transparent background, 1024x1024, object fills about 80% of the canvas.
```

## 3. Blok negatif (tempel di AKHIR setiap prompt, atau di kolom negative prompt)

```
No text, no letters, no numbers, no watermark, no signature, no frame, no border,
no background scene, no gradient background, no drop shadow onto the canvas,
no emoji style, no photorealism, no red cross, no red crescent, no religious symbols,
no national flags, no medieval European castle, no western barn or silo.
```

## 4. Isi per ikon

Prompt lengkap = **blok gaya** + **subjek** dari tabel di bawah + **blok negatif**.

### 4.1 Status kota (`city/icons/`, 14 px — paling sederhana, siluet tebal)

| Kunci | Subjek (tempel setelah blok gaya) | Warna utama | Hindari |
|---|---|---|---|
| `locked` | `a heavy padlock carved from dark basalt with an ember-orange keyhole` | basalt, aksen bara | gembok emas/perak mengilap |
| `construction` | `a stone-headed wooden hammer crossed with a wooden stake` | kayu, tufa | kunci inggris/alat modern |
| `buildable` | `a plus sign made of two glowing ember bars set on a small round basalt base` | bara, basalt | tanda tambah hijau ala aplikasi |
| `ruin` | `a broken stone pillar with a cracked top and a few fallen stones` | tufa, abu | tiang Yunani berukir |

### 4.2 Item (`items/`, 24–32 px)

| Kunci | Subjek | Warna utama | Hindari |
|---|---|---|---|
| `resource_food` | `a woven bamboo basket full of grain and root vegetables grown in ash soil` | tanah abu, lumut, krem | roti/gandum Eropa |
| `resource_obsidian` | `a cluster of sharp black-purple obsidian crystals` | obsidian | permata berkilau warna-warni |
| `resource_sulfur` | `a lump of bright yellow sulfur crystals on a small dark rock` | belerang, basalt | bubuk kuning datar |
| `resource_geothermal` | `a small stone vent releasing a plume of steam with an ember glow inside` | uap, bara | petir/listrik modern |
| `speedup_any` | `an hourglass with a basalt frame and glowing ember sand` | basalt, bara | jam dinding/jam tangan |
| `speedup_build` | `an hourglass with a basalt frame and ember sand, a small stone hammer leaning on it` | basalt, bara, kayu | — |
| `speedup_train` | `an hourglass with a basalt frame and ember sand, a short spear leaning on it` | basalt, bara, kayu | pedang Eropa |
| `speedup_heal` | `an hourglass with a basalt frame and ember sand, a three-leaf medicinal herb sprig leaning on it` | basalt, bara, hijau daun | palang/lambang medis |
| `chest_ash` | `a small wooden chest bound with dark iron, dusted with grey volcanic ash` | kayu, abu | peti emas bajak laut |
| `chest_ember` | `an ornate obsidian chest with glowing ember cracks along the lid` | obsidian, bara | — |
| `stamina` | `a small clay gourd bottle with a glowing ember-orange liquid and a leaf stopper` | tanah liat, bara | ramuan kaca laboratorium |

Varian ukuran ramuan (`stamina_s` / `stamina_m`) memakai ikon yang sama; kalau nanti dibedakan, ramuan sedang = dua botol.

### 4.3 HUD (`hud/`, 24 px)

| Kunci | Subjek | Warna utama | Hindari |
|---|---|---|---|
| `survivor` | `a hooded survivor's head and shoulders in a woven cloth hood, holding a small lantern` | krem, kayu, bara | wajah realistis, wajah orang terkenal |
| `market` | `a small market stall with a slanted cloth roof and a glowing ember brazier in front` | kain, bara | tanda mata uang ($, Rp) |
| `quest` | `a rolled palm-leaf manuscript (lontar) tied with cord, one end slightly open` | krem, kayu | gulungan perkamen Eropa bersegel lilin |

## 5. Pasca-produksi (dikerjakan di Aset-3)

1. Pilih satu hasil per ikon; semua ikon satu kelompok dibuat dalam satu sesi dengan blok gaya yang sama.
2. Buang latar (kalau belum transparan), potong ke objek + tepi 10%, perkecil ke 64×64 dengan filter berkualitas (Lanczos), lalu normalisasi PNG lewat script render (RGBA 8-bit, hanya IHDR/IDAT/IEND, piksel transparan RGB 0).
3. Uji keterbacaan (§1) dan uji aset client (`npm test -w @nusantarax/client`).
4. **Lisensi layanan AI:** sebelum dipakai, cek syarat layanan tentang hak pakai komersial hasil gambar. Kalau tidak jelas, ikon itu tidak dipakai. Catat layanan, tanggal, dan prompt di `docs/ASSET_CREDITS.md` (bagian ikon 2D).
5. Simpan prompt final per ikon di bagian baru dokumen ini agar ikon tambahan berikutnya bisa dibuat seragam.
