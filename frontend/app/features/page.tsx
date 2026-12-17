import type { Metadata } from "next";
import Link from "next/link";

import {
  MarketingFooter,
  MarketingNav,
} from "@/components/marketing/marketing-nav";
import { buttonClasses } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";

export const metadata: Metadata = {
  title: "Fitur",
  description:
    "Daftar modul CreatorFlow untuk ide konten, produksi, naskah, kalender multi-platform, media privat, dan catatan performa manual.",
};

const MODULES = [
  {
    name: "Workspace & Autentikasi Privat",
    status: "Tersedia di MVP",
    tone: "success" as const,
    description:
      "Registrasi akun otomatis membuat workspace pribadi dengan isolasi tenant di backend, sesi cookie HttpOnly, proteksi CSRF, serta pengaturan profil dan zona waktu IANA.",
  },
  {
    name: "Kotak Ide Konten",
    status: "Tersedia di MVP",
    tone: "success" as const,
    description:
      "Catat ide lengkap dengan format, tag, dan tautan referensi HTTP(S). Pencarian, filter status/tag, arsip/pulihkan, serta konversi idempoten ke konten produksi dalam satu transaksi.",
  },
  {
    name: "Board Produksi & Editor Naskah",
    status: "Tersedia di MVP",
    tone: "success" as const,
    description:
      "Kelola tahap draft hingga siap terbit dengan kontrol versi anti-timpa, checklist produksi, log aktivitas, serta editor hook, body, scene berdurasi, CTA, dan proteksi draf belum disimpan.",
  },
  {
    name: "Kalender & Publikasi Manual",
    status: "Tersedia di MVP",
    tone: "success" as const,
    description:
      "Jadwalkan satu konten ke TikTok, YouTube Shorts, dan Instagram Reels secara terpisah, pantau jadwal terlambat (overdue), konfirmasi tautan & waktu terbit aktual, serta koreksi metadata teraudit.",
  },
  {
    name: "Pustaka Media Privat",
    status: "Tersedia di MVP",
    tone: "success" as const,
    description:
      "Unggah gambar, audio, dan video dengan validasi MIME dari isi file, batas ukuran & kuota workspace, pratinjau aman, unduhan berotorisasi, dan lampiran ke konten.",
  },
  {
    name: "Catatan Performa Manual",
    status: "Tersedia di MVP",
    tone: "success" as const,
    description:
      "Rekam snapshot views, likes, comments, shares, dan watch time dari waktu ke waktu dengan perbedaan jelas antara belum ada data (—) dan angka nol tanpa penghitungan ganda kumulatif.",
  },
] as const;

export default function FeaturesPage() {
  return (
    <div className="flex min-h-screen flex-col bg-canvas text-ink">
      <header className="border-b border-border bg-surface">
        <div className="mx-auto w-full max-w-[1200px] px-4 py-4 sm:px-6">
          <MarketingNav variant="surface" />
        </div>
      </header>

      <main id="konten-utama" className="mx-auto w-full max-w-[1200px] flex-1 px-4 py-12 sm:px-6 sm:py-16">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-widest text-app-accent">
            FITUR CREATORFLOW
          </p>
          <h1 className="mt-2 text-[32px] font-semibold leading-tight tracking-tight text-ink sm:text-[44px]">
            Satu alur kerja nyata dari ide sampai catatan performa
          </h1>
          <p className="mt-3 text-base leading-relaxed text-muted">
            Seluruh modul inti MVP berjalan dengan persistensi PostgreSQL, aturan bisnis di backend Laravel Go, dan pencatatan publikasi serta metrik manual yang transparan — tanpa auto-post atau angka tiruan.
          </p>
        </div>

        <div className="mt-10 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {MODULES.map((item) => (
            <Card key={item.name} className="flex flex-col justify-between">
              <CardHeader>
                <div className="mb-2">
                  <StatusBadge tone={item.tone} label={item.status} />
                </div>
                <CardTitle>{item.name}</CardTitle>
                <CardDescription>{item.description}</CardDescription>
              </CardHeader>
              <CardContent className="pt-0" />
            </Card>
          ))}
        </div>

        <div className="mt-8 rounded-[12px] border border-border bg-surface p-5 text-sm text-muted">
          <p className="font-semibold text-ink">
            Catatan jujur tentang integrasi eksternal (P1/P2)
          </p>
          <p className="mt-1 leading-relaxed">
            Auto-post ke platform media sosial, sinkronisasi OAuth analitik resmi, undangan tim via email, dan bantuan penulisan AI opsional baru akan diaktifkan pada tahap lanjutan setelah persetujuan platform, kebijakan retensi data, dan konfigurasi layanan tersedia.
          </p>
        </div>

        <div className="mt-8 flex flex-col items-start justify-between gap-4 rounded-[14px] border border-border bg-surface p-6 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-lg font-semibold text-ink">
              Siap mencoba alur kerja lengkap CreatorFlow?
            </h2>
            <p className="mt-1 text-sm text-muted">
              Buat akun gratis untuk langsung mendapatkan workspace pribadi lengkap dari Kotak Ide hingga Analitik Manual.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link href="/register" className={buttonClasses("primary", "md")}>
              Mulai gratis
            </Link>
            <Link href="/login" className={buttonClasses("secondary", "md")}>
              Masuk
            </Link>
          </div>
        </div>
      </main>

      <MarketingFooter />
    </div>
  );
}
