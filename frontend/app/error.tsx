"use client";

import Link from "next/link";

import { BrandLogo } from "@/components/brand/brand-logo";
import { Button, buttonClasses } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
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
          <p className="text-xs font-semibold uppercase tracking-wider text-danger">
            Gangguan sementara
          </p>
          <CardTitle>Terjadi kendala saat memuat halaman</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm leading-relaxed text-muted">
            Permintaan tidak dapat diselesaikan saat ini. Data yang sudah disimpan di server tetap aman. Silakan coba muat ulang atau cek status koneksi sistem.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" size="sm" onClick={() => reset()}>
              Coba lagi
            </Button>
            <Link href="/status" className={buttonClasses("secondary", "sm")}>
              Cek status sistem
            </Link>
            <Link href="/" className={buttonClasses("ghost", "sm")}>
              Beranda
            </Link>
          </div>
        </CardContent>
        </Card>
      </div>
    </main>
  );
}
