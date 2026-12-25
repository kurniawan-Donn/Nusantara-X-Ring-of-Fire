# Rencana v1.2: Peta dunia

Status: **diperbarui 2026-12-25** dengan keputusan Anda. Belum ada kode, config, atau GDD yang diubah.

Isi lengkap peta, wilayah, relokasi, dan bonus ada di `docs/RANCANGAN_V1.2.md` ("rancangan"), sudah dicocokkan 2026-12-25 (§7). Jika berbeda, §1 di sini yang berlaku. Butir bertanda **[usulan]** di rancangan belum diputuskan dan ditanyakan di fase yang disebut (§5). Bagian 12 rancangan tidak dikerjakan di v1.2.

## 1. Keputusan (2026-12-25)

| # | Keputusan |
|---|---|
| 1 | Peta 288×288 petak, 7 tingkat |
| 2 | Gelar Datu dan buff-nya bertahan sampai ibu kota berikutnya ditetapkan **(v1.5)** |
| 3 | Gerbang penempatan dipakai. **(v1.5)** Saat reset musim, gerbang tingkat 4–6 tertutup lagi, kota di sana dipindah ke tingkat 2–3 (jika penuh, ke tingkat 1), dan pemiliknya mendapat satu relokasi terarah gratis |
| 4 | Batas 5 wilayah dan syarat tingkat sudah berlaku di v1.2 |
| 5 | Bonus Maritim baru dipakai sebagai pengganti sementara: biaya Pasar −3 poin persentase, kapasitas angkut +15%, jeda relokasi −25% (rancangan §10) |
| 6 | Batas aliansi tetap 20 anggota, ditinjau di v1.5 |
| a | Perisai pemula 72 jam **waktu game**, tanpa syarat Markas 6. Berakhir lebih awal hanya kalau pemain menyerang kota pemain, menyerang atau menggarnisun benteng pemain, menyerang march pengumpul, atau mengintai kota pemain |
| b | Kecepatan march tetap 4 petak per menit game |
| c | March bergerak lurus; pengali medan berlaku sepanjang garis. Lava dan danau boleh dilintasi dengan pengali 0,5 |
| d | "Pura Kawah" menjadi **"Balai Kawah"**. Tempat ibadah tidak dipakai sebagai benteng |
| e | Perisai setelah kalah lebih lama dari 30 menit, ditambah batas selisih Markas. Angka di §3 disetujui |
| f | Ibu kota, gelar Datu, siklus dan reset musim, pemindahan kota akhir musim, dan relokasi gratisnya pindah ke **v1.5** |
| g | Di v1.2 Kaldera Tambora (tingkat 7) tampil di peta tetapi tertutup. Tingkat 1–6 terbuka |
| h | Gerbang penempatan di v1.2: tingkat 1–3 untuk semua, tingkat 4–6 mulai Markas 6, tingkat 7 tidak ada. Tanpa jadwal |
| i | Kaldera Tambora boleh dilintasi march, tetapi tidak bisa menjadi tujuan |
| j | Tidak ada laut di dalam peta baru. Aturan laut dan dermaga dihapus |
| k | Kota lama pindah ke tingkat 1–2 lewat penempatan per sektor. Garnisun dipulangkan dulu, benteng lama dihapus, dan benteng baru mulai netral. Setiap kota lama mendapat perisai pemula 72 jam saat dipindah |
| l | Penempatan kota baru: tingkat 1–2 di semua sektor sampai 40%, putaran kedua sampai 60%, lalu tingkat 3 sampai 60%. Kalau semua penuh, pendaftaran ditolak dengan pesan yang jelas |

## 2. Waktu tempuh (kecepatan 4 petak per menit)

Sekali jalan, waktu game. Rumus: `jarak ÷ (4 × kecepatan unit × pengali medan)`. Unit paling lambat menentukan. Jarak = garis lurus.

