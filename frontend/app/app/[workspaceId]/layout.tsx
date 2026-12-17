import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense, type ReactNode } from "react";

import { WorkspaceShell } from "@/components/layout/workspace-shell";
import { buttonClasses } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ErrorState, LoadingSkeleton } from "@/components/ui/state-panel";
import { getServerMe, getServerWorkspace } from "@/lib/api/server";

async function WorkspaceGuard({
  params,
  children,
}: {
  params: Promise<{ workspaceId: string }>;
  children: ReactNode;
}) {
  const { workspaceId } = await params;

  const [me, workspace] = await Promise.all([
    getServerMe(),
    getServerWorkspace(workspaceId),
  ]);

  if (me.status === 401 || workspace.status === 401) {
    redirect("/login");
  }

  if (workspace.status === 404) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas px-4 py-12">
        <Card className="w-full max-w-md">
          <CardHeader>
            <CardTitle>Workspace tidak ditemukan</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-muted">
              Workspace yang diminta tidak tersedia atau Anda tidak memiliki izin untuk mengaksesnya.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link href="/app" className={buttonClasses("primary", "sm")}>
                Ke workspace saya
              </Link>
              <Link href="/" className={buttonClasses("secondary", "sm")}>
                Beranda
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!me.ok || !me.data || !workspace.ok || !workspace.data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas px-4 py-12">
        <div className="w-full max-w-md space-y-4">
          <ErrorState
            title="Gagal memuat workspace"
            message={
              workspace.errorMessage ??
              me.errorMessage ??
              "Backend API belum tersedia. Pastikan server Laravel Go berjalan."
            }
            requestId={workspace.requestId ?? me.requestId}
          />
          <Link href="/status" className={buttonClasses("primary", "sm")}>
            Cek status sistem
          </Link>
        </div>
      </div>
    );
  }

  return (
    <WorkspaceShell
      user={me.data.user}
      workspace={workspace.data}
      workspaces={me.data.workspaces}
    >
      {children}
    </WorkspaceShell>
  );
}

export default function WorkspaceLayout({
  params,
  children,
}: {
  params: Promise<{ workspaceId: string }>;
  children: ReactNode;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen bg-canvas">
          <div className="hidden w-[248px] shrink-0 border-r border-border bg-surface p-4 lg:block">
            <div className="space-y-4">
              <div className="h-8 w-36 animate-pulse rounded-[8px] bg-border/60" />
              <div className="h-11 w-full animate-pulse rounded-[8px] bg-border/50" />
              <LoadingSkeleton rows={6} />
            </div>
          </div>
          <div className="flex min-w-0 flex-1 flex-col">
            <div className="h-14 border-b border-border bg-surface px-6" />
            <div className="mx-auto w-full max-w-[1440px] flex-1 p-6">
              <LoadingSkeleton rows={5} />
            </div>
          </div>
        </div>
      }
    >
      <WorkspaceGuard params={params}>{children}</WorkspaceGuard>
    </Suspense>
  );
}
