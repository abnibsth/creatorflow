"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { BrandLogo } from "@/components/brand/brand-logo";
import { buttonClasses } from "@/components/ui/button";

interface MarketingNavProps {
  variant?: "hero" | "surface";
}

export function MarketingNav({ variant = "surface" }: MarketingNavProps) {
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    if (!menuOpen) {
      return;
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [menuOpen]);

  const isHero = variant === "hero";
  const linkClass = isHero
    ? "inline-flex min-h-10 items-center px-2.5 text-sm font-medium text-white/90 hover:text-white transition-colors"
    : "inline-flex min-h-10 items-center px-2.5 text-sm font-medium text-muted hover:text-ink transition-colors";

  return (
    <div className="relative">
      <nav
        aria-label="Navigasi publik"
        className="flex items-center justify-between gap-4"
      >
        <Link
          href="/"
          aria-label="CreatorFlow — Beranda"
          className="inline-flex items-center rounded-[8px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
        >
          <BrandLogo variant={isHero ? "hero" : "light"} idPrefix="nav" />
        </Link>

        <div className="hidden items-center gap-4 md:flex">
          <Link href="/features" className={linkClass}>
            Fitur
          </Link>
          <Link href="/#cara-kerja" className={linkClass}>
            Cara Kerja
          </Link>
          <Link href="/status" className={linkClass}>
            Status
          </Link>
        </div>

        <div className="hidden items-center gap-2.5 md:flex">
          <Link
            href="/login"
            className={
              isHero
                ? "inline-flex min-h-9 items-center rounded-[8px] px-3 text-sm font-medium text-white/95 hover:bg-white/10 transition-colors"
                : buttonClasses("ghost", "sm")
            }
          >
            Masuk
          </Link>
          <Link
            href="/register"
            className={buttonClasses(isHero ? "lime" : "primary", "sm")}
          >
            Mulai gratis
          </Link>
        </div>

        <button
          type="button"
          aria-expanded={menuOpen}
          aria-label={menuOpen ? "Tutup menu" : "Buka menu"}
          onClick={() => setMenuOpen((prev) => !prev)}
          className={`inline-flex min-h-11 min-w-11 items-center justify-center rounded-[8px] border px-3 text-sm font-medium md:hidden ${
            isHero
              ? "border-white/30 bg-sky-deep/40 text-white"
              : "border-border bg-surface text-ink"
          }`}
        >
          {menuOpen ? "Tutup" : "Menu"}
        </button>
      </nav>

      {menuOpen ? (
        <div
          className={`mt-3 rounded-[14px] border p-4 md:hidden ${
            isHero
              ? "border-white/20 bg-sky-deep/95 text-white"
              : "border-border bg-surface text-ink shadow-sm"
          }`}
        >
          <div className="flex flex-col gap-1">
            <Link
              href="/features"
              onClick={() => setMenuOpen(false)}
              className="flex min-h-11 items-center rounded-[8px] px-3 text-sm font-medium hover:bg-white/10"
            >
              Fitur
            </Link>
            <Link
              href="/#cara-kerja"
              onClick={() => setMenuOpen(false)}
              className="flex min-h-11 items-center rounded-[8px] px-3 text-sm font-medium hover:bg-white/10"
            >
              Cara Kerja
            </Link>
            <Link
              href="/status"
              onClick={() => setMenuOpen(false)}
              className="flex min-h-11 items-center rounded-[8px] px-3 text-sm font-medium hover:bg-white/10"
            >
              Status Sistem
            </Link>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2 border-t border-current/15 pt-3">
            <Link
              href="/login"
              onClick={() => setMenuOpen(false)}
              className={
                isHero
                  ? "inline-flex min-h-11 items-center justify-center rounded-[8px] border border-white/30 px-3 text-sm font-medium text-white"
                  : buttonClasses("secondary", "sm")
              }
            >
              Masuk
            </Link>
            <Link
              href="/register"
              onClick={() => setMenuOpen(false)}
              className={buttonClasses("lime", "sm")}
            >
              Mulai gratis
            </Link>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function MarketingFooter() {
  return (
    <footer className="border-t border-border bg-surface">
      <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-6 px-4 py-10 sm:px-6 md:flex-row md:items-center md:justify-between">
        <div className="space-y-1.5">
          <Link
            href="/"
            aria-label="CreatorFlow — Beranda"
            className="inline-flex items-center rounded-[8px]"
          >
            <BrandLogo variant="light" size="sm" idPrefix="footer" />
          </Link>
          <p className="text-xs text-muted">
            Workspace produksi konten untuk kreator independen dan tim kreatif kecil.
          </p>
        </div>

        <nav aria-label="Tautan footer" className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted">
          <Link href="/features" className="hover:text-ink">
            Fitur
          </Link>
          <Link href="/status" className="hover:text-ink">
            Status
          </Link>
          <Link href="/privacy" className="hover:text-ink">
            Privasi
          </Link>
          <Link href="/terms" className="hover:text-ink">
            Ketentuan
          </Link>
          <Link href="/login" className="hover:text-ink">
            Masuk
          </Link>
          <Link href="/register" className="hover:text-ink">
            Daftar
          </Link>
        </nav>
      </div>
    </footer>
  );
}
