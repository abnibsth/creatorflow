import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { buttonClasses } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ErrorState, LoadingSkeleton } from "@/components/ui/state-panel";
import { getServerMe } from "@/lib/api/server";

async function AppEntryResolver() {
  const me = await getServerMe();

  if (me.status === 401) {
    redirect("/login");
  }

  if (!me.ok || !me.data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas px-4 py-12">
        <div className="w-full max-w-md space-y-4">
          <ErrorState
            title="Tidak dapat memuat sesi workspace"
            message={
              me.errorMessage ??
              "Pastikan server Laravel Go berjalan di port 8000 lalu coba muat ulang."
            }
            requestId={me.requestId}
          />
          <div className="flex flex-wrap gap-3">
            <Link href="/status" className={buttonClasses("primary", "sm")}>
              Cek status sistem
            </Link>
            <Link href="/login" className={buttonClasses("secondary", "sm")}>
              Ke halaman masuk
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const primaryWorkspace = me.data.workspaces[0];
  if (primaryWorkspace) {
    redirect(`/app/${primaryWorkspace.id}/overview`);
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas px-4 py-12">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>Belum ada workspace aktif</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted">
            Akun Anda belum terhubung ke workspace mana pun. Silakan masuk ulang atau hubungi pengelola.
          </p>
          <Link href="/login" className={buttonClasses("primary", "sm")}>
            Kembali ke halaman masuk
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}

export default function AppIndexPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-canvas px-4">
          <div className="w-full max-w-md rounded-[12px] border border-border bg-surface p-6">
            <LoadingSkeleton rows={3} />
          </div>
        </div>
      }
    >
      <AppEntryResolver />
    </Suspense>
  );
}