| Jarak (petak) | Contoh di peta 288×288 | Infanteri, dataran (×1,0) | Infanteri, hutan mati (×0,8) | Infanteri, vulkanik (×0,7) | Artileri, dataran | Kendaraan, dataran | Pengintai, dataran |
|---|---|---|---|---|---|---|---|
| 10 | kamp atau titik terdekat | 3 m | 3 m | 4 m | 3 m | 2 m | 1 m |
| 20 | hampir selebar satu wilayah (24) | 5 m | 6 m | 7 m | 6 m | 4 m | 3 m |
| 40 | wilayah sebelah | 10 m | 13 m | 14 m | 11 m | 8 m | 5 m |
| 72 | seperempat lebar peta | 18 m | 23 m | 26 m | 20 m | 15 m | 9 m |
| 100 | | 25 m | 31 m | 36 m | 28 m | 21 m | 13 m |
| 144 | tengah sisi ke pusat (v1.5) | 36 m | 45 m | 51 m | 40 m | 30 m | 18 m |
| 204 | sudut ke pusat (v1.5) | 51 m | 1 j 4 m | 1 j 13 m | 57 m | 43 m | 26 m |
| 288 | sisi ke sisi | 1 j 12 m | 1 j 30 m | 1 j 43 m | 1 j 20 m | 1 j 0 m | 36 m |
| 407 | sudut ke sudut | 1 j 42 m | 2 j 7 m | 2 j 25 m | 1 j 53 m | 1 j 25 m | 51 m |

- **Klan Penjaga Bara:** march yang seluruhnya Infanteri memakai kolom dataran di medan vulkanik. Dari tengah sisi ke pusat lewat medan vulkanik penuh: 36 menit, faksi lain 51 menit. Kalau dicampur Artileri, Artileri tetap terkena penalti, sama seperti aturan sekarang.
- **Kumpul, kamp, dan stamina:** kecepatan per petak tidak berubah. Supaya keseimbangannya benar-benar tetap, jarak rata-rata dari kota ke titik dan kamp terdekat juga harus tetap. Kepadatan objek diperiksa di 12B.
- **Catatan untuk v1.5:** pemain di tepi butuh 36–73 menit sekali jalan ke pusat. Jendela perebutan ibu kota sebaiknya lebih lama dari itu.
- **Lava dan danau:** boleh dilintasi dengan pengali 0,5 (sekarang 0). Petaknya tetap tidak bisa ditempati kota atau objek.
- **Kaldera Tambora:** boleh dilintasi. Pengali medannya belum ditentukan (§5).

## 3. Perisai dan batas serangan (disetujui)

Semua angka adalah waktu game lewat `scaleDuration`. Perilakunya diuji di 12D.

| Aturan | Angka |
|---|---|
| Perisai pemula | **72 jam** |
| Perisai setelah kota kalah bertahan | **8 jam** |
| Kalah lagi dalam 24 jam setelah perisai itu habis | **24 jam** |
| Berhasil bertahan | tanpa perisai |
| Perisai harian | **8 jam**, gratis sekali per hari game, dinyalakan manual |
| Item perisai | **8 jam** dan **24 jam**, langka |
| Jeda | **2 jam** setelah perisai habis sebelum perisai harian atau item bisa dipakai; tidak berlaku untuk perisai setelah kalah |
| Kota yang boleh diserang | Markas target **≥ Markas penyerang − 2**; menyerang ke atas bebas |
| Pengecualian balasan | target yang menyerang kota Anda dalam 24 jam terakhir boleh dibalas berapa pun selisihnya |
| Batas selisih berlaku untuk | kota saja; benteng dan titik sumber daya tidak dibatasi |

- **Mengapa 8 jam:** cukup untuk satu malam. Dengan perisai 30 menit, sebuah kota secara teori bisa kalah 48 kali sehari. Dengan aturan ini, urutan terburuk adalah kalah di jam 0, 8, lalu 32, dan sesudahnya paling sering sekali per 24 jam.
- **Serangan beruntun:** march yang tiba setelah perisai aktif batal dan pulang, seperti aturan sekarang. Satu aliansi tidak bisa menjarah kota yang sama lima kali berturut-turut.
- **Kapan perisai berakhir lebih awal:** satu aturan untuk semua jenis perisai, diperiksa saat march dikirim.

