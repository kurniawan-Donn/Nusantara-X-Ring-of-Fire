# Rencana v1.2: Peta dunia

Status: **diperbarui 2026-12-25** dengan keputusan Anda. Belum ada kode, config, atau GDD yang diubah.

**Belum dicocokkan dengan rancangan.** `docs/RANCANGAN_V1.2.md` belum ada di repository saat dokumen ini ditulis. Hal yang hanya ada di sana ditandai **[dari rancangan]** dan tidak ditebak. Setelah berkasnya ada, cocokkan sebelum Fase 12B. Jika berbeda, §1 yang berlaku.

## 1. Keputusan (2026-12-25)

| # | Keputusan |
|---|---|
| 1 | Peta 288×288 petak, 7 tingkat |
| 2 | Gelar Datu dan buff-nya bertahan sampai ibu kota berikutnya ditetapkan **(v1.5)** |
| 3 | Gerbang penempatan dipakai. **(v1.5)** Saat reset musim, gerbang tingkat 4–6 tertutup lagi, kota di sana dipindah ke tingkat 2–3, dan pemiliknya mendapat satu relokasi terarah gratis |
| 4 | Batas 5 wilayah dan syarat tingkat sudah berlaku di v1.2 |
| 5 | Bonus Maritim baru dipakai sebagai pengganti sementara **[dari rancangan]** |
| 6 | Batas aliansi tetap 20 anggota, ditinjau di v1.5 |
| a | Perisai pemula 72 jam **waktu game**, tanpa syarat Markas 6. Berakhir lebih awal hanya kalau pemain menyerang kota pemain, benteng milik pemain, atau march pengumpul, atau mengintai kota pemain |
| b | Kecepatan march tetap 4 petak per menit game |
| c | March bergerak lurus; pengali medan berlaku sepanjang garis. Lava dan danau boleh dilintasi dengan pengali 0,5 |
| d | "Pura Kawah" menjadi **"Balai Kawah"**. Tempat ibadah tidak dipakai sebagai benteng |
| e | Perisai setelah kalah lebih lama dari 30 menit, ditambah batas selisih Markas. Angka di §3 disetujui |
| f | Ibu kota, gelar Datu, siklus dan reset musim, pemindahan kota akhir musim, dan relokasi gratisnya pindah ke **v1.5** |
| g | Di v1.2 Kaldera Tambora (tingkat 7) tampil di peta tetapi tertutup. Tingkat 1–6 terbuka |

**Tafsiran untuk butir 3 dan g:** "terbuka" berarti tingkat 1–6 bisa dimainkan di v1.2, sedangkan gerbang penempatan dan syarat tingkat tetap mengatur kapan kota boleh ditempatkan dan benteng boleh direbut. Karena tidak ada reset, gerbang yang sudah terbuka tidak tertutup lagi sebelum v1.5.

## 2. Waktu tempuh (kecepatan 4 petak per menit)

Sekali jalan, waktu game. Rumus: `jarak ÷ (4 × kecepatan unit × pengali medan)`. Unit paling lambat menentukan. Jarak = garis lurus.

| Jarak (petak) | Contoh di peta 288×288 | Infanteri, dataran (×1,0) | Infanteri, hutan mati (×0,8) | Infanteri, vulkanik (×0,7) | Artileri, dataran | Kendaraan, dataran | Pengintai, dataran |
|---|---|---|---|---|---|---|---|
| 10 | kamp atau titik terdekat | 3 m | 3 m | 4 m | 3 m | 2 m | 1 m |
| 20 | tetangga | 5 m | 6 m | 7 m | 6 m | 4 m | 3 m |
| 40 | satu wilayah | 10 m | 13 m | 14 m | 11 m | 8 m | 5 m |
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
- **Laut:** pengalinya sudah 0,5, tetapi sekarang hanya bisa dilintasi lewat dermaga. Aturan dermaga untuk march lurus belum diputuskan (§5).

## 3. Perisai dan batas serangan (disetujui)

Semua angka adalah waktu game lewat `scaleDuration`. Perilakunya diuji di 12D.

| Aturan | Angka |
|---|---|
| Perisai pemula | **72 jam** |
| Perisai setelah kota kalah bertahan | **8 jam** |
| Kalah lagi dalam 24 jam setelah perisai itu habis | **24 jam** |
| Berhasil bertahan | tanpa perisai |
| Kota yang boleh diserang | Markas target **≥ Markas penyerang − 2**; menyerang ke atas bebas |
| Pengecualian balasan | target yang menyerang kota Anda dalam 24 jam terakhir boleh dibalas berapa pun selisihnya |
| Berlaku untuk | kota saja; benteng dan titik sumber daya tidak dibatasi |

