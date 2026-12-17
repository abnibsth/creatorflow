"use client";

import Link from "next/link";

import { Button, buttonClasses } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function WorkspaceError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="py-8">
      <Card className="max-w-lg">
        <CardHeader>
          <p className="text-xs font-semibold uppercase tracking-wider text-danger">
            Kesalahan memuat tampilan
          </p>
          <CardTitle>Bagian workspace ini gagal dimuat</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm leading-relaxed text-muted">
            Pastikan koneksi ke server Laravel Go aktif, lalu coba muat ulang tampilan ini.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" size="sm" onClick={() => reset()}>
              Muat ulang bagian ini
            </Button>
            <Link href="/app" className={buttonClasses("secondary", "sm")}>
              Ke ringkasan workspace
            </Link>
            <Link href="/status" className={buttonClasses("ghost", "sm")}>
              Status sistem
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
