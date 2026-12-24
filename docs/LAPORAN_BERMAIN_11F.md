# Laporan sesi bermain Fase 11F

Tanggal: Rabu 2026-12-23. Chrome di Windows, jendela 1278×936, TIME_SCALE 10, dunia bersih dengan 12 bot `--peaceful`, build produksi.

**Batas laporan ini.** Saya (Claude) sudah membaca seluruh kode game, jadi saya bukan pemain baru sungguhan. Selama sesi saya hanya mengklik seperti pemain dan tidak memakai Panel Dev atau API, tetapi saya tetap tahu lebih banyak dari pemain biasa. Rasa bosan, rasa puas, dan daya tarik gambar tidak bisa saya nilai. Butir seperti itu ditandai **(perlu Anda nilai)**.

## Ringkasan

- Satu akun dimainkan dari Markas 1 sampai Markas 6 dalam bahasa Indonesia, dan akun kedua mengulang sekitar 10 menit pertama dalam bahasa Inggris.
- Tidak ada layar macet atau error server. Alur misi → klaim → selesai gratis bekerja dengan baik.
- **10 bug jelas ditemukan dan diperbaiki** (3 commit `fix:`), lalu dicoba lagi di game, kecuali yang disebut di bawah.
- Masalah terbesar yang tersisa adalah desain, bukan bug: **pemain baru tidak pernah diarahkan membangun Rumah Sakit, padahal tanpa itu semua pasukan terluka mati.**

## Waktu ke setiap level Markas

| Markas | Sesi ini (menit nyata) | Sesi ini (waktu game) | Simulasi pengumpul | Simulasi pemburu | Simulasi pembangun |
|---|---|---|---|---|---|
| 2 | 1,3 | 13 m | – | – | – |
| 3 | 2,0 | 20 m | – | – | – |
| 4 | 4,2 | 42 m | – | – | – |
| 5 | 10,4 | 1 j 44 m | 1 j 37 m | 2 j 0 m | – |
| 6 | 16,8 | 2 j 48 m | 3 j 37 m | 3 j 6 m | 4 j 26 m |

Markas 6 tercapai lebih cepat dari semua profil simulasi, karena sesi ini mencampur kumpul, kamp, percepatan, dan hadiah misi. Akun Inggris mencapai Markas 2 di menit 1,2 dan Markas 3 di menit 6,3. Angka kedua tidak bisa dibandingkan, karena saya berhenti di tengah untuk memperbaiki bug.

## Bug yang diperbaiki

| # | Bug | Cara mengulang (sebelum perbaikan) | Dicoba lagi |
|---|---|---|---|
| 1 | Pemberitahuan lama muncul lagi (bangunan selesai, tahap letusan) | Tunggu bangunan selesai, lalu pindah Kota ⇄ Peta | Ya |
| 2 | Peta terbuka di tempat yang salah setelah migrasi atau ganti akun | Migrasi, lalu buka Peta | Ya |
| 3 | Laporan menampilkan kunci mentah `reports.itemGrant.daily` | Biarkan tonggak harian tidak diklaim sampai hari game berganti, buka laporannya | Hanya lewat test |
| 4 | Panel kirim tetap menunjuk sasaran lama | Buka Serang/Intai, klik petak lain | Ya |
| 5 | "Pergi" pada misi kamp tidak melakukan apa pun kalau belum ada kamp yang terlihat | Bab 2, "Pergi" di daerah tanpa kamp | Ya |
| 6 | Teks "(mulai Fase 3)" dan "(mulai Fase 5)" | Buka Barak, Rumah Sakit, atau unit Pengintai | Ya (Pengintai) |
| 7 | Peti Ash Walker tertulis "dua item" padahal satu; Peti Bara "tiga item" padahal dua | Buka detail peti | Hanya lewat test |
| 8 | Panel serang berjanji pasukan terluka masuk Rumah Sakit, dan laporan menyebut "Rumah Sakit penuh", padahal belum ada Rumah Sakit | Serang kamp sebelum membangun Rumah Sakit | Hanya lewat test |
| 9 | Tukar di Pasar dan migrasi tidak memberi konfirmasi | Tukar sekali, atau migrasi | Ya |
| 10 | Angka lencana hilang di tombol aktif; item habis tetap memberi peringatan Gudang | Buka Misi atau Inventori saat ada lencana | Ya (lencana) |

