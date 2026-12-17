import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { AppShell } from "@/components/layout/app-shell";
import { ConnectivityPanel } from "@/components/system/connectivity-panel";
import { SsrHealthCard } from "@/components/system/ssr-health-card";
import { buttonClasses } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { LoadingSkeleton } from "@/components/ui/state-panel";

export const metadata: Metadata = {
  title: "Status & Konektivitas",
  description:
    "Verifikasi jalur same-origin proxy Next.js ke API Laravel Go, kesiapan PostgreSQL, dan cookie sesi/CSRF.",
};

export default function StatusPage() {
  return (
    <AppShell
      breadcrumb="CreatorFlow / Status Sistem"
      title="Status & Konektivitas Sistem"
      action={
        <Link href="/" className={buttonClasses("secondary", "sm")}>
          Kembali ke beranda
        </Link>
      }
    >
      <div className="space-y-6">
        <div className="grid gap-6 lg:grid-cols-2">
          <Suspense
            fallback={
              <Card>
                <CardHeader>
                  <CardTitle>Konektivitas Server-Side (SSR Internal)</CardTitle>
                  <CardDescription>
                    Memeriksa kesehatan API dari Server Component...
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <LoadingSkeleton rows={2} />
                </CardContent>
              </Card>
            }
          >
            <SsrHealthCard />
          </Suspense>

          <ConnectivityPanel />
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Batasan Arsitektur Terverifikasi</CardTitle>
            <CardDescription>
              Pemisahan peran antara Next.js App Router, API Laravel Go, dan database PostgreSQL.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <dl className="grid gap-4 sm:grid-cols-3">
              <div className="rounded-[8px] border border-border bg-canvas p-4">
                <dt className="text-xs font-medium uppercase tracking-wider text-muted">
                  Presentation &amp; Proxy
                </dt>
                <dd className="mt-1 text-sm font-semibold text-ink">
                  Next.js App Router (TypeScript)
                </dd>
                <p className="mt-1 text-xs text-muted">
                  Menangani seluruh UI dan meneruskan <code>/api/v1/*</code> same-origin tanpa akses DB langsung.
                </p>
              </div>
              <div className="rounded-[8px] border border-border bg-canvas p-4">
                <dt className="text-xs font-medium uppercase tracking-wider text-muted">
                  API &amp; Domain Logic
                </dt>
                <dd className="mt-1 text-sm font-semibold text-ink">
                  Official Laravel Go (v0.3.0)
                </dd>
                <p className="mt-1 text-xs text-muted">
                  Memegang validasi, otorisasi, sesi cookie HttpOnly, CSRF, dan transaksi PostgreSQL.
                </p>
              </div>
              <div className="rounded-[8px] border border-border bg-canvas p-4">
                <dt className="text-xs font-medium uppercase tracking-wider text-muted">
                  Sumber Data
                </dt>
                <dd className="mt-1 text-sm font-semibold text-ink">
                  PostgreSQL (migrasi di backend)
                </dd>
                <p className="mt-1 text-xs text-muted">
                  Kesiapan diverifikasi nyata via <code>GET /api/v1/health/ready</code> tanpa menampilkan kredensial.
                </p>
              </div>
            </dl>
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}
