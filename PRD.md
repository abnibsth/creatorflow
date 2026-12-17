# CreatorFlow — Product Requirements Document

Version: 1.0 · 16 December 2026 · Status: proposed / ready for MVP implementation

## 1. Product vision
CreatorFlow adalah workspace produksi konten untuk kreator independen dan tim kecil. Satukan ide, riset, naskah, produksi, aset, kalender, dan catatan performa dalam satu alur kerja yang nyata. Fokus awal: video pendek TikTok, YouTube Shorts, dan Instagram Reels, termasuk konten animasi stickman, edukasi, dan storytelling. Bukan social network, video generator, atau sekadar dashboard statistik.

**Value proposition:** dari ide pertama sampai konten terbit, tanpa tercecer di notes, spreadsheet, chat, dan folder berbeda.

**Primary audience:** kreator Indonesia yang mengelola 3–15 konten per minggu. Secondary audience: editor, social media specialist, dan tim kreatif kecil. Default bahasa UI Indonesia, dukung terjemahan Inggris kemudian. Default timezone Asia/Jakarta untuk workspace baru, dapat diubah.

## 2. Goals dan non-goals
- Kreator dapat membuat ide, menulis script, menyiapkan media, dan menjadwalkan publikasi manual dari satu workspace.
- Status produksi selalu jelas; pencarian dan filter bekerja menggunakan data nyata.
- Data tiap workspace terisolasi; semua perubahan disimpan dan bisa dilihat kembali.
- Target usability awal (hipotesis): membuat ide <30 detik; dari ide ke jadwal <5 menit di luar waktu produksi; ≥80% peserta uji menyelesaikan alur tanpa bantuan. Ukur setelah uji, bukan klaim marketing.
- MVP tidak mencakup auto-post, scraping tren, video rendering, AI tanpa konfigurasi, subscription berbayar, atau sinkronisasi statistik platform. Jangan menghalangi penggunaan inti jika integrasi eksternal belum tersedia.

## 3. Roles
| Role | Akses |
|---|---|
| Owner | Seluruh workspace, anggota, pengaturan, ekspor, penghapusan workspace |
| Editor | CRUD ide, konten, script, media, publikasi, dan jadwal di workspace |
| Viewer (P1) | Baca saja; tidak dapat mengubah atau mengunggah |
| Platform admin (P2) | Operasional platform, bukan otomatis akses isi privat workspace |

MVP: workspace pribadi otomatis dibuat saat registrasi, owner-only UI; model membership dari awal. Undangan dan kolaborasi editor/viewer masuk P1. Semua otorisasi di backend; role UI hanya presentasi.

## 4. Scope & priority
| Modul | MVP/P0 | P1 | P2 |
|---|---|---|---|
| Auth | Register, login, logout, session, profil | Reset password, verifikasi email/invite bila mail aktif | SSO |
| Dashboard | Ringkasan produksi, jadwal mendatang, aktivitas | Saved views | Reports |
| Ideas | Capture (judul, hook, kategori, platform, prioritas, durasi, tag, referensi), rekomendasi terkurasi evergreen, live search/filter/sort, grid/list, drawer detail, arsip/hapus, ubah jadi konten | AI ideas dengan provider opsional | Riset tren dari sumber resmi (wajib tautan sumber & waktu ambil) |
| Content | List/board, detail, checklist, status | Assignee, approval | Custom workflows |
| Script | Editor plain text/Markdown, hook, scene, CTA, simpan | Riwayat revisi, AI assist | Collaborative editing |
| Calendar | Month/week/list, jadwal dan reschedule | Reminder notification | Auto-post jika akses resmi disetujui |
| Media | Upload privat, preview, relasi ke konten | Object storage/CDN privat, thumbnail jobs | FFmpeg/render pipeline |
| Analytics | Catatan metrik manual dengan sumber dan waktu | Sync resmi jika tersedia | Laporan lanjutan sesuai kebijakan |
| Settings | Nama, timezone, profil | Team invitations | Admin, billing, AI quota |

## 5. Navigation & route inventory
Public: `/`, `/features`, `/login`, `/register`, `/privacy`, `/terms`. Pricing hanya saat paket nyata ditentukan; jangan tampilkan fake pricing. App: `/app` redirects to active workspace; `/app/[workspaceId]/overview`, `/ideas`, `/content`, `/content/[contentId]`, `/calendar`, `/media`, `/analytics`, `/settings` appended to workspace prefix. Detail konten memiliki tab Overview, Script, Assets, Publishing, Activity. No dead links. Mobile sidebar menjadi drawer, action utama tetap terlihat.

