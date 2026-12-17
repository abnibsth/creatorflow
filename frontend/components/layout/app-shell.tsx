"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";

import { BrandLogo } from "@/components/brand/brand-logo";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";

const PUBLIC_LINKS = [
  { href: "/", label: "Beranda" },
  { href: "/features", label: "Fitur MVP" },
  { href: "/status", label: "Status & Konektivitas" },
] as const;

const WORKSPACE_LINKS = [
  { href: "/app", label: "Buka Workspace Saya" },
  { href: "/login", label: "Masuk" },
  { href: "/register", label: "Buat Akun" },
] as const;

interface AppShellProps {
  title: string;
  breadcrumb: string;
  action?: ReactNode;
  children: ReactNode;
}

export function AppShell({
  title,
  breadcrumb,
  action,
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    if (!drawerOpen) {
      return;
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setDrawerOpen(false);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [drawerOpen]);

  const navContent = (
    <div className="flex h-full flex-col justify-between">
      <div className="space-y-6">
        <div className="flex h-14 items-center justify-between border-b border-border px-4">
          <Link
            href="/"
            aria-label="CreatorFlow — Beranda"
            className="inline-flex items-center rounded-[8px]"
            onClick={() => setDrawerOpen(false)}
          >
            <BrandLogo variant="app" size="sm" />
          </Link>
          <StatusBadge tone="accent" label="MVP" />
        </div>

        <nav aria-label="Navigasi utama" className="space-y-5 px-3">
          <div className="space-y-1">
            <p className="px-2 text-xs font-medium uppercase tracking-wider text-muted">
              Halaman Publik
            </p>
            <ul className="space-y-1">
              {PUBLIC_LINKS.map((item) => {
                const isActive = pathname === item.href;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={() => setDrawerOpen(false)}
                      aria-current={isActive ? "page" : undefined}
                      className={`flex min-h-11 sm:min-h-9 items-center rounded-[8px] px-3 text-sm font-medium transition-colors ${
                        isActive
                          ? "bg-app-accent/10 text-app-accent"
                          : "text-ink hover:bg-canvas"
                      }`}
                    >
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>

          <div className="space-y-1">
            <p className="px-2 text-xs font-medium uppercase tracking-wider text-muted">
              Akses Aplikasi
            </p>
            <ul className="space-y-1">
              {WORKSPACE_LINKS.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={() => setDrawerOpen(false)}
                    className="flex min-h-11 sm:min-h-9 items-center rounded-[8px] px-3 text-sm font-medium text-ink transition-colors hover:bg-canvas"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </nav>
      </div>

      <div className="border-t border-border p-4">
        <p className="text-xs leading-relaxed text-muted">
          Halaman diagnostik konektivitas Next.js proxy ke Laravel Go API, kesiapan PostgreSQL, dan sesi CSRF.
        </p>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen w-full bg-canvas text-ink">
      <aside className="hidden w-[232px] shrink-0 border-r border-border bg-surface lg:block">
        {navContent}
      </aside>

      {drawerOpen ? (
        <div
          className="fixed inset-0 z-40 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Menu navigasi"
        >
          <button
            type="button"
            aria-label="Tutup menu navigasi"
            className="fixed inset-0 bg-ink/40"
            onClick={() => setDrawerOpen(false)}
          />
          <div className="relative z-10 flex w-[264px] max-w-[85vw] flex-col bg-surface shadow-lg">
            {navContent}
          </div>
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex min-h-14 items-center justify-between gap-3 border-b border-border bg-surface px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <Button
              variant="secondary"
              size="sm"
              className="lg:hidden"
              aria-expanded={drawerOpen}
              aria-label="Buka menu navigasi"
              onClick={() => setDrawerOpen(true)}
            >
              Menu
            </Button>
            <div className="min-w-0">
              <p className="truncate text-xs text-muted">{breadcrumb}</p>
              <h1 className="truncate text-lg font-semibold tracking-tight text-ink sm:text-xl">
                {title}
              </h1>
            </div>
          </div>

          {action ? <div className="shrink-0">{action}</div> : null}
        </header>

        <main
          id="konten-utama"
          className="mx-auto w-full max-w-[1200px] flex-1 px-4 py-6 sm:px-6 lg:px-8"
        >
          {children}
        </main>
      </div>
    </div>
  );
}
