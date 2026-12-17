# CreatorFlow

Workspace produksi konten untuk kreator independen dan tim kecil, dibangun dengan **Official Laravel Go** (API & domain logic), **Next.js App Router + TypeScript** (seluruh UI & thin same-origin proxy), dan **PostgreSQL**.

**Status saat ini:** Seluruh fase MVP (**Phase 0–5**: Foundation, Auth & Workspace, Ideas/Production/Script, Calendar & Manual Publication, Private Media & Manual Analytics, serta Security Hardening, Error/404 UX & E2E Tests) telah diimplementasikan secara kode — **menunggu verifikasi lokal penuh** (migrasi PostgreSQL, test `-race`, lint/typecheck/build, dan uji browser `360px`/`768px`/`1440px`) sebelum rilis pilot (lihat [ROADMAP.md](ROADMAP.md), [PROGRESS.md](PROGRESS.md), dan [docs/release-checklist.md](docs/release-checklist.md)).

## Versi Terpasang di Repo
- **Backend:** Go `1.27`, `go.laravel.com v0.3.0` (`backend/go.mod`)
- **Frontend:** Next.js `16.5.2`, React `19.3.1`, Tailwind CSS `4.3.3`, TypeScript `^5` (`frontend/package.json`)
- **Database:** PostgreSQL (lokal atau opsional via `compose.yaml` menggunakan `postgres:17-alpine`)

## Struktur Monorepo
- `backend/` — Scaffold resmi Laravel Go, API `/api/v1`, migrasi, dan feature test (`backend/AGENTS.md` dipertahankan).
- `frontend/` — Scaffold Next.js App Router, design tokens (`DESIGN.md`), same-origin proxy `/api/v1/[...path]`, seluruh halaman marketing, auth, error/404, dan 6 modul workspace MVP (`frontend/AGENTS.md` dipertahankan).
- `compose.yaml` — Service PostgreSQL 17 opsional untuk pengembangan lokal.
- `.github/workflows/ci.yml` — Workflow CI untuk `gofmt`, `go vet`, uji migrasi PostgreSQL bersih & idempoten, `go test -race`, `go build`, `npm run lint`, `npm run typecheck`, dan `npm run build`.
- `docs/release-checklist.md` — Checklist verifikasi rilis MVP (`AC-01`–`AC-12`), responsivitas, keamanan produksi, dan validasi pilot.

## Setup Lokal (Windows PowerShell)

### 1. Cek Prasyarat Toolchain
Jalankan dari root repo (`D:\laragon\www\CreatorFlow`):

```powershell
go version
node -v
npm -v
git --version
laravel --version
```

Pastikan `laravel --version` menampilkan `Laravel CLI ...`, Go `1.27+`, dan Node.js `22.18+`.

### 2. Siapkan PostgreSQL
Pilih salah satu:
- **Opsi A — PostgreSQL lokal** (native installer / Laragon): buat database bernama `creatorflow` dan sesuaikan `DATABASE_URL` di `backend/.env`.
- **Opsi B — Docker Desktop (opsional):**
  ```powershell
  docker compose up -d postgres
  ```

### 3. Konfigurasi Environment
Salin template jika belum ada, dan **jangan pernah commit `.env` atau `.env.local`**:

```powershell
# Backend
Copy-Item backend\.env.example backend\.env -ErrorAction Ignore
# Edit backend\.env bila user/password/port PostgreSQL Anda berbeda

# Frontend (server-only internal URL; tanpa rahasia di NEXT_PUBLIC_*)
Copy-Item frontend\.env.example frontend\.env.local -ErrorAction Ignore
```

Jika `APP_KEY` di `backend/.env` masih kosong, generate kunci aplikasi:

```powershell
Set-Location backend
go run . key:generate
```

### 4. Jalankan Migrasi Database

```powershell
Set-Location D:\laragon\www\CreatorFlow\backend
go run . migrate
```
*(Atau `laravel migrate` jika Laravel CLI sudah ada di `PATH`.)*

### 5. Jalankan Aplikasi (2 Terminal PowerShell)

**Terminal 1 — Backend Laravel Go (`http://127.0.0.1:8000`):**
```powershell
Set-Location D:\laragon\www\CreatorFlow\backend
go run . serve
```

