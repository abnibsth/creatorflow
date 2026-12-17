import type { Metadata } from "next";

import {
  MarketingFooter,
  MarketingNav,
} from "@/components/marketing/marketing-nav";
import { AlertBanner } from "@/components/ui/alert";

export const metadata: Metadata = {
  title: "Kebijakan Privasi",
  description:
    "Penjelasan transparan mengenai data akun, sesi, workspace, dan media privat yang diproses oleh CreatorFlow.",
};

export default function PrivacyPage() {
  return (
    <div className="flex min-h-screen flex-col bg-canvas text-ink">
      <header className="border-b border-border bg-surface">
        <div className="mx-auto w-full max-w-[1200px] px-4 py-4 sm:px-6">
          <MarketingNav variant="surface" />
        </div>
      </header>

      <main id="konten-utama" className="mx-auto w-full max-w-[800px] flex-1 px-4 py-12 sm:px-6">
        <p className="text-xs font-semibold uppercase tracking-widest text-app-accent">
          DOKUMEN PRIVASI · VERSI DRAFT MVP
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-ink">
          Kebijakan Privasi CreatorFlow
        </h1>
        <p className="mt-2 text-sm text-muted">
          Terakhir diperbarui: 16 Desember 2026
        </p>

        <div className="mt-6">
          <AlertBanner
            tone="info"
            title="Catatan pra-peluncuran"
            message="Dokumen ini menjelaskan praktik data aktual pada tahap MVP lokal/pilot dan perlu ditinjau ulang sebelum peluncuran publik."
          />
        </div>

        <div className="mt-8 space-y-6 rounded-[12px] border border-border bg-surface p-6 text-sm leading-relaxed text-ink">
          <section className="space-y-2">
            <h2 className="text-base font-semibold">1. Data yang Kami Simpan</h2>
            <p className="text-muted">
              Saat Anda mendaftar, CreatorFlow menyimpan nama tampilan, alamat email (dinormalisasi ke huruf kecil), hash kata sandi (bcrypt — kata sandi asli tidak pernah disimpan), serta data workspace (nama dan zona waktu) di basis data PostgreSQL.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-semibold">2. Sesi, Cookie, dan Keamanan</h2>
            <p className="text-muted">
              Autentikasi menggunakan cookie sesi terenkripsi berbendera HttpOnly dan token CSRF (<code>XSRF-TOKEN</code>) untuk melindungi aksi perubahan data. Kami tidak menyimpan kredensial akun di <code>localStorage</code> atau parameter URL.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-semibold">3. Isolasi Workspace &amp; Aset Privat</h2>
            <p className="text-muted">
              Seluruh data workspace (ide, konten, naskah, jadwal, aset media, dan catatan metrik) hanya dapat diakses oleh anggota workspace yang berwenang. File media disimpan secara privat dan tidak diekspos pada folder publik.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-semibold">4. Integrasi Pihak Ketiga</h2>
            <p className="text-muted">
              Pada tahap MVP, CreatorFlow tidak mengambil kata sandi media sosial Anda, tidak melakukan scraping data privat, dan tidak mengirim isi naskah Anda ke penyedia AI atau layanan eksternal tanpa konfigurasi dan persetujuan eksplisit.
            </p>
          </section>
        </div>
      </main>

      <MarketingFooter />
    </div>
  );
}
