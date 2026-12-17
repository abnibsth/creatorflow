import type { Metadata } from "next";
import { Suspense } from "react";

import { ErrorState, LoadingSkeleton } from "@/components/ui/state-panel";
import { MediaWorkspace } from "@/features/media/media-workspace";
import {
  getServerAssets,
  getServerWorkspace,
  getServerWorkspaceOverview,
} from "@/lib/api/server";

export const metadata: Metadata = {
  title: "Pustaka Media Privat",
};

async function MediaPageContent({
  params,
}: {
  params: Promise<{ workspaceId: string }>;
}) {
  const { workspaceId } = await params;

  const [assets, overview] = await Promise.all([
    getServerAssets(workspaceId),
    getServerWorkspaceOverview(workspaceId),
  ]);

  const workspace = overview.ok && overview.data
    ? { ok: true, data: overview.data.workspace, errorMessage: null, requestId: overview.requestId }
    : await getServerWorkspace(workspaceId);

  if (!workspace.ok || !workspace.data) {
    return (
      <ErrorState
        title="Gagal memuat workspace"
        message={workspace.errorMessage ?? "Data workspace tidak dapat dimuat saat ini."}
        requestId={workspace.requestId}
      />
    );
  }

  if (!assets.ok || !assets.data) {
    return (
      <ErrorState
        title="Gagal memuat pustaka media"
        message={assets.errorMessage ?? "Daftar media tidak dapat dimuat saat ini."}
        requestId={assets.requestId}
      />
    );
  }

  const storage = overview.data?.storage ?? {
    used_bytes: 0,
    quota_bytes: 1073741824,
    max_file_bytes: 104857600,
  };

  return (
    <MediaWorkspace
      workspace={workspace.data}
      initialItems={assets.data.items}
      initialMeta={assets.data.meta}
      initialStorage={storage}
    />
  );
}

export default function WorkspaceMediaPage({
  params,
}: {
  params: Promise<{ workspaceId: string }>;
}) {
  return (
    <Suspense fallback={<LoadingSkeleton rows={5} />}>
      <MediaPageContent params={params} />
    </Suspense>
  );
}