"Hanya lewat test" berarti test kunci dan placeholder terjemahan lulus, tetapi layarnya belum saya lihat lagi sesudah perbaikan.

Sebelum dan sesudah:

![Teks Fase 3 di Barak](laporan-11f/barak-fase3.jpg)
![Pemberitahuan lama muncul lagi](laporan-11f/toast-lama.jpg)
![Panel kirim menunjuk sasaran lama](laporan-11f/panel-kirim-basi.jpg)
![Pergi tanpa hasil](laporan-11f/pergi-diam.jpg)
![Pergi sesudah perbaikan](laporan-11f/pergi-sesudah.jpg)
![Migrasi sesudah perbaikan](laporan-11f/migrasi-sesudah.jpg)
![Peti menyebut dua item, isinya satu](laporan-11f/peti-dua-item.jpg)
![Kunci mentah di laporan](laporan-11f/laporan-kunci-mentah.jpg)

## Usulan, diurutkan menurut prioritas

Semua butir ini perubahan desain, jadi belum dikerjakan.

### Penting

1. **Arahkan pemain ke Rumah Sakit sebelum serangan pertama.** Akun kedua menyerang kamp lv1 (diperkirakan 3 gugur, 6 terluka) dan kehilangan 9 dari 34 pasukan, karena belum punya tempat tidur. Kartu saran tidak pernah menampilkan Barak atau Rumah Sakit. Usulan: misi wajib "Bangun Rumah Sakit" di Bab 2, atau peringatan merah di panel serang kalau tempat tidur kurang dari perkiraan terluka.
   ![Pasukan terluka mati tanpa Rumah Sakit](laporan-11f/rumah-sakit-penuh.jpg)
2. **Pelacak menampilkan misi opsional, bukan misi wajib yang membuka Bab berikutnya.** Pelacak menunjuk misi opsional yang belum bisa dikerjakan, sementara "Gudang lv3" yang membuka Bab 3 tidak terlihat. Usulan: misi wajib selalu lebih dulu.
   ![Pelacak menunjuk misi opsional](laporan-11f/pelacak-opsional.jpg)
3. **"Pergi" untuk kamp memilih yang terdekat, bukan yang bisa dikalahkan.** Akun kedua diarahkan ke kamp lv3 padahal kamp lv1 juga terlihat. Usulan: pilih kamp dengan level terendah dulu.
4. **Label peluang menang membingungkan:** "Sulit (menang di 100% skenario)". Usulan: pisahkan "Pasti menang" dari "kerugian besar".
   ![Sulit, tetapi menang 100%](laporan-11f/sulit-100.jpg)

### Sedang

5. **Panel kanan saling berdesakan** kalau dua terbuka. Panel Misi tetap terbuka setelah "Pergi", dan tombol Upgrade turun ke bawah layar. Usulan: "Pergi" menutup panel Misi, atau hanya satu panel terbuka.
   ![Dua panel berdesakan](laporan-11f/panel-berdesakan.jpg)
6. **Ikon percepatan sulit dibedakan** di inventori: 5 menit, 15 menit, dan 1 jam tampak sama sampai diklik. Usulan: durasi di sudut ikon.
   ![Ikon percepatan](laporan-11f/ikon-percepatan.jpg)
7. **Misi "4 Penyintas bekerja" (Bab 3) membuat pemain menunggu.** Penyintas alami datang tiap 3 jam game, dan itulah satu-satunya misi wajib yang tersisa di akhir sesi.
8. **Geotermal menjadi penghambat di Markas 5–6**, tetapi tombol "Isi untuk kebutuhan berikutnya" di Pasar mati tanpa alasan yang tertulis.
9. **"Latih 100 pasukan" berebut biaya dengan Markas 4**, padahal keduanya wajib di Bab 2.
10. **Kartu saran tidak tampak seperti tombol**, dan tidak ada tanda bahwa kartu bisa diklik.

