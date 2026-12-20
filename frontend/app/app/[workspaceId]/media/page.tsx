import type { Metadata } from "next";
import { Suspense } from "react";

import { ErrorState, LoadingSkeleton } from "@/components/ui/state-panel";
import { MediaWorkspace } from "@/features/media/media-workspace";
import {
  getServerAssets,
  getServerMe,
  getServerMediaFolders,
  getServerWorkspace,
  getServerWorkspaceOverview,
} from "@/lib/api/server";
import type { AssetStorageSnapshot } from "@/lib/api/types";

export const metadata: Metadata = {
  title: "Pustaka Media",
};

async function MediaPageContent({
  params,
}: {
  params: Promise<{ workspaceId: string }>;
}) {
  const { workspaceId } = await params;

  const [me, assets, folders, overview] = await Promise.all([
    getServerMe(),
    getServerAssets(workspaceId, "?folder_id=root&page=1&per_page=30"),
    getServerMediaFolders(workspaceId),
    getServerWorkspaceOverview(workspaceId),
  ]);

  const workspace =
    overview.ok && overview.data
      ? {
          ok: true,
          data: overview.data.workspace,
          errorMessage: null,
          requestId: overview.requestId,
        }
      : await getServerWorkspace(workspaceId);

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

  if (!assets.ok || !assets.data) {
    return (
      <ErrorState
        title="Gagal memuat pustaka media"
        message={
          assets.errorMessage ?? "Daftar media tidak dapat dimuat saat ini."
        }
        requestId={assets.requestId}
      />
    );
  }

  const storage: AssetStorageSnapshot = {
    used_bytes: overview.data?.storage.used_bytes ?? 0,
    quota_bytes: overview.data?.storage.quota_bytes ?? 1073741824,
    max_file_bytes: overview.data?.storage.max_file_bytes ?? 104857600,
  };

  return (
    <MediaWorkspace
      workspace={workspace.data}
      userId={me.data?.user.id ?? "anon"}
      initialItems={assets.data.items}
      initialMeta={assets.data.meta}
      initialFolders={folders.ok && folders.data ? folders.data : []}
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