**Terminal 2 — Frontend Next.js (`http://localhost:3000`):**
```powershell
Set-Location D:\laragon\www\CreatorFlow\frontend
npm run dev
```

### 6. Verifikasi Endpoint & Alur Phase 0–5
1. Buka `http://localhost:3000/status` dan pastikan ketiga pemeriksaan konektivitas hijau (`health/live`, `health/ready`, dan cookie `XSRF-TOKEN`).
2. Uji alur Phase 1 secara nyata di browser:
   - Buka `http://localhost:3000` (landing page), `/features`, `/privacy`, `/terms`.
   - Buka `/register`, buat akun baru → otomatis masuk ke `/app/<workspaceId>/overview`.
   - Buka `/app/<workspaceId>/settings`, ubah nama profil dan nama/timezone workspace → reload halaman untuk memastikan data tersimpan di PostgreSQL.
   - Klik **Keluar** → pastikan akses ke `/app` langsung mengarahkan kembali ke `/login`.
   - Masuk kembali lewat `/login` dan cek isolasi tenant (mencoba akses `/app/<workspaceIdOrangLain>/overview` ditolak dengan 404).
3. Uji alur Phase 2 secara nyata di browser:
   - Buka `/app/<workspaceId>/ideas`: tambah ide baru dengan tag & link referensi `https://...`, uji filter pencarian/tag/status, arsipkan & pulihkan, lalu klik **Ubah jadi konten**.
   - Buka `/app/<workspaceId>/content`: cek tampilan **Board** dan **Daftar**, pindahkan tahap konten maju 1 langkah atau mundur hingga tahap **Siap**, uji filter format/platform/arsip, serta buat konten langsung dari board.
   - Buka `/app/<workspaceId>/content/<contentId>`: ubah metadata & checklist produksi, pindah ke tab **Naskah & Scene**, tulis hook/body/CTA + scene, coba pindah tab sebelum menyimpan (pastikan muncul peringatan), lalu simpan naskah dan reload halaman untuk memastikan seluruh isi bertahan.
4. Uji alur Phase 3 secara nyata di browser:
   - Pada konten berstatus **Siap**, buka tab **Publikasi**: jadwalkan dua platform berbeda (mis. TikTok & YouTube Shorts) dengan waktu masa mendatang.
   - Buka `/app/<workspaceId>/calendar`: cek tampilan **Bulan**, **Minggu**, dan **Daftar**, uji filter platform/status, klik satu jadwal untuk **Jadwalkan ulang** (pastikan platform lain tidak ikut berubah).
   - Klik **Konfirmasi terbit manual** dengan URL `https://...` & waktu terbit aktual (bukan masa depan) → setelah seluruh publikasi aktif terbit, pastikan tahap konten otomatis berubah menjadi **Selesai**.
   - Uji **Koreksi metadata** pada publikasi yang sudah terbit dengan alasan koreksi dan pastikan tercatat di tab **Aktivitas** serta angka **Terjadwal/Terbit** & **Jadwal Mendatang** tampil nyata di `/app/<workspaceId>/overview`.
5. Uji alur Phase 4 secara nyata di browser:
   - Buka `/app/<workspaceId>/media`: unggah gambar/audio/video (pastikan progress bar tampil & kuota terpakai bertambah), coba unggah file `.svg` atau `.html` yang diubah namanya jadi `.png` (harus ditolak), cek **Pratinjau** dan **Unduh**.
   - Buka tab **Aset Media** pada Detail Konten: lampirkan file dari Pustaka Media atau unggah langsung, lalu coba hapus aset tersebut di Pustaka Media (harus meminta konfirmasi pelepasan lampiran).
   - Buka `/app/<workspaceId>/analytics`: klik **+ Catat metrik** pada publikasi terbit, catat 2 snapshot berturut-turut dengan salah satu metrik `0` dan satu metrik kosong (`null`) → pastikan ringkasan hanya menjumlahkan snapshot terbaru (tanpa double counting), menampilkan `0` vs `—` secara tepat, dan riwayat menampilkan kedua snapshot berurutan.