| Tindakan pemain berperisai | Perisai |
|---|---|
| Menyerang kota pemain | berakhir |
| Menyerang benteng milik pemain | berakhir |
| Menyerang march pengumpul | berakhir |
| Mengintai kota pemain | berakhir **(baru; sekarang tidak)** |
| Menyerang kamp atau benteng NPC, mengumpulkan, relokasi, mengintai selain kota pemain | tetap |
| Menggarnisun benteng pemain, termasuk milik aliansi sendiri | berakhir **(baru; sekarang tidak)** |

- **Peringatan di layar:** panel kirim march harus memberi tahu sebelum tindakan itu mengakhiri perisai, termasuk untuk intai dan garnisun.
- **Tidak ada zona aman:** `pvpSafeZones` dihapus. Perisai melindungi kota saja; march di peta tetap bisa diserang.
- **Mengapa selisih 2:** Markas 10 hanya bisa menyerang Markas 8–10. Selisih 3 membuka Markas 7. Selisih 1 bisa membuat target terlalu sedikit selama pemain masih sedikit.
- **Diperiksa saat march dikirim,** jadi penyerang yang naik level di jalan tidak batal.
- **Akibat di layar:** level Markas kota lain harus terlihat di peta. Sekarang server tidak mengirimnya. Kalau hanya muncul sebagai alasan penolakan, pemain tetap bisa menebaknya.
- **Celah yang harus diuji:** pemain meminta teman di aliansi lain mengalahkannya demi perisai gratis. Usulan awal: diterima dulu, karena perisai habis begitu ia menyerang.

## 4. Pembagian fase

| Fase | Isi | Selesai jika |
|---|---|---|
| **12A** Prototipe beban | 750 kota di dunia uji 288×288, simulasi klien, pengukuran, keputusan lanjut atau tidak | Syarat lulus di §6 terpenuhi, atau Anda memilih jalan keluar dari tangga gagal |
| **12B** Peta dan aturan ruang | Generator 288×288 (12×12 blok, 140 wilayah + Kaldera Tambora), nama wilayah, graf ketetanggaan, titik dan kamp per tingkat, area letusan, penempatan per sektor, gerbang penempatan (Markas 6), march lurus dengan pengali medan, bonus Maritim untuk Pasar dan angkut, tujuan misi Bab 4 (wilayah tingkat 3+), pemindahan dunia lama (rancangan §11) | 750 kota muat menurut urutan penempatan; tingkat 1–3 cukup untuk reset v1.5; jarak ke titik dan kamp terdekat setara sekarang; dunia lama pindah di salinan database tanpa pasukan hilang |
| **12C** Tampilan peta | Render peta besar, garis grid tidak menonjol, zoom jauh, mini-map, garis march lurus, kabut, batas dan nama wilayah, 140 benteng yang selalu terlihat, Kaldera Tambora dengan tanda tertutup | 60 FPS dengan 750 kota di Chrome; dua bahasa |
| **12D** Perisai, serangan, relokasi | Semua perisai di §3 (termasuk 72 jam untuk kota lama saat dipindah), selisih Markas, balasan, level Markas di peta, peringatan sebelum perisai berakhir; relokasi pemula, acak, dan terarah (rancangan §9), jeda relokasi Maritim, migrasi Lombok → Sumbawa dihapus | Test aturan lulus; simulasi serangan berulang sesuai §3; relokasi ditolak dengan alasan yang jelas |
| **12E** Benteng dan wilayah | Enam jenis benteng, garnisun NPC per tingkat, batas 5 wilayah per aliansi, syarat tingkat (dicek saat kirim dan tiba), buff per tingkat, kabut wilayah untuk seluruh anggota, relokasi aliansi | Dua aliansi bot merebut wilayah sampai batas; syarat tingkat menolak dengan alasan yang jelas |
| **12F** Aset peta | Medan per tema tingkat, enam jenis benteng termasuk Balai Kawah, dan Kaldera Tambora yang tertutup menggantikan placeholder | Semua aset lewat manifest; Anda menyetujui lembar kontak; 60 FPS tetap terpenuhi |
| **12G** Balancing dan bot | Bot memakai aturan baru, simulasi tingkat dan wilayah, penalti produksi letusan −50%, sumber item perisai dan relokasi, studi Markas 10 dari TODO, teks misi yang menyebut wilayah | Angka v1.2 dikunci bersama Anda |
| **12H** Penutup | Ulangi uji beban 12A dengan game yang sebenarnya, sesi bermain, FPS, dokumen, rilis v1.2.0 | Syarat lulus 12A tetap terpenuhi |

