import Link from "next/link";
import type { ReactNode } from "react";

import { BrandLogo } from "@/components/brand/brand-logo";

interface AuthShellProps {
  title: string;
  subtitle: string;
  footer: ReactNode;
  children: ReactNode;
}

export function AuthShell({
  title,
  subtitle,
  footer,
  children,
}: AuthShellProps) {
  return (
    <div className="min-h-screen bg-canvas text-ink lg:grid lg:grid-cols-12">
      {/* Optional sky-blue visual panel on desktop per DESIGN.md */}
      <aside className="hidden flex-col justify-between bg-gradient-to-b from-sky-deep via-sky to-[#2c9ad1] p-10 text-white lg:col-span-5 lg:flex">
        <Link
          href="/"
          aria-label="CreatorFlow — Beranda"
          className="inline-flex items-center rounded-[8px]"
        >
          <BrandLogo variant="hero" />
        </Link>

        <div className="max-w-md space-y-4">
          <p className="text-xs font-semibold uppercase tracking-widest text-lime">
            SATU WORKSPACE KREATOR
          </p>
          <h2 className="text-3xl font-semibold leading-tight tracking-tight text-white">
            Dari ide pertama sampai konten terbit.
          </h2>
          <p className="text-sm leading-relaxed text-white/88">
            Kelola ide, naskah, status produksi, jadwal manual lintas platform, aset privat, dan catatan performa tanpa berpindah-pindah aplikasi.
          </p>
        </div>

        <p className="text-xs text-white/75">
          Sesi dilindungi cookie HttpOnly terenkripsi dan proteksi CSRF same-origin.
        </p>
      </aside>

      <main
        id="konten-utama"
        className="flex min-h-screen flex-col justify-between px-4 py-8 sm:px-6 lg:col-span-7 lg:px-12"
      >
        <div className="flex items-center justify-between lg:justify-end">
          <Link
            href="/"
            aria-label="CreatorFlow — Beranda"
            className="inline-flex items-center rounded-[8px] lg:hidden"
          >
            <BrandLogo variant="light" size="sm" />
          </Link>
          <Link href="/" className="text-sm font-medium text-muted hover:text-ink">
            Kembali ke beranda
          </Link>
        </div>

        <div className="mx-auto my-8 w-full max-w-[420px]">
          <div className="space-y-1.5">
            <h1 className="text-2xl font-semibold tracking-tight text-ink">
              {title}
            </h1>
            <p className="text-sm text-muted">{subtitle}</p>
          </div>

          <div className="mt-6 rounded-[12px] border border-border bg-surface p-6">
            {children}
          </div>

          <div className="mt-5 text-center text-sm text-muted">{footer}</div>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-4 text-xs text-muted lg:justify-start">
          <Link href="/privacy" className="hover:text-ink">
            Kebijakan Privasi
          </Link>
          <Link href="/terms" className="hover:text-ink">
            Syarat &amp; Ketentuan
          </Link>
        </div>
      </main>
    </div>
  );
}
