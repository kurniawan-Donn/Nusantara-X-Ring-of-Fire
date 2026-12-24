# Nusantara X: Ring of Fire — Panduan Proyek untuk Claude Code

File ini dibaca otomatis di setiap sesi. Ikuti aturan di sini kecuali pengguna secara eksplisit meminta lain.

## Tentang proyek
Game strategi 4X / March-Battle SLG berbasis browser desktop, bertema pasca-bencana vulkanik di "Nusantara Baru".
Peta MVP: Lombok (zona awal) dan Sumbawa (zona perang), dipisah Selat Alas.
Desain lengkap ada di `docs/GDD.md`. **Baca GDD sebelum mengerjakan fitur game apa pun.** Jika ada konflik antara permintaan dan GDD, tanyakan ke pengguna.

Status: tahap development lokal (tanpa VPS). Pengujian dilakukan oleh satu orang ditambah bot.

## Stack teknologi
- Bahasa: **TypeScript** di semua bagian (mode `strict`).
- Monorepo dengan **npm workspaces**:
  - `packages/shared` — tipe data, konfigurasi game (angka bangunan/pasukan), rumus (produksi, pertempuran, waktu), utilitas peta & pathfinding. Tidak boleh bergantung pada server atau client.
  - `apps/server` — Node.js, **Fastify** (REST API), **Socket.IO** (event real-time), **Prisma + SQLite** (database), game loop/job scheduler.
  - `apps/client` — **Vite**, **Phaser** (versi stabil terbaru) untuk tampilan isometrik kota & peta dunia, **React** untuk UI/HUD di atas canvas Phaser, **i18next** untuk dua bahasa.
  - `tools/bots` — skrip bot penguji yang memakai API seperti pemain biasa.
  - `tools/render` — alur aset kota (Fase 11A-3): script **Python untuk Blender** (`tools/render/blender/`, satu-satunya pengecualian dari aturan TypeScript) ditambah alat TypeScript (normalisasi PNG, metadata sprite, kalibrasi, pembanding).
- Testing: **Vitest** (wajib untuk semua rumus di `packages/shared`).
- Catatan arsitektur: dunia game bersifat persisten (bukan match/room), jadi dipakai REST + push event via WebSocket, bukan framework room seperti Colyseus.

## Prinsip wajib
1. **Server otoritatif.** Client hanya mengirim *niat* ("upgrade bangunan X", "kirim march ke petak Y"). Server memvalidasi, menghitung, dan menyimpan. Client tidak pernah mengirim jumlah sumber daya, hasil pertempuran, atau waktu selesai.
2. **Data-driven.** Semua angka game (biaya, waktu, statistik pasukan, bonus faksi) berada di `packages/shared/src/config/`. Jangan menulis angka game langsung di logika.
3. **Waktu berbasis timestamp.** Sumber daya dihitung secara *lazy* dari `lastUpdatedAt`; aksi bertimer disimpan sebagai `startsAt`/`endsAt`. Job scheduler di server memproses event yang jatuh tempo (bangunan selesai, march tiba, dsb).
4. **TIME_SCALE.** Semua durasi melewati satu fungsi `scaleDuration()` yang membaca env `TIME_SCALE` (default 1; dev bisa 10 atau 60). Jangan memakai durasi mentah di tempat lain.
5. **Tidak ada teks UI hardcoded.** Semua teks yang tampil ke pemain memakai kunci i18n (`id` default, `en`). Nama bangunan/pasukan/faksi juga lewat kunci i18n.
6. **Aset lewat manifest.** Semua gambar/sprite dimuat lewat `apps/client/src/assets/manifest.ts`. Fase awal memakai placeholder (petak belah ketupat berwarna, balok berlabel). Mengganti grafis nanti = mengganti file di manifest, tanpa mengubah logika.
7. **Bot berlabel.** Entitas NPC (Ash Walker) dan akun bot penguji selalu ditandai (`isBot` / `isNpc`) dan ditampilkan dengan label yang jelas di UI.

## Konvensi kode
- Nama variabel, fungsi, file, dan komentar kode dalam **bahasa Inggris**. Dokumentasi di `docs/` boleh bahasa Indonesia.
- Validasi input API dengan skema (zod) yang tipenya dibagikan lewat `packages/shared`.
- Fungsi rumus harus murni (pure function) dan diuji unit.
- Perubahan skema database selalu lewat migrasi Prisma.
- Jangan menambah dependensi besar baru tanpa menyebutkannya dan alasannya ke pengguna.

## Cara kerja per fase
- Pekerjaan dibagi dalam fase (lihat `docs/PROMPTS_FASE.md`). Kerjakan **hanya** ruang lingkup fase yang diminta.
- Sebelum menulis kode untuk fase baru: buat rencana singkat (file yang akan dibuat/diubah, langkah, risiko) dan tunggu persetujuan pengguna.
- Di akhir fase: jalankan test, jalankan typecheck, jelaskan cara menguji manual di browser, dan perbarui bagian "Status" di bawah.
- Jika menemukan hal yang tidak dijelaskan GDD, buat keputusan paling sederhana, tandai dengan komentar `// DESIGN-TODO:` dan sebutkan ke pengguna.

## Changelog, commit, dan rilis (sejak v1.0.0)
- **Setiap perubahan yang terlihat pemain atau penting** (fitur, perbaikan bug, angka balancing, perubahan data/dunia) **menambah entri di bagian `[Unreleased]` `CHANGELOG.md` dalam commit yang sama.** Kelompokkan di bawah subjudul seperti `### Ditambahkan`, `### Diubah`, `### Diperbaiki`, `### Balancing`.
- **Pesan commit** memakai awalan `feat:`, `fix:`, `balance:`, `docs:`, `chore:`, atau `refactor:`, diikuti deskripsi singkat dalam bahasa Indonesia (contoh: `fix: banner serangan masuk hilang setelah reconnect`). Commit rilis: `chore(release): vX.Y.Z`.
- Rilis lewat `npm run release -- <patch|minor|major>` (tidak pernah push sendiri). Aturan patch/minor/major dan pemulihan rilis gagal ada di `docs/RELEASE.md`. Jangan mengubah `version` di package.json secara manual, kecuali untuk pre-release (lihat RELEASE.md).
- Jangan push ke GitHub atau membuat tag tanpa persetujuan pengguna.

