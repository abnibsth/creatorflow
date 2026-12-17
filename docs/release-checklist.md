# Checklist Rilis MVP & Validasi Pilot — CreatorFlow

Dokumen ini merangkum seluruh verifikasi teknis, responsivitas, keamanan, dan operasional yang wajib lulus sebelum membuka pilot 3–5 kreator sesuai `PRD.md` (`AC-01`–`AC-12`), `DESIGN.md`, `ARCHITECTURE.md`, dan `ROADMAP.md` Phase 5.

## 1. Gate Otomatis (Backend & Frontend)

### Backend (`D:\laragon\www\CreatorFlow\backend`)
- [ ] `gofmt -l .` — tidak menghasilkan satu pun file yang belum terformat.
- [ ] `go vet ./...` — keluar dengan kode `0` tanpa peringatan.
- [ ] `go run . migrate` (pada database kosong lalu jalankan ulang) — seluruh 7 migrasi berhasil dan idempoten.
- [ ] `go test -race -v ./...` — seluruh feature test lulus, termasuk:
  - `health_test.go` (live/ready, redaksi error, CSRF cookie, CORS).
  - `auth_workspace_test.go` (`AC-01`, `AC-02`, isolasi tenant `404`, peran `403`, rate limit).
  - `production_test.go` (`AC-03`, `AC-04`, `AC-05`, konversi idempoten, locking `409`, checklist, naskah & scene).
  - `calendar_publication_test.go` (`AC-06`, `AC-07`, multi-platform, overdue non-auto-publish, `completed` otomatis, koreksi teraudit).
  - `media_analytics_test.go` (`AC-08`, `AC-09`, `AC-10`, sniffing MIME, kuota, konfirmasi hapus, anti-double-count, `null` vs `0`).
  - `e2e_mvp_flow_test.go` (alur kreator end-to-end penuh `AC-01`–`AC-10`, header keamanan, blokir CSRF lintas-situs, isolasi 16 endpoint).
- [ ] `go build ./...` — kompilasi berhasil tanpa error.

### Frontend (`D:\laragon\www\CreatorFlow\frontend`)
- [ ] `npm run lint` — ESLint bersih tanpa error.
- [ ] `npm run typecheck` — `tsc --noEmit` bersih tanpa error.
- [ ] `npm run build` — production build Next.js App Router sukses (seluruh Server Component dinamis terbungkus `<Suspense>`).

## 2. Matriks Verifikasi Browser (`AC-01`–`AC-12`)