### Kecil

11. Tulisan "terluka" di HUD membuka tab Pasukan di Barak, tanpa jalan ke perawatan.
12. Laporan intai petak kosong menulis "±10%" tanpa angka, dan tidak menyebut daerah yang terbuka.
13. "Perisai pendatang 02:00" tidak menjelaskan bahwa itu menit nyata; durasinya juga hanya 20 menit waktu game.
14. Pemberitahuan letusan memakai waktu game ("5 menit"), sedangkan HUD memakai waktu nyata.
15. "Peti Obsidian Kecil" ada di tab Sumber daya, bukan tab Peti.
16. "Tidak ada aliansi yang cocok" muncul saat memang belum ada aliansi sama sekali.
17. Panel Power menampilkan rumus dengan tanda Σ.
18. Misi "Gunakan percepatan 15 menit" tidak punya tombol "Pergi".
19. Aksi sebelum Bab terbuka tidak dihitung (misalnya tukar di Pasar). Ini sesuai rancangan, tetapi tidak dijelaskan.
20. Penulisan level tidak seragam: "Lv 4" di panel, "lv4" di kartu dan misi.

## Yang sudah bagus

- Urutan bangun, "Selesaikan gratis", lalu klaim terasa lancar.
- Perkiraan pertempuran tepat sama dengan hasilnya pada tiga serangan kamp yang dicoba.
- "Pakai otomatis" untuk percepatan mudah dipahami.
- Letusan jelas terlihat di peta, dan panel kirim memperingatkan march yang melewati area letusan.

## Bahasa Inggris

Selama sekitar 10 menit, semua teks yang tampil dicatat otomatis dan disaring dengan daftar kata Indonesia. Tidak ada yang lolos, tetapi saringannya hanya mengenali kata umum. Layar yang dibuka: kota, bangunan, latih, inventori, misi, harian, pencapaian, peta, serang, laporan, dan aliansi. Panel Pasar, migrasi, dan percepatan tidak dibuka dalam bahasa Inggris.

## Lebar layar

- **1278 px (setara 1280):** semua tombol bisa dipakai.
- **1000 px:** tetap bisa dipakai. Dua masalah: dengan dua panel terbuka, tiap panel hanya menampilkan sebagian kecil isinya; dan panel Misi menutupi kolom "Cari aliansi" sampai ditutup. Ukuran minimum yang didokumentasikan adalah 1280 px, jadi ini usulan, bukan bug.

![1000 px, dua panel](laporan-11f/lebar-1000-misi.jpg)
![1000 px, layar Aliansi](laporan-11f/lebar-1000-aliansi.jpg)

## Tidak teruji

- March garnisun (perlu benteng milik sendiri).
- Mengumpulkan Material Letusan, bergabung ke aliansi pemain lain, dan memakai Ramuan Stamina.
- Bab 3 sampai selesai, serta Bab 4–6.
- Diserang pemain lain: bot berjalan dengan `--peaceful`.

## Perlu Anda nilai

- Apakah tempo 16,8 menit nyata ke Markas 6 (TIME_SCALE 10) terasa pas.
- Apakah gambar kota, ikon, dan cerita Bab menarik.
- Apakah misi harian terasa berulang: lima tonggak selesai dalam ±14 menit nyata pada hari pertama.

## Performa

**FPS kota penuh level 10.** Geser dan zoom 10 detik per putaran, layar 60 Hz, hanya server uji yang berjalan. Tiap sel: rata-rata / 1% terendah / frame terlama.

