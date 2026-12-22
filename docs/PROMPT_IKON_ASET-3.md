# Prompt ikon Aset-3 — siap salin

> **TIDAK DIPAKAI (keputusan 2026-12-22):** ikon v1.1 dirender dengan Blender dan SVG lewat `npm run render:icons`, bukan layanan gambar AI. Lihat `docs/ART_GUIDE.md` §15 dan `docs/ASSET_PIPELINE.md` §5b. Isi, warna, dan larangan per ikon di sini tetap menjadi acuan bentuk.

18 prompt lengkap untuk ikon 2D v1.1. Setiap blok berdiri sendiri: salin satu blok, tempel ke layanan gambar AI, simpan hasilnya dengan nama yang tertulis. Disusun 2026-12-22 dari templat `docs/ICON_PROMPTS.md`; kalau keduanya berbeda, **ikuti dokumen ini**.

## 1. Aturan menyimpan

| Hal | Aturan |
|---|---|
| Ukuran | persegi 1:1, **1024×1024** (lebih besar boleh, minimal 512×512). Jangan diperkecil atau dipotong sendiri. |
| Format | **PNG** asli dari layanan. Bukan JPG, WebP, atau tangkapan layar. |
| Latar | **transparan**. Kalau layanan tidak bisa, lihat §2. |
| Folder | `C:\data\assets-src\ikon-ai\` dengan subfolder `items`, `city`, `hud` (di luar repo) |
| Nama file | persis seperti di tiap prompt, huruf kecil, garis bawah: `items\speedup_any.png` |
| Beberapa kandidat | tambah `_a`, `_b`, `_c`: `items\speedup_any_a.png`. Saya tampilkan semuanya di lembar kontak, lalu kamu memilih. |
| Catatan sumber | satu file `C:\data\assets-src\ikon-ai\SUMBER.txt`: nama layanan dan model, paket langganan, tanggal, tautan syarat layanan tentang hak pakai komersial |

**Jangan** menaruh file apa pun di `apps/client/public/`. Script yang membuang latar, memusatkan, memperkecil ke **64×64 PNG RGBA**, menormalisasi, dan memasangnya sebagai `<nama>@2x.png`.

**Lisensi:** ikon hanya dipakai kalau syarat layanan jelas mengizinkan pemakaian komersial. Cek ini **sebelum** membuat 18 gambar.

## 2. Kalau layanan tidak mendukung latar transparan

Ganti kalimat `fully transparent background (PNG with alpha)` di prompt dengan:

```
plain solid flat magenta background (#ff00ff) filling the whole canvas, no gradient, no magenta anywhere on the object
```

**Pengecualian: benda ungu memakai latar hijau.** Untuk `speedup_train`, `resource_obsidian`, dan `chest_ember`, magenta terlalu dekat dengan warna obsidian. Pakai kalimat ini:

```
plain solid flat green background (#00ff00) filling the whole canvas, no gradient, no green anywhere on the object
```

Nama file tetap sama. Script mengenali kedua warna latar dan membersihkan sisa warnanya di tepi benda. Pola kotak-kotak abu-abu yang ikut tergambar **bukan** transparan: buat ulang dengan latar magenta atau hijau.

## 3. Supaya seragam

1. Buat semua ikon dengan layanan dan model yang sama, sebisa mungkin dalam satu sesi.
2. Mulai dari **no. 1 (`speedup_any`)** sampai gayanya cocok. Lampirkan hasilnya sebagai gambar acuan untuk ikon berikutnya, dengan tambahan kalimat ini di depan prompt:

```
Use the attached image only as the style reference (same outline, shading, lighting and colors), and draw a different object:
```

3. Untuk no. 2–4, pakai kalimat ini sebagai gantinya, karena jam pasirnya harus sama persis:

```
Keep the hourglass from the attached image exactly the same (shape, size, colors, outline) and add the extra object described here:
```

4. Kecilkan tampilan gambar sampai seukuran huruf. Kalau bendanya tidak lagi terbaca, buat ulang dengan tambahan `simpler, fewer and larger shapes`.

## 4. Daftar periksa

| No | File | Isi |
|---|---|---|
| 1 | `items\speedup_any.png` | Percepatan umum |
| 2 | `items\speedup_build.png` | Percepatan bangun |
| 3 | `items\speedup_train.png` | Percepatan latih |
| 4 | `items\speedup_heal.png` | Percepatan rawat |
| 5 | `items\resource_food.png` | Pangan |
| 6 | `items\resource_obsidian.png` | Obsidian |
| 7 | `items\resource_sulfur.png` | Sulfur |
| 8 | `items\resource_geothermal.png` | Geotermal |
| 9 | `items\stamina.png` | Ramuan stamina |
| 10 | `items\chest_ash.png` | Peti Abu |
| 11 | `items\chest_ember.png` | Peti Bara |
| 12 | `city\locked.png` | Plot terkunci |
| 13 | `city\construction.png` | Sedang dibangun |
| 14 | `city\buildable.png` | Bisa dibangun |
| 15 | `city\ruin.png` | Reruntuhan |
| 16 | `hud\survivor.png` | Penyintas |
| 17 | `hud\market.png` | Pasar Bara |
| 18 | `hud\quest.png` | Misi |

## 5. Prompt

### Item (24–40 px, tampil di dalam bingkai BUNDAR)

**1. Percepatan umum** → simpan sebagai `items\speedup_any.png`

Warna utama: basalt, bara. Acuan gaya untuk ketiga percepatan lain.

```
Game UI icon for an isometric strategy game set in a post-volcanic Indonesian archipelago ("Nusantara"). Stylized low-poly, semi-flat look. One single object, centered, 3/4 view from slightly above. Soft light from the upper left, simple cel shading with 2-3 flat tones per surface. This icon is displayed at 24-40 pixels: bold readable silhouette, few details, dark outline (#15130f, about 3% of the icon width). Subject: an hourglass with a chunky dark basalt stone frame (#4a4540), two thick glass bulbs, and glowing ember-orange sand (#e0702a, highlight #ff8a2e), standing upright, alone. The whole object fits inside an invisible centered circle that is 85% of the canvas width, with nothing cropped. Square 1:1 image, 1024x1024, fully transparent background (PNG with alpha). No text, letters, numbers, watermark, frame, border, badge, background scene, ground plane, or shadow cast on the background. Not photorealistic, not emoji style. No crosses, crescents, religious symbols, flags, or currency symbols. No medieval European style.
```

**2. Percepatan bangun** → simpan sebagai `items\speedup_build.png`

Warna utama: basalt, bara, kayu. Lampirkan `speedup_any`; jam pasirnya harus sama.

```
Game UI icon for an isometric strategy game set in a post-volcanic Indonesian archipelago ("Nusantara"). Stylized low-poly, semi-flat look. One single object, centered, 3/4 view from slightly above. Soft light from the upper left, simple cel shading with 2-3 flat tones per surface. This icon is displayed at 24-40 pixels: bold readable silhouette, few details, dark outline (#15130f, about 3% of the icon width). Subject: an hourglass with a chunky dark basalt stone frame (#4a4540), two thick glass bulbs, and glowing ember-orange sand (#e0702a, highlight #ff8a2e), standing upright, with one large stone-headed wooden hammer (wood #6b5038, stone #8f826e) leaning against its right side. The whole object fits inside an invisible centered circle that is 85% of the canvas width, with nothing cropped. Square 1:1 image, 1024x1024, fully transparent background (PNG with alpha). No text, letters, numbers, watermark, frame, border, badge, background scene, ground plane, or shadow cast on the background. Not photorealistic, not emoji style. No crosses, crescents, religious symbols, flags, or currency symbols. No medieval European style.
```

**3. Percepatan latih** → simpan sebagai `items\speedup_train.png`

Warna utama: basalt, bara, ungu. Lampirkan `speedup_any`. Tanpa dukungan transparan: latar **hijau** (§2).

```
Game UI icon for an isometric strategy game set in a post-volcanic Indonesian archipelago ("Nusantara"). Stylized low-poly, semi-flat look. One single object, centered, 3/4 view from slightly above. Soft light from the upper left, simple cel shading with 2-3 flat tones per surface. This icon is displayed at 24-40 pixels: bold readable silhouette, few details, dark outline (#15130f, about 3% of the icon width). Subject: an hourglass with a chunky dark basalt stone frame (#4a4540), two thick glass bulbs, and glowing ember-orange sand (#e0702a, highlight #ff8a2e), standing upright, with one short wooden spear with a broad obsidian-purple tip (#5a4a7a) leaning diagonally against its right side. The whole object fits inside an invisible centered circle that is 85% of the canvas width, with nothing cropped. Square 1:1 image, 1024x1024, fully transparent background (PNG with alpha). No text, letters, numbers, watermark, frame, border, badge, background scene, ground plane, or shadow cast on the background. Not photorealistic, not emoji style. No crosses, crescents, religious symbols, flags, or currency symbols. No medieval European style.
```

**4. Percepatan rawat** → simpan sebagai `items\speedup_heal.png`

Warna utama: basalt, bara, hijau daun. Lampirkan `speedup_any`. Tidak boleh ada palang atau lambang medis.

```
Game UI icon for an isometric strategy game set in a post-volcanic Indonesian archipelago ("Nusantara"). Stylized low-poly, semi-flat look. One single object, centered, 3/4 view from slightly above. Soft light from the upper left, simple cel shading with 2-3 flat tones per surface. This icon is displayed at 24-40 pixels: bold readable silhouette, few details, dark outline (#15130f, about 3% of the icon width). Subject: an hourglass with a chunky dark basalt stone frame (#4a4540), two thick glass bulbs, and glowing ember-orange sand (#e0702a, highlight #ff8a2e), standing upright, with one large three-leaf medicinal herb sprig (leaf green #5f9a4e) in front of its lower right side. The whole object fits inside an invisible centered circle that is 85% of the canvas width, with nothing cropped. Square 1:1 image, 1024x1024, fully transparent background (PNG with alpha). No text, letters, numbers, watermark, frame, border, badge, background scene, ground plane, or shadow cast on the background. Not photorealistic, not emoji style. No crosses, crescents, religious symbols, flags, or currency symbols. No medieval European style.
```

**5. Pangan** → simpan sebagai `items\resource_food.png`

Warna utama: krem, kayu, lumut. Bukan roti, apel, atau gandum Eropa.

```
Game UI icon for an isometric strategy game set in a post-volcanic Indonesian archipelago ("Nusantara"). Stylized low-poly, semi-flat look. One single object, centered, 3/4 view from slightly above. Soft light from the upper left, simple cel shading with 2-3 flat tones per surface. This icon is displayed at 24-40 pixels: bold readable silhouette, few details, dark outline (#15130f, about 3% of the icon width). Subject: a round woven bamboo basket (#b8ab92 and #6b5038) heaped with pale grain and two large purple-brown root vegetables with short moss-green leaves (#6f8a4a). The whole object fits inside an invisible centered circle that is 85% of the canvas width, with nothing cropped. Square 1:1 image, 1024x1024, fully transparent background (PNG with alpha). No text, letters, numbers, watermark, frame, border, badge, background scene, ground plane, or shadow cast on the background. Not photorealistic, not emoji style. No crosses, crescents, religious symbols, flags, or currency symbols. No medieval European style.
```

**6. Obsidian** → simpan sebagai `items\resource_obsidian.png`

Warna utama: obsidian. Bukan permata berpotongan berlian. Tanpa dukungan transparan: latar **hijau** (§2).

```
Game UI icon for an isometric strategy game set in a post-volcanic Indonesian archipelago ("Nusantara"). Stylized low-poly, semi-flat look. One single object, centered, 3/4 view from slightly above. Soft light from the upper left, simple cel shading with 2-3 flat tones per surface. This icon is displayed at 24-40 pixels: bold readable silhouette, few details, dark outline (#15130f, about 3% of the icon width). Subject: a cluster of three thick, sharp obsidian crystals in dark purple (#5a4a7a, shadows #3a2f52, one pale violet edge highlight), the middle one tallest. The whole object fits inside an invisible centered circle that is 85% of the canvas width, with nothing cropped. Square 1:1 image, 1024x1024, fully transparent background (PNG with alpha). No text, letters, numbers, watermark, frame, border, badge, background scene, ground plane, or shadow cast on the background. Not photorealistic, not emoji style. No crosses, crescents, religious symbols, flags, or currency symbols. No medieval European style.
```

**7. Sulfur** → simpan sebagai `items\resource_sulfur.png`

Warna utama: belerang, basalt. Harus beda siluet dari Obsidian: bulat dan rendah.

```
Game UI icon for an isometric strategy game set in a post-volcanic Indonesian archipelago ("Nusantara"). Stylized low-poly, semi-flat look. One single object, centered, 3/4 view from slightly above. Soft light from the upper left, simple cel shading with 2-3 flat tones per surface. This icon is displayed at 24-40 pixels: bold readable silhouette, few details, dark outline (#15130f, about 3% of the icon width). Subject: a chunky lump of angular sulfur-yellow crystals (#c9b23a, shadows #8f7d24) sitting on a small dark basalt rock (#4a4540). The whole object fits inside an invisible centered circle that is 85% of the canvas width, with nothing cropped. Square 1:1 image, 1024x1024, fully transparent background (PNG with alpha). No text, letters, numbers, watermark, frame, border, badge, background scene, ground plane, or shadow cast on the background. Not photorealistic, not emoji style. No crosses, crescents, religious symbols, flags, or currency symbols. No medieval European style.
```

**8. Geotermal** → simpan sebagai `items\resource_geothermal.png`

Warna utama: uap, bara. Bukan petir, api unggun, atau gunung.

```
Game UI icon for an isometric strategy game set in a post-volcanic Indonesian archipelago ("Nusantara"). Stylized low-poly, semi-flat look. One single object, centered, 3/4 view from slightly above. Soft light from the upper left, simple cel shading with 2-3 flat tones per surface. This icon is displayed at 24-40 pixels: bold readable silhouette, few details, dark outline (#15130f, about 3% of the icon width). Subject: a low dark basalt rock vent (#4a4540) glowing ember orange inside (#ff8a2e), with one thick rounded plume of pale steam (#c9c4bb) rising from it. The whole object fits inside an invisible centered circle that is 85% of the canvas width, with nothing cropped. Square 1:1 image, 1024x1024, fully transparent background (PNG with alpha). No text, letters, numbers, watermark, frame, border, badge, background scene, ground plane, or shadow cast on the background. Not photorealistic, not emoji style. No crosses, crescents, religious symbols, flags, or currency symbols. No medieval European style.
```

**9. Ramuan stamina** → simpan sebagai `items\stamina.png`

Warna utama: tanah liat, bara. Bukan botol kaca laboratorium.

```
Game UI icon for an isometric strategy game set in a post-volcanic Indonesian archipelago ("Nusantara"). Stylized low-poly, semi-flat look. One single object, centered, 3/4 view from slightly above. Soft light from the upper left, simple cel shading with 2-3 flat tones per surface. This icon is displayed at 24-40 pixels: bold readable silhouette, few details, dark outline (#15130f, about 3% of the icon width). Subject: a small round-bellied brown clay gourd bottle (#6f6253) with a wide neck, closed by a folded green leaf stopper (#6f8a4a), and one large glowing ember-orange band of liquid (#ff8a2e) visible through its side. The whole object fits inside an invisible centered circle that is 85% of the canvas width, with nothing cropped. Square 1:1 image, 1024x1024, fully transparent background (PNG with alpha). No text, letters, numbers, watermark, frame, border, badge, background scene, ground plane, or shadow cast on the background. Not photorealistic, not emoji style. No crosses, crescents, religious symbols, flags, or currency symbols. No medieval European style.
```

**10. Peti Abu** → simpan sebagai `items\chest_ash.png`

Warna utama: kayu, abu. Tanpa cahaya, supaya beda dari Peti Bara.

```
Game UI icon for an isometric strategy game set in a post-volcanic Indonesian archipelago ("Nusantara"). Stylized low-poly, semi-flat look. One single object, centered, 3/4 view from slightly above. Soft light from the upper left, simple cel shading with 2-3 flat tones per surface. This icon is displayed at 24-40 pixels: bold readable silhouette, few details, dark outline (#15130f, about 3% of the icon width). Subject: a small closed wooden chest (#6b5038) with two dark iron bands (#4a4540), its lid covered by a thick layer of grey-brown volcanic ash (#8a7c69). The whole object fits inside an invisible centered circle that is 85% of the canvas width, with nothing cropped. Square 1:1 image, 1024x1024, fully transparent background (PNG with alpha). No text, letters, numbers, watermark, frame, border, badge, background scene, ground plane, or shadow cast on the background. Not photorealistic, not emoji style. No crosses, crescents, religious symbols, flags, or currency symbols. No medieval European style.
```

**11. Peti Bara** → simpan sebagai `items\chest_ember.png`

Warna utama: obsidian, bara. Lampirkan `chest_ash`; bentuk petinya boleh mirip, warnanya harus jelas beda. Tanpa dukungan transparan: latar **hijau** (§2).

```
Game UI icon for an isometric strategy game set in a post-volcanic Indonesian archipelago ("Nusantara"). Stylized low-poly, semi-flat look. One single object, centered, 3/4 view from slightly above. Soft light from the upper left, simple cel shading with 2-3 flat tones per surface. This icon is displayed at 24-40 pixels: bold readable silhouette, few details, dark outline (#15130f, about 3% of the icon width). Subject: a closed ornate chest made of dark purple obsidian (#5a4a7a, #2c2638), slightly taller than wide, with a few thick glowing ember-orange cracks (#ff8a2e) across the lid and a glowing seam under the lid. The whole object fits inside an invisible centered circle that is 85% of the canvas width, with nothing cropped. Square 1:1 image, 1024x1024, fully transparent background (PNG with alpha). No text, letters, numbers, watermark, frame, border, badge, background scene, ground plane, or shadow cast on the background. Not photorealistic, not emoji style. No crosses, crescents, religious symbols, flags, or currency symbols. No medieval European style.
```

### Status kota (14 px, paling sederhana)

**12. Plot terkunci** → simpan sebagai `city\locked.png`

Warna utama: tufa, bara. Bukan emas atau perak mengilap.

```
Game UI icon for an isometric strategy game set in a post-volcanic Indonesian archipelago ("Nusantara"). Stylized low-poly, semi-flat look. One single object, centered, straight front view. Soft light from the upper left, simple cel shading with 2-3 flat tones per surface. This icon is displayed at only 14 pixels: use very few, very large shapes, no small details, and a thick dark outline (#15130f, about 6% of the icon width). Subject: a heavy closed padlock carved from basalt stone (#8f826e body, #4a4540 shackle) with one large ember-orange keyhole (#e0702a). The whole object fits inside an invisible centered circle that is 85% of the canvas width, with nothing cropped. Square 1:1 image, 1024x1024, fully transparent background (PNG with alpha). No text, letters, numbers, watermark, frame, border, badge, background scene, ground plane, or shadow cast on the background. Not photorealistic, not emoji style. No crosses, crescents, religious symbols, flags, or currency symbols. No medieval European style.
```

**13. Sedang dibangun** → simpan sebagai `city\construction.png`

Warna utama: kayu, tufa. Satu palu saja; bukan kunci inggris atau helm.

```
Game UI icon for an isometric strategy game set in a post-volcanic Indonesian archipelago ("Nusantara"). Stylized low-poly, semi-flat look. One single object, centered, 3/4 view from slightly above. Soft light from the upper left, simple cel shading with 2-3 flat tones per surface. This icon is displayed at only 14 pixels: use very few, very large shapes, no small details, and a thick dark outline (#15130f, about 6% of the icon width). Subject: one large hammer with a pale stone head (#b8ab92) and a brown wooden handle (#8a6a48), placed diagonally from lower left to upper right. The whole object fits inside an invisible centered circle that is 85% of the canvas width, with nothing cropped. Square 1:1 image, 1024x1024, fully transparent background (PNG with alpha). No text, letters, numbers, watermark, frame, border, badge, background scene, ground plane, or shadow cast on the background. Not photorealistic, not emoji style. No crosses, crescents, religious symbols, flags, or currency symbols. No medieval European style.
```

**14. Bisa dibangun** → simpan sebagai `city\buildable.png`

Warna utama: bara. Kedua lengan sama panjang; tidak berwarna merah dan tidak putih, supaya tidak terbaca sebagai palang medis.

```
Game UI icon for an isometric strategy game set in a post-volcanic Indonesian archipelago ("Nusantara"). Stylized low-poly, semi-flat look. One single object, centered, straight front view. Soft light from the upper left, simple cel shading with 2-3 flat tones per surface. This icon is displayed at only 14 pixels: use very few, very large shapes, no small details, and a thick dark outline (#15130f, about 6% of the icon width). Subject: a very thick plus sign carved from stone, filled with bright ember orange (#ff8a2e) with a dark basalt rim (#4a4540). The whole object fits inside an invisible centered circle that is 85% of the canvas width, with nothing cropped. Square 1:1 image, 1024x1024, fully transparent background (PNG with alpha). No text, letters, numbers, watermark, frame, border, badge, background scene, ground plane, or shadow cast on the background. Not photorealistic, not emoji style. Not a medical cross. No crescents, religious symbols, flags, or currency symbols. No medieval European style.
```

**15. Reruntuhan** → simpan sebagai `city\ruin.png`

Warna utama: tufa. Bukan tiang Yunani beralur.

```
Game UI icon for an isometric strategy game set in a post-volcanic Indonesian archipelago ("Nusantara"). Stylized low-poly, semi-flat look. One single object, centered, 3/4 view from slightly above. Soft light from the upper left, simple cel shading with 2-3 flat tones per surface. This icon is displayed at only 14 pixels: use very few, very large shapes, no small details, and a thick dark outline (#15130f, about 6% of the icon width). Subject: one short broken stone pillar (#b8ab92, shadows #8f826e) with a jagged diagonal top and two large fallen stone blocks at its base. The whole object fits inside an invisible centered circle that is 85% of the canvas width, with nothing cropped. Square 1:1 image, 1024x1024, fully transparent background (PNG with alpha). No text, letters, numbers, watermark, frame, border, badge, background scene, ground plane, or shadow cast on the background. Not photorealistic, not emoji style. No crosses, crescents, religious symbols, flags, or currency symbols. No medieval European style.
```

### HUD (16–20 px)

**16. Penyintas** → simpan sebagai `hud\survivor.png`

Warna utama: krem, bara. Tanpa wajah.

```
Game UI icon for an isometric strategy game set in a post-volcanic Indonesian archipelago ("Nusantara"). Stylized low-poly, semi-flat look. One single object, centered, 3/4 view from slightly above. Soft light from the upper left, simple cel shading with 2-3 flat tones per surface. This icon is displayed at only 16-20 pixels: use few, large shapes, minimal details, and a thick dark outline (#15130f, about 5% of the icon width). Subject: the head and shoulders of a survivor wearing a large cream woven cloth hood (#b8ab92), the face a simple dark shadow with no facial features, with one glowing ember-orange lantern (#ff8a2e) held at chest height. The whole object fits inside an invisible centered circle that is 85% of the canvas width, with nothing cropped. Square 1:1 image, 1024x1024, fully transparent background (PNG with alpha). No text, letters, numbers, watermark, frame, border, badge, background scene, ground plane, or shadow cast on the background. Not photorealistic, not emoji style. No crosses, crescents, religious symbols, flags, or currency symbols. No medieval European style.
```

**17. Pasar Bara** → simpan sebagai `hud\market.png`

Warna utama: bara, kayu. Tanpa koin.

```
Game UI icon for an isometric strategy game set in a post-volcanic Indonesian archipelago ("Nusantara"). Stylized low-poly, semi-flat look. One single object, centered, 3/4 view from slightly above. Soft light from the upper left, simple cel shading with 2-3 flat tones per surface. This icon is displayed at only 16-20 pixels: use few, large shapes, minimal details, and a thick dark outline (#15130f, about 5% of the icon width). Subject: a small market stall with one large slanted ember-orange cloth awning (#e0702a) on two wooden posts (#6b5038) and a simple wooden counter below. The whole object fits inside an invisible centered circle that is 85% of the canvas width, with nothing cropped. Square 1:1 image, 1024x1024, fully transparent background (PNG with alpha). No text, letters, numbers, watermark, frame, border, badge, background scene, ground plane, or shadow cast on the background. Not photorealistic, not emoji style. No crosses, crescents, religious symbols, flags, or currency symbols. No medieval European style.
```

**18. Misi** → simpan sebagai `hud\quest.png`

Warna utama: krem, bara. Bukan gulungan perkamen bersegel lilin.

```
Game UI icon for an isometric strategy game set in a post-volcanic Indonesian archipelago ("Nusantara"). Stylized low-poly, semi-flat look. One single object, centered, 3/4 view from slightly above. Soft light from the upper left, simple cel shading with 2-3 flat tones per surface. This icon is displayed at only 16-20 pixels: use few, large shapes, minimal details, and a thick dark outline (#15130f, about 5% of the icon width). Subject: one thick rolled palm-leaf manuscript (lontar) in pale cream (#d8cbb0), tied in the middle with a wide ember-orange cord (#e0702a), placed diagonally, one end slightly unrolled. The whole object fits inside an invisible centered circle that is 85% of the canvas width, with nothing cropped. Square 1:1 image, 1024x1024, fully transparent background (PNG with alpha). No text, letters, numbers, watermark, frame, border, badge, background scene, ground plane, or shadow cast on the background. Not photorealistic, not emoji style. No crosses, crescents, religious symbols, flags, or currency symbols. No medieval European style.
```
