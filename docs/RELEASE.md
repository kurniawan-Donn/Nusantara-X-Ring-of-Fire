# Alur rilis — Nusantara X: Ring of Fire

Versi game mengikuti Semantic Versioning (`MAJOR.MINOR.PATCH`). Sumbernya satu: `version` di `package.json` root. Semua workspace selalu memakai angka yang sama. Versi tampil di layar masuk, di HUD, dan di `GET /health`.

## Ringkasan

1. Selama bekerja: setiap perubahan yang terlihat pemain atau penting menambah entri di bagian `[Unreleased]` `CHANGELOG.md` **dalam commit yang sama**.
2. Saat siap rilis (di `main`, working tree bersih):
   ```bash
   npm run release -- patch
   ```
   Ganti `patch` dengan `minor` atau `major` sesuai jenis rilis.
3. Periksa hasilnya (`git show --stat`), lalu push branch dan tag:
   ```bash
   git push origin main
   ```
   ```bash
   git push origin vX.Y.Z
   ```
4. GitHub Actions menjalankan pemeriksaan lalu membuat **GitHub Release** "Nusantara X: Ring of Fire vX.Y.Z" dengan catatan dari `CHANGELOG.md`.

## Kapan patch, minor, atau major

| Jenis | Kapan | Contoh untuk game ini |
|---|---|---|
| **patch** (1.0.0 → 1.0.1) | Perbaikan bug dan balancing kecil. Dunia dan data pemain tetap kompatibel. | Memperbaiki banner serangan; laju kumpul 2.500 → 2.400/jam; memperbaiki teks terjemahan. |
| **minor** (1.0.1 → 1.1.0) | Fitur baru yang kompatibel. Migrasi database boleh, asalkan data lama tetap jalan. | Riset/teknologi, bangunan baru, hero, zona baru tanpa reset dunia, perubahan balancing besar. |
| **major** (1.1.0 → 2.0.0) | Perubahan besar yang tidak kompatibel. | Reset dunia, peta baru yang mengganti posisi kota, perubahan aturan inti yang membuat progres lama tidak berlaku. |

Kalau ragu antara patch dan minor untuk balancing: perubahan satu atau dua angka = patch, perubahan yang mengubah cara bermain = minor.

## Apa yang dilakukan `npm run release`

Script ada di `tools/release` (`src/main.ts`, rumus di `src/changelog.ts` yang diuji Vitest). Langkahnya:

1. Menolak berjalan kalau branch bukan `main`, working tree tidak bersih, bagian `[Unreleased]` kosong, atau tag versi baru sudah ada.
2. Menjalankan `npm run typecheck`, `npm run lint`, dan `npm test`.
3. Menaikkan versi root dan semua workspace (`npm version … --workspaces --include-workspace-root`) dan memperbarui `package-lock.json`.
4. Memindahkan isi `[Unreleased]` ke `## [X.Y.Z] - YYYY-MM-DD`, lalu mengosongkan `[Unreleased]`.
5. Membuat commit `chore(release): vX.Y.Z` dan tag anotasi `vX.Y.Z`.
6. **Tidak melakukan push.** Perintah push dicetak di akhir.

Opsi: `--dry-run` menjalankan pemeriksaan dan menampilkan versi baru tanpa mengubah apa pun. `--skip-checks` melewati typecheck, lint, dan test; hanya pakai kalau pemeriksaan baru saja lulus.

Membatalkan rilis yang **belum di-push**:
```bash
git tag -d vX.Y.Z
```
```bash
git reset --hard HEAD~1
```

## Workflow GitHub

- **CI** (`.github/workflows/ci.yml`): berjalan pada push ke `main` dan pull request ke `main`. Isinya `npm ci`, `prisma generate`, typecheck, lint, test, dan `vite build`.
  - Perubahan yang hanya menyentuh `docs/` atau berkas `.md` tidak menjalankan CI.
  - Run lama di branch yang sama dibatalkan saat ada push baru.
- **Release** (`.github/workflows/release.yml`): berjalan saat tag `v*.*.*` di-push.
  1. Menjalankan CI yang sama (`workflow_call`).
  2. Memastikan tag sama dengan versi di `package.json`.
  3. Mengambil catatan versi dari `CHANGELOG.md` (`npm run release:notes -- vX.Y.Z`).
  4. Membuat GitHub Release dengan `GITHUB_TOKEN` bawaan. Tidak perlu secret tambahan.
  - Tag dengan akhiran (misalnya `v1.1.0-beta.1`) ditandai **pre-release**.

### Pre-release (manual)

`npm run release` hanya membuat patch, minor, atau major. Untuk pre-release:

1. Ganti versi di root dan semua workspace:
   ```bash
   npm version 1.1.0-beta.1 --workspaces --include-workspace-root --no-git-tag-version --workspaces-update=false
   ```
2. Pindahkan `[Unreleased]` ke `## [1.1.0-beta.1] - <tanggal>` di `CHANGELOG.md`.
3. Commit `chore(release): v1.1.0-beta.1`, lalu buat tag anotasi:
   ```bash
   git tag -a v1.1.0-beta.1 -m "Nusantara X: Ring of Fire v1.1.0-beta.1"
   ```
4. Push branch dan tag seperti biasa.

Rilis berikutnya `npm run release -- patch` dari `1.1.0-beta.1` menghasilkan `1.1.0`.

## Melihat hasil CI

- Di GitHub: tab **Actions** di repository. Klik run untuk melihat log tiap langkah. Tanda centang hijau atau silang merah juga muncul di samping commit dan pull request.
- Di terminal (dengan `gh`):
  - lima run terakhir:
    ```bash
    gh run list --limit 5
    ```
  - ikuti run yang sedang berjalan:
    ```bash
    gh run watch
    ```
  - log langkah yang gagal:
    ```bash
    gh run view --log-failed
    ```
- Hasil rilis: tab **Releases**, atau `gh release view vX.Y.Z`.

## Kalau workflow rilis gagal

Lihat langkah yang gagal di tab Actions (`gh run view --log-failed`).

**Pemeriksaan (CI) gagal** dan Release belum dibuat:
1. Perbaiki di `main` dengan commit `fix:` (tambah entri di `[Unreleased]`).
2. Buat rilis patch baru (`npm run release -- patch`) dan push.

Tag lama boleh dibiarkan tanpa Release. Jangan memindahkan tag yang sudah di-push ke commit lain.

**"tag … does not match package.json version"**: tag dibuat manual dengan angka yang berbeda. Hapus tag itu (lokal dan remote), lalu buat tag dari commit rilis yang benar:
```bash
git tag -d vX.Y.Z
```
```bash
git push origin :refs/tags/vX.Y.Z
```

**"CHANGELOG.md has no [X.Y.Z] section"** atau bagiannya kosong: commit rilis tidak memuat catatan. Perbaiki CHANGELOG di commit baru dan buat rilis patch berikutnya.

**Hanya langkah "Create GitHub Release" yang gagal** (misalnya gangguan GitHub): jalankan ulang job dari tab Actions (**Re-run failed jobs**), atau buat Release manual:
```bash
npm run release:notes -- vX.Y.Z --out notes.md
```
```bash
gh release create vX.Y.Z --title "Nusantara X: Ring of Fire vX.Y.Z" --notes-file notes.md --verify-tag
```

**Release sudah ada** (workflow dijalankan ulang): `gh release create` menolak membuat ganda. Kalau perlu, edit catatannya lewat `gh release edit vX.Y.Z --notes-file notes.md`.