- [ ] **AC-01 (Auth & Workspace):** Daftar akun baru (`/register`), ubah nama profil & zona waktu di `/app/[workspaceId]/settings`, reload halaman untuk verifikasi persistensi, klik Keluar, pastikan `/app` redirect ke `/login`, lalu login kembali.
- [ ] **AC-02 (Isolasi Tenant):** Daftar akun kedua di profil browser lain; akses `/app/<workspaceIdAkunPertama>/overview` dan endpoint API-nya harus menolak (`404` / redirect aman) tanpa membocorkan metadata.
- [ ] **AC-03 (Bank Ide):** Tambah ide dengan tag & tautan `https://...`, uji filter pencarian/tag/status, arsipkan & pulihkan, lalu klik **Ubah jadi konten** (klik ulang tidak membuat duplikat).
- [ ] **AC-04 (Board & Detail Konten):** Uji tampilan **Board** dan **Daftar**, geser tahap berurutan hingga **Siap**, verifikasi loncatan tahap ditolak, uji arsip/pulihkan dan tambah/centang/hapus checklist.
- [ ] **AC-05 (Naskah & Scene):** Tulis hook, isi naskah, CTA, dan beberapa scene; coba pindah tab sebelum menyimpan (wajib muncul peringatan draf belum disimpan); simpan lalu reload untuk memastikan seluruh data bertahan.
- [ ] **AC-06 (Kalender & Penjadwalan):** Jadwalkan 2 platform berbeda pada konten berstatus **Siap**; ubah jadwal 1 platform saja (platform lain tidak berubah); cek mode **Bulan**, **Minggu**, **Daftar** dan label zona waktu workspace.
- [ ] **AC-07 (Publikasi Manual):** Konfirmasi terbit manual dengan URL `https://...` dan waktu terbit tidak di masa depan; pastikan tahap konten otomatis menjadi **Selesai** setelah seluruh publikasi aktif terbit; uji **Koreksi metadata** dengan alasan wajib dan cek riwayat **Aktivitas**.
- [ ] **AC-08 (Media Privat):** Unggah gambar/audio/video valid (cek progress bar & kuota terpakai); unggah file `.svg`/`.html` yang diganti nama menjadi `.png` (wajib ditolak `INVALID_FILE_TYPE`); uji pratinjau, unduh, lampirkan ke konten, dan dialog konfirmasi hapus aset yang masih terpasang.
- [ ] **AC-09 (Analitik Manual):** Catat 2 snapshot berturut-turut pada satu publikasi terbit (isi `0` di satu metrik dan kosongkan satu metrik lain); pastikan ringkasan hanya menjumlahkan snapshot terbaru (tanpa double counting) serta membedakan `0` dari `—`.
- [ ] **AC-10 (Ringkasan & Navigasi):** Pastikan angka di `/app/[workspaceId]/overview` (ide, produksi aktif, terjadwal, terbit, kuota penyimpanan) cocok dengan data nyata dan tidak ada menu/tombol mati.
- [ ] **AC-11 (Responsif & Aksesibilitas):**
  - [ ] Viewport `360px` (mobile): tidak ada horizontal page scroll (`document.documentElement.scrollWidth <= window.innerWidth`), drawer navigasi terbuka/tertutup dengan tombol keyboard & `Escape`, target klik nyaman (`>= 44px`), kalender tampil dalam agenda seluler.
  - [ ] Viewport `768px` (tablet) & `1440px` (desktop): tata letak rapi, board produksi hanya scroll di dalam kontainer kolom, halaman marketing & workspace konsisten satu keluarga font (`Geist Sans`).
  - [ ] Navigasi keyboard penuh: `Tab` menampilkan fokus yang jelas (`focus-visible`), link "Lewati ke konten utama" berfungsi, dialog menutup dengan `Escape`, halaman `404` (`/rute-tidak-ada`) dan error boundary tampil dalam Bahasa Indonesia yang jelas.
- [ ] **AC-12 (Marketing & Legal):** Tinjau `/`, `/features`, `/privacy`, `/terms` — tidak ada testimoni palsu, logo kemitraan palsu, angka pengguna buatan, atau klaim fitur P1/P2 yang belum tersedia.

## 3. Gate Keamanan & Produksi (Sebelum Deploy Publik)

- [ ] **TLS / HTTPS aktif** dan `SESSION_SECURE_COOKIE=true`, `SESSION_SAME_SITE=lax`, `APP_ENV=production`, `APP_DEBUG=false`.
- [ ] **`APP_KEY` produksi unik** dihasilkan aman (tidak pernah memakai key lokal atau disimpan di Git).
- [ ] **Penyimpanan media privat persisten:** Konfigurasi `FILESYSTEM_DISK=s3` dengan bucket privat (blokir akses publik penuh) atau volume persisten terbackup di luar root publik web; tidak memakai filesystem ephemeral container.
- [ ] **Batas upload reverse proxy:** Izinkan request body hingga `105 MiB` khusus pada `POST /api/v1/workspaces/*/assets` dengan timeout minimum `120s`, sementara route JSON lain tetap dibatasi ketat.
- [ ] **Backup & uji restore PostgreSQL:** Verifikasi snapshot harian + uji restore ke database uji sebelum pilot berjalan.
- [ ] **Tinjauan legal:** Pastikan teks final `/privacy` dan `/terms` telah mencantumkan identitas pengelola & kontak dukungan resmi sebelum rilis publik.
- [ ] **Observabilitas:** Pastikan `/api/v1/health/live` & `/api/v1/health/ready` dipantau uptime check dan log terstruktur tidak pernah mencetak cookie, password, `APP_KEY`, atau `DATABASE_URL`.

## 4. Validasi Pilot (3–5 Kreator)

- [ ] Ajak 3–5 kreator video pendek Indonesia menggunakan alur lengkap selama 1 minggu produksi (ide → naskah & scene → aset privat → jadwal multi-platform → konfirmasi terbit manual → catatan analitik).
- [ ] Catat bug blokir, friksi UX di mobile/desktop, dan kebutuhan prioritas P1 (reset password email, kolaborasi multi-user, atau integrasi resmi) berdasarkan bukti pemakaian nyata.
