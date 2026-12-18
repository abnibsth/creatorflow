# CreatorFlow — Design direction & UI specification

## 1. Reference
See `docs/design-reference.webp` (user-supplied Aeline landing page screenshot). Visible reference traits: large rounded hero with blue sky/cloud imagery, white centered typography, compact top navigation, lime CTA, perspective row of product cards, white editorial section, black/gray text, asymmetrical bento cards with blue/lime/neutral surfaces. Adapt the visual language, not the Aeline logo, wording, stock photos, fake customer logos or statistics. Reference only, not a licensed production asset; use original or properly licensed cloud imagery and product cards built from CreatorFlow UI. Do not publish the reference image as part of website.

## 2. Visual system
One font: Geist Sans (or one locally hosted equivalent if unavailable), consistent across app and marketing. No unrelated display typeface. Use semantic tokens, not ad hoc colors. Proposed starting tokens (adjust after contrast testing):

| Token | Value | Usage |
|---|---|---|
| canvas | #FAFAFA | App background |
| surface | #FFFFFF | Cards, panels |
| ink | #141719 | Primary text |
| muted | #626A73 | Secondary text |
| border | #E5E7EB | Dividers and controls |
| sky | #087AB7 | Brand primary & marketing blue |
| sky-deep | #065F8F | Primary hover & hero text backdrop |
| lime | #D6F65B | Primary marketing CTA & subtle onboarding progress pill (dark `#141719` text) |
| app-accent | #087AB7 | Links, selected navigation, primary app action |
| success | #187348 | Published / completed / success |
| warning | #956100 | Review, overdue |
| danger | #B42318 | Errors and destructive actions |

Icons: Lucide SVG primitives (`frontend/components/ui/icons.tsx`, 24×24 grid, `strokeWidth={1.75}`, consistent `18px` across navigation, header, KPIs, and sections) without colorful icon boxes or generic decorative badges.

Use 4px base grid; spacing 4/8/12/16/24/32/48/64/96. App controls 36–40px desktop and touch targets ≥44px on mobile. App card radii 8–12px, marketing hero 20–24px, marketing editorial cards 14–18px. Thin borders, minimal shadows, no card-in-card nesting, no heavy glass blur or unnecessary gradients. Contrast WCAG AA (4.5:1 for normal text), dark scrim beneath white hero copy as needed. Status uses text/icon plus color, never color only.

Typography: hero 64–72px desktop / 36–44px mobile, tight tracking, line height 1.05–1.12; section 40–48px / 28–34px mobile; dashboard page heading 28–30px semibold, section headings 15–16px semibold, body & sidebar labels 14px, secondary metadata 13px. Tabular numbers for metrics; avoid excessive tiny micro-text. Marketing max-width 1200px; app content fluid up to 1440px; sidebar 248px expanded / 64px collapsed desktop (mobile drawer 264px), header 56px, page padding 24–32px desktop / 16px mobile. Avoid overflow at 360px.

## 3. Marketing landing page
### 3.1 Navbar + immersive hero
Inset rounded hero, sky/cloud scene in blue with darkened upper area, compact logo wordmark CreatorFlow left, navigation center (Fitur, Cara Kerja), Masuk and CTA right. Anchor links or real pages, never dead links. Mobile collapses accessible navigation.

Eyebrow optional, no generic AI badges. Suggested copy:
- H1: "Dari ide pertama sampai konten terbit."
- Supporting: "Rencanakan ide, tulis naskah, atur jadwal, dan pantau progres konten dalam satu workspace."
- Primary CTA: "Mulai gratis" (register, only if free MVP); secondary: "Lihat cara kerja" (scroll to workflow).

Lower hero: 5–7 perspective cards resembling real product: Idea inbox, script scene, content board, calendar, media and publication recap. Center card prominent; edges taper in scale and perspective. Desktop optional slow entrance or horizontal movement, not a mandatory autoplay carousel; static on reduced motion, compact 3-card composition on mobile. Use actual small UI components or screenshots from the built app with visible "Contoh workspace" label. Cards must not cover CTA/headline. Original cloud visual with optimized WebP/AVIF and responsive fallback; avoid giant remote images or heavy 3D libraries. No rating stars or fake client count.

### 3.2 Platform context strip
Simple text and optionally permissible official platform marks for TikTok, YouTube Shorts, Instagram Reels. Say "Rencanakan konten untuk" not "Dipercaya oleh" or "Terintegrasi" until real integrations exist. No fake brand endorsements.