**Urutan:** 12A → 12B → 12C dan 12D (boleh ditukar) → 12E → 12F → 12G → 12H. Fase 12B berhenti sekali di tengah, setelah generator, supaya bentuk peta bisa dinilai sebelum server diubah.

**Aset peta:** 12B–12E memakai placeholder. 12F dikerjakan setelah 12E, saat jenis benteng sudah pasti.

**Pindah ke v1.5** (bersama rally dan sistem benteng baru):
- perebutan ibu kota di Kaldera Tambora, gelar Datu dan buff-nya;
- siklus dan reset musim, termasuk gerbang tingkat 4–6 yang tertutup lagi;
- pemindahan kota tingkat 4–6 ke tingkat 2–3 (jika penuh, ke tingkat 1) dan satu relokasi terarah gratis.

Catatan untuk rancangan v1.5:
- Pemindahan kota, pemulangan garnisun dan march, dan penutupan gerbang harus terjadi dalam satu kejadian yang idempoten, tanpa pasukan hilang.
- Tingkat 1–3 harus cukup untuk menampung seluruh kota tingkat 4–6; tingkat 2–3 diisi dulu. **Kapasitasnya tetap dihitung di 12B**, supaya peta tidak perlu dibuat ulang di v1.5.

**Perkiraan kapasitas** (angka rancangan §5: 55% petak bisa ditempati, 25 petak per kota; dihitung ulang di 12B):

| Tingkat | Wilayah | Petak | Perkiraan kota |
|---|---|---|---|
| 1–2 | 80 | 46.080 | ±1.010 |
| 2–3 | 64 | 36.864 | ±810 |
| 4–6 | 32 | 18.432 | ±405 |

- Reset v1.5: tingkat 2–3 cukup bahkan kalau semua 750 kota ada di sana (sisa ±8%), dan tingkat 1 menjadi cadangan.

Kapasitas menurut urutan penempatan (keputusan l):

| Putaran | Tambahan | Jumlah kota |
|---|---|---|
| Tingkat 1–2 sampai 40% | ±405 | ±405 |
| Tingkat 1–2 sampai 60% | ±205 | ±610 |
| Tingkat 3 sampai 60% | ±210 | ±820 |

Target 750 muat dengan sisa ±9%. Kota yang relokasi sendiri ke tingkat 4–6 mengosongkan tempat lagi. Angka sebenarnya diukur di 12B; kalau hasilnya di bawah 750, laporkan sebelum lanjut.

**Penolakan saat penuh:** kota baru ditempatkan saat pemain memilih faksi, bukan saat mendaftar. Jadi kapasitas dicek saat pendaftaran dan sekali lagi saat memilih faksi, supaya akun yang sudah dibuat tidak gagal tanpa penjelasan.

## 5. Yang harus diputuskan

Tanda (R) = butir **[usulan]** atau "belum diputuskan" di rancangan. Yang lain ditemukan saat mencocokkan. Semuanya ditanyakan di awal fase yang disebut; tidak ada yang dianggap final.

**12B:**
1. (R) Daftar nama wilayah.
2. (R) Level kamp dan titik untuk tingkat 2–5.
3. (R) Radius kabut jalur 4 petak (sekarang 3).
4. Pengali medan Kaldera Tambora untuk march yang melintas.
5. Bentuk area letusan: lingkaran seperti sekarang, atau mengikuti blok tingkat 5–6? Apakah march yang melintasi kaldera ikut terkena?

**12D:**
1. Apakah jeda 2 jam juga berlaku kalau perisai berakhir karena pemain menyerang?
2. Jeda relokasi −25% untuk Maritim: jeda umum 6 jam, jeda acak 24 jam, atau keduanya?
3. Sumber dan kelangkaan item perisai dan Batu Penunjuk. Angkanya dikunci di 12G.