- **Mengapa 8 jam:** cukup untuk satu malam. Dengan perisai 30 menit, sebuah kota secara teori bisa kalah 48 kali sehari. Dengan aturan ini, urutan terburuk adalah kalah di jam 0, 8, lalu 32, dan sesudahnya paling sering sekali per 24 jam.
- **Serangan beruntun:** march yang tiba setelah perisai aktif batal dan pulang, seperti aturan sekarang. Satu aliansi tidak bisa menjarah kota yang sama lima kali berturut-turut.
- **Kapan perisai berakhir lebih awal:** satu aturan untuk perisai pemula dan perisai kalah, diperiksa saat march dikirim.

| Tindakan pemain berperisai | Perisai |
|---|---|
| Menyerang kota pemain | berakhir |
| Menyerang benteng milik pemain | berakhir |
| Menyerang march pengumpul | berakhir |
| Mengintai kota pemain | berakhir **(baru; sekarang tidak)** |
| Menyerang kamp atau benteng NPC, mengumpulkan, mengintai selain kota pemain | tetap |

- **Peringatan di layar:** panel kirim march harus memberi tahu sebelum tindakan itu mengakhiri perisai, termasuk untuk intai.
- **Mengapa selisih 2:** Markas 10 hanya bisa menyerang Markas 8–10. Selisih 3 membuka Markas 7. Selisih 1 bisa membuat target terlalu sedikit selama pemain masih sedikit.
- **Diperiksa saat march dikirim,** jadi penyerang yang naik level di jalan tidak batal.
- **Akibat di layar:** level Markas kota lain harus terlihat di peta. Sekarang server tidak mengirimnya. Kalau hanya muncul sebagai alasan penolakan, pemain tetap bisa menebaknya.
- **Celah yang harus diuji:** pemain meminta teman di aliansi lain mengalahkannya demi perisai gratis. Usulan awal: diterima dulu, karena perisai habis begitu ia menyerang.

## 4. Pembagian fase

| Fase | Isi | Selesai jika |
|---|---|---|
| **12A** Prototipe beban | 750 kota di dunia uji 288×288, simulasi klien, pengukuran, keputusan lanjut atau tidak | Syarat lulus di §6 terpenuhi, atau Anda memilih jalan keluar dari tangga gagal |
| **12B** Peta dan aturan ruang | Generator 288×288, 7 tingkat (Kaldera Tambora tertutup), titik dan kamp per tingkat, penempatan kota, kapasitas per tingkat, march lurus dengan pengali medan, bonus Maritim sementara, pemindahan dunia lama | 750 kota muat; jarak ke titik dan kamp terdekat setara sekarang; dunia lama pindah di salinan database |
| **12C** Tampilan peta | Render peta besar, garis grid tidak menonjol, zoom jauh, mini-map, garis march lurus, kabut, batas tingkat, Kaldera Tambora dengan tanda tertutup | 60 FPS dengan 750 kota di Chrome; dua bahasa |
| **12D** Perisai dan serangan | Perisai pemula 72 jam, perisai kalah, selisih Markas, balasan, level Markas di peta, relokasi dasar | Test aturan lulus; simulasi serangan berulang sesuai §3 |
| **12E** Benteng dan wilayah | Benteng per tingkat, Balai Kawah, batas 5 wilayah per aliansi, syarat tingkat, bonus wilayah, gerbang penempatan | Dua aliansi bot merebut wilayah sampai batas; syarat tingkat menolak dengan alasan yang jelas |
| **12F** Aset peta | Medan, benteng per tingkat, dan Balai Kawah menggantikan placeholder; termasuk tampilan Kaldera Tambora yang tertutup | Semua aset lewat manifest; Anda menyetujui lembar kontak; 60 FPS tetap terpenuhi |
| **12G** Balancing dan bot | Bot memakai aturan baru, simulasi tingkat dan wilayah, studi Markas 10 dari TODO, teks misi yang menyebut wilayah | Angka v1.2 dikunci bersama Anda |
| **12H** Penutup | Ulangi uji beban 12A dengan game yang sebenarnya, sesi bermain, FPS, dokumen, rilis v1.2.0 | Syarat lulus 12A tetap terpenuhi |

