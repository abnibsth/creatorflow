import type { Metadata } from "next";
import { Suspense } from "react";

import { ErrorState, LoadingSkeleton } from "@/components/ui/state-panel";
import { ScriptsStudioIndex } from "@/features/scripts/scripts-studio-index";
import {
  getServerMe,
  getServerScripts,
  getServerWorkspace,
} from "@/lib/api/server";

export const metadata: Metadata = {
  title: "Studio Naskah",
};

async function ScriptsPageContent({
  params,
}: {
  params: Promise<{ workspaceId: string }>;
}) {
  const { workspaceId } = await params;

  const [me, workspace, scriptsRes] = await Promise.all([
    getServerMe(),
    getServerWorkspace(workspaceId),
    getServerScripts(workspaceId, "?page=1&per_page=100"),
  ]);

  if (!workspace.ok || !workspace.data) {
    return (
      <ErrorState
        title="Gagal memuat workspace"
        message={
          workspace.errorMessage ?? "Data workspace tidak dapat dimuat saat ini."
        }
        requestId={workspace.requestId}
      />
    );
  }

  return (
    <ScriptsStudioIndex
      userId={me.data?.user.id ?? "anon"}
      workspace={workspace.data}
      initialItems={scriptsRes.ok && scriptsRes.data ? scriptsRes.data.items : []}
      initialMeta={
        scriptsRes.ok && scriptsRes.data
          ? scriptsRes.data.meta
          : { page: 1, per_page: 100, total: 0 }
      }
      initialError={
        !scriptsRes.ok
          ? scriptsRes.status === 404
            ? "Endpoint Studio Naskah belum aktif di backend lokal. Jalankan migrasi dan mulai ulang server Laravel Go."
            : (scriptsRes.errorMessage ?? "Gagal memuat daftar naskah.")
          : null
      }
    />
  );
}

export default function WorkspaceScriptsPage({
  params,
}: {
  params: Promise<{ workspaceId: string }>;
}) {
  return (
    <Suspense fallback={<LoadingSkeleton rows={6} />}>
      <ScriptsPageContent params={params} />
    </Suspense>
  );
}