**12E:**
1. (R) Aturan melepas wilayah.
2. (R) Apakah wilayah harus bertetangga dengan wilayah sendiri?
3. (R) Isi dan angka buff per tingkat.
4. Batas 5 wilayah: dicek saat kirim, saat tiba, atau keduanya seperti syarat tingkat?
5. Relokasi aliansi ke tingkat 4–6: apakah syarat Markas 6 tetap berlaku? Sumber Panji Aliansi?

Tidak ada butir di atas yang menahan 12A.

## 6. Prompt Fase 12A

Sesi baru, TIME_SCALE 1. Salin seluruh blok.

```
Baca CLAUDE.md, docs/RENCANA_V1.2.md, dan docs/LAPORAN_BERMAIN_11F.md (bagian Performa). Kita kerjakan Fase 12A: prototipe beban server dengan 750 kota di peta 288×288.

Tujuan: menjawab satu pertanyaan sebelum fitur v1.2 dibangun: sanggupkah arsitektur sekarang (satu proses Node, SQLite, tick 1 detik) menjalankan 750 kota? Ini pengukuran, bukan fitur.

ATURAN
- Kerja di branch proto/12a-beban. Perubahan dunia di branch itu tidak digabung ke main. Yang boleh diusulkan untuk digabung: alat uji beban, metrik, dan perbaikan performa yang tidak mengubah hasil game.
- dev.db dan akun dony tidak disentuh. Server uji memakai port lain dan DATABASE_URL eksplisit ke folder sementara. Cetak dan periksa jalurnya sebelum start. Alat seed menolak dev.db.
- Jangan pindah ke PostgreSQL, jangan mengubah angka game, jangan membuat 7 tingkat, aturan benteng baru, atau tampilan client. Benteng hanya ditambah sebagai data uji.
- Tanpa dependensi besar baru.

KERJAKAN
1. Dunia uji 288×288 dengan medan sederhana ber-seed (dataran, hutan, vulkanik, sedikit lava dan danau). Kepadatan titik dan kamp per petak darat setara peta sekarang.
   Tambahkan 140 benteng sebagai data uji: satu per blok 24×24, kecuali 2×2 blok di tengah. Sebagian dimiliki aliansi uji (paling banyak 5 per aliansi) dan sebagian bergarnisun. Pakai aturan dan bonus yang ada sekarang, tanpa aturan baru.
2. March lurus sebagai fungsi murni dengan test: garis kota ke tujuan, pengali medan per potongan garis, kecepatan 4 petak per menit. Untuk prototipe, lava dan danau memakai pengali 0,5 (tidak ada laut di peta baru). Simpan titik pergantian medan saja, bukan setiap petak. Kabut jalur harus tetap terbuka dengan benar.
3. Seed langsung ke database: 750 pemain dan kota (Markas 3–10, bangunan, pasukan, dan antrean yang wajar), 38 aliansi maksimal 20 anggota, kabut yang sudah terbuka sebagian, serta riwayat laporan dan log aktivitas setara 14 hari. Ulangi untuk 250, 500, dan 1.000 kota.
4. Pembangkit beban di proses terpisah: klien ringan dengan REST dan Socket.IO, login sebagai akun uji, meniru pola client asli (muat awal, muat ulang peta berkala dengan interval yang sama seperti WorldView, muat ulang setelah event). Catat latensi dari sisi klien.
5. Metrik tambahan: p95 dan p99, jeda event loop, keterlambatan kejadian (waktu diproses dikurangi endsAt), memori, CPU per proses, jumlah dan ukuran respons per rute, ukuran database dan WAL.
6. Laporan docs/LAPORAN_BEBAN_12A.md: tabel hasil, kurva 250/500/750/1.000 kota, penghambat pertama dengan bukti, dan rekomendasi.

PUTARAN PENDEK DULU (wajib sebelum putaran penuh)
- Jalankan A dan B masing-masing 10 menit dengan 750 kota, setelah pemanasan 5 menit, lalu nilai dengan syarat lulus di bawah.
- "Gagal jauh" berarti salah satu: ada ukuran waktu, memori, atau ukuran respons yang lebih dari 2 kali batasnya; ada respons 5xx, transaksi gagal, atau socket putus karena server; ada data yang salah.
- Jika gagal jauh: laporkan penghambatnya dengan angka, perbaiki menurut bagian JIKA GAGAL, lalu ulangi putaran pendek. Jangan menjalankan putaran penuh.
- Jika lulus atau meleset tipis: lanjut ke putaran penuh.
- Putaran pendek tidak pernah dipakai untuk menyatakan lulus. Putaran penuh hanya untuk hasil akhir.

SKENARIO PUTARAN PENUH (semua dengan 750 kota)
| | Klien tersambung | Aksi | Kota dengan march aktif | Lama |
| A. Hari biasa | 150 | 1 aksi per 30 detik per klien | 40%, 1–3 march | 30 menit |
| B. Perebutan ramai | 300 | 1 aksi per 15 detik per klien | 70%, 2–3 march, banyak menuju satu area | 30 menit |
| C. Ledakan | seperti B | 100 march serang tiba di satu target dalam detik yang sama | seperti B | 5 kali |
| D. Server mati | - | mati 24 jam game, lalu start | seperti A | 1 kali |
| E. Batas atas (hanya dilaporkan) | 750 | 1 aksi per 15 detik per klien | 70% | 10 menit |
B meniru perebutan benteng besar di v1.2 dan sekaligus cadangan untuk ibu kota di v1.5.
Jalankan A dan B masing-masing 3 kali 30 menit di TIME_SCALE 1, setelah pemanasan 5 menit. Ulangi B sekali di TIME_SCALE 10, hanya dilaporkan. Ulangi B sekali lagi 30 menit di TIME_SCALE 1 dengan radius kabut jalur 4 petak (sekarang 3), hanya dilaporkan: bandingkan dengan B biasa. Radius ini diatur lewat opsi alat uji, bukan dengan mengubah angka game. Kurva 250/500/1.000 kota cukup memakai putaran 10 menit.

SYARAT LULUS (setiap putaran penuh harus memenuhi, bukan rata-ratanya)
| Ukuran | A | B |
| Tick scheduler p95 | ≤ 200 ms | ≤ 500 ms |
| Tick scheduler terlama | ≤ 1.000 ms | ≤ 2.000 ms |
| Keterlambatan kejadian p95 | ≤ 1,5 detik | ≤ 3 detik |
| Aksi pemain p95 / p99 | ≤ 300 / 800 ms | ≤ 600 / 1.500 ms |
| GET /api/world p95 | ≤ 500 ms | ≤ 1.000 ms |
| GET /api/world ukuran p95 | ≤ 500 KB | ≤ 800 KB |
| Jeda event loop p99 | ≤ 100 ms | ≤ 200 ms |
| Memori server (RSS) | ≤ 1 GB, naik ≤ 10% dalam 15 menit terakhir | sama |
| Respons 5xx, transaksi gagal, socket putus karena server | 0 | 0 |
C lulus jika semua 100 pertempuran selesai ≤ 5 detik dan tidak ada tick > 5 detik.
D lulus jika server siap menerima request ≤ 60 detik.
Kebenaran data wajib lulus di semua skenario: tidak ada sumber daya atau pasukan negatif, setiap march selesai tepat satu kali, jumlah pasukan sebelum = sesudah + gugur, tidak ada dua kota di satu petak.

Putaran TIDAK SAH, bukan gagal, jika pembangkit beban sendiri menjadi penghambat (jeda event loop-nya p99 > 50 ms), memori laptop habis (swap aktif), atau program berat lain berjalan. Perbaiki lalu ulangi. Laptop ini hanya punya RAM 7,5 GB, jadi tutup Chrome dan Blender saat mengukur.

DUGAAN PENGHAMBAT DARI KODE (buktikan dulu, jangan langsung diperbaiki)
- revealMoving membaca semua march bergerak dan mem-parse JSON jalurnya setiap tick, lalu menulis kabut per pemain. Kabut 288×288 berukuran 10.368 byte, sekarang 1.280 byte.
- GET /api/world membaca semua kota, titik, kamp, dan march untuk setiap permintaan, lalu menyaringnya di Node. Kabut aliansi menggabungkan sampai 20 bitset.
- Setiap request menjalankan catchUpWorld di dalam transaksi, sedangkan SQLite hanya punya satu koneksi (fase wait di metrik tick).
- Evaluasi quest membaca riwayat yang terus bertambah.

JIKA GAGAL
1. Pastikan putarannya sah, lalu tunjukkan penghambat terbesar dengan angka per fase tick dan per rute.
2. Perbaiki tanpa mengubah hasil game, satu penghambat per commit, ukur ulang dengan putaran pendek setiap kali. Setiap perbaikan perlu test yang membandingkan hasil cara lama dan baru. Paling banyak 3 perbaikan untuk seluruh fase (termasuk yang dibuat setelah putaran pendek), lalu berhenti dan laporkan.
3. Jika masih gagal, JANGAN lanjut ke 12B dan jangan memilih sendiri. Laporkan pilihan ini dengan perkiraan dampak dan ukuran kerja:
   a. Penghambatnya antrean database (wait dan commit dominan): majukan PostgreSQL ke sebelum 12B.
   b. Penghambatnya CPU atau JSON (march, kabut, peta dominan): simpan march dan kabut di memori dengan penulisan berkala, atau pindahkan tick ke worker.
   c. Turunkan target: jumlah kota terbesar yang lulus A dan B menurut kurva, dengan peta tetap 288×288 atau diperkecil.
4. A lulus tetapi B, C, atau D gagal: tetap dihitung gagal. Laporkan terpisah, karena saya mungkin memilih melanjutkan 12B sambil memperbaikinya.
5. Kebenaran data gagal: hentikan pengukuran dan perbaiki dulu. Kalau bug itu juga ada di main, laporkan terpisah.

TITIK BERHENTI
(1) Rencana. (2) Setelah alat jadi dan putaran pendek A dan B yang pertama selesai: laporkan angka dan penghambatnya, sebelum memperbaiki atau menjalankan putaran penuh. (3) Hasil lengkap dan rekomendasi. Tidak ada merge, push, atau rilis tanpa persetujuan saya.

Selesai jika: laporan menjawab "750 kota: sanggup / sanggup dengan perbaikan ini / tidak sanggup" dengan angka, alat bisa dijalankan ulang dengan satu perintah (dipakai lagi di 12H), dan npm test, typecheck, serta lint lulus.

Buat rencana dulu.
```