## 6. Core workflows
### 6.1 Onboarding
1. Register dengan email/password; login; server membuat user, workspace dan membership owner secara atomik.
2. Tampilkan workspace kosong dengan CTA "Buat ide pertama" dan opsi isi data contoh yang secara eksplisit berlabel demo (local/dev saja untuk MVP).
3. Ganti nama workspace dan timezone melalui Settings. Refresh mempertahankan state.

### 6.2 Idea capture & discovery
- Judul wajib (1–160 karakter), hook pembuka (opsional, maks 500 karakter), deskripsi, kategori/niche (`umum`, `edukasi`, `produktivitas`, `storytelling`, `animasi`, `teknologi`, `bisnis`, `kreativitas`, `gaya_hidup`), format, platform target (`tiktok`, `youtube_shorts`, `instagram_reels`, `youtube`), prioritas (`low`, `medium`, `high`), estimasi durasi, tags, reference URL, dan notes. Tautan berupa HTTP(S), tidak di-fetch otomatis.
- Rekomendasi ide MVP digerakkan backend menggunakan katalog terkurasi evergreen (`GET /api/v1/workspaces/{workspace}/ideas/recommendations`), disaring otomatis terhadap ide aktif yang sudah tersimpan di workspace (cegah duplikasi, `409 DUPLICATE_IDEA` pada simpan ulang `source_key`), serta dirangking berdasarkan filter eksplisit + afinitas kategori/platform/tag workspace. Berlabel jujur sebagai rekomendasi terkurasi evergreen (tidak pernah dilabeli AI atau tren sebelum integrasi resmi tersedia). Integrasi tren di masa depan wajib menyertakan tautan sumber asli dan timestamp pengambilan.
- Live search ter-debounce (judul, hook, deskripsi, catatan), tab status (`Semua`, `Belum digarap`, `Masuk produksi`, `Arsip`), filter kategori/platform/prioritas/tag, sorting (`updated_desc`, `created_desc`, `priority_desc`, `title_asc`), tampilan Grid/List persisten per pengguna, drawer detail/edit sisi kanan, arsip/pulihkan, serta hapus permanen khusus ide yang belum masuk produksi (`409 IDEA_CONVERTED` bila sudah terhubung konten).
- Convert idea ke content melalui satu transaksi atomik dan idempoten: menyalin title, tags, source reference, platform yang kompatibel (catatan `Target platform: YouTube` & estimasi durasi disimpan di notes bila relevan), menggabungkan deskripsi + notes, serta mengisi hook awal di tabel `scripts` bila ide memiliki hook. Satu idea menghasilkan satu content pada MVP; repeated request mengembalikan content yang sama. Idea tetap ada sebagai jejak, ditandai masuk produksi.

### 6.3 Content production
Lifecycle internal: `draft -> scripting -> production -> review -> ready -> completed`. Allow backward transition before completed; no arbitrary jump forward except explicit movement to adjacent state. Archive is independent (`archived_at`); restore previous stage. `completed` terjadi saat semua publication yang tidak canceled sudah published dan minimal satu published; backend menghitungnya. Reopen completed only via explicit action with no silent changes to existing published records; new publication can reopen to ready. Board menampilkan status internal; calendar menampilkan status per publication. Card berisi judul, format, due date bila ada, tag, dan platform yang dipilih. Detail memiliki checklist, notes, script, aset, dan timeline. Drag-and-drop punya fallback keyboard/menu; rollback bila gagal. Use version field for concurrent edits.

### 6.4 Script editor
- One current script per content: hook, body (Markdown/plain text), CTA; optional scene rows dengan narasi, visual dan estimasi durasi. Text remains editable, no untrusted HTML.
- Manual Save pada P0 dengan dirty indicator, navigation warning, validation, saved timestamp, error/retry. No silently discarded changes.
- P1 optional AI: suggest ideas, hook, storyboard or captions. Output is editable draft; never overwrite automatically. Provide source links for factual claims only when actual verified source is returned; otherwise mark for fact-check. AI never fabricates trend data. API keys server-only, explicit opt-in, limits and cost handling.

### 6.5 Scheduling & publishing
- Content bisa memiliki beberapa publication records (TikTok, Shorts, Reels), masing-masing caption, scheduled_at, status, URL, published_at.
- Publication states: `draft`, `scheduled`, `published`, `canceled`; scheduled requires content ready and a future timestamp. Overdue scheduled records tetap scheduled, with overdue indicator; never auto-mark published.
- Publish manual from ready/completed content: user confirms actual publication URL (http/https) and published time (not future); no platform claim without confirmation. Allow manual posting even without earlier schedule. Cancel/reschedule before publish. Published rows immutable except explicit audited metadata correction; no remote delete.
- Calendar supports month/week/list, platform filter, date navigation and timezone label. Reschedule updates only chosen publication. Store UTC, present workspace timezone including DST handling. Due date for production is separate from publication schedule.

