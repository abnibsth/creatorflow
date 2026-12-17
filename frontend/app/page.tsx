import Link from "next/link";

import {
  MarketingFooter,
  MarketingNav,
} from "@/components/marketing/marketing-nav";
import { buttonClasses } from "@/components/ui/button";

const WORKFLOW_STEPS = [
  {
    number: "01",
    title: "Tangkap ide",
    description:
      "Simpan topik, referensi tautan, format video, dan tag tanpa tercecer di catatan atau chat pribadi.",
    detail: "Ubah ide terpilih menjadi kartu produksi dalam satu klik tanpa duplikasi.",
  },
  {
    number: "02",
    title: "Siapkan produksi",
    description:
      "Tulis hook, isi naskah, daftar scene, CTA, checklist, dan lampirkan aset gambar, audio, atau video privat.",
    detail: "Status bergerak rapi dari draft, scripting, produksi, review, hingga siap terbit.",
  },
  {
    number: "03",
    title: "Jadwalkan dan catat publikasi",
    description:
      "Atur jadwal terpisah untuk TikTok, YouTube Shorts, dan Instagram Reels sesuai zona waktu workspace Anda.",
    detail: "Konfirmasi tautan terbit aktual secara manual lalu catat snapshot performa dari waktu ke waktu.",
  },
] as const;

const FAQ_ITEMS = [
  {
    question: "Apakah CreatorFlow langsung mengunggah (auto-post) ke TikTok, YouTube, atau Instagram?",
    answer:
      "Tidak pada versi MVP. CreatorFlow fokus pada perencanaan, naskah, jadwal, dan pencatatan publikasi manual yang jujur menggunakan tautan dan waktu terbit sebenarnya. Integrasi resmi hanya ditambahkan jika izin dan audit platform tersedia.",
  },
  {
    question: "Bagaimana keamanan dan privasi naskah serta aset media saya?",
    answer:
      "Setiap akun memiliki workspace terisolasi di backend PostgreSQL. Sesi memakai cookie HttpOnly terenkripsi dengan proteksi CSRF, dan aset media disimpan privat dengan validasi konten file serta unduhan berotorisasi.",
  },
  {
    question: "Format konten apa saja yang paling cocok dikelola di CreatorFlow?",
    answer:
      "Dirancang khusus untuk alur produksi video pendek TikTok, YouTube Shorts, dan Instagram Reels — termasuk konten edukasi, storytelling, dan animasi stickman yang membutuhkan struktur hook, scene, serta aset pendukung.",
  },
  {
    question: "Apakah CreatorFlow gratis dipakai saat ini?",
    answer:
      "Ya, versi MVP ini gratis digunakan untuk mengelola workspace pribadi kreator. Belum ada paket berbayar atau batasan tersembunyi sampai struktur paket resmi ditetapkan.",
  },
] as const;

