import type { Metadata } from "next";

import {
  MarketingFooter,
  MarketingNav,
} from "@/components/marketing/marketing-nav";
import { AlertBanner } from "@/components/ui/alert";

export const metadata: Metadata = {
  title: "Syarat & Ketentuan",
  description:
    "Syarat dan ketentuan penggunaan workspace CreatorFlow pada tahap MVP.",
};

export default function TermsPage() {
  return (
    <div className="flex min-h-screen flex-col bg-canvas text-ink">
      <header className="border-b border-border bg-surface">
        <div className="mx-auto w-full max-w-[1200px] px-4 py-4 sm:px-6">
          <MarketingNav variant="surface" />
        </div>
      </header>

      <main id="konten-utama" className="mx-auto w-full max-w-[800px] flex-1 px-4 py-12 sm:px-6">
        <p className="text-xs font-semibold uppercase tracking-widest text-app-accent">
          KETENTUAN LAYANAN · VERSI DRAFT MVP
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-ink">
          Syarat &amp; Ketentuan CreatorFlow
        </h1>
        <p className="mt-2 text-sm text-muted">
          Terakhir diperbarui: 16 Desember 2026
        </p>

        <div className="mt-6">
          <AlertBanner
            tone="info"
            title="Catatan pra-peluncuran"
            message="Ketentuan ini mencerminkan ruang lingkup MVP aktual dan wajib divalidasi kembali sebelum layanan dibuka untuk publik luas."
          />
        </div>

        <div className="mt-8 space-y-6 rounded-[12px] border border-border bg-surface p-6 text-sm leading-relaxed text-ink">
          <section className="space-y-2">
            <h2 className="text-base font-semibold">1. Ruang Lingkup Layanan</h2>
            <p className="text-muted">
              CreatorFlow menyediakan ruang kerja perencanaan produksi konten (ide, naskah, status produksi, jadwal manual, media privat, dan catatan performa). Pencatatan publikasi pada MVP bersifat manual berdasarkan konfirmasi Anda sendiri dan bukan unggahan otomatis ke platform pihak ketiga.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-semibold">2. Kepemilikan Konten</h2>
            <p className="text-muted">
              Seluruh ide, naskah, dan berkas media yang Anda simpan di workspace tetap menjadi milik Anda sepenuhnya. Anda bertanggung jawab memastikan berkas yang diunggah tidak melanggar hak cipta atau ketentuan hukum yang berlaku.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-semibold">3. Keamanan Akun &amp; Batas Penggunaan</h2>
            <p className="text-muted">
              Jaga kerahasiaan kata sandi akun Anda. Kami menerapkan pembatasan laju permintaan (rate limiting) pada titik autentikasi dan batas ukuran/kuota unggahan demi kestabilan sistem.
            </p>
          </section>
        </div>
      </main>

      <MarketingFooter />
    </div>
  );
}