**Urutan:** 12A → 12B → 12C dan 12D (boleh ditukar) → 12E → 12F → 12G → 12H. Fase 12B berhenti sekali di tengah, setelah generator, supaya bentuk peta bisa dinilai sebelum server diubah.

**Aset peta:** 12B–12E memakai placeholder. 12F dikerjakan setelah 12E, saat jenis benteng sudah pasti.

**Pindah ke v1.5** (bersama rally dan sistem benteng baru):
- perebutan ibu kota di Kaldera Tambora, gelar Datu dan buff-nya;
- siklus dan reset musim, termasuk gerbang tingkat 4–6 yang tertutup lagi;
- pemindahan kota tingkat 4–6 ke tingkat 2–3 dan satu relokasi terarah gratis.

Catatan untuk rancangan v1.5:
- Pemindahan kota, pemulangan garnisun dan march, dan penutupan gerbang harus terjadi dalam satu kejadian yang idempoten, tanpa pasukan hilang.
- Tingkat 2–3 harus cukup untuk menampung seluruh kota tingkat 4–6. **Kapasitasnya tetap dihitung di 12B**, supaya peta tidak perlu dibuat ulang di v1.5.

## 5. Yang harus diputuskan

**Sebelum 12B:**
1. Rancangan disimpan sebagai `docs/RANCANGAN_V1.2.md` lalu dicocokkan. Yang dibutuhkan dari sana: nama dan batas 7 tingkat, jumlah dan jenis benteng, isi syarat tingkat, jadwal gerbang penempatan, isi bonus Maritim, dan pusat letusan di peta baru.
2. Boleh melintasi Kaldera Tambora yang tertutup? March lurus antarsisi peta bisa melewati pusat. *(usulan: boleh dilintasi, tidak bisa menjadi tujuan)*
3. Boleh melintasi laut tanpa dermaga? *(usulan: ya, pengali tetap 0,5)*
4. Nasib kota dan benteng di Lombok dan Sumbawa saat peta diganti. *(usulan: pindahkan kota ke tingkat awal, benteng menjadi netral)*

**Sudah diputuskan 2026-12-25:** lava dan danau, tindakan yang mengakhiri perisai, angka §3, dan 72 jam waktu game.

Tidak ada butir di atas yang menahan 12A.

## 6. Prompt Fase 12A

Sesi baru, TIME_SCALE 1. Salin seluruh blok.

```
Baca CLAUDE.md, docs/RENCANA_V1.2.md, dan docs/LAPORAN_BERMAIN_11F.md (bagian Performa). Kita kerjakan Fase 12A: prototipe beban server dengan 750 kota di peta 288×288.

Tujuan: menjawab satu pertanyaan sebelum fitur v1.2 dibangun: sanggupkah arsitektur sekarang (satu proses Node, SQLite, tick 1 detik) menjalankan 750 kota? Ini pengukuran, bukan fitur.

ATURAN
- Kerja di branch proto/12a-beban. Perubahan dunia di branch itu tidak digabung ke main. Yang boleh diusulkan untuk digabung: alat uji beban, metrik, dan perbaikan performa yang tidak mengubah hasil game.
- dev.db dan akun dony tidak disentuh. Server uji memakai port lain dan DATABASE_URL eksplisit ke folder sementara. Cetak dan periksa jalurnya sebelum start. Alat seed menolak dev.db.
- Jangan pindah ke PostgreSQL, jangan mengubah angka game, jangan membuat 7 tingkat, benteng baru, atau tampilan client.
- Tanpa dependensi besar baru.

KERJAKAN
1. Dunia uji 288×288 dengan medan sederhana ber-seed (dataran, hutan, vulkanik, sedikit lava dan danau). Kepadatan titik dan kamp per petak darat setara peta sekarang.
2. March lurus sebagai fungsi murni dengan test: garis kota ke tujuan, pengali medan per potongan garis, kecepatan 4 petak per menit. Untuk prototipe, lava dan danau memakai pengali 0,5 (dunia uji tidak punya laut). Simpan titik pergantian medan saja, bukan setiap petak. Kabut jalur harus tetap terbuka dengan benar.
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
Jalankan A dan B masing-masing 3 kali 30 menit di TIME_SCALE 1, setelah pemanasan 5 menit. Ulangi B sekali di TIME_SCALE 10, hanya dilaporkan. Kurva 250/500/1.000 kota cukup memakai putaran 10 menit.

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