## Perintah
- `npm install` — pasang dependensi; otomatis membuat `apps/server/.env` dari `.env.example` dan `.claude/launch.json` dari `.claude/launch.example.json` (jika belum ada), lalu menjalankan `prisma generate`
- `npm run dev` — jalankan server (http://127.0.0.1:3000, `node --watch` + tsx) dan client Vite (http://localhost:5173) bersamaan; sebelum start otomatis `prisma generate` + `prisma migrate deploy`
- `npm test` — jalankan semua test (Vitest per workspace)
- `npm run typecheck` — cek tipe semua workspace (`tsc --noEmit`)
- `npm run lint` — ESLint seluruh repo
- `npm run db:migrate -w @nusantarax/server -- --name <nama>` — buat migrasi Prisma baru setelah mengubah `schema.prisma`
- `npm run db:studio -w @nusantarax/server` — buka Prisma Studio
- `npm run bots` — jalankan bot penguji (mulai fase 8)
- `npm run balance` — simulasi balancing → `docs/BALANCING_REPORT.md`; `npm run balance:botrun -- --minutes 30` untuk bagian uji bot (fase 10B-1)
- `npm run render:assets -- [resep|background|calibrate] [--install|--install-only] [--preview]` — render aset kota dengan Blender (perlu `BLENDER_PATH` dan `NX_ASSETS_SRC`, lihat `docs/ASSET_PIPELINE.md`); `npm run render:compare -- <dirA> <dirB>` — uji reprodusibilitas
- `npm run render:icons -- [nama…] [--tag x] [--preview] [--install|--install-only|--contact-only]` — render ikon 2D (Blender dan SVG) + lembar kontak (`docs/ASSET_PIPELINE.md` §5b)
- `npm run release -- <patch|minor|major>` — naikkan versi, pindahkan `[Unreleased]` CHANGELOG, commit + tag (tanpa push); `npm run release:notes -- vX.Y.Z` — catatan rilis dari CHANGELOG
- Panduan lengkap menjalankan, `.env`, Panel Dev, opsi bot, reset database, dan masalah umum: `docs/CARA_MENJALANKAN.md`. Alur rilis: `docs/RELEASE.md`.

Catatan versi & lingkungan:
- Prisma **7** (driver adapter `@prisma/adapter-better-sqlite3`, URL di `apps/server/prisma.config.ts`, client di-generate ke `apps/server/src/generated/prisma`, tidak di-commit). Tag `latest` Prisma di npm sempat menunjuk 8.0.0-rc — jangan naik ke 8 sebelum stabil.
- **Phaser 4** (4.2.x). Ikuti `node_modules/phaser/changelog/v4/4.0/MIGRATION-GUIDE.md`: `Geom.Point` diganti `Math.Vector2`, FX/Mask menjadi Filters, renderer Canvas deprecated (pakai `Phaser.AUTO`/WebGL), `roundPixels` default `false`.
- TypeScript dikunci di **6.0.x** karena typescript-eslint belum mendukung TypeScript 7.
- `TIME_SCALE` hanya dibaca di server (`apps/server/src/config.ts`); client mendapatkannya dari `GET /health`. `scaleDuration(ms, timeScale)` di shared bersifat murni.
- Port server diatur lewat `SERVER_PORT` (default 3000) di `apps/server/.env`, **bukan** `PORT`, karena runner preview menyuntikkan `PORT=5173` untuk client. Proxy Vite membaca `SERVER_PORT` dari file `.env` yang sama. Env proses tetap menang atas `.env`.
- Kode paket bersama diimpor sebagai `@nusantarax/shared` langsung dari sumber TS (tanpa build).
- Prisma 7: `prisma migrate dev` **tidak** menjalankan `prisma generate` otomatis. Jalankan `npx prisma generate` (di `apps/server`) setelah migrasi, atau cukup `npm run dev`.

Auth & sesi (Fase 1):
- Password di-hash dengan argon2id (`@node-rs/argon2`). Sesi berupa JWT `{ sub, tv }` di cookie httpOnly `nx_session` (SameSite=Lax, 7 hari). `JWT_SECRET` (≥ 32 karakter) dibuat otomatis oleh `scripts/ensure-env.mjs` di `.env` lokal.
- `tv` harus sama dengan `Player.tokenVersion`, dicek di setiap request (`requirePlayer`) dan handshake Socket.IO. Logout menaikkan `tokenVersion`, sehingga semua token lama dicabut dan socket pemain diputus.
- Semua pesan validasi zod di `@nusantarax/shared` berupa **kunci i18n**. Error API berbentuk `{ error: <code>, issues? }`, dan client menampilkannya lewat `errors.<code>`.
- Test server memakai SQLite sementara per test (`apps/server/src/test/context.ts`): salinan database template yang dibuat **sekali per run** di `src/test/globalSetup.ts` (`templates.ts`: migrasi sebagai SQL langsung; template `seeded` = dunia bawaan sudah di-`syncWorld` dengan `createRng(1)`, dipakai lewat `createTestContext(deps, { seededWorld: true })`). `src/test/warmup.ts` (setup file) memanaskan modul dan Prisma di `beforeAll`. Batas waktu Vitest bawaan (5 detik) berlaku. Test memakai argon2 murah (`TEST_PASSWORD_HASH_OPTIONS`); `buildApp` tanpa `passwordHashOptions` memakai parameter bawaan library.
- Pekerjaan yang ditunda dan daftar "Sebelum online" ada di `docs/TODO.md`.

Kota & ekonomi (Fase 2):
- Angka ekonomi di `packages/shared/src/config/economy.ts`, bangunan (biaya, waktu, produksi, syarat Markas, slot grid, level awal) di `config/buildings.ts`. Rumus murni di `formulas/buildings.ts`, `formulas/resources.ts`, dan `formulas/upgrade.ts` (`checkUpgrade` dipakai server untuk memutuskan dan client untuk menjelaskan).
- Sumber daya disimpan sebagai Float (presisi), ditampilkan/dibelanjakan sebagai unit utuh. TIME_SCALE mempercepat produksi juga (waktu game = waktu nyata × TIME_SCALE).
- **Aturan wajib:** setiap baca/ubah kota lewat `catchUpCity()` (`apps/server/src/city/engine.ts`) di dalam transaksi. Fungsi ini menyelesaikan upgrade yang jatuh tempo pada `endsAt`-nya (produksi dihitung dengan level lama sampai `endsAt`, lalu level baru), sehingga hasilnya benar walau scheduler terlambat atau server sempat mati.
- Scheduler (`city/scheduler.ts`) berjalan saat server start lalu tiap 1 detik, dan mengirim event socket `city:updated`. Di test, panggil `app.scheduler.runOnce()` dengan jam palsu (`now` di `buildApp`).
- Client: React memegang state (`city/CityContext.tsx`) dan memprediksi sumber daya dengan `accrueResources` yang sama. Scene Phaser hanya menggambar view model dari `game/cityBridge.ts` dan melaporkan klik. Semua teks yang digambar Phaser sudah diterjemahkan oleh React.

Pasukan & rumah sakit (Fase 3):
- Unit, aturan tier, dan tabel keunggulan di `config/units.ts`; angka Barak/Rumah Sakit di `config/military.ts`. Rumus murni di `formulas/units.ts` (statistik, biaya, waktu, rawat, power, `allocateWounded`) dan `formulas/training.ts` (`checkTraining`, `checkHealing`).
- Tiga antrean independen per kota: bangunan (`BuildingUpgrade`), latihan (`TrainingQueue`), perawatan (`HealingQueue` + item). `catchUpCity` memproses semua item jatuh tempo **berurutan menurut `endsAt`** dan mengembalikan `completed[]`. Event `city:updated` membawa daftar itu.
- Endpoint kota baru memakai `createCityHandler()` (`apps/server/src/routes/cityMutation.ts`): sesi → kota → transaksi { catch-up → mutasi → state }. Tolakan aturan berbentuk `{ error: 'upgrade_blocked' | 'training_blocked' | 'healing_blocked', reason }`, dan client menampilkannya lewat `upgradeBlocked.* / trainingBlocked.* / healingBlocked.*`.
- `addWounded(tx, cityId, units)` (`city/military.ts`) untuk Fase 6: menghitung tempat tidur (terluka + sedang dirawat), membagi proporsional, dan mengembalikan yang gugur.
- Endpoint dev `/api/dev/resources` dan `/api/dev/wounded` hanya didaftarkan saat `NODE_ENV=development` (`buildApp({ devTools })`). Tombol dev di UI hanya muncul di build dev Vite (`import.meta.env.DEV`).

Peta dunia & Kabut Abu (Fase 4):
- Config peta di `packages/shared/src/config/world.ts` (bentuk, zona, landmark, dermaga, benteng, aturan penempatan, titik sumber daya). Medan di `config/terrain.ts`. Generator murni dan deterministik di `packages/shared/src/map/` (`generateWorld(seed)` di-cache; PRNG dan noise ditulis sendiri, tanpa `Math.random`).
- **Aturan wajib:** setiap perubahan yang bisa mengubah hasil generator **harus menaikkan `WORLD.generatorVersion`**. Saat start, server (`apps/server/src/world/sync.ts`) memvalidasi ulang kota, titik sumber daya, dan benteng kalau versinya berbeda, lalu seeder mengisi kekurangan (idempotent) dan kota tanpa posisi ditempatkan.
- Client membuat medan sendiri dari seed. `GET /api/world` hanya mengirim kabut (bitset base64) dan objek di petak yang sudah terungkap untuk pemain itu. Client menolak merender kalau seed/versi berbeda.
- Kabut per pemain di tabel `PlayerFog`. Pakai `revealArea` / `revealCircle` (`world/fog.ts`), yang mengembalikan petak yang baru terbuka.
- Kota ditempatkan saat memilih faksi (`world/cities.ts` → `placeCity`) dalam transaksi yang sama. Tabrakan koordinat ditangani lewat indeks unik (x, y) + retry.
- Scene `WorldScene` merender per chunk 16×16. **Lapisan medan dan lapisan kabut terpisah:** tekstur medan dibuat sekali per chunk saat pertama terlihat, dan hanya tekstur kabut dari chunk yang bit kabutnya berubah yang digambar ulang. Culling mengaktifkan chunk yang terlihat kamera saja.
- React ↔ Phaser lewat `game/worldBridge.ts` (view, centerOnTile/Point, select, hover, camera). Satu `PhaserGame` di `GameScreen` berpindah antara scene City dan World. Scene melepas listener bridge pada `SHUTDOWN` **dan** `DESTROY`.
- Pratinjau top-down `/dev/map` (khusus build dev, tanpa login) untuk menilai bentuk peta.

March & pengumpulan (Fase 5):
- Angka march di `config/march.ts` (kecepatan dasar, maks march, laju kumpul, radius kabut, respawn titik, sebaran intai). Jalur di `packages/shared/src/map/path.ts`:
  - `findPath`: A* 8 arah, tanpa memotong sudut, laut hanya lewat sisi dermaga ke pasangannya.
  - `buildTimeline`: `scaleDuration` per langkah.
  - `positionAt` dan `returnRoute`.
- Rumus murni di `formulas/march.ts`: `carryCapacity`, `gatherDurationMs`, `gatheredAfter`, `scoutEstimate`, dan `checkMarch` (dipakai server dan client).
- Engine di `apps/server/src/march/engine.ts`. **Aturan wajib (diperbarui di Fase 6):** di dalam transaksi, panggil `catchUpWorld(tx, at, ctx, playerId)` (`routes/cityMutation.ts`) **sebelum** `catchUpCity`.
  - Fungsi ini menjalankan `catchUpMarches(tx, now, ctx, out)` untuk **seluruh dunia**, tetapi hanya kalau `hasDueMarches` menemukan event jatuh tempo. Setelah itu `revealMoving` dijalankan untuk march peminta.
  - Event diproses berurutan menurut `endsAt` lalu `id`.
  - March yang pulang lebih dulu menjalankan catch-up kota sampai waktu tibanya, lalu menyetor muatan, pasukan, dan terluka (`addWounded`).
  - Hasilnya berupa `MarchOutbox` per pemain (`march/common.ts`). `buildNotices` membuat notifikasi di dalam transaksi, lalu `sendNotices` mengirimnya setelah commit lewat `city:updated`, `world:fog`, dan `attack:incoming`.
- `MarchContext = { world, timeScale, rng }`. `createCityHandler` sudah menyiapkannya (`ctx.march`, `ctx.playerId`, dan `ctx.touchIncoming(playerId)` untuk menandai pemain yang daftar serangan masuknya berubah).
- Endpoint:
  - `POST /api/marches`
  - `POST /api/marches/:id/recall` (menolak status `returning` dengan `already_returning`)
  - `GET /api/reports`
  - `POST /api/reports/:id/read`
- Tolakan aturan berbentuk `{ error: 'march_blocked', reason }`, ditampilkan client lewat `marchBlocked.*`.
- Scheduler juga memproses march yang jatuh tempo atau sedang bergerak (kabut jalur) dan `NodeRespawn` yang jatuh tempo.
- `CityState.marches` dan `unreadReports` ikut di state kota. `GET /api/world` hanya menambahkan march pemain lain yang jalurnya menyentuh petak terungkap.
- Client:
  - Posisi march = `positionAt(path, times, Date.now() + clockOffsetMs − startsAt)`, tidak pernah dikirim server.
  - Fokus kamera dari layar lain lewat `worldBridge.requestFocus`.
  - Klik scene memakai `camera.getWorldPoint(pointer.x, pointer.y)`, **bukan** `pointer.worldX/Y` (nilainya basi tanpa gerakan mouse sebelumnya).

Pertempuran, Ash Walker, perisai (Fase 6):
- **Config:** `config/combat.ts` (`COMBAT`: ronde, persentase terluka, `pvpSafeZones`; `SHIELD`) dan `config/camps.ts` (`CAMPS`: jumlah/level per zona, garnisun, hadiah, pulih, respawn).
- **Rumus murni** di `formulas/combat.ts`: `resolveBattle`, `splitCasualties`, `lootableResources`, `computeLoot`, `isShielded`, `isPvpSafeZone`, `campGarrison`/`campReward`. `checkMarch` menerima `attackTarget` (`AttackTargetInfo`) dan `attackerZone`. Penempatan kamp memakai `pickCampSpawn` di `map/placement.ts`.
- **Server:**
  - `march/battle.ts` (`resolveAttack`): serangan ke kamp, kota, atau titik yang ditempati.
  - `world/camps.ts`: seeding, `campGarrisonAt`, `defeatCamp`, `respawnCamp`. `NodeRespawn.kind` = `resource | camp`.
  - `city/shield.ts`: `setShield`, `clearShield`, `grantNewcomerShield` (untuk Fase 7).
  - March serang menyimpan `targetKind`/`targetId`/`targetPlayerId`. `gatherLevel` dipakai juga untuk level kamp. Terluka yang dibawa pulang disimpan di `March.wounded`.
- **Perisai penyerang dihapus di `sendMarch`** saat menyerang pemain, bukan saat tiba.
- `CityState` punya `shieldUntil` dan `incomingAttacks`. `GET /api/world` punya `camps`, `cities[].shielded`, dan `resourceNodes[].occupiedBy`.
- **Laporan** `battle` dan `attack_cancelled` dibuat untuk kedua pihak. Event selesai baru: `march` (`battle_won | battle_lost | attack_cancelled`) dan `defended`.
- **Endpoint dev baru** (hanya `devTools`; diuji 404 di `combat.test.ts`):
  - `POST /api/dev/city/move`
  - `GET/POST /api/dev/opponents`
  - `POST /api/dev/shield`
  - `POST /api/dev/impersonate` (hanya akun `isBot=true`, ditolak 403 `not_a_bot` untuk akun lain)
- **Client:**
  - `world/attackTarget.ts` menentukan target serang dari data peta (dipakai `TileInfoPanel` dan `SendMarchPanel`).
  - Kamp digambar `WorldScene` (gaya `world.camp` / `world.shield` di manifest).
  - `CityHud` menampilkan banner "Serangan masuk" dan sisa perisai.
  - `dev/DevPanel.tsx` (tombol DEV, khusus build dev) untuk pindah kota, lawan uji, perisai, dan "Masuk sebagai" bot. Pindah kota dan ganti akun me-reload halaman.

Aliansi, chat, migrasi (Fase 7A):
- **Config:** `config/alliance.ts` (`ALLIANCE`: syarat dan biaya, nama/tag, 20 anggota, chat; `MIGRATION`).
- **Rumus murni** di `formulas/alliance.ts` (`checkCreateAlliance`, `checkJoin`, `checkAccept`, `checkLeave`, `checkLeaderActionOn`, `checkLeader`, `canSendChat`, `checkMigration`) dan `mergeFog` (`map/fog.ts`).
- **Batas march** berasal dari `maxMarches(hqLevel)` (tabel `MARCH.maxConcurrentByHqLevel`). `checkMarch` menerima `hqLevel` dan `attackTarget.ally` (`same_alliance`).
- **Skema:** `Alliance`, `AllianceMember` (`playerId` unik), `AllianceJoinRequest`, `AllianceMessage`, `Player.migrationUsed`.
- **Server:**
  - `alliance/store.ts`: `membershipOf`, `alliedPlayerIds`, `areAllies`, `allianceRoom`.
  - `routes/alliance.ts`: semua rute aliansi dan chat (REST, disiarkan lewat `alliance:message`).
  - `routes/migration.ts`: `POST /api/city/migrate`.
- **Kabut yang DILIHAT** selalu lewat `loadVisibleFog` (gabungan aliansi). Penulisan tetap `revealArea` ke bitset sendiri. `buildNotices` meneruskan `world:fog` ke semua anggota.
- **Room socket:** `attachSocket` memasukkan socket ke room aliansi saat terhubung. `setAllianceRoom(app, playerId, allianceId | null)` dipanggil setelah commit (`afterCommit` di `MutationContext`, atau `after` di helper `run` di `routes/alliance.ts`). Event `alliance:changed` meminta client memuat ulang data aliansi dan peta.
- **`CityState`** punya `zone`, `migrationUsed`, dan `alliance`. `GET /api/world` punya `cities[].allianceTag/isAlly`, `marches[].isAlly`, dan `resourceNodes[].occupiedBy.isAlly`.
- **Laporan `hospital_full`** dibuat di `arriveHome` saat `addWounded` mengembalikan unit yang gugur.
- **Endpoint dev:** `POST /api/dev/city/hq`.
- **Client:** `alliance/AllianceScreen.tsx` (tab ke-4), `city/MigrationButton.tsx` (HUD kiri), dan warna/tag sekutu di `WorldScene` (`world.city.allyOutline`, `objectLabel.allyColor`, `march.allyPath` di manifest).

Benteng, garnisun, bonus zona (Fase 7B):
- **Config:** `config/fortress.ts` (`FORTRESS`: garnisun NPC per zona, `npcRecoverMs`, `npcReturnMs`, `garrisonCapacity`; `TERRITORY_BONUSES`). `FORTRESS_GARRISON` di `config/camps.ts` sudah dihapus.
- **Rumus murni** di `formulas/fortress.ts`: `zoneBonuses`, `gatherBonusIn`, `fortressCaptured`, `splitLossesByOwner`, `subtractStacks`, `garrisonFits`, `unitCount`.
- **Pengali bonus:**
  - Produksi: `cityEconomy(levels, bonuses, productionMultiplier)`.
  - Kumpul: `gatherRatePerHour/gatherDurationMs/gatheredAfter(..., multiplier)`.
  - Kecepatan: `marchSpeedProfile(troops, bonuses, speedMultiplier)`.
- **`checkMarch`:** jenis `garrison`, target `fortress`, `hasAlliance`, dan alasan `not_in_war_zone`, `no_alliance`, `not_own_fortress`, `garrison_full`.
- **Skema:** `Fortress.npcGarrison/lastBattleAt/npcReturnsAt/capturedAt` dan `March.gatherMultiplier`. Jenis march `garrison` dan status `garrison` (`endsAt` = `GARRISON_ENDS_AT`, tidak pernah jatuh tempo).
  - Garnisun dikenali lewat `targetKind = 'fortress'` + `targetId`, termasuk march serang yang merebut benteng (tetap `kind = 'attack'`).
- **Server:**
  - `world/fortress.ts`: `npcGarrisonAt`, `stationedGarrisons`, `garrisonUnitsIncludingOutbound`, `recallGarrisons`, `setFortressOwner`.
  - `alliance/territory.ts`: `bonusesForPlayer`, `ownedZonesOfAlliance`, `settleCities`.
  - `march/fortressBattle.ts`: pertempuran benteng, dipanggil dari `resolveAttack`.
  - `arriveGarrison` dan recall garnisun ada di `march/engine.ts`.
- **Aturan wajib (bonus):** sebelum kepemilikan benteng atau keanggotaan aliansi berubah, panggil `settleCities(tx, playerIds, at, timeScale)` untuk semua pemain terdampak. `setFortressOwner` sudah melakukannya, begitu juga join/accept/leave/kick/disband di `routes/alliance.ts`. `catchUpCity` membaca bonus produksi dari `bonusesForPlayer`.
- **Rute aliansi:** helper `run(reply, playerId, work(tx, at, out))` menjalankan `catchUpWorld` lebih dulu. Keluar dan dikeluarkan memanggil `beforeLeaving` (settle + `recallGarrisons`). Bubar menjadikan benteng netral (`npc: 'later'`).
- **API:**
  - `GET /api/world` punya `fortresses[].owner/npcPresent/garrison/garrisonUnits/capacity` (garnisun hanya untuk aliansi pemilik) dan `territories`.
  - `GET /api/alliance` punya `territories` dan `bonuses`.
  - `CityState.territoryBonuses`.
- **Laporan pertempuran** punya `fortress` (`zone`, `captured`, `previousOwner`) dan `owners` (korban per pemilik garnisun). Intai benteng punya `fortress.owner`.
- **Endpoint dev:** `POST /api/dev/alliances` (aliansi bot, opsional benteng + garnisun) dan `POST /api/dev/fortress` (pemilik atau netral).
- **Client:**
  - Lapisan wilayah `WorldScene.drawTerritory` (depth 0,5, di bawah kabut) dan warna benteng menurut pemilik (`world.territory`, `world.fortressOwned` di manifest).
  - Panel info benteng dan tombol Garnisun di `TileInfoPanel`.
  - Mode garnisun dan "+15% bonus wilayah" di `SendMarchPanel`.
  - Wilayah dan bonus di `AllianceScreen`, serta aliansi bot dan pemilik benteng di `DevPanel`.

Bot penguji & panel developer (Fase 8):
- **`tools/bots`** (workspace `@nusantarax/bots`, dijalankan dengan tsx). Isinya:
  - `cli.ts`: opsi dan `parseArgs`;
  - `client.ts`: `GameClient`, fetch + cookie + `socket.io-client`;
  - `decide.ts`: keputusan murni yang memakai `check*` dari shared, termasuk `precheckMarch` dengan `checkMarch` + A*;
  - `bot.ts`: siklus 5–15 detik, satu aksi per siklus;
  - `coordinator.ts`: rencana benteng per aliansi bot, di dalam proses;
  - `messages.ts`: baris chat bot;
  - `stats.ts`, `main.ts`.
- Kredensial bot ada di `tools/bots/.bots.local.json` (git-ignored).
- **Aturan:** bot hanya boleh memakai API publik + Socket.IO. Endpoint dev yang boleh dipakai bot hanya `POST /api/dev/mark-bot` (menandai akun sendiri) dan `POST /api/dev/resources` (`--boost`/`--boost-refill`).
- **SQLite:** `tuneSqlite` (`db.ts`) dipanggil di `index.ts` saat start, menyalakan WAL + `synchronous=NORMAL` + `busy_timeout`. Berkas `dev.db-wal`/`-shm` ikut di-ignore.
- **Scheduler:** semua antrean kota yang jatuh tempo diproses dalam **satu transaksi per tick**. Kalau gagal, diulang per kota. Respawn hanya membuka transaksi kalau ada baris yang jatuh tempo.
- **Metrik server:** `apps/server/src/metrics.ts` (`serverMetrics`, satu per proses, `reset()` untuk test).
  - Yang dicatat: request `/api/*` (hook `onRequest`), durasi `catchUpMarches` (di `catchUpWorld` dan scheduler), dan durasi tick scheduler (`warn` kalau > `SLOW_TICK_MS` = 200 ms).
  - Dibuka lewat `GET /api/dev/metrics` (`devMetricsSchema`), termasuk `tickPhases` (march+kabut, respawn, kota) untuk menit terakhir.
- **Serangan masuk ke benteng:**
  - `IncomingAttack.target` = `{ kind: 'city' } | { kind: 'fortress', zone }`.
  - `readIncomingAttacks` juga mengambil serangan ke benteng milik aliansi pemain.
  - `sendMarch`/`recallMarch` mengembalikan `notify: string[]`, dihitung dari `incomingAudience`: pemilik kota, atau semua anggota aliansi pemilik benteng.
- **Endpoint dev baru:** `POST /api/dev/mark-bot`, `POST /api/dev/city/finish`, `POST /api/dev/camps`, `GET /api/dev/metrics` (semua diuji 404 di `devtools.test.ts`).
- **Client:**
  - `dev/DevServerTools.tsx` di Panel Dev: selesaikan timer, munculkan kamp, tombol letusan (aktif sejak Fase 9), FPS (Fase 10A), dan metrik.
  - Banner serangan masuk untuk benteng.
  - March garnisun yang menetap digambar tanpa jalur.

Event "Kemarahan Cincin Api" (Fase 9):
- **Config:** `config/eruption.ts` (`ERUPTION`: interval, peringatan, letusan, Material, pusat (113, 12), radius 12, `lossPerTick`, `productionMultiplier`, `material`).
- **Rumus murni** di `formulas/eruption.ts`:
  - jadwal: `eruptionTimeline`, `nextEruptionStart`, `eruptionStageAt`, `worldEruptionStage`, `nextEruptionEvent`/`processedAfter`, `lossTickAt`;
  - area: `withinEruptionRadius` (tanpa cek medan), `isInEruptionArea` (darat saja), `eruptionAreaTiles`, `pathTouchesEruptionArea`, `marchPositionAt`;
  - korban: `applyEruptionLoss` (pecahan dibawa, sisa terbesar);
  - kumpul: `gatherElapsedMs`/`gatherEndsAt` (jeda letusan);
  - produksi: `productionSegments`;
  - Material: `pickEruptionMaterialSpawns`/`isValidMaterialSpot`.
  - `deliverableGather` (di `formulas/march.ts`) membatasi hasil kumpul dengan kapasitas angkut yang tersisa.
- **Skema:**
  - tabel `Eruption` (satu baris per siklus; `stage` = efek yang sudah diproses `scheduled|warning|eruption|aftermath|done`, `lossTicks`, `nextDueAt`);
  - `ResourceNode.eruptionId/expiresAt` (Material);
  - `March.eruptionLosses` (JSON `{lost, noBed}` untuk laporan), `March.eruptionPending` (pecahan korban), `March.pointExpired`.
- **Server** `world/eruption.ts`:
  - `processEruptionEvent` (warning → start: `pauseGatherers` → 10 × `applyLossTick` → end: laporan, Material, siklus berikutnya → expire);
  - `readEruptionView`, `eruptionWindows`, `gatherPauses`/`gatheredSoFar`/`gatheringEndsAt`/`deliverable`, `flushEruptionReport`, `ensureEruptionSchedule` (dipanggil di `index.ts`).
- **Aturan wajib:**
  - `catchUpMarches` mengambil kejadian paling awal dari march **atau** letusan (letusan didahulukan saat waktunya sama). `hasDueMarches` juga melihat `Eruption.nextDueAt`.
  - Setiap perhitungan kemajuan kumpul memakai `gatheredSoFar` (bukan `gatheredAfter` langsung).
  - Setiap baris march yang dihapus harus memanggil `flushEruptionReport` lebih dulu.
- **Kota:** `catchUpCity` membagi produksi per segmen jendela letusan (hanya kota dalam radius). `CityState.eruption` = `EruptionView` + `cityInArea`. `MarchView.gather.pauses` berisi jendela jeda.
- **Notifikasi:**
  - `MarchOutbox.eruption`/`refresh(playerId)`; `buildNotices` mengembalikan `NoticeBatch` (array + `eruption`).
  - `sendNotices` menyiarkan `eruption:changed` lewat `app.notifyEruption` (`io.emit`).
  - Pemain yang march-nya kena korban mendapat `city:updated` tanpa `completed`.
- **API:**
  - `GET /api/world` → `resourceNodes[].material`;
  - laporan baru `eruption_loss`; `gather.pointExpired`;
  - error `eruption_active`.
- **Endpoint dev:** `POST /api/dev/eruption {skipWarning}` (diuji 404 di `world/eruption.test.ts`).
- **Client:**
  - `city/EruptionStatus.tsx` (status HUD + toast global), `eruptionNow`/`eruptionCycles`/`predictResources` per segmen di `city/hooks.ts`;
  - `WorldScene`: `drawEruptionArea` (dua lapisan dibuat sekali per dunia, depth 1,4 di atas kabut), `animateEruption` per frame (kedip peringatan, lapisan letusan, emitter partikel abu), ikon bintang Material;
  - peringatan di `SendMarchPanel`, tombol dan tahap di `DevServerTools`.
- **Bot:** `eruptionStageNow`, `isEruptionDanger`, `chooseMaterialRaid`, `chooseGather(..., { world, avoid })`, `precheckMarch(..., avoidEruption)` → `eruption_area`. Log bot punya baris `lewati` (hitungan `skip:*`).

Stabilitas, tampilan, dokumentasi (Fase 10A):
- **Tata letak HUD** (`ui/HudLayout.tsx`): lapisan dengan kolom kiri dan kanan serta slot `left`, `leftBottom`, `notices`, `right`, `drawers`. Komponen merender ke slot lewat `<HudSlot name>` (portal); jangan memakai `position: fixed` untuk HUD baru.
  - `ui/Drawer.tsx`: semua panel samping (judul, lipat, tutup).
  - `useCollapsed(key, default)`: status lipat disimpan di `localStorage`.
  - `game/hudInsets.ts`: lebar kolom yang dipakai `CityScene.fitCamera` dan `WorldScene.centerOnTile`.
  - `ui/ScreenClose.tsx`: tombol "Kembali ke permainan" dan Esc di layar Laporan dan Aliansi.
- **Koneksi:** `net/useServerStatus.tsx` = `ServerStatusProvider` (satu-satunya pemilik socket, dipasang di `GameScreen`) + `useServerStatus()` (`state`, `attempts`, `wasConnected`).
  - `ui/ReconnectBanner.tsx` tampil di slot `notices`.
  - Kota, peta, dan aliansi memuat ulang data pada event `connect`.
- **Error:** `FormError` memakai `resolveErrorKey` (`ui/errorKey.ts`). Kunci tanpa terjemahan jatuh ke pesan umum kelompoknya (`marchBlocked.*` → `errors.march_blocked`), lalu ke `errors.internal`.
- **Badge Aliansi di server:**
  - `AllianceMember.chatReadAt` (migrasi `alliance_chat_read`; `joinedAt`/`chatReadAt` diisi dari jam server);
  - `CityState.alliance.unread` = chat anggota lain sejak `chatReadAt` + permintaan bergabung (ketua);
  - `POST /api/alliance/read`.
  - Client menambah hitungan lokal untuk `alliance:message` antar snapshot. `alliance:changed` → toast (`alliance.event.*`).
- **i18n:** `apps/client/test/i18n.test.ts` (`npm test -w @nusantarax/client`) mengaudit:
  - id/en sinkron dan placeholder sama;
  - kunci yang dipakai ada;
  - awalan dinamis dan keluarga enum lengkap;
  - kunci validasi shared ada;
  - tidak ada kunci yang tidak terpakai;
  - tidak ada teks JSX/atribut hardcoded.
  - Kunci baru yang dibentuk dinamis harus memakai awalan literal (`t(\`ns.x.${v}\`)` atau `t('ns.x.' + v)`).
- **Peta:** `WorldScene` membuat paling banyak `CHUNK_BUILDS_PER_FRAME` (2) tekstur chunk baru per frame (`cullPending`), dan saat kamera diam memanaskan satu chunk tiap `PREWARM_EVERY_FRAMES` frame.
  - `dev/FpsMeter.tsx` (Panel Dev) menampilkan FPS rata-rata, minimum per detik, dan frame terlama selama 5 detik, plus `window.__nxFps` untuk skrip.
- **Letusan:** `pruneEruptions` (`world/eruption.ts`, dipanggil di kejadian *expire*) menghapus siklus `done` yang berakhir sebelum `lastUpdatedAt` kota tertua di radius dan `gatherStartedAt` pengumpul tertua di radius.
- **Password:** `createPasswordHasher(options?)` (`auth/password.ts`) disuntikkan ke rute auth dan dev lewat `buildApp({ passwordHashOptions })`.

Alat simulasi balancing (Fase 10B-1):
- **`tools/balance`** (workspace `@nusantarax/balance`, tsx) hanya memakai rumus dan config dari `@nusantarax/shared`, tanpa server. **Tidak pernah mengubah angka game.**
  - Modul simulasi murni di `src/sim/`:
    - `economy.ts`: pemain "rajin" sampai Markas 10, varian kota saja dan kota + kumpul;
    - `troops.ts`, `battle.ts` (komposisi, `byBudget`/`byPower`, `duelMatrix`, `dominant`);
    - `camps.ts` (`minimumWin`, `campRow`), `gather.ts` (`GATHER_STAGES`, `gatherCycle`);
    - `fortress.ts` (`siegeNpc`, `minimumCapture`), `material.ts` (A* di peta asli, `contestThreshold`).
  - `analysis.ts` menjalankan semuanya sekali.
  - `report.ts` menulis Markdown. Waktu selalu waktu game pada TIME_SCALE=1 dengan format "5 j 20 m" (`format.ts` → `hm`), dan nama unit, bangunan, serta faksi mengikuti locale id / GDD.
  - `proposals.ts` berisi usulan: nilai sekarang dibaca dari config; dampak dihitung dengan uji "bagaimana jika" lewat parameter simulasi (`gatherRateMultiplier`, `garrisonScale`, …), bukan dengan mengubah config.
- **`npm run balance`** → `docs/BALANCING_REPORT.md` (dibuat ulang, jangan diedit manual). Bagian h membaca `tools/balance/data/botrun.json`.
- **`npm run balance:botrun -- --minutes 30`** (`src/botrun.ts`):
  - perlu `npm run dev` dengan TIME_SCALE=10;
  - menetralkan ketiga benteng lewat `POST /api/dev/fortress` (akun sekali pakai, password acak tidak disimpan);
  - menjalankan 20 bot baru (`--credentials tools/balance/data/bots-10b.local.json`, aliansi "Uji Barat,Uji Timur", `--boost` saja);
  - selama run membaca `apps/server/dev.db` **read-only** (`better-sqlite3` `readonly`, hanya SELECT) tiap 5 detik;
  - analisis kepemilikan ada di `botrunData.ts` (`summarizeOwnership`).
  - Berkas `tools/balance/data/*.local.*` di-ignore git.
- **Bot:** opsi baru `--credentials FILE` (relatif ke folder tempat npm dijalankan). Berkas baru berarti akun bot baru.

Penerapan balancing (Fase 10B-2):
- **Angka yang diputuskan** (semua di `packages/shared/src/config/`, dengan komentar "Phase 10B-2"):
  - laju kumpul 2.500/jam (`march.ts`), Tambang Obsidian 650/jam (`buildings.ts`);
  - Rover 25/35/10, pengali biaya T2 1,55 dan T3 2,6 (`units.ts`);
  - garnisun NPC benteng ×3,5 / ×3 / ×4 (`fortress.ts`), hadiah kamp lv1–3 1.600 / 3.300 / 6.000 (`camps.ts`);
  - jendela Material 30 menit, Material tetap level 8 (`eruption.ts`).
- **Laporan:** `npm run balance` menulis bagian "Perubahan 10B-2" (sejak 11B-1b diganti "Perubahan 11B-1b"; versi 10B-2 diarsipkan di `docs/BALANCING_REPORT_11B1.md`) dengan membandingkan `tools/balance/data/baseline-10b1.json` (snapshot angka lama, `snapshot.ts`). Snapshot baru: `npm run balance -- --write-baseline <file> "<label>"`. Laporan 10B-1 diarsipkan di `docs/BALANCING_REPORT_10B1.md`.
  - Ringkasan dan usulan dihitung dari data. `STATUS_10B1` di `proposals.ts` mencatat nasib 9 usulan 10B-1; `proposals(a)` hanya memuat masalah yang masih tersisa.
  - Bagian h membandingkan `botrun.json` dengan `botrun-10b1.json` dan menghitung pertempuran/kumpul di titik Material dari tabel `Report` (read-only).
- **`balance:botrun`** menerima `--credentials`, `--alliances`, `--seed`, `--out`, `--note`, serta `--server` + `--db` untuk menguji di server kedua (port lain) yang memakai salinan database, tanpa menyentuh `dev.db`.
- **Reset dunia dev:** `npm run db:reset-world -w @nusantarax/server -- --keep dony [--fresh] --yes` (`apps/server/scripts/reset-dev-world.mjs`). Server harus mati; tanpa `--yes` hanya simulasi; selalu membuat cadangan `dev.db.bak-*`. Lihat `docs/CARA_MENJALANKAN.md`.

Rilis & CI (v1.0.0):
- **Versi:** `version` di `package.json` root = versi game; semua workspace memakai angka yang sama. Server membacanya di `apps/server/src/version.ts` (`GAME_VERSION`, dikirim di `GET /health` → `version`). Client lewat Vite `define` `__GAME_VERSION__` (`ui/GameVersion.tsx`, kunci i18n `app.version`) di layar masuk dan HUD kiri.
- **`tools/release`** (workspace `@nusantarax/release`): `src/changelog.ts` berisi rumus murni (naik versi, `releaseChangelog`, `versionNotes`, `isPrerelease`) yang diuji; `src/main.ts` adalah script rilis; `src/notes.ts` dipakai workflow rilis.
- **GitHub Actions:**
  - `.github/workflows/ci.yml`: push/PR ke `main`, kecuali perubahan yang hanya menyentuh `docs/**` dan `**/*.md`. Concurrency per ref; isinya `npm ci` → `prisma generate` → typecheck → lint → test → `vite build`. Workflow ini juga `workflow_call`.
  - `.github/workflows/release.yml`: tag `v*.*.*` → CI → cek tag = versi → catatan dari CHANGELOG → `gh release create` (`GITHUB_TOKEN`, `contents: write`). Tag dengan akhiran ditandai pre-release.
- `.gitignore` juga mengabaikan `*.db.bak-*` (cadangan `db:reset-world`) dan `tools/balance/data/*.local.*`.

Plot kota dan bangunan produksi ganda (Fase 11A-1):
- **Tata letak:** `config/cityLayout.ts` (`CITY_LAYOUT`: 24×24, cincin Tembok, 30 plot; `CITY_PLOTS`, `plotById`, `plotsOfType`, `isPlotOpen`, `plotHqLevel`, `openPlotCount`, `startingBuildings`, `validateCityLayout`, `cityLayoutAscii`). Plot punya `buildingType` (`BuildingKey` atau `FUTURE_BUILDING_KEYS` = reruntuhan, `null` = cadangan tersembunyi), `unlock` `{ hqLevel } | { version }`, `instanceIndex`, `district`. `CITY_GRID_SIZE` dan `BuildingConfig.slot`/`requiredHqLevel`/`startingLevel` sudah dihapus.
- **Tabel produksi:** `config/productionTables.ts` (`PRODUCTION_TABLES`, **dibuat** oleh `npm run balance -- --production-tables`, solver di `tools/balance/src/sim/cityTables.ts`; jangan diedit manual). Acuan v1.0 beku: `LEGACY_V1_PRODUCTION` (`config/economy.ts`) + `formulas/legacy.ts`. Syarat diperiksa `checkProductionTables` (`formulas/productionTables.ts`, juga `standardPath`, `paybackTable`). `BUILDINGS` produksi tidak punya `baseCost`/`baseDurationSec` lagi (`PRODUCTION_BUILDING_KEYS`, `isProductionBuilding`).
- **Rumus per instans:** `upgradeCost`, `upgradeDurationMs`, `productionPerHour` (satu instans), `cityEconomy(buildings[], bonuses, productionMultiplier, legacy?)` menjumlah semua instans; `levelOf(buildings, key)` = level tertinggi jenis itu (Markas, Gudang, Barak, Rumah Sakit: levelnya). `checkBuild(input, plotId)` dan `checkUpgrade(input, buildingId)` dengan `input = { buildings, queueBusy, amounts }`.
- **Skema:** `Building.plotId` (unik `[cityId, plotId]`; plot kosong = tidak ada baris; level 0 = sedang dibangun), `BuildingUpgrade.buildingId` (relasi, cascade), `City.layoutVersion`. Migrasi `city_plots`.
- **`CityState.buildings`** = array `BuildingInstance { id, plotId, key, level }`; `queue` punya `buildingId` dan `plotId`; `CompletedItem` bangunan punya `plotId`.
- **Endpoint:** `POST /api/city/plots/:plotId/build`, `POST /api/city/buildings/:buildingId/upgrade` (rute lama per kunci dihapus). Batal antrean menghapus baris level 0. Dev: `POST /api/dev/city/building {plotId, level}` (level 0 = kosongkan plot).
- **Migrasi kota lama (aturan wajib):** kota dengan `layoutVersion < CITY_LAYOUT.version` berproduksi dengan rumus v1.0 (`isLegacyCity` di `catchUpCity`/`readCityState`). `syncCityLayout` (`city/layout.ts`) dipanggil di `index.ts` **sebelum** `syncWorld` dan scheduler: per kota `catchUpCity` (rumus lama) → `planCityMigration` (`formulas/cityMigration.ts`) → isi plot → kompensasi sekali + laporan `city_compensation` → `layoutVersion`. Kota baru dibuat lewat `newCityLayout()`. Menaikkan `CITY_LAYOUT.version` berarti menulis ulang alur migrasi ini.
- **Cek salinan DB:** `npm run db:check-layout -w @nusantarax/server -- --db <salinan.db> [--json out]` (menolak `dev.db`; jalankan `prisma migrate deploy` ke salinan dulu).
- **Test:** helper `src/test/buildings.ts` (`setBuilding`, `plotOf`, `levelIn`).
- **Client:** panel per plot (`PanelTarget = { plotId, tab }`, `city/plots.ts`: `firstPlot`, `plotName`, `ruinVersion`), `CityScene` 24×24 dengan placeholder (gaya `ruinSlot` di manifest), panel sementara `city/PlotList.tsx` (dihapus di 11A-2), `dev/DevPlotTools.tsx`.
- **Bot:** `chooseUpgrade` mengembalikan `BuildAction` (`build` plot kosong dulu, lalu instans terendah); `buildActionPath`.

Tampilan kota baru (Fase 11A-2):
- **Manifest kota** (`apps/client/src/assets/manifest.ts` → `cityAssets`, satu-satunya tempat path aset; test menolak path lain):
  - `background` (4 potongan 2048×1024 2×, `origin`);
  - `buildings[key]` = `LevelVariant[]` (`LEVEL_BANDS` 1–3/4–6/7–10), `ruins[futureKey]`, `markers[kind][2|3]`, `icons[kind]`;
  - `label`, `camera` (zoom 0,6–1,5, zoom default), `grid`, `progress`.
  - `SpriteAsset` = `{ key, url, footprint, canvas 512×512, anchor (256,384), height, resolution: 2 }`. `height` (px 2× dari jangkar ke puncak gambar) menentukan posisi label dan area klik. `buildingSprite(key, level)`, `citySprites()`, `cityImageAssets()`.
  - Kunci tekstur berawalan `cityart.` (bukan `city.`, yang merupakan namespace i18n).
- **Spesifikasi gambar dan kamera Blender:** `docs/ASSET_SPEC.md`. File di `apps/client/public/assets/city/**`. Placeholder dibuat `npm run assets:placeholders -w @nusantarax/client` (`apps/client/scripts/make-city-placeholders.ts`, encoder PNG + rasterizer sendiri, tanpa dependensi).
- **Mipmap per tekstur:** `game/textureMipmaps.ts` (`enableMipmaps`) dipanggil di `BootScene` hanya untuk `cityImageAssets()`. Config game tidak memakai `mipmapFilter` global, jadi tekstur peta dunia dan kabut tidak terpengaruh. Phaser hanya me-mipmap tekstur pangkat dua.
- **Fungsi murni (diuji di `apps/client/test/`):** `game/cityCamera.ts` (`clampView`, `zoomAt`, `panBy`, `defaultZoom`, `centerOnFree`, `viewRect`, `isDrag`) dan `game/cityGeometry.ts` (`plotCenter`, `plotDiamond`, `spriteRect`, `backgroundRect`, `artHeight`, `plotUnderPoint` (klik menurut piksel gambar, 11F), `isVisible`, `labelMode`, `plotDepth`). Test aset (`cityAssets.test.ts`) memeriksa ukuran PNG, format, dan tinggi gambar.
- **Scene** `game/scenes/CityScene.ts`:
  - satu container per plot (penanda, highlight, pulse, bangunan/reruntuhan, perancah) dengan depth menurut y jangkar;
  - label Phaser `Text` (resolution = devicePixelRatio, `setScale(1/zoom)`, teks hanya di-set saat berubah) dan ikon sprite di depth 100;
  - culling per plot; bilah progres digambar ulang tiap 250 ms; kamera disimpan antar scene (`sessionView`).
- **Bridge** `game/cityBridge.ts`: `CityViewModel { plots: CityPlotView[], selected, buildMode }`, `hover` (scene → React, untuk tooltip DOM), `focusPlot`, `focusHq` (React → scene). View model dibuat `city/plotViews.ts` (`plotViews`, `citySummary`). Scene memakai signature per plot, jadi hanya plot yang berubah yang digambar ulang.
- **React:** `city/CityToolbar.tsx` (slot `leftBottom`: Ke Markas, Mode bangun), `city/CitySummary.tsx` (slot `right`), `city/PlotTooltip.tsx` (portal ke body), panel per status di `BuildingPanel`. Panel Dev: "Isi semua plot" (`DevPlotTools`).

Alur aset Blender (Fase 11A-3):
- **`tools/render`** (workspace `@nusantarax/render`):
  - Python Blender di `blender/`: `render.py` (job: `sprite`, `background`, `calibrate-*`, `inspect`, `webp`, `decode`), `nx.py` (scene, kamera, cahaya, material, impor, `place`, `cut_above`), `nx_ground.py` (latar, alas plot, WebP).
  - TypeScript di `src/`: `spec.ts` (`RENDER`: kamera, matahari **55°**, cahaya isi, Cycles, palet; `buildRenderSpec`, `layoutHash`), `main.ts` (CLI), `png.ts` (codec PNG murni, normalisasi tanpa metadata), `measure.ts` (`measureSprite`, `borderAlpha`, `haloShare`, `visibleShadow`), `calibrate.ts`, `compare.ts` (`VISUAL_MATCH`), `fog.ts` (kabut tepi latar, `seamStep`), `shadowFit.ts` (batas tinggi), `webp.ts`.
  - Resep JSON di `recipes/` (model dari `NX_ASSETS_SRC`, penempatan dalam petak relatif ke pusat plot, peta material ke palet, `also` untuk kunci lain yang memakai gambar yang sama).
  - `BLENDER_PATH`/`NX_ASSETS_SRC` di env atau `tools/render/.env.local` (di-ignore). Output kerja di `build/render` (di-ignore).
- **Metadata sprite:** `apps/client/src/assets/city-art.meta.json` (tinggi di atas jangkar, kotak, bayangan, sumber, `background.format`/`layoutHash`) ditulis oleh pipeline dan `assets:placeholders`. **Jangan diedit manual.** Manifest membaca `height` dan format latar dari file ini.
- **Aturan wajib:**
  - Setelah mengubah plot, `CITY_GROUND`, atau properti (`props.ts`), render ulang latar (`npm run render:assets -- background --install`). Test aset gagal kalau `layoutHash` berbeda.
  - Bayangan tidak boleh menyentuh 2 px tepi kanvas. Markas wajib bertingkat (batas tinggi di `docs/ASSET_SPEC.md` §5).
  - `assets:placeholders` tidak menimpa file hasil render, kecuali dengan `--force`.
- **Shared:** `CITY_GROUND`, `cityGroundAt`, dan `validateCityGround` (`config/cityLayout.ts`): jalan, tembok, dan distrik per petak. Tidak ada plot di atas jalan. Kedutaan dipindah ke (20,5) Utara.
- **Label kota:**
  - `labelMode(focused, showNames)`: lencana di semua zoom; nama hanya untuk plot yang di-hover/dipilih atau saat "Tampilkan nama" aktif.
  - Pilihan "Tampilkan nama" ada di `CityViewModel.showNames`, tombolnya di `CityToolbar`.
  - Disimpan per pemain di localStorage: `city/showNames.ts` (hook) dan `city/showNamesSetting.ts` (fungsi murni, diuji).
- **Client:** zoom minimum dinamis `minZoomFor`/`coverZoom` (`game/cityCamera.ts`; `clampView` menaikkan zoom sampai latar menutupi seluruh area). Latar hasil render berformat WebP q90 dengan kabut abu di tepi.
- **Git LFS:** `apps/client/public/assets/city/**/*.{png,webp,jpg}`. CI memakai checkout tanpa LFS, cache `.git/lfs`, lalu `git lfs pull`. Hasil render hanya di-commit di titik penting.

Inventori item (Fase 11B-1):
- **Config:** `config/items.ts`
  - `ITEMS`/`ITEM_LIST` (id, category, rarity, iconKey, effect union `speedup | resource | chest`);
  - `LOOT_TABLES`, `STARTER_PACK`, `UPDATE_V1_1_PACK`, `GRANT_KEYS`, `CAMP_ITEM_DROPS`, `ERUPTION_ITEM_REWARDS`.
- **Rumus murni:** `formulas/items.ts` (`rollLoot`, `rollLootTimes`, `campItemDrop`, `eruptionGatherItems`, `mergeItemStacks`, `speedupSeconds`, `expectedLootSpeedupSeconds`).
- **Tipe:** `types/items.ts` (zod; error `item_blocked` dengan alasan `not_owned | use_on_queue`; socket `inventory:changed`; laporan `item_grant`; `items` di laporan pertempuran dan kumpul).
- **Skema:** `InventoryItem` (unik `[playerId, itemId, expiryKey]`; `expiresAt` disiapkan), `ItemOperation` (grant/use/dev, `idempotencyKey` unik per pemain, hasil JSON), `ItemLedger` (delta, saldo), `Player.inventorySeenAt`, `March.gatherMaterial`. Migrasi `items`.
- **Server** `src/items/`:
  - `store.ts`: `grantItems` (SATU pintu untuk hadiah, idempoten dengan kunci), `changeItem` (tidak pernah di bawah 0, selalu dengan ledger), `readInventory`, `unseenCount`.
  - `use.ts`: `useItem` dalam transaksi. Kunci yang sama mengembalikan hasil lama; P2002 karena permintaan paralel diulang sekali di rute.
  - `effects.ts`: registri `ITEM_EFFECTS` per `effect.kind` (speedup = null sampai 11B-2).
  - `routes.ts`: `GET /api/inventory`, `POST /api/inventory/seen`, `POST /api/inventory/use`.
  - `sync.ts`: `syncUpdateGifts`, dipanggil di `index.ts` setelah `syncCityLayout`.
  - `devRoutes.ts`: `POST /api/dev/items`, `POST /api/dev/items/starter-pack`, `GET /api/dev/items/ledger`.
- **Aturan wajib:**
  - Hadiah item selalu lewat `grantItems`, di dalam transaksi pemanggil.
  - Hadiah yang terjadi saat catch-up march memanggil `out.gainItems(...)`, dan `buildNotices`/`sendNotices` meneruskannya sebagai `inventory:changed` setelah commit.
  - Hadiah sekali seumur akun memakai `GRANT_KEYS`.
- **Uji salinan DB:** `npm run db:check-items -w @nusantarax/server -- --db <salinan.db>` menjalankan Paket Pembaruan dua kali dan menolak `dev.db`.
- **Client:**
  - `inventory/InventoryContext.tsx`: state, socket, toast; idempotensi lewat `newRequestKey` per niat.
  - `InventoryDrawer.tsx` dan `format.ts` (`formatGameDuration`: waktu game).
  - Ikon item ada di manifest (`itemAssets`, placeholder dari `assets:placeholders`), dan `dev/DevItemTools.tsx`.

Penyeimbangan durasi (Fase 11B-1b):
- **Config:** `BUILD_CURVES` (`config/economy.ts`: kurva durasi `{keepUpTo 5, atTen 30, shape 0.5}`, kurva biaya `{keepUpTo 5, atTen 4.5}`, `productionDurationFactor` 6), `MILITARY.trainingTimeMultiplier` 4 / `healingTimeMultiplier` 3, `CAMPS.reward` lv4–7 dinaikkan. Level 1–5 tidak berubah.
- **Rumus:** `buildCurveMultiplier`, `curvedCost`, `warehouseLevelFor` (`formulas/buildings.ts`). `upgradeCost`/`upgradeSeconds` menerapkan kurva untuk bangunan non-produksi; bangunan produksi membawanya lewat `PRODUCTION_TABLES` (dibuat ulang: `solveProductionTables` = `solveBaseTables` 11A-1 + kurva). Waktu rawat dihitung dari waktu latih **dasar** (sebelum ×4).
- **`checkProductionTables`:** acuan v1.0 di `standardPath(tables, curved = true)` diberi kurva yang sama; pita investasi 0,9–1,25× hanya sampai Markas 5, lalu `TABLE_CONDITIONS.curvedInvestment` 0,75–1,25×; monoton tetap.
- **`warehouse_too_small`** (`checkUpgrade`/`checkBuild`, dengan `requiredWarehouseLevel`): hanya kalau upgrade belum terjangkau dan biaya melebihi kapasitas Gudang. Client: pesan `upgradeBlocked.warehouse_too_small` + tombol `city.openWarehouse` (`BuildingPanel` prop `onOpenPlot`). Bot: `nextChoiceNeedsWarehouse` di `chooseUpgrade`.
- **Antrean lama** tetap memakai `endsAt` dan `paid*` yang tersimpan (test `routes/durations11b.test.ts`).
- **Laporan:** `npm run balance` membandingkan dengan `tools/balance/data/baseline-11b1a.json` (`changes11b.ts`); laporan sebelumnya diarsipkan di `docs/BALANCING_REPORT_11B1.md`. `--duration-study` bersifat historis (P5 sudah di config) dan butuh `--force`.

Stamina dan hadiah kamp (Fase 11B-1c):
- **Config:** `config/stamina.ts` (`STAMINA`: `max`, `regenPerHour` waktu game, `campAttackCost[level]`; angka sementara sampai langkah balancing 11B-1c). Item `stamina_s`/`stamina_m` (kategori dan efek `stamina`) di `config/items.ts`.
- **Rumus murni:** `formulas/stamina.ts` (`staminaAt`, `staminaFullInMs`, `staminaReadyInMs`, `campAttackStaminaCost`). `checkMarch` menerima `stamina`, target kamp membawa `level` (`{ kind: 'camp', level }`), alasan baru `insufficient_stamina`, hasil `ok` membawa `staminaCost`.
- **Skema:** `Player.stamina` + `Player.staminaUpdatedAt` (`null` = penuh), `March.staminaCost`. Migrasi `stamina`.
- **Server:** `players/stamina.ts` (`staminaOf`, `settleStamina`, `changeStamina`, `refundMarchStamina`, `staminaView`). `sendMarch` memotong stamina; `cancelMarch` (semua alasan tanpa pertempuran) dan recall march `outbound` mengembalikannya sekali (`staminaCost` jadi 0). Handler item `stamina`. `CityState.stamina` = `{ value, at, max, regenPerHour }`. Dev: `POST /api/dev/stamina {value}`.
- **Client:** `city/stamina.ts` (prediksi murni), `city/StaminaStatus.tsx` di HUD kiri `GameScreen` (semua layar), biaya dan alasan di `SendMarchPanel`, tab Stamina di inventori, ikon `stamina` di manifest, atur stamina di `DevServerTools`.
- **Bot:** `staminaNow` dan `chooseCamp(..., stamina)` (hanya kamp yang biayanya terjangkau; statistik `skip:stamina`), `precheckMarch` mengirim stamina ke `checkMarch`.
- **Angka (bagian balancing, varian B):** biaya stamina lv1–8 4/4/6/10/16/17/19/20, kapasitas 120, isi ulang 12/jam; `CAMPS.reward` lv6–8 35.000/42.400/46.600; `campReward(level, zone)` = dasar × `CAMPS.zoneRewardMultiplier` (semua 1,0); `CAMPS.rewardRatioCap` per zona; `chest_ash` hanya percepatan; `expectedLootResources`/`expectedCampChestResources`, `campLevelZones`.
- **Balance:** `tools/balance/src/sim/profiles.ts` (pendapatan builder/gatherer/raider per tahap, `raidOption`, `evaluateVariant`, `rewardCapRows`) dan `tools/balance/src/stamina11c.ts` (bagian laporan "Stamina dan hadiah kamp": sebelum, varian A/B, anggaran peti, catatan pengumpulan akhir). Ringkasan laporan dihitung dari data (`summaryFacts`) dan diuji terhadap tabel bagian a.
- **dev.db:** sebelum menjalankan sesuatu yang mengubah `dev.db` (termasuk `npm run dev` dengan migrasi baru), buat cadangan dulu, dan uji migrasi baru pada salinan (`--db`/salinan) sebelum ke `dev.db`.
- **Uji asap:** `node apps/server/scripts/smoke-account.mjs` membuat akun uji (bukan bot, bukan dony) dengan server dev berjalan; kredensial di `apps/server/.smoke-account.local.json` (di-ignore).

Penanda benteng menembus Kabut Abu (fase kecil sebelum 11B-2):
- **Nama di kode: "map marker"**, karena `World.landmarks` sudah berarti nama tempat geografis (Rinjani dll.).
- **Shared:** `config/mapMarkers.ts` (`MAP_MARKER_KINDS` = `fortress`, `MAP_MARKERS` dari `WORLD.fortresses`, `mapMarkerAt`). Data statis ini publik dan tidak dikirim server.
- **Aturan informasi:** kepemilikan zona publik (`territories` di `GET /api/world` untuk semua benteng, aturan 7B). Garnisun, `npcPresent`, perisai, dan status perebutan hanya ada di entri `fortresses[]`, yang disaring kabut. Tidak ada event socket yang membawa data benteng ke pemain lain. Dikunci oleh `routes/mapMarkers.test.ts` (REST dan Socket.IO; endpoint dev aliansi membuka benteng bagi pemanggilnya, jadi test memakai akun dev terpisah).
- **Dua keadaan saja:** terbuka (informasi langsung) atau tertutup ("Belum diintai"). Kabut tidak pernah menutup kembali, kecuali pemain yang keluar dari aliansi (kembali ke kabutnya sendiri).
- **Client:**
  - `game/mapMarkers.ts` (murni: `MapMarkerView`, `markerLabelScale`, `markerSignature`) dan `world/markers.ts` (`markerViews`, `markerOwner`);
  - `WorldViewModel.markers`; `WorldScene.drawMarkers` menggambar hanya penanda tersamar di depth 1,6 (di atas kabut dan area letusan, di bawah objek), digambar ulang hanya kalau tanda tangannya berubah;
  - label penanda dan label benteng terbuka memakai skala 1/zoom yang dibatasi (`scaleMarkerLabels`, dihitung ulang hanya saat zoom berubah);
  - `MiniMap` menerima `markers`; `TileInfoPanel` punya bagian penanda untuk petak berkabut dan baris "Informasi langsung" untuk benteng terbuka;
  - gaya `world.marker` di manifest, teks `world.marker.*`.

Antrean kedua, percepatan, selesai gratis (Fase 11B-2):
- **Config:** `config/queues.ts` (`QUEUES`: `maxBuildSlots` 2, `secondBuildQueueHqLevel` 4, `freeFinishSeconds` 300, `wasteWarnShare`/`wasteWarnSeconds`, `botAutoSpeedupMinSeconds` 3600; `QUEUE_KINDS`, `QUEUE_ORDER`).
- **Rumus murni:** `formulas/speedup.ts`:
  - `speedupFits`, `speedupStock`, `remainingGameMs`;
  - `planSpeedup(remainingMs, stock, 'finish' | 'no_waste')`: knapsack menit; prioritas pemborosan → item umum paling sedikit → item paling sedikit. Sisa dibulatkan ke atas untuk `finish` dan ke bawah untuk `no_waste`;
  - `applySpeedup`, `speedupItemsSeconds`, `canFreeFinish`/`freeFinishRealMs`, `isWastefulSpeedup`;
  - slot: `buildSlotCount`, `unlocksSecondQueue`, `freeBuildSlot`, `freeBuildSlotCount`, `buildQueueInput(state)`.
  - `checkBuild`/`checkUpgrade` menerima `{ freeSlots, busyBuildingIds }` (bukan `queueBusy`), dengan alasan baru `no_free_slot` dan `same_building`; `queue_busy` dihapus dari `UPGRADE_BLOCK_REASONS`. Batas level = Markas saat ini.
  - `expectedLootItems`/`expectedLootItemsOf` (`formulas/items.ts`): nilai harapan peti yang tepat, termasuk jaminan rarity.
- **Skema (migrasi `build_queues`):**
  - `BuildingUpgrade.slot` (unik `[cityId, slot]`), `buildingId` unik (relasi 1:1 `Building.upgrade`), `City.upgrades[]`, `City.secondQueueUnlocked`;
  - `speedupMs` (game ms) di ketiga antrean.
  - Migrasi data mengisi `secondQueueUnlocked` untuk Markas ≥ 4. Antrean lama menjadi slot 1 dengan `endsAt`/`paid*` tetap.
  - Cek salinan DB: `npm run db:check-queues -w @nusantarax/server -- --db <salinan-sebelum-migrasi.db>` (menjalankan `migrate deploy` ke salinan lalu membandingkan; menolak `dev.db`).
- **Aturan wajib (berkas migrasi LF):** Prisma menyimpan sha256 isi `migration.sql` saat migrasi diterapkan. Berkas migrasi harus selalu LF:
  - `.gitattributes` memaksanya lewat `*.sql text eol=lf` dan `apps/server/prisma/migrations/** text eol=lf`;
  - `scripts/check-migrations-eol.mjs` dijalankan sebelum `prisma migrate deploy` (`predev`) dan `db:migrate`, dan ikut diuji (`src/test/migrationsEol.test.ts`);
  - jangan menulis migrasi dengan alat yang menghasilkan CRLF (misalnya Python `open(..., 'w')` di Windows tanpa `newline='\n'`).
  - Perbaikan manual `dev.db` ada di `docs/CARA_MENJALANKAN.md` § "Masalah umum".
- **API (K5, memutus kompatibilitas):**
  - `CityState.queues[]` (`slot`, `speedupMs`) dan `secondQueueUnlocked`; `trainingQueue`/`healingQueue` punya `speedupMs`;
  - `CompletedItem` bangunan punya `slot`, dan semua item antrean punya `via?: 'speedup' | 'free_finish'`;
  - rute: `POST /api/city/queue/:slot/cancel` (rute tanpa slot dihapus), `POST /api/city/speedup/preview` (item atau mode, tanpa perubahan), `POST /api/city/speedup` (item pilihan), `POST /api/city/speedup/auto` (`mode`, `expect` = item pratinjau; pilihan server sama dengan atau bagian dari `expect` → langsung dipakai, `withinPreview`; item di luar `expect` atau jumlah lebih banyak → `plan_changed` tanpa memakai item), `POST /api/city/queue/:slot/free-finish`.
  - Error `speedup_blocked` (`SPEEDUP_BLOCK_REASONS`, opsional `preview`), ditampilkan client lewat `speedupBlocked.*`.
- **Server** `city/speedup.ts`, dipanggil lewat `createCityHandler` (`routes/speedup.ts`). Urutannya: catch-up dunia + kota (antrean yang sudah selesai → `queue_finished`, item tidak terpakai) → cek item → `ItemOperation` (`source` `speedup` / `free_finish`, kunci idempoten, hasil = pratinjau) + ledger → `endsAt` dipotong `scaleDuration` → kalau jatuh tempo, `catchUpCity` lagi.
  - `MutationContext.addCompleted` menambahkan penyelesaian itu sesudah `completed` dari catch-up, jadi `city:updated` tetap berurutan.
  - `catchUpCity` mengurutkan kejadian menurut `endsAt` → `QUEUE_ORDER` → slot → id, dan membuka `secondQueueUnlocked` saat upgrade Markas mencapai lv4.
  - P2002 (kunci idempoten paralel) diulang sekali.
- **Endpoint dev:** `POST /api/dev/city/queue-remaining { queue, remainingGameSeconds }` dan `POST /api/dev/city/second-queue { unlocked }` (diuji 404). `dev/city/hq` dan `dev/city/building` (hq ≥ 4) juga membuka antrean kedua.
- **Aturan tampilan waktu (K3, wajib):**
  - Hitung mundur antrean di HUD memakai **waktu nyata**, sesuai jam.
  - Durasi item, ambang selesai gratis, pratinjau sisa waktu, dan pemborosan memakai **waktu game** (`formatGameDuration`; sisa game = sisa nyata × `timeScale`).
- **TIME_SCALE dan selesai gratis:** ambangnya 5 menit waktu game = `scaleDuration(300 000, timeScale)` nyata. TIME_SCALE 10 → 30 detik nyata, TIME_SCALE 60 → 5 detik nyata. Begitu juga item percepatan: 1 jam di TIME_SCALE 10 memotong 6 menit nyata. Nilainya sama dalam waktu game.
- **Client:**
  - `city/QueueList.tsx`: dua slot bangun (slot 2 terkunci "Markas lv4") + latih + rawat, dengan `city/QueueActions.tsx` ("Percepat" / "Selesaikan gratis") di HUD dan di `QueueStatus` panel;
  - `city/SpeedupPicker.tsx`: `SpeedupPickerProvider` di `GameScreen` di dalam `HudLayout`; item cocok + pratinjau lokal, pakai otomatis + mode + konfirmasi;
  - `city/speedupView.ts` berisi fungsi murni yang diuji;
  - `ApiError.preview`; toast selesai menambah "(dipercepat)" / "(selesai gratis)"; Panel Dev (`DevServerTools`): atur sisa waktu dan buka/tutup antrean kedua.
- **Bot:**
  - `decide.ts`: `chooseFreeFinish`, `chooseHqSpeedup` (no_waste, sisa > 1 jam), `choosePack`, `chooseChest`, `requestKey`; `actionFor` memakai `buildQueueInput`.
  - `bot.ts`: `itemStep` (free finish dan percepatan Markas hanya untuk builder; paket dan peti hanya saat perlu), inventori dibaca tiap 3 siklus.
  - Tabungan Markas: `spendableAfterHqReserve` (latihan builder; gatherer di bawah Markas 6) dan `chooseBuilderUpgrade` (Markas dulu, upgrade lain dari sisa). Tanpa `--boost`, bot lama macet di Markas 4.
  - `msUntilFreeFinish`: builder bangun lebih awal untuk jendela selesai gratis.
  - Statistik `state:two_build_slots` / `state:speedup_game_minutes` (baris `keadaan`).
- **Balance:**
  - `sim/queues.ts` memakai aturan nyata: `checkUpgrade` dua slot, `unlocksSecondQueue`, `canFreeFinish`, dan model `items` (stok diskret + `planSpeedup` no_waste; `openChestsExpected`, `flowFromHq`, `startAtHq`). Model anggaran kontinu (`speedupPerDayMs`) tetap untuk studi historis.
  - `sim/speedupBudget.ts` berisi sumber per hari, pembagian item umum, `CURRENT_SOURCES`/`PROPOSED_SOURCES`, dan `scenarioCItems`.
  - `speedup11b2.ts` berisi bagian laporan "Fase 11B-2" (skenario a/b/c vs studi P5, anggaran, isi peti sebelum/sesudah, tuas Markas 6). `BEFORE_11B2_SOURCES` menyimpan isi peti lama sebagai pembanding.
- **Angka yang diputuskan (2026-11-17, `config/items.ts` `LOOT_TABLES`):**
  - `chest_ash` 1 tarikan;
  - `chest_ember` 2 tarikan, `guaranteeRarity: 'uncommon'`, tanpa `speed_any_3h`/`speed_any_8h`;
  - `CAMP_ITEM_DROPS` tetap.
  - Anggaran: umum + bangun ≤ 20% waktu bangun harian; latih + rawat ≤ 25% (usulan); sumber 11B 40% (paket awal 25 / kamp 40 / Material 35).
  - Markas 6: tanpa tuas (cadangan T7 di `docs/TODO.md`).
- **Konfigurasi preview (`.claude/launch.json`):** berkas lokal per mesin yang di-ignore git, dibuat dari `.claude/launch.example.json` oleh `scripts/ensure-launch.mjs` (`postinstall` root). Konfigurasi khusus mesin (misalnya `dev-node24` di mesin ini, karena `npm` di PATH runner preview adalah Node 22 sedangkan `better-sqlite3` dikompilasi untuk Node 24) hanya ditambahkan di berkas lokal. Jangan meng-commit `launch.json`.

Penyintas dan Pondok Penyintas (Fase 11C-1):
- **Config:** `config/survivors.ts` (`SURVIVORS`: kapasitas Pondok, `naturalShare`, `naturalIntervalSeconds`, `slotsByLevel`, `slotBuildings`, bonus per pekerja, latih/rawat −5%, tukang +1% maks +10%, `rescuePerWin`, `found`, `newCity`, `update`; `SURVIVOR_SOURCES`, `AUTO_ASSIGN_PRIORITIES`).
  - `survivor_lodge` sekarang `BuildingKey`: kelas non-produksi P5, basis seperti Barak. Plot `survivor_lodge` dibuka `{ hqLevel: 1 }` dengan `startingLevel: 1`. `CITY_LAYOUT.version` tidak naik, dan `layoutHash` aset tidak berubah.
- **Rumus murni:** `formulas/survivors.ts`:
  - kapasitas dan slot: `lodgeCapacity`, `naturalCap`, `slotsFor`, `effectiveWorkers`;
  - kedatangan alami: `naturalArrivals`, `naturalIntervalRealMs`;
  - sumber: `expectedRescue`/`rescueRoll` (floor + sisa), `foundChance`/`foundRoll` (tanpa undian kalau muatan 0);
  - bonus: `trainingTimeMultiplier`/`healingTimeMultiplier`, `idleBuildBonus`/`idleBuildDurationMultiplier`;
  - penugasan: `checkAssign`, `planAutoAssign`.
  - Rumus lama mendapat parameter yang hasilnya sama persis saat nilainya 1/0: `BuildingRef.workers?` di `cityEconomy` (bonus pekerja hanya untuk kota v1.1), `upgradeDurationMs(…, speedMultiplier)`, `trainingDurationMs(…, multiplier)`, `healingDurationMs(…, multiplier)`.
- **Skema (migrasi `survivors`):**
  - `City.survivors` + `City.survivorsNextAt` (null = batas alami tercapai);
  - `Building.workers`;
  - `BuildingUpgrade.buildSpeedMultiplier` dan `Training/HealingQueue.timeMultiplier`: bonus yang dikunci saat mulai (audit; `endsAt` sudah memuatnya);
  - tabel `SurvivorLedger` (unik `[cityId, idempotencyKey]`).
  - Cek salinan DB: `npm run db:check-survivors -w @nusantarax/server -- --db <salinan-sebelum-migrasi.db>`.
- **Server:**
  - `survivors/store.ts`: `grantSurvivors` = SATU pintu (camp, gather, quest, update, dev; kelebihan ditolak dan dikembalikan ke pemanggil untuk laporan), `changeSurvivorsDev`.
  - `catchUpCity`: kedatangan alami sebagai kejadian berurutan waktu bersama antrean. Pondok yang selesai menjadwalkan ulang dari saat itu. Ledger alami satu baris per catch-up (K6).
  - Rute `survivors/routes.ts`: `POST /api/city/survivors/assign` dan `/auto` (target mutlak, jadi pengulangan memberi hasil sama). Tolakan `survivors_blocked` (`SURVIVOR_BLOCK_REASONS`).
  - Bonus dikunci di `routes/city.ts`: tukang (menganggur) saat bangun/upgrade mulai, pekerja Barak/RS saat latih/rawat mulai.
  - Penyelamatan di `march/battle.ts` (setelah drop item; kota penyerang di-catch-up dulu) dan temuan di `arriveHome`. Hasilnya `CompletedItem` `{ kind: 'survivors' }` dan `survivors` di laporan battle/gather.
  - Kota baru: `newCityLayout()` memberi 2 Penyintas (ledger `new_city`). Kota lama: `syncSurvivors` saat start (setelah `syncUpdateGifts`).
  - Endpoint dev: `POST /api/dev/survivors {delta}`, `/survivors/next {inGameSeconds}`, `/survivors/workers`, `GET /api/dev/survivors/ledger`.
- **Event 11E:** `events/gameEvents.ts` (`GameEventBus`, `app.gameEvents`), dipancarkan dari `app.notifyPlayer` (`eventsFromCompleted`) dan dari rute penugasan (`afterCommit`). Event tidak disimpan, jadi 11E menghitung kemajuan dari data tersimpan.
- **Balance:**
  - `sim/survivors.ts` berisi profil builder/gatherer/raider, `activityPerDay`, `productionWithWorkers`, `PROPOSED_SURVIVORS`/`PROPOSED_LODGE_COST`/`LODGE_RULE`;
  - `sim/queues.ts` punya opsi `survivors` (kedatangan, penolakan, penugasan tiap jam, bonus tukang dikunci, aturan naik Pondok);
  - `survivors11c.ts` berisi bagian laporan "Fase 11C".
- **Angka final (kandidat C, balance 2026-11-18, menggantikan balance 2026-11-17):**
  - Pondok `baseCost` 40/30 (±¼ basis Barak);
  - `rescuePerWin` 0,03 / 0,03 / 0,05 / 0,10 / 0,19 / 0,30 / 0,38 / 0,45;
  - `found.loadForFull` 55.000 (maks 0,3);
  - kedatangan alami 3 jam;
  - bonus produksi per pekerja 9%.
  - Asumsi simulasi C: prioritas `scarcest` (sumber daya dengan tunggu terlama untuk Markas berikutnya, dihitung ulang tiap jam; `reassign: 'events'` = opsi "Atur ulang otomatis", hasilnya sama), Pondok ≤ Markas − 1 (`LODGE_RULE`), strategi b `reserveShare` 1/3.
  - Pembanding di laporan: `DRAFT_SURVIVORS`, `FIRST_BALANCE_*` (balance pertama), dan tabel penyebab langkah demi langkah. Temuan: penugasan Seimbang menyebar pekerja ke sumber daya yang bukan penghambat.
- Client 11C-1 hanya minimal: warna placeholder + sprite Pondok (`assets:placeholders`), toast `survivors.toast.*`. UI lengkap dan bot di 11C-2.

Penyintas: UI, atur ulang otomatis, bot (Fase 11C-2):
- **Shared:** `formulas/scarcity.ts` = SATU sumber untuk "sumber daya paling kurang": `scarcestResource(goal, amounts, perHour)` (tunggu = kekurangan ÷ produksi; seri → urutan `RESOURCE_KEYS`), `nextHqGoal`, `scarcestForNextHq`, `resolveAutoPriority` ('scarcest' → sumber daya itu, atau 'balanced' kalau tidak ada kekurangan/Markas 10), `autoAssignPlan` (rencana lengkap; bobot dari produksi TANPA pekerja). Dipakai server, client (petunjuk), bot, simulasi balance (`sim/queues.ts`), dan nanti `recommendUpgrades` 11C-UI.
  - `AUTO_ASSIGN_PRIORITIES` diawali `'scarcest'` (`DEFAULT_AUTO_PRIORITY`); `planAutoAssign` hanya menerima `ResolvedAutoPriority`.
  - `assignmentMoves` (maks(pekerja dicabut, pekerja ditempatkan)) dan `priorityHint(…, SURVIVOR_HINT_MIN_MOVES = 2)` untuk petunjuk panel Pondok.
- **Skema (migrasi `survivor_auto`):** `City.autoAssignPriority` (bawaan `scarcest`), `autoAssignReserve`, `autoReassign` (bawaan kolom mati = kota lama; kota baru NYALA lewat `newCityLayout` / `SURVIVORS.newCity.autoReassign`, keputusan 2026-11-20). Kota baru langsung direncanakan sekali saat dibuat (`planNewCity` di `survivors/store.ts`, dipanggil di `routes/me.ts` dan pembuatan kota bot di `routes/dev.ts`), jadi 2 Penyintas awal langsung bekerja. Test yang mengukur produksi/durasi kota kosong memanggil `withoutSurvivorWorkers` (`src/test/buildings.ts`). `CityState.survivors.auto = { priority, reserveIdle, reassign }`.
- **Server:** `survivors/auto.ts` (`autoSettingsOf`, `triggersReassign` = Markas + `slotBuildings`, `replanWorkers` di memori, `writeWorkers`).
  - **Aturan wajib:** dengan `autoReassign`, `catchUpCity` memproses kedatangan alami SATU PER SATU pada waktunya (settle produksi → +1 → rencana ulang), dan merencanakan ulang setelah upgrade Markas/bangunan berslot selesai; pekerja ditulis di akhir. Loop kini memanggil `advanceArrivals(event.at)` SEBELUM `settleTo(event.at)`.
  - `grantSurvivors` memanggil `reassignIfAuto` (`survivors/store.ts`) kalau ada yang masuk; hanya bertindak kalau produksi kota sudah di-settle ke `at` (semua pemanggil men-catch-up kota lebih dulu).
  - Rute: `POST /api/city/survivors/auto` kini juga menyimpan prioritas + N; `POST /api/city/survivors/auto-settings { priority, reserveIdle, reassign, idempotencyKey }` (nyala = langsung diterapkan).
  - `newCityLayout(at)`: baris ledger kota baru memakai jam server.
- **Client:** `city/survivorsView.ts` (murni, diuji: `workerEffect`, `freeSlots`, `survivorAlert`, `slotInstances`, `scarcestNow`, `lodgeHint`), `city/WorkerRow.tsx` (panel bangunan berslot), `city/LodgePanel.tsx` (di panel Pondok), baris Penyintas di `CitySummary`, `SurvivorLine` di laporan, `dev/DevSurvivorTools.tsx`. Aksi `assignWorkers`/`autoAssign`/`setAutoSettings` di `CityContext`. Error `survivorsBlocked.*`. Ikon HUD lewat manifest `hudAssets` (`HUD_ICON_KEYS`, placeholder `assets:placeholders` → `public/assets/hud/`).
- **Bot:** `chooseAutoSettings` (semua bot: bawaan + atur ulang menyala + N = 0), `chooseLodgeUpgrade` (Pondok saat kedatangan alami berhenti, ≤ Markas − 1; builder di `chooseBuilderUpgrade` setelah Markas, gatherer/raider sebagai langkah umum sebelum strategi), statistik `event:survivors_camp|gather|rejected`.
- **Balance:** opsi simulasi `reassign: 'events'` (pemicu game) dibandingkan dengan `'hourly'` (asumsi C) di laporan "Fase 11C".

Bantuan keputusan (Fase 11C-UI, rencana `docs/RENCANA_FASE_11C-UI.txt`):
- **Saran upgrade:** `formulas/recommend.ts` (`recommendUpgrades`, murni; kandidat lewat `checkBuild`/`checkUpgrade` dengan 1 slot bebas, hanya `ok`/`insufficient_resources`; skor di `config/recommend.ts`, `RECOMMEND_REASONS` → `recommend.reason.*`; opsi `goal` latihan dan `limit`). "Paling kurang" = `scarcestResource` (sama dengan Atur otomatis). Client: `city/recommendView.ts` (`cityRecommendations`, `cardsForSlots`, setelan sembunyikan per pemain di localStorage) + `city/RecommendCards.tsx` di slot bangun kosong `QueueList` (prop `amounts`). Skor diseimbangkan (laporan "Saran upgrade", `tools/balance/src/recommend11cui.ts`, profil `picker: 'suggestions'` di `sim/queues.ts`): urutan pemain rajin (Pondok 96, plot baru 95, tertinggal 92, Gudang untuk Markas 91, Markas 90); Markas/Gudang untuk Markas tanpa penalti kekurangan (`slowShortfallExempt`); tie-break `keep_up` = level lalu waktu tunggu. **Cara mengikuti saran = `pickSuggestion`** (shared): kartu ≥ Markas saja (anchor = Markas atau `warehouse_for_hq`; `cardAllowed`), saat Markas dibangun hanya kartu skor ≥ Markas atau yang selesai sebelum Markas (`during`), kartu belum terjangkau ditunggu kalau kekurangan ≤ 2 jam. Test `recommend11cui.test.ts`: pengikut ≥ pemain rajin (toleransi urutan seri 0,25%). Bot builder = `chooseBuilderUpgrade` → `recommendUpgrades` + `pickSuggestion` (menunggu = tidak beraksi; tanpa saran = urutan lama), dan langkah umum "Markas sampai 6" di `bot.ts` hanya untuk gatherer/raider. Uji bot: builder Markas 9 (sebelumnya 8).
- **Peluang menang:** `POST /api/marches/battle-preview` (`march/preview.ts`, `PreviewLimiter`: cache 30 s, 20 req/10 s → 429 `preview_rate_limited`; tanpa catch-up, tanpa mutasi). Rumus murni `formulas/battlePreview.ts` (`scoutRange`, `previewScenarios`: 5 skenario atau 1 untuk kamp, `previewBattle`, `previewLabel`), angka di `config/battlePreview.ts`.
  - **Aturan informasi (dikunci test `routes/battlePreview.test.ts`):** lawan kota/benteng HANYA dari laporan intai terakhir milik pemain untuk target yang sama: `scout.city.cityId` (baru di 11C-UI; laporan lama tanpa itu = tidak diketahui) atau `scout.fortress.zone`. Garnisun terkini tidak pernah dibaca. Kamp: `campGarrison(level)` penuh.
  - Laporan intai kini disimpan dengan `createdAt` = waktu kejadian (`createReport(db, playerId, data, at?)`), untuk usia data dan `stale` (> 2 jam waktu game).
  - Client: `world/BattlePreview.tsx` di `SendMarchPanel` (mode serang ke kamp, kota orang lain, benteng; debounce 300 ms).
- **Benteng:** `territories[].since` (ISO `capturedAt`, publik). `world/markers.ts` `heldSince` + `world/HeldSince.tsx` di `TileInfoPanel` (benteng terbuka dan penanda tersamar).
- **Banner serangan:** `CityHud` prop `onGoHome` (Kota: `cityBridge.focusHq`; Peta: pusat ke kota sendiri), "Tarik pasukan" = recall per march untuk `recallableMarches` (`city/incoming.ts`: outbound/gathering, garnisun tidak), `isUrgent` (< 60 s nyata).
- **Nomor versi (roadmap 11C-UI):** reruntuhan di `cityLayout.ts` → militer/Menara/Tembok v1.3, riset v1.4, Kedutaan v1.5, hero v1.6 (event v1.7); `convertsTo` Barak Tombak v1.3. `layoutHash` tidak berubah. Arsip `RENCANA_*`/laporan lama tidak diubah.

Pasar Bara (Fase 11D, rencana `docs/RENCANA_FASE_11D.txt`):
- **Config:** `config/market.ts` (`MARKET`: `unlockHqLevel` 5, `values` Pangan 1 / Obsidian 0,74 / Sulfur 1,5 / Geotermal 8,3, `feeByLevel` 30% → 15%, `dailyQuotaByLevel` 4.000 → 80.000 nilai per hari game, `recentTrades`, `maxTradeAmount`; `MARKET_BLOCK_REASONS`) dan `config/gameDay.ts` (`GAME_DAY`: `utcOffsetHours` 7, `resetHour` 0 = 00.00 WIB). `ember_market` adalah `BuildingKey` (P5 non-produksi, tanpa slot); plot `{ hqLevel: MARKET.unlockHqLevel }`.
- **Rumus murni:**
  - `formulas/market.ts`: `marketFee`, `marketDailyQuota`, `marketReceive` (floor), `tradeValue`, `amountForReceive`, `maxAmountFor` (0 kalau tidak ada satu unit pun yang muat), `checkTrade` (`ok` + `received/value/feeValue`, atau alasan + `quotaLeft`/`maxAmount`). Tanpa arbitrase dikunci test properti (lingkaran 2/3/4, semua level).
  - `formulas/gameDay.ts`: `GameClock`, `gameTimeAt`, `realTimeAt`, `reanchorClock`, `gameDayIndex`, `gameDayStart`, `msUntilReset` (nyata).
  - `formulas/marketSuggest.ts`: `suggestTrade(ctx)` (tujuan = kartu yang ditunggu `pickSuggestion`, atau kartu pertama yang belum terjangkau kalau `freeSlots` 0; beli **penghambat** = `scarcestResource`; tidak pernah menjual biaya tujuan + langkah sesudahnya; menutup penuh, tanpa tukar sebagian) dan `tradeAmountFor` (juga dipakai simulasi).
  - `recommend.ts`: kartu `market_open`, `market_behind` (Pasar < Markas − `RECOMMEND.marketBelowHq`), `market_quota` (`input.market.usedValue`).
- **Skema (migrasi `market`):** `MarketTrade` (ledger; unik `[cityId, idempotencyKey]`, indeks `[cityId, gameDay]`) dan `GameClock` (satu baris: `realAnchor`, `gameAnchor`, `timeScale`).
- **Server:** `market/clock.ts` (`syncGameClock` di `index.ts` setelah `syncSurvivors`; jangkar ulang saat TIME_SCALE berubah), `market/store.ts` (`currentGameDay`, `usedValueOn`, `marketView`), `market/routes.ts`: `POST /api/city/market/trade { from, to, amount, idempotencyKey }` lewat `createCityHandler`; tolakan `market_blocked`. `CityState.market = { level, quotaValue, usedValue, gameDay, resetsAt, recent }`; `GET /health` → `gameClock`. Dev: `POST /api/dev/market/reset`, `GET /api/dev/market/ledger` (level lewat `dev/city/building`).
- **Aturan wajib:** semua yang memakai "hari game" (kuota Pasar, misi harian 11E) memakai `gameDayIndex` dengan jam dari `GameClock`, bukan `Date.now()` langsung.
- **Client:** `market/marketView.ts` (murni: `cityTradeSuggestion`, `previewTrade`, `shownRate`, `maxTradable`, `msUntilQuotaReset`), `market/MarketPanel.tsx` (di panel Pasar), `TradeCard` di `RecommendCards.tsx` (antrean kosong pertama, atau di bawah antrean bangun kalau semua sibuk), `PanelTarget.market` untuk isian, `dev/DevMarketTools.tsx`, ikon HUD `market`.
- **Bot:** `chooseTrade` (= `suggestTrade`) di semua profil, `chooseMarketUpgrade` (gatherer/raider: Pasar = Markas − 2; builder lewat kartu saran). Statistik `action:trade`, `state:market_received`.
- **Balance:** `tools/balance/src/market11d.ts` (tiga kandidat, aturan `single` vs `bottleneck`, sasaran brief) dan opsi `market` di `sim/queues.ts` (pemain rajin: Pasar = Markas − 2, tukar penghambat; pengikut: kartu + `suggestTrade`). Kandidat **Sedang** + aturan penghambat dipilih 2026-11-26. Pengikut saran dengan Pasar boleh lebih lambat dari pemain rajin sampai Markas 10 ≤ 1%, Markas 6/8 ≤ 6% (`MARKET_TOLERANCE` di `recommend11cui.ts`, keputusan 2026-11-26).

Quest bertahap per Bab (Fase 11E-1, rencana `docs/RENCANA_FASE_11E.txt`):
- **Prinsip wajib: data tersimpan = sumber kebenaran, event = pemicu.** Kemajuan quest (dan nanti misi harian/Pencapaian) SELALU dihitung dari data tersimpan: keadaan kota, `Report` (battle/gather, `createdAt` = waktu kejadian), `SurvivorLedger`, `ItemOperation` (percepatan), `MarketTrade`, dan `ActivityLog`. Event (bus `app.gameEvents`, `notifyPlayer`, request yang selesai di `createCityHandler`/rute aliansi) hanya memanggil `app.questRefresh.schedule(playerId)` (debounce 500 ms). Jangan pernah menghitung kemajuan dari event.
- **Shared:** `config/quests.ts` (`CHAPTERS`, `QUESTS`, `questById`, `chapterById`, `QuestGoal` = tujuan keadaan `building | building_count | workers | alliance | zone_tier` dan hitungan `camps_defeated | gathered | material_gathered | survivors_gained | market_trades | upgrades_completed | units_trained | units_healed | speedup_minutes`, `required`, `QUEST_BLOCK_REASONS`); `formulas/progress.ts` (`ProgressState`, `ProgressRow`, `goalProgress`, `countGoalValue`, `chapterComplete`, `migrationSkips`, `trackedQuest`, `questMatchesCard`, `zoneTierOf`); `types/quests.ts` (API, socket `quests:changed`).
- **Skema (migrasi `quests`):** `ActivityLog` (bangunan/latihan/perawatan selesai, ditulis `catchUpCity` dalam transaksi yang sama), `QuestState` (`activatedAt` = jangkar tujuan hitungan, `migrated`, `progress` = cache), `ChapterState`. Laporan `gather` punya `material`.
- **Server `quests/`:** `sources.ts` (`progressState`, `progressSourceRows`), `engine.ts` (`startQuestsForNewCity` di samping `planNewCity`, `migrateOldPlayer`/`syncQuests` di `index.ts` setelah `syncGameClock`, `evaluateQuests`, `questsView`, `claimQuestReward` dengan kunci `quest:{id}`/`chapter:{id}` dan tolakan `lodge_full`), `refresh.ts` (debounce, metrik `questEval`), `routes.ts` (`GET /api/quests`, `POST /api/quests/claim`; dev: `/api/dev/quests/complete|reset|open-chapter`, `GET /api/dev/quests/:id/sources`).
- **Menambah quest:** tambahkan di `CHAPTERS` (id unik, `required`, tujuan, hadiah item + Penyintas opsional), teks lewat `quests.goal.<kind>` (atau kunci baru), lalu jalankan test balance `quests11e.test.ts` (pengikut quest ≤ 2% lebih lambat dari pengikut saran). Jenis tujuan baru: kasus di `goalProgress`/`rowValue`, sumber di `quests/sources.ts`, kunci `quests.goal.<kind>`, dan `goTarget` di client.
- **Client `quests/`:** `QuestContext.tsx`, `questView.ts` (murni, diuji: `trackerEntry`, `goTarget`, `findOnMap`), `QuestTracker.tsx` (HUD kiri), `QuestDrawer.tsx` (tab Bab), `QuestParts.tsx`; "Pergi" lewat `goTo` di `GameScreen` dan `worldBridge.requestFind`. `dev/DevQuestTools.tsx`.
- **Bot:** `chooseClaim` (klaim satu per siklus, tolakan `quest_blocked` dilewati sementara). Builder tidak butuh aturan lain (pelacak menyorot quest kartu saran teratas).
- **Balance:** `tools/balance/src/quests11e.ts` + opsi `picker: 'quests'` di `sim/queues.ts`. Cek migrasi: `npm run db:check-quests -w @nusantarax/server -- --db <salinan.db>`.
- **Aturan wajib (quest wajib):** quest wajib hanya boleh memakai `STYLE_NEUTRAL_GOAL_KINDS` (bangunan, pekerja, upgrade, latih, percepatan), yang bisa dicapai builder, gatherer, dan raider murni di zona aman tanpa aliansi. Dikunci test `progress.test.ts` (aturan config) dan `quests.test.ts` (tiga gaya sampai Bab 6).

Misi harian (Fase 11E-2):
- **Shared:** `config/dailyMissions.ts` (`DAILY_MISSIONS`: kumpulan per gaya `shared | raider | gatherer`, target per pita Markas `DAILY_HQ_BANDS`; `DAILY_SLOTS` 30/25/15 umum + 25/20 pemburu + 25/20 pengumpul; `DAILY_PROFILE_POINTS` 115–120; `DAILY_MAX_TOTAL` 160; `DAILY.milestones` 20/40/60/80/100 dan `milestoneRewards` HANYA item). `formulas/daily.ts`: `selectDailyMissions(playerId, day, hq)` (deterministik, `createRng('daily:'+playerId+':'+day)`), `dailyWindow`, `dailyProgress` (tujuan hitungan dari `ProgressRow` di jendela hari), `reachablePoints`. Test properti di `daily.test.ts` (profil murni 115–120, tetap ≥ 100 setelah melewatkan misi terkecil, total ≤ 160).
- **Skema (migrasi `daily`):** `DailyState` (unik `[playerId, gameDay]`; `windowStart` nyata saat cek pertama hari itu, `hqLevel` saat itu, `claimed` JSON, `points` cache, `autoGranted`).
- **Server** `quests/daily.ts`: `dailyToday` (memberi otomatis tonggak hari sebelumnya yang tercapai tapi belum diklaim, kunci `daily:{day}:{m}` + laporan `item_grant`; lalu hari ini), `claimDailyMilestone`, `dailyView`. `GET /api/quests` → `daily`; `POST /api/quests/claim { kind: 'daily', id: '<indeks tonggak>' }`; `quests:changed` membawa `{ kind: 'daily' }` saat tonggak baru tercapai. Dev: `POST /api/dev/daily/reset`, `POST /api/dev/game-day/advance { days }` (menggeser jam game, jadi kuota Pasar juga berganti hari).
- **Aturan:** daftar hari itu dipilih sekali (Markas saat cek pertama) dan tidak berubah sepanjang hari; kemajuan hanya dari baris tersimpan di dalam jendela hari; hadiah tonggak tidak pernah berisi Penyintas.
- **Client:** tab "Harian" di `QuestDrawer` (`quests/DailyPanel.tsx`: poin, bilah, tonggak + Klaim, hitung mundur reset waktu nyata, misi dengan gaya dan poin, tombol Pergi). `goalText(t, goal, language)` memformat jumlah. Panel Dev: pilih ulang misi harian, hari game berikutnya.
- **Bot:** `chooseClaim` mengklaim tonggak harian lebih dulu (statistik `state:daily_milestone_<i>`).

Pencapaian dan anggaran hadiah (Fase 11E-3):
- **Shared:** `config/achievements.ts` (`ACHIEVEMENTS`: `builder`, `ash_hunter`, `ash_hunter_high`, `rescuer`, `gatherer`, `ember_trader`; metrik `upgrades | camps | camp_level_max | survivors | gathered | trade_value`; tingkat = target + hadiah item saja) dan `formulas/achievements.ts` (`achievementValue`, `achievementsProgress`, murni).
- **Skema (migrasi `achievements`):** `AchievementClaim` (unik `[playerId, achievementId, tier]`). Kemajuan tidak disimpan: dihitung dari SEMUA baris tersimpan (`progressRows` sejak epoch); upgrade baru tercatat sejak 11E-1 (ActivityLog).
- **Server** `quests/achievements.ts`: `achievementsView`, `claimAchievement` (tingkat berurutan, kunci `achv:{id}:{tier}`). Dihitung hanya di `GET /api/quests` dan klaim (bukan di refresh ber-debounce). `POST /api/quests/claim { kind: 'achievement', id: '<id>:<tier>' }`; `QuestsResponse.achievements`, `claimable` ikut menghitung tingkat yang siap.
- **Client:** tab "Pencapaian" (`quests/AchievementPanel.tsx`), teks `quests.achv.<id>.title|goal`. **Bot:** `chooseClaim` mengklaim tingkat terendah setelah quest dan Bab.
- **Anggaran hadiah:** `tools/balance/src/rewards11e.ts` (kandidat A/B/C, kumulatif nominal + simulasi kemajuan dengan `items.grantsAtHq`), bagian laporan "Fase 11E-3". **Kandidat B sedang dipilih 2026-12-12:** tonggak harian = B (ramuan stamina di tonggak 80), hadiah sekali quest/Bab/Pencapaian = angka sementara dibagi dua per item. Test `rewards11e.test.ts`: B mengikuti acuan dalam derau simulasi (4%).

Arah visual dan Markas Kaldera (Fase Aset-0):
- **Dokumen:** `docs/ART_GUIDE.md` (palet, material, detail, tiga varian, arah per bangunan, aturan siluet, inventaris model + daftar periksa CC0 paket baru, acuan gaya Markas §11: meru dan punden berundak) dan `docs/ICON_PROMPTS.md` (templat prompt gambar AI untuk ikon 2D Aset-3). Urutan produksi aset dan 11F sesudahnya ada di `docs/TODO.md` § "Produksi aset kota".
- **Resep bentuk prosedural:** item resep `shape` (`ring`, `cylinder`, `box`, `gable`, `sphere`; `tools/render/blender/nx_shapes.py`) dan `emit` (material emisi, hanya lv7–10, tidak di tepi siluet). `validateRecipe` (`tools/render/src/recipe.ts`) dijalankan sebelum render dan diuji untuk semua resep di `recipes/`. Warna palet baru ada di `spec.ts` (`ijuk`, `tuff`, `basalt`, `glow_ember`, `obsidian_glass`, …).
- **Lembar kontak:** `npm run render:contact -- [--out file.png] [png atau kunci…]` (`contact.ts` murni + `contactMain.ts`), berisi warna di atas tanah dan siluet hitam di zoom terjauh. Path relatif dihitung dari folder tempat npm dijalankan (`INIT_CWD`).
- **Markas:** resep `hq_lv1-3/4-6/7-10.json` (kunci `cityart.b.hq.1/4/7`), gerbang menghadap selatan (`gap: [90, …]`). Dua resep dengan kunci yang sama dalam satu tag saling menimpa di `out/`, jadi pakai tag terpisah untuk membandingkan versi.

Bangunan produksi (Fase Aset-1):
- **Resep:** `{ash_farm,obsidian_mine,sulfur_refinery,geothermal_well}_lv{1-3,4-6,7-10}.json` (kunci `cityart.b.<bangunan>.1/4/7`). Penanda siluet dan tinggi per bangunan di `docs/ART_GUIDE.md` §12; kredit per sprite di `docs/ASSET_CREDITS.md`.
- **Opsi resep baru:** `tilt [x°, y°]` untuk `shape` (±80°, divalidasi `validateRecipe`), `z` untuk `model` (`nx.place(..., lift)`), warna palet `glow_crystal`.
- **Aturan siluet (wajib):** bentuk cincin dan lubang bundar hanya untuk Markas; tidak ada sprite yang lebih tinggi dari Markas lv7–10; Ladang dan Tambang sengaja rendah tanpa menara.
- **Paket:** City Kit (Industrial) Kenney (Kilang lv4–10, Sumur lv7–10). LowPoly Farm Buildings tidak dipakai lagi. `cityGeometry.test.ts` membaca tinggi Ladang dari metadata, bukan angka tetap.

Bangunan kota lain dan perancah (Fase Aset-2):
- **Resep:** `{warehouse,survivor_lodge,ember_market,barracks,field_hospital}_lv{1-3,4-6,7-10}.json` dan `construction_{2x2,3x3}.json` (kunci `cityart.marker.construction.2/3`; penanda dirender seperti sprite biasa). Tabel siluet, tinggi, dan pasangan rawan tertukar di `docs/ART_GUIDE.md` §13. Paket baru: Kenney Fantasy Town Kit (satu material `colormap`, jadi satu warna palet per model).
- **Aturan siluet (wajib):** varian level lebih tinggi tidak boleh lebih pendek dari varian sebelumnya, dan tidak ada bangunan yang lebih tinggi dari Markas lv7–10 (dikunci `cityAssets.test.ts`). Bidang besar krem terang hanya untuk Rumah Sakit; tidak ada palang dalam warna apa pun.
- **Perancah** digambar di depan bangunan: rangka hanya di sisi selatan dan timur, tanpa dinding dan atap.
- **Reruntuhan:** `ruin.json` berkunci utama `cityart.ruin.spear_barracks`. Bangunan masa depan yang menjadi `BuildingKey` harus dihapus dari `also`, `ruins/`, dan metadata.

Tanah kota (Fase Aset-3, bagian 3a):
- **Tekstur:** `tools/render/blender/nx_ground_tex.py` (numpy murni, ber-seed, 96 px per petak) melukis warna dan tinggi tanah; `nx_ground.py` memasangnya di tanah dan alas plot. Perubahan di kedua file ini tidak mengubah `layoutHash`, jadi latar harus dirender ulang sendiri.
- **Properti:** `tools/render/src/props.ts` (`PROP_KINDS`, `PROP_RULES`, `groundProps()`, diuji di `props.test.ts`), ikut dalam `layoutHash`. Properti dibakar ke latar, jadi selalu di belakang bangunan.
- **Aturan (wajib):** tidak ada yang menyala di tanah (lentera padam); cahaya bara hanya untuk bangunan lv7–10.
- **Sprite `ground/` dan job `pads` sudah dihapus:** alas plot hanya ada di latar. Manifest tidak punya `ground` lagi.
- **CLI latar:** `--preview` (setengah ukuran, ±2,5 menit) dan `--install-only --tag X` (tanpa render ulang; ditolak kalau `layoutHash` berbeda). Render penuh ±10 menit.
- Ciri per distrik dan aturannya ada di `docs/ART_GUIDE.md` §14.

Ikon 2D (Fase Aset-3, bagian 3b):
- **Sumber:** satu per ikon, bernama sama dengan kunci manifest: resep `tools/render/recipes/icons/*.json` (Blender) atau `tools/render/icons/*.svg` (`locked`, `construction`, `buildable`, `ruin`, `survivor`). Nama berakhiran (`locked_blender`) = varian pembanding, tidak pernah dipasang. `docs/ICON_PROMPTS.md` dan `docs/PROMPT_IKON_ASET-3.md` (gambar AI) hanya arsip.
- **Kode:** `tools/render/src/` `iconsMain.ts` (CLI), `iconSpec.ts` (angka, terpisah dari `spec.ts` supaya `layoutHash` tidak berubah), `iconRecipe.ts`, `icon.ts` (garis tepi, tumpuk, perkecil), `svgIcon.ts`, `iconContact.ts`; `blender/nx_icons.py`; pemanggil Blender bersama di `blender.ts`.
- `city-art.meta.json` → `icons` mencatat sumber (ditulis `--install`, jangan diedit manual); `assets:placeholders` melewati ikon yang tercatat, kecuali dengan `--force`.
- **Aturan (wajib, dijaga `iconAssets.test.ts`):** keempat jam pasir sama persis di luar benda tambahannya; `locked` dan `ruin` berbeda siluet di 14 px. Nilai ikon di ukuran tampil lewat lembar kontak, bukan saat diperbesar. Bentuk dan sudut kamera per ikon: `docs/ART_GUIDE.md` §15.
- Bilah sumber daya HUD tetap memakai penanda warna 10 px (keputusan 2026-12-22).

Penutup v1.1.0 (Fase 11F, rencana `docs/RENCANA_FASE_11F.txt`):
- **Mengejar ketertinggalan:** `skipQuietCycles` (`world/eruption.ts`) melompati siklus letusan yang seluruhnya lewat tanpa march tersentuh; `catchUpMarches` menerima `{ budgetMs, skipQuiet }`. Scheduler bekerja dalam transaksi pendek (`CATCH_UP_BUDGET_MS`), dan `index.ts` mengejar semuanya **sebelum** `app.listen`.
  - **Aturan wajib:** efek letusan baru (pada march, kota, atau dunia) harus ikut dipertimbangkan di `untouchedByEruption`/`skipQuietCycles` dan mendapat kasus di `world/eruptionSkip.test.ts`, yang membandingkan seluruh isi database antara cara per kejadian dan cara lompat.
- **Pemuatan gambar:** `game/loadStatus.ts` + `game/LoadingScreen.tsx`. Scene hanya boleh dimulai kalau registry `assetsReady` sudah diisi `BootScene`.
- **Klik kota:** `plotUnderPoint` membaca alpha piksel (`SOLID_ALPHA` 208: badan gambar ≥ 240, bayangan < 192), lalu tapak plot.
- **Metrik tick:** `serverMetrics.recordTick(ms, parts)` mencatat fase `wait | march | eruption | fog | commit | respawn | city`; tick > `SLOW_TICK_MS` dicatat di log beserta rinciannya. `revealMoving` menyimpan kabut sekali per pemain per tick.
- **Test:** batas waktu tetap 5 detik. Pekerja per suite dibatasi di `vitest.config.ts` tiap workspace, `upgradeCost`/`minimumWin`/`standardPath` memakai cache, dan database test memakai `skipDiskSync()`. Test berat dipecah per kasus, bukan diberi batas waktu lebih panjang.
- **Balance:** `tools/balance/src/final11f.ts` (semua sistem v1.1 bersama, bagian laporan "Fase 11F"). Hadiah kamp lv5–8 = kandidat A (`CAMPS.reward`, 2026-12-23: total tetap, Sulfur 20%, Geotermal 10%). **Bot:** `chooseMissingProduction` membangun jenis produksi yang belum ada lebih dulu.
- **Sesi bermain dan FPS:** `docs/LAPORAN_BERMAIN_11F.md` (bug, usulan yang belum diputuskan, angka performa).
- **Pemberitahuan (toast):** selalu lewat `useToastVisible(id, durasi)` (`ui/useToastVisible.ts`), dengan `id = Date.now()` saat pemberitahuan tiba. Status "sudah disembunyikan" di komponen saja tidak cukup, karena komponen dipasang ulang setiap pindah layar.
- **Kamera peta** (`sessionCamera` di `WorldScene`) terikat pada posisi kota (`sessionCity`), jadi migrasi dan ganti akun kembali ke kota.
- **Keluarga i18n baru** (nilai enum yang ditampilkan) wajib ditambahkan ke `FAMILIES` di `apps/client/test/i18n.test.ts`.
- **Build:** `vite.config.ts` membuang `NODE_ENV` yang terbawa dari `.env` server; tanpa itu `vite build` menghasilkan build dev.

Pengalaman pemain baru (v1.1.1):
- **Quest baru di Bab yang sudah terbuka:** `syncOpenChapters` (saat start) menambahkannya ke Bab yang sedang terbuka saja; Bab yang sudah selesai tidak berubah. Cek salinan: `npm run db:check-chapters -w @nusantarax/server -- --db <salinan.db>`.
- **Pelacak:** satu quest wajib + `optionalEntry` (satu opsional). "Pergi" kamp = level terendah, lalu terdekat (`findOnMap`).
- **Panel serang:** `world/attackAdvice.ts` (murni) menentukan kalimat peluang dan peringatan tempat tidur (hanya kalau benar-benar kurang).
- **Pasar:** alasan tidak ada saran = `tradeAdvice` / `NO_TRADE_REASONS` (shared).
- **Balance:** profil campuran di `tools/balance/src/mixed111.ts` (Markas 5/6/8/10). Pengecualian test `KNOWN_HQ8` sementara, menunggu keputusan di `docs/TODO.md`.

## Status
- [x] Fase 0 — Fondasi proyek
- [x] Fase 1 — Akun, pemain, faksi
- [x] Fase 2 — Kota, sumber daya, bangunan
- [x] Fase 3 — Pasukan & rumah sakit
- [x] Fase 4 — Peta dunia isometrik & Kabut Abu
- [x] Fase 5 — March & pengumpulan sumber daya
- [x] Fase 6 — Pertempuran, Ash Walker, perisai
- [x] Fase 7 — Aliansi, wilayah, pindah ke Sumbawa
- [x] Fase 8 — Bot penguji & panel developer
- [x] Fase 9 — Event "Kemarahan Cincin Api"
- [x] Fase 10 — Rapikan, i18n, alat balancing
  - [x] Fase 10A — Stabilitas, tampilan, dokumentasi
  - [x] Fase 10B — Balancing
    - [x] Fase 10B-1 — Alat simulasi dan laporan balancing
    - [x] Fase 10B-2 — Menerapkan usulan balancing
- [x] **v1.0.0** — rilis pertama (MVP), repository GitHub private, CI dan rilis otomatis
- [x] **v1.1** — Kota lebih dalam (rilis **v1.1.0**, 2026-12-23)
  - [x] Fase 11A-1 — Plot kota 24×24 dan bangunan produksi ganda (data, server, balancing)
  - [x] Fase 11A-2 — Tampilan kota baru (kamera, label, status plot, aset berbasis file)
  - [x] Fase 11A-3 — Prototipe alur aset Blender (render, metadata, latar, LFS)
  - [x] Fase 11B-1 — Inventori item dan sumber item
  - [x] Fase 11B-1b — Penyeimbangan durasi dan biaya level tinggi (P5)
  - [x] Fase 11B-1c — Stamina dan hadiah kamp (varian B)
  - [x] Fase 11B-2 — Percepatan, selesai gratis, antrean bangun kedua
  - [x] Fase 11C — Penyintas dan Pondok Penyintas
    - [x] Fase 11C-1 — Data, server, migrasi, simulasi, angka final (kandidat C)
    - [x] Fase 11C-2 — UI, atur ulang otomatis, bot (FPS kota diukur di 11F)
    - [x] Fase 11C-UI — Bantuan keputusan (saran upgrade, peluang menang, info benteng, banner serangan, nomor versi)
  - [x] Fase 11D — Pasar Bara (tukar NPC, hari game WIB, saran tukar, kandidat Sedang; FPS kota diukur di 11F)
  - [x] Fase 11E — Quest bertahap, misi harian, Pencapaian
    - [x] Fase 11E-1 — Mesin kemajuan, Bab 1–6, pelacak dan panel, migrasi kota lama (hadiah sementara)
    - [x] Fase 11E-2 — Misi harian (hadiah tonggak sementara sampai 11E-3)
    - [x] Fase 11E-3 — Pencapaian dan anggaran hadiah (kandidat B sedang)
  - [x] Produksi aset kota (sebelum 11F)
    - [x] Fase Aset-0 — Arah visual (ART_GUIDE), prompt ikon, Markas Kaldera sebagai acuan gaya
    - [x] Fase Aset-1 — Bangunan produksi
    - [x] Fase Aset-2 — Bangunan lain dan perancah
    - [x] Fase Aset-3 — Tanah kota dan ikon 2D
      - [x] 3a — Tanah kota
      - [x] 3b — Ikon 2D (Blender dan SVG)
  - [x] Fase 11F — Persiapan rilis v1.1.0 (stabilitas, FPS 60, sesi bermain)
- [ ] **v1.1.1** — Pengalaman pemain baru (selesai dikerjakan 2026-12-24, menunggu rilis)