### 3.3 Product introduction and editorial bento
White background, small eyebrow "SATU WORKSPACE", centered statement: "Lebih fokus berkarya. Lebih sedikit berpindah aplikasi." Use expressive text hierarchy and one sky/lime accent. Bento cards: blue editorial image/card showing creative workflow; neutral script card with example hook and scenes; lime calendar card showing scheduled content; dark compact status card showing production stages. Example values labeled demo, no invented impact claims or testimonials. Cards vary proportion, not repetitive feature grids.

### 3.4 How it works
Three steps: Tangkap ide → Siapkan produksi → Jadwalkan dan catat publikasi. Use small genuine screen snippets and clear explanatory copy. Add feature section with meaningful screenshots, FAQ (manual posting, data privacy, supported formats), closing CTA and footer with actual privacy/terms. No pricing unless real tiers defined. No AI-centered copy until enabled.

## 4. Dashboard shell
Neutral `#FAFAFA` canvas with `#FFFFFF` panels, `1px` `#E5E7EB` borders, `#087AB7` primary actions, and restrained `#D6F65B` highlights (dark `#141719` ink). Inspired by Linear, Buffer, Notion, and Framer for creative focus, visual restraint, and compactness.

- **Collapsible sidebar (`248px` expanded / `64px` collapsed desktop, `264px` drawer mobile):** CreatorFlow logo/wordmark, functional workspace switcher popover (workspace name + role only, no timezone clutter), primary quick-create CTA (`Konten baru`), consistent `18px` Lucide icons, `14px` Indonesian navigation labels with crisp `#087AB7` active bar, and compact bottom user profile dropdown (`Pengaturan akun`, `Pengaturan workspace`, `Status sistem`, `Keluar`). Single collapse control and single global search live in the header (no duplicate controls in sidebar).
- **Grouped Indonesian navigation (implemented routes only — no dead links):**
  - *Workspace*: Ringkasan, Kotak Ide, Produksi, Kalender.
  - *Studio*: Studio Naskah (dedicated routes `/app/[workspaceId]/scripts` and `/app/[workspaceId]/scripts/[contentId]`), Pustaka Media.
  - *Performa*: Analitik.
  - *Preferensi*: Pengaturan.
- **Application header (`56px`):** Single sidebar toggle (mobile drawer / desktop collapse), breadcrumb navigation, single global search trigger (`Ctrl+K` command palette querying real contents, ideas, and media), and compact profile avatar dropdown.
- **Fluid main layout:** Up to `1440px` desktop width with balanced `60/40` grids (`items-start` so panels hug real content height without artificial empty space) and zero nested dashed card-in-card empty boxes.

