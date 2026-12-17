import type { Metadata } from "next";
import { Suspense } from "react";

import { ErrorState, LoadingSkeleton } from "@/components/ui/state-panel";
import { AnalyticsWorkspace } from "@/features/analytics/analytics-workspace";
import { getServerAnalytics, getServerWorkspace } from "@/lib/api/server";

export const metadata: Metadata = {
  title: "Analitik Manual",
};

async function AnalyticsPageContent({
  params,
}: {
  params: Promise<{ workspaceId: string }>;
}) {
  const { workspaceId } = await params;

  const [workspace, analytics] = await Promise.all([
    getServerWorkspace(workspaceId),
    getServerAnalytics(workspaceId),
  ]);

  if (!workspace.ok || !workspace.data) {
    return (
      <ErrorState
        title="Gagal memuat workspace"
        message={workspace.errorMessage ?? "Data workspace tidak dapat dimuat saat ini."}
        requestId={workspace.requestId}
      />
    );
  }

  if (!analytics.ok || !analytics.data) {
    return (
      <ErrorState
        title="Gagal memuat analitik manual"
        message={analytics.errorMessage ?? "Data analitik tidak dapat dimuat saat ini."}
        requestId={analytics.requestId}
      />
    );
  }

  return (
    <AnalyticsWorkspace
      workspace={workspace.data}
      initialAnalytics={analytics.data}
    />
  );
}

export default function WorkspaceAnalyticsPage({
  params,
}: {
  params: Promise<{ workspaceId: string }>;
}) {
  return (
    <Suspense fallback={<LoadingSkeleton rows={5} />}>
      <AnalyticsPageContent params={params} />
    </Suspense>
  );
}