**Dasar angka syarat lulus:** 200 ms adalah batas `SLOW_TICK_MS` yang sudah dipakai, dan 1 detik adalah jarak antar-tick. Jumlah klien 150 dan 300 (20% dan 40% pemain) adalah asumsi saya, belum ada data pemain sungguhan. Laptop ini juga menjalankan pembangkit beban, jadi hasilnya cenderung lebih buruk daripada server khusus dan tidak mewakili hosting nantinya.

## 7. Hasil pencocokan dengan rancangan (2026-12-25)

**Tidak ada perbedaan yang tersisa.** Satu-satunya pertentangan (menggarnisun benteng pemain mengakhiri perisai) sudah diputuskan mengikuti rancangan, dan kedua dokumen sudah diselaraskan.

**Ada di rancangan, tidak ada di rencana sebelumnya (sudah dimasukkan):** perisai harian, item perisai, dan jeda 2 jam; empat jenis relokasi; tidak ada zona aman; penempatan per sektor; kabut di-reset; satu relokasi pemula gratis untuk pemain lama; kabut wilayah untuk anggota; benteng selalu terlihat; area letusan di tingkat 5–6.

**Dipindah antar fase:** gerbang penempatan dari 12E ke 12B, karena relokasi 12D sudah membutuhkannya. Relokasi aliansi ke 12E, karena membutuhkan wilayah.

**Dokumen lain yang belum sesuai (diperbarui di 12B):**
- GDD §15 dan TODO menyebut perluasan ke Flores dan pulau lain sebagai jalur tersendiri. Di rancangan, pulau-pulau sudah menyatu.
- TODO menunda bonus kurs Pasar untuk Maritim ke v1.3. Keputusan 5 memberikannya di v1.2, dan bonus lama (kecepatan laut +20%, angkut +10%) di GDD diganti.
- GDD masih memuat Selat Alas, dermaga, zona aman, dan migrasi Lombok → Sumbawa.

**Uji beban 12A** memuat 140 benteng sebagai data uji dan satu putaran B dengan radius kabut 4 petak.
