import type { Metadata } from "next";
import { Suspense } from "react";

import { ErrorState, LoadingSkeleton } from "@/components/ui/state-panel";
import { ProductionBoard } from "@/features/content/production-board";
import type { ProductionViewMode } from "@/features/content/production-preferences";
import {
  getServerContents,
  getServerMe,
  getServerWorkspace,
} from "@/lib/api/server";
import type { ContentStage } from "@/lib/api/types";
import { CONTENT_STAGE_ORDER } from "@/lib/production-meta";

export const metadata: Metadata = {
  title: "Produksi Konten",
};

function parseStageParam(
  raw: string | string[] | undefined,
): ContentStage | "" {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (value && CONTENT_STAGE_ORDER.includes(value as ContentStage)) {
    return value as ContentStage;
  }
  return "";
}

function parseViewParam(
  raw: string | string[] | undefined,
): ProductionViewMode | null {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (value === "list" || value === "board") {
    return value;
  }
  return null;
}

async function ProductionPageContent({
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
  const initialStage = parseStageParam(resolvedSearch.stage);
  const initialViewOverride = parseViewParam(resolvedSearch.view);
  const query = initialStage
    ? `?archived=false&stage=${encodeURIComponent(initialStage)}&sort=board&page=1&per_page=100`
    : "?archived=false&sort=board&page=1&per_page=100";

  const [me, workspace, contents] = await Promise.all([
    getServerMe(),
    getServerWorkspace(workspaceId),
    getServerContents(workspaceId, query),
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

  if (!contents.ok || !contents.data) {
    return (
      <ErrorState
        title="Gagal memuat daftar produksi"
        message={
          contents.errorMessage ?? "Konten produksi tidak dapat dimuat saat ini."
        }
        requestId={contents.requestId}
      />
    );
  }

  return (
    <ProductionBoard
      key={`${workspace.data.id}-${initialStage || "all"}-${initialViewOverride ?? "pref"}`}
      userId={me.ok && me.data ? me.data.user.id : "anon"}
      workspace={workspace.data}
      initialItems={contents.data.items}
      initialMeta={contents.data.meta}
      initialStageFilter={initialStage}
      initialViewOverride={initialViewOverride}
      serverNowIso={new Date().toISOString()}
    />
  );
}

export default function WorkspaceContentPage({
  params,
  searchParams,
}: {
  params: Promise<{ workspaceId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<LoadingSkeleton rows={6} />}>
      <ProductionPageContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}