export default function HomePage() {
  return (
    <div className="flex min-h-screen flex-col bg-surface text-ink">
      {/* Inset sky-blue hero adapted from DESIGN.md */}
      <div className="mx-auto w-full max-w-[1200px] px-3 pt-3 sm:px-6 sm:pt-5">
        <section className="relative overflow-hidden rounded-[22px] bg-gradient-to-b from-sky-deep via-sky to-[#39a8df] text-white">
          {/* Original lightweight cloud atmosphere */}
          <svg
            aria-hidden="true"
            viewBox="0 0 1200 320"
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-44 w-full opacity-35 sm:h-60"
          >
            <path
              d="M0 245 Q130 165 265 215 T540 190 T820 205 T1090 170 L1200 210 L1200 320 L0 320 Z"
              fill="#ffffff"
            />
            <path
              d="M0 275 Q190 210 380 250 T770 235 T1200 250 L1200 320 L0 320 Z"
              fill="#ffffff"
              opacity="0.7"
            />
          </svg>

          <div className="relative z-10 px-5 pt-5 pb-10 sm:px-8 sm:pt-6 sm:pb-12">
            <MarketingNav variant="hero" />

            <div className="mx-auto mt-10 max-w-3xl text-center sm:mt-14">
              <h1 className="text-[36px] font-semibold leading-[1.06] tracking-tight text-white sm:text-[54px] lg:text-[66px]">
                Dari ide pertama sampai konten terbit.
              </h1>
              <p className="mx-auto mt-5 max-w-xl text-base leading-relaxed text-white/92 sm:text-lg">
                Rencanakan ide, tulis naskah, atur jadwal, dan pantau progres konten dalam satu workspace.
              </p>

              <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
                <Link
                  href="/register"
                  className={buttonClasses("lime", "lg", "w-full sm:w-auto font-semibold")}
                >
                  Mulai gratis
                </Link>
                <a
                  href="#cara-kerja"
                  className="inline-flex min-h-11 w-full items-center justify-center rounded-[10px] border border-white/35 bg-sky-deep/45 px-5 text-sm font-medium text-white transition-colors hover:bg-sky-deep/70 sm:w-auto sm:text-base"
                >
                  Lihat cara kerja
                </a>
              </div>
            </div>

            {/* Perspective product preview row (5 cards desktop, 3 compact mobile) */}
            <div className="mt-10 sm:mt-12">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:grid-cols-5 lg:items-center">
                {/* Card 1 (desktop outer left) */}
                <div className="hidden rounded-[14px] border border-white/40 bg-surface/95 p-3.5 text-left text-ink shadow-sm lg:block lg:scale-95">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                    Kotak Ide
                  </p>
                  <p className="mt-1.5 text-sm font-semibold text-ink">
                    Kenapa 3 detik pertama menentukan retensi
                  </p>
                  <div className="mt-2.5 flex flex-wrap gap-1">
                    <span className="rounded bg-canvas px-1.5 py-0.5 text-[11px] text-muted">
                      Edukasi
                    </span>
                    <span className="rounded bg-canvas px-1.5 py-0.5 text-[11px] text-muted">
                      Shorts
                    </span>
                  </div>
                </div>

                {/* Card 2 */}
                <div className="rounded-[14px] border border-white/40 bg-surface/95 p-4 text-left text-ink shadow-sm lg:scale-[0.98]">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-app-accent">
                    Naskah &amp; Scene
                  </p>
                  <p className="mt-1.5 text-sm font-semibold text-ink">
                    Hook: Jangan langsung jelaskan teori di detik ke-1
                  </p>
                  <p className="mt-1.5 text-xs text-muted">
                    Scene 1 · 0:00–0:04 · Visual stickman bingung melihat 4 tab terbuka.
                  </p>
                </div>

                {/* Card 3 (center prominent) */}
                <div className="rounded-[16px] border border-white/50 bg-ink p-4 text-left text-white shadow-md">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-lime">
                      Board Produksi
                    </span>
                    <span className="rounded-full bg-white/10 px-2 py-0.5 text-[11px] text-white/90">
                      Siap Terbit
                    </span>
                  </div>
                  <p className="mt-2 text-sm font-semibold text-white">
                    Alur bikin 5 video pendek per minggu tanpa burnout
                  </p>
                  <div className="mt-3 space-y-1.5 text-xs text-white/80">
                    <div className="flex items-center justify-between">
                      <span>Checklist produksi</span>
                      <span className="tabular-nums text-lime">4 / 4</span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-white/15">
                      <div className="h-1.5 w-full rounded-full bg-lime" />
                    </div>
                  </div>
                </div>

                {/* Card 4 */}
                <div className="rounded-[14px] border border-white/40 bg-surface/95 p-4 text-left text-ink shadow-sm lg:scale-[0.98]">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-success">
                    Kalender · WIB
                  </p>
                  <div className="mt-2 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between rounded bg-canvas px-2 py-1.5">
                      <span className="font-medium text-ink">TikTok</span>
                      <span className="tabular-nums text-muted">Sel 19:00</span>
                    </div>
                    <div className="flex items-center justify-between rounded bg-canvas px-2 py-1.5">
                      <span className="font-medium text-ink">YT Shorts</span>
                      <span className="tabular-nums text-muted">Rab 18:30</span>
                    </div>
                  </div>
                </div>

                {/* Card 5 (desktop outer right) */}
                <div className="hidden rounded-[14px] border border-white/40 bg-surface/95 p-3.5 text-left text-ink shadow-sm lg:block lg:scale-95">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                    Catatan Performa
                  </p>
                  <p className="mt-1.5 text-xs text-muted">Snapshot manual</p>
                  <div className="mt-2 grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <p className="text-muted">Views</p>
                      <p className="font-semibold text-ink tabular-nums">12.400</p>
                    </div>
                    <div>
                      <p className="text-muted">Likes</p>
                      <p className="font-semibold text-ink tabular-nums">840</p>
                    </div>
                  </div>
                </div>
              </div>

              <p className="mt-4 text-center text-xs font-medium text-white/85">
                Contoh workspace · Data demo untuk ilustrasi alur kerja CreatorFlow
              </p>
            </div>
          </div>
        </section>
      </div>

      <main id="konten-utama" className="flex-1">
        {/* Platform context strip (honest copy per DESIGN.md 3.2) */}
        <section className="border-b border-border bg-surface py-7">
          <div className="mx-auto flex w-full max-w-[1200px] flex-col items-center justify-center gap-3 px-4 text-center sm:flex-row sm:gap-8 sm:px-6">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted">
              Rencanakan konten untuk
            </p>
            <div className="flex flex-wrap items-center justify-center gap-x-7 gap-y-2 text-sm font-semibold text-ink">
              <span>TikTok</span>
              <span aria-hidden="true" className="text-border">·</span>
              <span>YouTube Shorts</span>
              <span aria-hidden="true" className="text-border">·</span>
              <span>Instagram Reels</span>
            </div>
          </div>
        </section>

        {/* Product introduction & asymmetrical editorial bento (DESIGN.md 3.3) */}
        <section className="mx-auto w-full max-w-[1200px] px-4 py-16 sm:px-6 sm:py-24">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-xs font-semibold uppercase tracking-widest text-app-accent">
              SATU WORKSPACE
            </p>
            <h2 className="mt-3 text-[28px] font-semibold leading-[1.15] tracking-tight text-ink sm:text-[42px]">
              Lebih fokus berkarya.{" "}
              <span className="text-muted">Lebih sedikit berpindah aplikasi.</span>
            </h2>
            <p className="mt-4 text-base text-muted">
              Satukan ide, riset, naskah, aset privat, kalender multi-platform, dan catatan performa tanpa memecah pekerjaan ke empat aplikasi berbeda.
            </p>
          </div>

          <div className="mt-12 grid gap-4 md:grid-cols-12">
            {/* Blue editorial workflow card */}
            <div className="flex flex-col justify-between rounded-[18px] bg-sky p-6 text-white md:col-span-5">
              <div>
                <span className="inline-block rounded-full bg-white/15 px-2.5 py-0.5 text-xs font-medium text-white">
                  Contoh demo · Alur kreator
                </span>
                <h3 className="mt-4 text-2xl font-semibold leading-snug">
                  Satu sumber kebenaran dari ide mentah sampai jadwal terbit.
                </h3>
                <p className="mt-3 text-sm leading-relaxed text-white/90">
                  Setiap ide yang dikonversi tetap menyimpan catatan riset dan tautan referensinya, lalu berlanjut ke tahap naskah dan produksi tanpa salin-tempel berulang.
                </p>
              </div>
              <div className="mt-6 rounded-[12px] bg-white p-4 text-ink">
                <p className="text-xs font-medium text-muted">Ide terkonversi</p>
                <p className="mt-1 text-sm font-semibold text-ink">
                  Cara bikin animasi stickman 60 detik yang mudah dipahami
                </p>
                <p className="mt-1 text-xs text-app-accent">
                  Status: Scripting · Target Jumat 19:00 WIB
                </p>
              </div>
            </div>

            {/* Neutral script card */}
            <div className="flex flex-col justify-between rounded-[18px] border border-border bg-canvas p-6 md:col-span-4">
              <div>
                <span className="inline-block rounded-full border border-border bg-surface px-2.5 py-0.5 text-xs font-medium text-muted">
                  Contoh demo · Editor naskah
                </span>
                <h3 className="mt-4 text-xl font-semibold text-ink">
                  Struktur hook, narasi, visual scene, dan CTA yang rapi
                </h3>
              </div>
              <div className="mt-5 space-y-2.5 rounded-[12px] border border-border bg-surface p-4 text-xs">
                <div>
                  <p className="font-semibold text-app-accent">HOOK (0:00–0:03)</p>
                  <p className="mt-0.5 text-ink">
                    &ldquo;Kalau ide video sering hilang di catatan HP, coba alur 3 langkah ini.&rdquo;
                  </p>
                </div>
                <div className="border-t border-border pt-2.5">
                  <p className="font-semibold text-muted">SCENE 1 · 8 DETIK</p>
                  <p className="mt-0.5 text-muted">
                    Visual: karakter stickman memindahkan 1 ide ke kolom scripting.
                  </p>
                </div>
                <div className="border-t border-border pt-2.5">
                  <p className="font-semibold text-muted">CTA</p>
                  <p className="mt-0.5 text-muted">
                    Simpan video ini untuk jadwal produksi minggu depan.
                  </p>
                </div>
              </div>
            </div>

            {/* Right stacked column: Lime calendar card + Dark compact status card */}
            <div className="flex flex-col gap-4 md:col-span-3">
              <div className="flex-1 rounded-[18px] bg-lime p-6 text-ink">
                <span className="inline-block rounded-full bg-ink/10 px-2.5 py-0.5 text-xs font-semibold text-ink">
                  Contoh demo · Kalender
                </span>
                <h3 className="mt-3 text-lg font-semibold leading-snug text-ink">
                  Jadwal terpisah per platform
                </h3>
                <ul className="mt-4 space-y-2 text-xs">
                  <li className="flex items-center justify-between rounded-[8px] bg-surface/85 px-3 py-2">
                    <span className="font-medium">TikTok</span>
                    <span className="tabular-nums text-muted">Kam 19:00</span>
                  </li>
                  <li className="flex items-center justify-between rounded-[8px] bg-surface/85 px-3 py-2">
                    <span className="font-medium">Reels</span>
                    <span className="tabular-nums text-muted">Jum 18:00</span>
                  </li>
                </ul>
              </div>

              <div className="rounded-[18px] bg-ink p-6 text-white">
                <p className="text-xs font-medium text-white/70">Tahap produksi nyata</p>
                <div className="mt-3 flex flex-wrap gap-1.5 text-xs">
                  <span className="rounded bg-white/10 px-2 py-1 text-white/90">Draft</span>
                  <span className="rounded bg-white/10 px-2 py-1 text-white/90">Scripting</span>
                  <span className="rounded bg-white/10 px-2 py-1 text-white/90">Produksi</span>
                  <span className="rounded bg-white/10 px-2 py-1 text-white/90">Review</span>
                  <span className="rounded bg-lime px-2 py-1 font-semibold text-ink">Siap</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* How it works (DESIGN.md 3.4) */}
        <section id="cara-kerja" className="border-y border-border bg-canvas py-16 sm:py-20">
          <div className="mx-auto w-full max-w-[1200px] px-4 sm:px-6">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-widest text-app-accent">
                CARA KERJA
              </p>
              <h2 className="mt-2 text-[28px] font-semibold leading-tight tracking-tight text-ink sm:text-[40px]">
                Tiga langkah sederhana setiap minggu
              </h2>
            </div>

            <div className="mt-10 grid gap-5 md:grid-cols-3">
              {WORKFLOW_STEPS.map((step) => (
                <div
                  key={step.number}
                  className="flex flex-col justify-between rounded-[16px] border border-border bg-surface p-6"
                >
                  <div>
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] bg-sky/10 text-xs font-bold text-app-accent tabular-nums">
                      {step.number}
                    </span>
                    <h3 className="mt-4 text-lg font-semibold text-ink">{step.title}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-muted">
                      {step.description}
                    </p>
                  </div>
                  <p className="mt-5 border-t border-border pt-3 text-xs font-medium text-ink">
                    {step.detail}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section className="mx-auto w-full max-w-[1200px] px-4 py-16 sm:px-6 sm:py-20">
          <div className="grid gap-10 lg:grid-cols-12">
            <div className="lg:col-span-4">
              <p className="text-xs font-semibold uppercase tracking-widest text-app-accent">
                PERTANYAAN UMUM
              </p>
              <h2 className="mt-2 text-[28px] font-semibold leading-tight tracking-tight text-ink">
                Jelas sejak awal, tanpa klaim berlebihan
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-muted">
                CreatorFlow dibangun sebagai alat kerja nyata untuk kreator — bukan generator otomatis atau dashboard angka buatan.
              </p>
            </div>

            <div className="divide-y divide-border rounded-[14px] border border-border bg-surface lg:col-span-8">
              {FAQ_ITEMS.map((item) => (
                <details key={item.question} className="group px-5 py-4">
                  <summary className="flex min-h-10 cursor-pointer list-none items-center justify-between gap-4 text-sm font-semibold text-ink">
                    <span>{item.question}</span>
                    <span
                      aria-hidden="true"
                      className="shrink-0 text-muted transition-transform group-open:rotate-45"
                    >
                      +
                    </span>
                  </summary>
                  <p className="mt-2 pb-1 text-sm leading-relaxed text-muted">
                    {item.answer}
                  </p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* Closing CTA */}
        <section className="mx-auto w-full max-w-[1200px] px-4 pb-16 sm:px-6 sm:pb-20">
          <div className="rounded-[20px] bg-sky-deep px-6 py-10 text-center text-white sm:px-10 sm:py-14">
            <h2 className="mx-auto max-w-xl text-[28px] font-semibold leading-tight tracking-tight sm:text-[38px]">
              Siap menyatukan alur produksi konten Anda?
            </h2>
            <p className="mx-auto mt-3 max-w-lg text-sm leading-relaxed text-white/85 sm:text-base">
              Buat akun gratis dan langsung dapatkan workspace pribadi dengan zona waktu Indonesia yang siap diatur.
            </p>
            <div className="mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Link
                href="/register"
                className={buttonClasses("lime", "lg", "w-full sm:w-auto font-semibold")}
              >
                Buat workspace sekarang
              </Link>
              <Link
                href="/features"
                className="inline-flex min-h-11 w-full items-center justify-center rounded-[10px] border border-white/30 px-5 text-sm font-medium text-white hover:bg-white/10 sm:w-auto"
              >
                Pelajari semua fitur
              </Link>
            </div>
          </div>
        </section>
      </main>

      <MarketingFooter />
    </div>
  );
}
