import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { buttonClasses } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ErrorState, LoadingSkeleton } from "@/components/ui/state-panel";
import { ContentDetail } from "@/features/content/content-detail";
import {
  getServerContent,
  getServerContentActivity,
  getServerContentAssets,
  getServerContentChecklist,
  getServerContentPublications,
  getServerContentScript,
  getServerWorkspace,
} from "@/lib/api/server";

export const metadata: Metadata = {
  title: "Detail Konten & Naskah",
};

type ValidDetailTab = "overview" | "script" | "assets" | "publishing" | "activity";

const VALID_DETAIL_TABS = new Set<ValidDetailTab>([
  "overview",
  "script",
  "assets",
  "publishing",
  "activity",
]);

function parseInitialTab(raw: string | string[] | undefined): ValidDetailTab {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (value && VALID_DETAIL_TABS.has(value as ValidDetailTab)) {
    return value as ValidDetailTab;
  }
  return "overview";
}

async function ContentDetailPageLoader({
  params,
  searchParams,
}: {
  params: Promise<{ workspaceId: string; contentId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ workspaceId, contentId }, resolvedSearch] = await Promise.all([
    params,
    searchParams,
  ]);
  const initialTab = parseInitialTab(resolvedSearch.tab);

  const [workspace, content, script, checklist, activity, publications, assets] =
    await Promise.all([
      getServerWorkspace(workspaceId),
      getServerContent(workspaceId, contentId),
      getServerContentScript(workspaceId, contentId),
      getServerContentChecklist(workspaceId, contentId),
      getServerContentActivity(workspaceId, contentId),
      getServerContentPublications(workspaceId, contentId),
      getServerContentAssets(workspaceId, contentId),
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

  if (content.status === 404) {
    return (
      <Card className="max-w-lg">
        <CardHeader>
          <CardTitle>Konten tidak ditemukan</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted">
            Konten yang diminta tidak ada di workspace ini atau Anda tidak memiliki akses ke konten tersebut.
          </p>
          <Link
            href={`/app/${workspace.data.id}/content`}
            className={buttonClasses("primary", "sm")}
          >
            Kembali ke Board Produksi
          </Link>
        </CardContent>
      </Card>
    );
  }

  if (!content.ok || !content.data) {
    return (
      <ErrorState
        title="Gagal memuat detail konten"
        message={content.errorMessage ?? "Data konten tidak dapat dimuat saat ini."}
        requestId={content.requestId}
      />
    );
  }

  const resolvedScript = script.data ?? {
    id: null,
    content_id: content.data.id,
    hook: "",
    body: "",
    cta: "",
    version: 0,
    updated_at: null,
    scenes: [],
  };

  return (
    <ContentDetail
      key={`${content.data.id}-${initialTab}`}
      workspace={workspace.data}
      initialContent={content.data}
      initialScript={resolvedScript}
      initialChecklist={checklist.data ?? []}
      initialActivity={activity.data ?? []}
      initialPublications={publications.data ?? []}
      initialAssets={assets.data ?? []}
      initialTab={initialTab}
    />
  );
}

export default function WorkspaceContentDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ workspaceId: string; contentId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<LoadingSkeleton rows={6} />}>
      <ContentDetailPageLoader params={params} searchParams={searchParams} />
    </Suspense>
  );
}
