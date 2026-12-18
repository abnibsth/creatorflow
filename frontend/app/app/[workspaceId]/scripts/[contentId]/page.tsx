import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { buttonClasses } from "@/components/ui/button";
import { ErrorState, LoadingSkeleton } from "@/components/ui/state-panel";
import { ScriptStudioEditor } from "@/features/scripts/script-studio-editor";
import {
  getServerAssets,
  getServerContent,
  getServerContentScript,
  getServerMe,
  getServerWorkspace,
} from "@/lib/api/server";

export const metadata: Metadata = {
  title: "Editor Naskah — Studio Naskah",
};

async function ScriptEditorPageContent({
  params,
}: {
  params: Promise<{ workspaceId: string; contentId: string }>;
}) {
  const { workspaceId, contentId } = await params;

  const [me, workspace, contentRes, scriptRes, assetsRes] = await Promise.all([
    getServerMe(),
    getServerWorkspace(workspaceId),
    getServerContent(workspaceId, contentId),
    getServerContentScript(workspaceId, contentId),
    getServerAssets(workspaceId, "?page=1&per_page=100"),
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

  if (!contentRes.ok || !contentRes.data) {
    return (
      <div className="space-y-4">
        <ErrorState
          title={
            contentRes.status === 404
              ? "Naskah tidak ditemukan"
              : "Gagal memuat naskah"
          }
          message={
            contentRes.errorMessage ??
            "Konten untuk naskah ini tidak tersedia di workspace aktif."
          }
          requestId={contentRes.requestId}
        />
        <Link
          href={`/app/${workspaceId}/scripts`}
          className={buttonClasses("secondary", "sm")}
        >
          Kembali ke Studio Naskah
        </Link>
      </div>
    );
  }

  const initialScript =
    scriptRes.ok && scriptRes.data
      ? scriptRes.data
      : {
          id: null,
          content_id: contentId,
          hook: "",
          body: "",
          cta: "",
          version: 0,
          updated_at: null,
          scenes: [],
        };

  return (
    <ScriptStudioEditor
      key={contentId}
      userId={me.data?.user.id ?? "anon"}
      workspace={workspace.data}
      initialContent={contentRes.data}
      initialScript={initialScript}
      initialAssets={
        assetsRes.ok && assetsRes.data ? assetsRes.data.items : []
      }
    />
  );
}

export default function WorkspaceScriptEditorPage({
  params,
}: {
  params: Promise<{ workspaceId: string; contentId: string }>;
}) {
  return (
    <Suspense fallback={<LoadingSkeleton rows={6} />}>
      <ScriptEditorPageContent params={params} />
    </Suspense>
  );
}