### 6.6 Media library
- MVP upload image/audio/video with private storage adapter, max 100 MiB/file configurable and max 1 GiB/workspace configurable. Start local private disk for dev; production requires persistent private storage (object storage recommended), quota checks and cleanup.
- Validate MIME by content, size and allowed extensions; block active content (HTML/SVG/executables), random object keys, never serve from public folder. Stream uploads/downloads, support video/audio byte ranges when practical. Preview allowed safe types. Delete attached asset requires confirmation and transaction to detach; ownership validated; orphan cleanup after grace period. Show upload progress/error/retry.

### 6.7 Analytics
- Manual entry per published publication: timestamp, views, likes, comments, shares when known; null means unavailable, 0 means measured zero. Non-negative integer inputs, source `manual`, currency not relevant. Snapshots unique by publication, source and observed_at.
- Display latest manual snapshot per publication, filters by platform/date, history of same metric over time. No summing overlapping cumulative snapshots. Cross-platform totals clearly labeled as simple sum of manually reported counts, not unique audience. No synthetic stats in real workspace.
- P1 official platform OAuth + sync with consent, scope, rate limits, revocation, platform-specific retention and display rules. Do not calculate unsupported derived YouTube API metrics or assume sync/publishing permissions; see ARCHITECTURE.md.

## 7. Functional acceptance criteria
| ID | Acceptance |
|---|---|
| AC-01 | Register persists user and owner workspace; invalid/duplicate email gives usable validation; logout revokes session. |
| AC-02 | User A cannot access user B's ideas, content, schedules, assets, or metrics by changing IDs. |
| AC-03 | Idea create/edit/search/archive persists after reload; conversion is idempotent. |
| AC-04 | Board status change validates lifecycle server-side, updates detail and survives reload; stale version returns conflict. |
| AC-05 | Script saved text reloads unchanged; failed save keeps local draft and shows error. |
| AC-06 | A ready content can be scheduled to two platforms separately; reschedule one leaves other unchanged; past schedules show overdue. |
| AC-07 | Manual publication stores actual link/time; no fake external API calls; completion derived correctly. |
| AC-08 | Allowed media can upload/download with authorization; invalid file/oversize/quota failure rejected; cross-workspace denied. |
| AC-09 | Manual snapshots display accurate latest counts; missing value is not zero; no cumulative double counting. |
| AC-10 | Overview counts are derived from real data; every empty/loading/error state works; no fake testimonials or fake metrics. |
| AC-11 | Primary workflow keyboard accessible and usable at 360px, 768px and 1440px. |
| AC-12 | Clean setup from README, migration and automated tests pass or limitations explicitly documented. |

## 8. Nonfunctional requirements
- WCAG 2.2 AA target, keyboard, visible focus, reduced motion, labels and semantic markup. No inaccessible drag-only interactions.
- Performance target (measure with realistic test data): landing LCP ≤2.5s on representative mobile connection, p95 ordinary API reads ≤300ms under modest 20 concurrent users excluding network/storage operations; list pagination, no N+1. These are goals not measured results.
- Secure cookies and CSRF, password hashing, rate limits, strict tenant scoping, no secrets/client OAuth tokens in browser, no sensitive logs; backups and tested restore before public rollout.
- Structured error response, request IDs, UTC timestamps, version conflict handling, health endpoints and repeatable migrations. No destructive DB reset without approval.

## 9. Success measures & rollout
Track local first-party events only as needed: onboarding completed, first idea, converted idea, schedule created, manual publication recorded. Avoid sending script or private content to telemetry. Validate with 3–5 creator testers before wider launch. Goal: at least 3 testers can complete full flow and return for another content plan within 7 days (hypothesis). Fix top usability issues before P1.

## 10. Product constraints & open decisions
- Laravel Go beta; pin verified version, evaluate actual framework capabilities before implementation; no PHP Artisan assumptions.
- Pricing, domain, email provider, AI provider, official social credentials, production storage vendor remain undecided. Keep integrations disabled until configured. No invented keys or billing.
- UI direction: `DESIGN.md`; architecture: `ARCHITECTURE.md`; tasks: `ROADMAP.md`; agent rules: `AGENTS.md`.
