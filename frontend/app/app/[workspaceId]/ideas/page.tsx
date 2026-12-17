import type { Metadata } from "next";
import { Suspense } from "react";

import { ErrorState, LoadingSkeleton } from "@/components/ui/state-panel";
import { IdeasWorkspace } from "@/features/ideas/ideas-workspace";
import {
  getServerIdeaRecommendations,
  getServerIdeas,
  getServerMe,
  getServerWorkspace,
} from "@/lib/api/server";
import type { IdeaStatusFilter } from "@/lib/api/types";

export const metadata: Metadata = {
  title: "Kotak Ide Konten",
};

const VALID_IDEA_STATUSES = new Set<IdeaStatusFilter>([
  "active",
  "unconverted",
  "converted",
  "archived",
  "all",
]);

function parseIdeaStatus(
  raw: string | string[] | undefined,
): IdeaStatusFilter {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (value && VALID_IDEA_STATUSES.has(value as IdeaStatusFilter)) {
    return value === "all" ? "active" : (value as IdeaStatusFilter);
  }
  return "active";
}

async function IdeasPageContent({
  params,
  searchParams,
}: {
  params: Promise<{ workspaceId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ workspaceId }, resolvedSearch] = await Promise.all([
    params,
    searchParams,
  ]);
  const initialStatus = parseIdeaStatus(resolvedSearch.status);

  const [me, workspace, ideas, recommendations] = await Promise.all([
    getServerMe(),
    getServerWorkspace(workspaceId),
    getServerIdeas(
      workspaceId,
      `?status=${initialStatus}&sort=updated_desc&page=1&per_page=25`,
    ),
    getServerIdeaRecommendations(workspaceId, "?limit=3"),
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

  if (!ideas.ok || !ideas.data) {
    return (
      <ErrorState
        title="Gagal memuat kotak ide"
        message={ideas.errorMessage ?? "Daftar ide tidak dapat dimuat saat ini."}
        requestId={ideas.requestId}
      />
    );
  }

  const initialRecommendationsError = recommendations.ok
    ? null
    : recommendations.status === 404
      ? "Endpoint rekomendasi belum aktif di server backend. Jalankan migrasi dan mulai ulang server Laravel Go."
      : (recommendations.errorMessage ??
        "Gagal memuat rekomendasi ide saat ini.");

  return (
    <IdeasWorkspace
      key={`${workspace.data.id}-${initialStatus}`}
      userId={me.ok && me.data ? me.data.user.id : "anon"}
      workspace={workspace.data}
      initialItems={ideas.data.items}
      initialMeta={ideas.data.meta}
      initialStatusFilter={initialStatus}
      initialRecommendations={
        recommendations.ok ? recommendations.data : null
      }
      initialRecommendationsError={initialRecommendationsError}
    />
  );
}

export default function WorkspaceIdeasPage({
  params,
  searchParams,
}: {
  params: Promise<{ workspaceId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<LoadingSkeleton rows={5} />}>
      <IdeasPageContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}