| Kondisi | Putaran 1 | Putaran 2 | Putaran 3 |
|---|---|---|---|
| Produksi, tanpa panel | 60,0 / 57,7 / 17 ms | 55,9 / 14,8 / 80 ms | 60,0 / 58,1 / 17 ms |
| Produksi, panel Pasar | 60,0 / 58,4 / 17 ms | 60,0 / 57,5 / 18 ms | 60,0 / 58,0 / 17 ms |
| Produksi, panel Misi | 60,0 / 57,7 / 17 ms | 60,0 / 58,1 / 17 ms | 60,0 / 58,3 / 17 ms |
| Produksi, peta dunia | 59,9 / 50,4 / 33 ms | 60,0 / 57,4 / 19 ms | – |
| Dev, tanpa panel | 59,6 / 35,2 / 83 ms | 60,0 / 58,1 / 17 ms | 60,0 / 58,1 / 17 ms |
| Dev, panel Pasar | 59,7 / 39,4 / 50 ms | 60,0 / 56,9 / 18 ms | 60,0 / 58,1 / 17 ms |
| Dev, panel Misi | 60,0 / 57,5 / 18 ms | 60,0 / 58,2 / 17 ms | 60,0 / 58,2 / 17 ms |

- Sama dengan acuan 11B-2 (±60 FPS).
- Sebuah video terbuka di jendela Chrome lain dan menutupi sebagian jendela game. Satu putaran tersendat (55,9 FPS); penyebabnya tidak diselidiki, dan video itu mungkin berpengaruh.
- Pengukuran pertama dibuang: Chrome memperlambat tab game saat tab itu tidak di depan, dan skrip tidak membuka panel Pasar.
- 60 FPS adalah batas layar ini, jadi sisa kemampuan di atasnya tidak terukur.

**Pemuatan pertama** (build produksi, tanpa cache, sudah masuk akun, sampai kota tampil; dua kali muat):

| Jaringan | Waktu | Permintaan | Unduhan |
|---|---|---|---|
| Lokal | 2,0 s dan 1,6 s | ±77 | 2,5 MB |
| Dibatasi 10 Mbps, jeda 20 ms | 3,1 s dan 3,1 s | ±76 | 2,5 MB |

## Main ulang v1.1.1 (2026-12-24)

Akun uji baru, TIME_SCALE 10, tanpa bot, Markas 1 sampai Bab 3 selesai di Chrome. Sebagian besar klik dijalankan skrip, jadi lebih cepat dari orang biasa. Waktu dihitung sejak faksi dipilih.

| Kejadian | Waktu nyata | Waktu game | Sesi 11F (waktu game) |
|---|---|---|---|
| Rumah Sakit selesai | 0,7 menit | 7 m | – |
| Bab 2 terbuka | 0,7 menit | 7 m | – |
| Bab 3 terbuka | 2,9 menit | 29 m | – |
| Serangan pertama (tiba di kamp) | 3,6 menit | 36 m | – |
| Markas 5 | 7,9 menit | 1 j 19 m | 1 j 44 m |
| Markas 6 | 12,6 menit | 2 j 6 m | 2 j 48 m |
| Bab 3 selesai | 19,1 menit | 3 j 11 m | tidak tercapai |

- **Serangan pertama:** 50 Penjaga Kaldera ke kamp Lv 1. 2 gugur, 6 terluka; keenamnya masuk Rumah Sakit dan pulih.
- **Peringatan merah** diperiksa dengan alat dev: "Tempat tidur kurang: 5 kosong untuk sampai 29 pasukan terluka. Sisanya akan mati." dan "Belum ada Rumah Sakit: pasukan terluka akan mati." Dengan tempat tidur cukup, peringatan tidak muncul.
- **Diperbaiki saat main ulang:** label durasi terpotong di panel Percepat, dan alasan saran tukar di Pasar yang menyebut tidak ada kelebihan padahal pemain masih bisa menukar sendiri.
- **Yang terasa menunggu:** Geotermal menahan Markas 5 dan 6 (Markas 5: ±4 menit dengan kedua antrean bangun kosong), dan misi "3 Penyintas bekerja" menunggu Penyintas ketiga (±18 menit nyata sejak awal).