6. Uji Phase 5 (Hardening, Error UX & Responsivitas):
   - Buka rute tak dikenal seperti `http://localhost:3000/halaman-tidak-ada` untuk memastikan halaman `404` Bahasa Indonesia tampil rapi dengan navigasi kembali.
   - Uji tampilan responsif di Chrome DevTools pada lebar **`360px`**, **`768px`**, dan **`1440px`** untuk landing page, `/features`, `/login`, dan semua modul `/app/[workspaceId]/*` (pastikan tidak ada horizontal page scroll dan navigasi keyboard berjalan lancar).
   - Ikuti daftar lengkap di [docs/release-checklist.md](docs/release-checklist.md).

## Perintah Verifikasi (Lint, Typecheck, Build, Test)

### Backend
```powershell
Set-Location D:\laragon\www\CreatorFlow\backend
gofmt -l .
go vet ./...
go run . migrate
go test -race -v ./...
go build ./...
```

### Frontend
```powershell
Set-Location D:\laragon\www\CreatorFlow\frontend
npm run lint
npm run typecheck
npm run build
```

## Batasan MVP yang Sengaja Ditetapkan
- **Tanpa auto-post eksternal:** Publikasi dilakukan secara manual oleh kreator dengan pencatatan tautan & waktu terbit aktual.
- **Analitik manual:** Snapshot performa dicatat secara manual tanpa scraping atau angka sintetis.
- **Fitur P1/P2 belum diaktifkan:** Reset password via email, kolaborasi multi-anggota aktif, integrasi OAuth resmi, asisten AI opsional, dan ekspor paket lanjutan sengaja ditunda ke fase pasca-MVP agar inti produk tetap fokus dan terverifikasi.

## Daftar Variabel Environment

### Backend (`backend/.env.example`)
- `APP_NAME`, `APP_ENV`, `APP_KEY`, `APP_DEBUG`, `APP_URL` — konfigurasi aplikasi inti.
- `SERVER_HOST`, `SERVER_PORT` — bind host & port API (default `127.0.0.1:8000`).
- `FRONTEND_URL`, `CORS_ALLOWED_ORIGINS` — origin frontend yang diizinkan untuk CORS dengan kredensial.
- `DATABASE_URL` — koneksi PostgreSQL (default `postgres://postgres:postgres@127.0.0.1:5432/creatorflow`).
- `SESSION_DRIVER`, `SESSION_COOKIE`, `SESSION_SAME_SITE`, `SESSION_SECURE_COOKIE` — konfigurasi sesi cookie HttpOnly.
- `HEALTH_DB_TIMEOUT_MS` — batas waktu ping database pada `/api/v1/health/ready` (default `2000`).
- `MEDIA_MAX_FILE_BYTES` — batas ukuran maksimal per unggahan file media (default `104857600` / 100 MiB).
- `MEDIA_WORKSPACE_QUOTA_BYTES` — batas total kuota media privat per workspace (default `1073741824` / 1 GiB).

### Frontend (`frontend/.env.example`)
- `BACKEND_INTERNAL_URL` — **server-only**, alamat internal Laravel Go API (default `http://127.0.0.1:8000`). Tidak pernah diekspos ke browser.
- `NEXT_PUBLIC_APP_NAME` — nama tampilan publik saja (bukan rahasia).

## Dokumen Proyek
- [PRD.md](PRD.md) — kebutuhan produk, alur inti, dan acceptance criteria (`AC-01`–`AC-12`).
- [AGENTS.md](AGENTS.md) — aturan kerja agent kanonis.
- [DESIGN.md](DESIGN.md) — sistem visual, token warna, dan spesifikasi antarmuka.
- [ARCHITECTURE.md](ARCHITECTURE.md) — batas arsitektur, kontrak API `/api/v1`, skema data, dan keamanan.
- [ROADMAP.md](ROADMAP.md) — tahapan implementasi dan gate verifikasi.
- [PROGRESS.md](PROGRESS.md) — log pengerjaan, hasil pengecekan aktual, dan kendala terbuka.
- [docs/release-checklist.md](docs/release-checklist.md) — checklist verifikasi rilis MVP, responsivitas, keamanan produksi, dan validasi pilot.
