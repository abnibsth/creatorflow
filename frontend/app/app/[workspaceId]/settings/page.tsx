import type { Metadata } from "next";
import { Suspense } from "react";

import { ErrorState, LoadingSkeleton } from "@/components/ui/state-panel";
import { SettingsForms } from "@/features/settings/settings-forms";
import { getServerMe, getServerWorkspaceOverview } from "@/lib/api/server";

export const metadata: Metadata = {
  title: "Pengaturan",
};

async function SettingsContent({
  params,
}: {
  params: Promise<{ workspaceId: string }>;
}) {
  const { workspaceId } = await params;

  const [me, overview] = await Promise.all([
    getServerMe(),
    getServerWorkspaceOverview(workspaceId),
  ]);

  if (!me.ok || !me.data || !overview.ok || !overview.data) {
    return (
      <ErrorState
        title="Gagal memuat pengaturan"
        message={
          overview.errorMessage ??
          me.errorMessage ??
          "Data pengaturan tidak dapat dimuat saat ini."
        }
        requestId={overview.requestId ?? me.requestId}
      />
    );
  }

  return (
    <SettingsForms
      initialUser={me.data.user}
      initialWorkspace={overview.data.workspace}
      storage={overview.data.storage}
    />
  );
}

export default function WorkspaceSettingsPage({
  params,
}: {
  params: Promise<{ workspaceId: string }>;
}) {
  return (
    <Suspense fallback={<LoadingSkeleton rows={5} />}>
      <SettingsContent params={params} />
    </Suspense>
  );
}
