import Link from "next/link";

import { BrandLogo } from "@/components/brand/brand-logo";
import { buttonClasses } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function NotFoundPage() {
  return (
    <main
      id="konten-utama"
      className="flex min-h-screen items-center justify-center bg-canvas px-4 py-12"
    >
      <div className="w-full max-w-md space-y-5">
        <div className="flex justify-center">
          <Link href="/" aria-label="CreatorFlow — Beranda">
            <BrandLogo variant="app" size="sm" />
          </Link>
        </div>
        <Card className="w-full">
        <CardHeader>
          <p className="text-xs font-semibold uppercase tracking-wider text-muted tabular-nums">
            404
          </p>
          <CardTitle>Halaman tidak ditemukan</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm leading-relaxed text-muted">
            Tautan yang Anda buka mungkin sudah berubah, tidak tersedia, atau berada di luar akses workspace Anda.
          </p>
          <div className="flex flex-wrap gap-2">
            <Link href="/app" className={buttonClasses("primary", "sm")}>
              Ke workspace saya
            </Link>
            <Link href="/" className={buttonClasses("secondary", "sm")}>
              Kembali ke beranda
            </Link>
          </div>
        </CardContent>
        </Card>
      </div>
    </main>
  );
}