| Screen | Layout / key interactions |
|---|---|
| Overview | 7 streamlined sections using real backend data (no fake trends, % growth, or meaningless 0% bars when empty): (1) Personalized greeting (`28–30px`) + date + one primary `Buat konten` CTA, (2) Compact branded welcome banner (`#087AB7` + `#D6F65B` accent + 336×152 geometric idea→script→video SVG) with exact `0%` start progress and collapsible 5-step onboarding checklist derived from real backend records (auto-collapses to slim bar when content exists, hidden once done/dismissed), (3) Four clickable KPI cards (`Ide tersimpan` → `/ideas?status=active`, `Dalam produksi` → `/content`, `Terjadwal` → `/calendar?status=scheduled`, `Terbit` → `/calendar?status=published`), (4) Balanced 60/40 row: Publication schedule with functional 7-day weekly date strip (`getCalendar` API) + Compact 2-column 6-stage `Alur produksi` (distribution bar shown only when content exists), (5) Recent content table with direct Naskah/Detail links, (6) Balanced 60/40 row: Recent workspace activity + Media storage usage (progress bar shown only when media exists). |
| Ideas | Compact header (`Kotak Ide` + 1-line description + primary `Tambah ide`), collapsible/dismissible branded `#087AB7` + `#D6F65B` discovery panel (`Bingung mau bikin konten apa?`, max 3 curated evergreen cards, category pills, refresh, honest `Terkurasi · Evergreen` badge, and `Temukan ide` discovery modal supporting niche/platform/style/duration/topic/audience), borderless tabs (`Semua`, `Belum digarap`, `Masuk produksi`, `Arsip`), live debounced search (no Apply button), category/platform/priority/sort controls, per-user persisted Grid/List views, compact saved idea cards/rows, and right-side slide-over detail/edit drawer preserving scroll position. |
| Production | Compact header (`Produksi Konten` + 1-line description + per-user persisted Board/Daftar switcher + primary `Konten baru` centered modal supporting scratch creation or Kotak Ide conversion); borderless live debounced search + Platform/Format/Stage/Priority/Deadline/Archive/Sort controls (no Apply button or outer filter card); 6-column Kanban board always rendered (`Draft`, `Naskah`, `Produksi`, `Review`, `Siap`, `Selesai`) with contained horizontal scroll, optimistic drag-and-drop with rollback + keyboard context menu alternatives, persisted column ordering (`position`), compact cards showing real image thumbnails only when attached, platforms, category/tags, priority, deadline, real checklist progress, and attachment count; clean List table view; and a wide `760px` right-side detail drawer (`Ringkasan`, `Naskah`, `Checklist` with reusable templates + inline edit + reorder, `Media`, `Publikasi`) reusing `ScriptEditor`, `AssetsPanel`, and `PublishingPanel`, plus full-page link for long-form writing. |
| Detail | Full-page workspace (`/content/[contentId]`) sharing `ChecklistPanel`, `ScriptEditor`, `AssetsPanel`, and `PublishingPanel` with the right-side drawer; header status/actions, metadata with category & priority, and full activity timeline. |
| Script | Dedicated Studio Naskah routes (`/scripts` index + `/scripts/[contentId]` full-page distraction-free editor) sharing the existing `contents`, `scripts`, and `script_scenes` data models (no duplicated script tables). Index includes compact header + `Naskah baru` CTA, 3 quick-start options (`Naskah kosong`, `Dari Kotak Ide`, `Template naskah`), borderless status/search/platform/sort filters (zero Board/Daftar clutter), and scannable script list with real word counts, estimated/storyboard durations, scene counts, and last modified timestamps. Full-page editor features inline editable title, Hook / Narasi Utama / CTA sections (plain text/Markdown, no fake rich-text toolbar), live word count & adjustable reading-speed (WPM) duration estimate, collapsible/side Notes & Reference links rail, debounced autosave with failure & `409 VERSION_CONFLICT` recovery + unsaved-change protection (`beforeunload` & leave guard), clipboard copy, `.txt`/`.md` export, 6 reusable editable templates (Animasi Stickman, Video Edukasi, Storytelling, Faceless Content, Tutorial, Review Produk), `Siap produksi` workflow transition (`draft -> scripting -> production`, never auto-publishing), and dedicated **Storyboard** tab with drag-and-drop & keyboard scene reordering, scene titles, durations (summed to total storyboard duration), visual directions, narration/dialogue, SFX notes, and optional workspace media asset links. AI features stay disabled until a real provider is configured. |
| Calendar | Compact header (`Kalender Publikasi` + 1-line description + collapsible `Siap dijadwalkan` count toggle + primary `Jadwalkan konten` centered modal); borderless compact toolbar with prev/Hari ini/next controls, prominent Month & Year heading, single compact workspace timezone indicator, per-user persisted Month/Week/List view switcher, Platform filter, and Status filter (including `Terlambat`); subtle weekend and outside-month cell shading, crisp Today highlight, event chips separating restrained platform icons from publication status (`Terjadwal`, `Terlambat`, `Terbit`, `Dibatalkan`), real thumbnails in Week/List/Drawer only when attached, functional `+N lainnya` day overflow dialog, drag-and-drop rescheduling with optimistic rollback, collapsible right-side `Siap dijadwalkan` panel (eligible `ready`/`completed` content with real format, script duration, thumbnail, drag-to-date, and keyboard `Jadwalkan` CTA), multi-platform scheduling modal (per-platform times, optional date overrides, duplicate guards, caption & publication notes), right-side publication detail drawer (reschedule, manual publish confirmation, cancel, cross-module links to Production/Naskah/Media/Analytics), and responsive mobile agenda view with zero horizontal overflow. |
| Media | Grid/list, file type and size, upload progress, preview dialog, attach/detach, quota, meaningful empty states. |
| Analytics | Manual metric entry, publication list, latest values, metric history, data source and last updated; null shown as dash, not zero. |
| Settings | Profile, workspace name/timezone, storage usage; clear destructive confirmation; team settings only after implemented. |

Auth UI: simple single-column form with good labels, password visibility, clear validation; optional sky visual on desktop, no fake social-login buttons.

## 5. Interaction rules and component checklist
Primary button at top right desktop, sticky/visible mobile if needed; destructive action requires confirmation. Use inline errors plus focus to invalid fields; toast for action feedback, never the sole error. Skeleton matches content layout; empty state gives actionable next step. Use optimistic update only with rollback. Menu, drawer, tabs, popover and dialog support focus management, Escape, keyboard. Use drag-and-drop only with alternative. Charts have text summary and meaningful scale. Respect prefers-reduced-motion. Theme light first; dark mode P1 only after visual consistency.

Before accepting a screen: inspect at 360, 768, 1440px; check real data + empty/loading/error; test tab/keyboard, contrast, overflowing long titles, actual actions and mobile touch. No fake UI or generic AI template. Screenshots should be captured only from actually running product; label mockups and demo data.
