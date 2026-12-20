"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useState, type FormEvent } from "react";

import { AlertBanner } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ModalDialog } from "@/components/ui/dialog";
import {
  ArchiveIcon,
  ArrowRightIcon,
  ExternalLinkIcon,
  Maximize2Icon,
  RotateCcwIcon,
  XIcon,
} from "@/components/ui/icons";
import { InputField } from "@/components/ui/input";
import { SelectField } from "@/components/ui/select";
import { ErrorState } from "@/components/ui/state-panel";
import { StatusBadge } from "@/components/ui/status-badge";
import { TextareaField } from "@/components/ui/textarea";
import { AssetsPanel } from "@/features/content/assets-panel";
import { ChecklistPanel } from "@/features/content/checklist-panel";
import { PublishingPanel } from "@/features/content/publishing-panel";
import { ScriptEditor } from "@/features/content/script-editor";
import {
  archiveContent,
  getContent,
  getContentScript,
  listChecklistItems,
  listContentActivity,
  listContentAssets,
  listContentPublications,
  reopenContent,
  restoreContent,
  transitionContentStage,
  updateContent,
} from "@/lib/api/client";
import {
  ApiClientError,
  type AssetItem,
  type ChecklistItem,
  type ContentActivityEvent,
  type ContentFormat,
  type ContentItem,
  type ContentStage,
  type IdeaCategory,
  type IdeaPriority,
  type Platform,
  type PublicationItem,
  type ScriptDetail,
  type WorkspaceSummary,
} from "@/lib/api/types";
import {
  CONTENT_FORMAT_OPTIONS,
  CONTENT_STAGE_LABELS,
  CONTENT_STAGE_TONES,
  IDEA_CATEGORY_OPTIONS,
  IDEA_PRIORITY_OPTIONS,
  PLATFORM_OPTIONS,
  formatDateTimeInTimezone,
  getAllowedTransitionTargets,
  getNextForwardStage,
  isoToLocalDateInput,
  localDateInputToIso,
  parseTagInput,
} from "@/lib/production-meta";

export type DrawerTab =
  | "summary"
  | "script"
  | "checklist"
  | "media"
  | "publishing";

const DRAWER_TABS: ReadonlyArray<{ id: DrawerTab; label: string }> = [
  { id: "summary", label: "Ringkasan" },
  { id: "script", label: "Naskah" },
  { id: "checklist", label: "Checklist" },
  { id: "media", label: "Media" },
  { id: "publishing", label: "Publikasi" },
];

function mapDrawerTabToFullPageTab(tab: DrawerTab): string {
  switch (tab) {
    case "script":
      return "script";
    case "media":
      return "assets";
    case "publishing":
      return "publishing";
    default:
      return "overview";
  }
}

interface ContentDetailDrawerProps {
  contentId: string | null;
  initialContent?: ContentItem | null;
  initialTab?: DrawerTab;
  workspace: WorkspaceSummary;
  canEdit: boolean;
  onClose: () => void;
  onContentMutated: (updated: ContentItem) => void;
}

function ContentDetailDrawerInner({
  contentId,
  initialContent,
  initialTab = "summary",
  workspace,
  canEdit,
  onClose,
  onContentMutated,
}: Omit<ContentDetailDrawerProps, "contentId"> & { contentId: string }) {
  const titleId = useId();
  const [activeTab, setActiveTab] = useState<DrawerTab>(initialTab);
  const [scriptDirty, setScriptDirty] = useState(false);
  const [pendingAction, setPendingAction] = useState<
    { type: "tab"; tab: DrawerTab } | { type: "close" } | null
  >(null);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [content, setContent] = useState<ContentItem | null>(
    initialContent ?? null,
  );
  const [script, setScript] = useState<ScriptDetail>({
    id: null,
    content_id: contentId,
    hook: "",
    body: "",
    cta: "",
    version: 0,
    updated_at: null,
    scenes: [],
  });
  const [checklist, setChecklist] = useState<ChecklistItem[]>([]);
  const [assets, setAssets] = useState<AssetItem[]>([]);
  const [publications, setPublications] = useState<PublicationItem[]>([]);
  const [activity, setActivity] = useState<ContentActivityEvent[]>([]);

  // Metadata form state
  const [metaTitle, setMetaTitle] = useState(initialContent?.title ?? "");
  const [metaCategory, setMetaCategory] = useState<IdeaCategory>(
    initialContent?.category ?? "umum",
  );
  const [metaFormat, setMetaFormat] = useState<ContentFormat>(
    initialContent?.format ?? "short_video",
  );
  const [metaPriority, setMetaPriority] = useState<IdeaPriority>(
    initialContent?.priority ?? "medium",
  );
  const [metaPlatforms, setMetaPlatforms] = useState<Platform[]>(
    initialContent?.platforms ?? [],
  );
  const [metaDueDate, setMetaDueDate] = useState(() =>
    isoToLocalDateInput(initialContent?.due_at, workspace.timezone),
  );
  const [metaTagsText, setMetaTagsText] = useState(
    (initialContent?.tags ?? []).join(", "),
  );
  const [metaRefUrl, setMetaRefUrl] = useState(
    initialContent?.source_reference_url ?? "",
  );
  const [metaNotes, setMetaNotes] = useState(initialContent?.notes ?? "");
  const [metaErrors, setMetaErrors] = useState<Record<string, string>>({});
  const [metaSaving, setMetaSaving] = useState(false);
  const [stageBusy, setStageBusy] = useState(false);
  const [feedback, setFeedback] = useState<{
    tone: "success" | "danger" | "warning" | "info";
    message: string;
    canReload?: boolean;
  } | null>(null);

  const hydrateMeta = useCallback(
    (next: ContentItem) => {
      setContent(next);
      setMetaTitle(next.title);
      setMetaCategory(next.category ?? "umum");
      setMetaFormat(next.format);
      setMetaPriority(next.priority ?? "medium");
      setMetaPlatforms(next.platforms ?? []);
      setMetaDueDate(isoToLocalDateInput(next.due_at, workspace.timezone));
      setMetaTagsText((next.tags ?? []).join(", "));
      setMetaRefUrl(next.source_reference_url ?? "");
      setMetaNotes(next.notes ?? "");
    },
    [workspace.timezone],
  );

  const fetchAllData = useCallback(
    (signal?: AbortSignal) =>
      Promise.all([
        getContent(workspace.id, contentId, signal),
        getContentScript(workspace.id, contentId, signal),
        listChecklistItems(workspace.id, contentId, signal),
        listContentAssets(workspace.id, contentId, signal),
        listContentPublications(workspace.id, contentId, signal),
        listContentActivity(workspace.id, contentId, signal),
      ]),
    [workspace.id, contentId],
  );

  const loadAll = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setLoadError(null);
      try {
        const [
          latestContent,
          latestScript,
          latestChecklist,
          latestAssets,
          latestPubs,
          latestActivity,
        ] = await fetchAllData(signal);
        if (signal?.aborted) {
          return;
        }
        hydrateMeta(latestContent);
        setScript(latestScript);
        setChecklist(latestChecklist);
        setAssets(latestAssets);
        setPublications(latestPubs);
        setActivity(latestActivity);
        onContentMutated(latestContent);
      } catch (err) {
        if (signal?.aborted) {
          return;
        }
        setLoadError(
          err instanceof ApiClientError
            ? err.message
            : "Gagal memuat detail konten dari server.",
        );
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [fetchAllData, hydrateMeta, onContentMutated],
  );

  useEffect(() => {
    const controller = new AbortController();
    void fetchAllData(controller.signal)
      .then(
        ([
          latestContent,
          latestScript,
          latestChecklist,
          latestAssets,
          latestPubs,
          latestActivity,
        ]) => {
          if (controller.signal.aborted) {
            return;
          }
          hydrateMeta(latestContent);
          setScript(latestScript);
          setChecklist(latestChecklist);
          setAssets(latestAssets);
          setPublications(latestPubs);
          setActivity(latestActivity);
          setLoadError(null);
          onContentMutated(latestContent);
        },
      )
      .catch((err) => {
        if (controller.signal.aborted) {
          return;
        }
        setLoadError(
          err instanceof ApiClientError
            ? err.message
            : "Gagal memuat detail konten dari server.",
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });
    return () => controller.abort();
  }, [fetchAllData, hydrateMeta, onContentMutated]);

  const requestClose = useCallback(() => {
    if (scriptDirty) {
      setPendingAction({ type: "close" });
      return;
    }
    onClose();
  }, [scriptDirty, onClose]);

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        requestClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [requestClose]);

  const refreshActivity = useCallback(async () => {
    try {
      const latest = await listContentActivity(workspace.id, contentId);
      setActivity(latest);
    } catch {
      // Keep current timeline if refresh fails transiently.
    }
  }, [workspace.id, contentId]);

  const refreshContentOnly = useCallback(async () => {
    try {
      const latest = await getContent(workspace.id, contentId);
      hydrateMeta(latest);
      onContentMutated(latest);
    } catch {
      // Ignore transient refresh errors.
    }
  }, [workspace.id, contentId, hydrateMeta, onContentMutated]);

  const handleSelectTab = (nextTab: DrawerTab) => {
    if (nextTab === activeTab) {
      return;
    }
    if (activeTab === "script" && scriptDirty) {
      setPendingAction({ type: "tab", tab: nextTab });
      return;
    }
    setActiveTab(nextTab);
  };

  const handleStageTransition = async (targetStage: ContentStage) => {
    if (!content || !canEdit || content.archived_at !== null || stageBusy) {
      return;
    }
    setFeedback(null);
    setStageBusy(true);
    try {
      const updated = await transitionContentStage(workspace.id, content.id, {
        stage: targetStage,
        version: content.version,
      });
      hydrateMeta(updated);
      onContentMutated(updated);
      setFeedback({
        tone: "success",
        message: `Dipindahkan ke tahap ${CONTENT_STAGE_LABELS[updated.stage]}.`,
      });
      void refreshActivity();
    } catch (err) {
      setFeedback({
        tone:
          err instanceof ApiClientError && err.code === "VERSION_CONFLICT"
            ? "warning"
            : "danger",
        message:
          err instanceof ApiClientError
            ? err.message
            : "Gagal mengubah tahap produksi.",
        canReload:
          err instanceof ApiClientError && err.code === "VERSION_CONFLICT",
      });
    } finally {
      setStageBusy(false);
    }
  };

  const handleReopen = async () => {
    if (!content || !canEdit || content.stage !== "completed" || stageBusy) {
      return;
    }
    setFeedback(null);
    setStageBusy(true);
    try {
      const updated = await reopenContent(workspace.id, content.id, {
        version: content.version,
      });
      hydrateMeta(updated);
      onContentMutated(updated);
      setFeedback({
        tone: "success",
        message: "Konten dibuka kembali ke tahap Siap.",
      });
      void refreshActivity();
    } catch (err) {
      setFeedback({
        tone: "danger",
        message:
          err instanceof ApiClientError
            ? err.message
            : "Gagal membuka kembali konten.",
      });
    } finally {
      setStageBusy(false);
    }
  };

  const handleArchiveToggle = async () => {
    if (!content || !canEdit || stageBusy) {
      return;
    }
    setFeedback(null);
    setStageBusy(true);
    try {
      const updated = content.archived_at
        ? await restoreContent(workspace.id, content.id)
        : await archiveContent(workspace.id, content.id);
      hydrateMeta(updated);
      onContentMutated(updated);
      setFeedback({
        tone: updated.archived_at ? "info" : "success",
        message: updated.archived_at
          ? "Konten dipindahkan ke arsip."
          : "Konten dipulihkan dari arsip.",
      });
      void refreshActivity();
    } catch (err) {
      setFeedback({
        tone: "danger",
        message:
          err instanceof ApiClientError
            ? err.message
            : "Gagal memperbarui status arsip.",
      });
    } finally {
      setStageBusy(false);
    }
  };

  const togglePlatform = (platform: Platform) => {
    setMetaPlatforms((prev) =>
      prev.includes(platform)
        ? prev.filter((item) => item !== platform)
        : [...prev, platform],
    );
  };

  const handleMetaSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!content || !canEdit || metaSaving) {
      return;
    }

    setFeedback(null);
    const errors: Record<string, string> = {};
    const trimmedTitle = metaTitle.trim();
    if (!trimmedTitle) {
      errors.title = "Judul konten wajib diisi.";
    } else if (trimmedTitle.length > 160) {
      errors.title = "Judul maksimal 160 karakter.";
    }
    const ref = metaRefUrl.trim();
    if (ref && !/^https?:\/\/\S+$/i.test(ref)) {
      errors.source_reference_url =
        "Link referensi harus diawali http:// atau https://.";
    }

    if (Object.keys(errors).length > 0) {
      setMetaErrors(errors);
      return;
    }

    setMetaErrors({});
    setMetaSaving(true);
    try {
      const updated = await updateContent(workspace.id, content.id, {
        title: trimmedTitle,
        category: metaCategory,
        format: metaFormat,
        priority: metaPriority,
        platforms: metaPlatforms,
        tags: parseTagInput(metaTagsText),
        due_at: localDateInputToIso(metaDueDate),
        source_reference_url: ref || null,
        notes: metaNotes.trim() || null,
        version: content.version,
      });
      hydrateMeta(updated);
      onContentMutated(updated);
      setFeedback({
        tone: "success",
        message: "Metadata konten berhasil disimpan.",
      });
    } catch (err) {
      if (err instanceof ApiClientError) {
        if (err.fields) {
          const mapped: Record<string, string> = {};
          for (const [key, messages] of Object.entries(err.fields)) {
            if (messages.length > 0) {
              mapped[key.split(".")[0]] = messages[0];
            }
          }
          setMetaErrors(mapped);
        }
        setFeedback({
          tone: err.code === "VERSION_CONFLICT" ? "warning" : "danger",
          message: err.message,
          canReload: err.code === "VERSION_CONFLICT",
        });
      } else {
        setFeedback({
          tone: "danger",
          message: "Gagal menyimpan metadata konten.",
        });
      }
    } finally {
      setMetaSaving(false);
    }
  };

  const handleChecklistSync = (nextChecklist: ChecklistItem[]) => {
    setChecklist(nextChecklist);
    if (content) {
      const done = nextChecklist.filter((row) => row.completed_at !== null).length;
      const patched: ContentItem = {
        ...content,
        checklist_total: nextChecklist.length,
        checklist_done: done,
      };
      setContent(patched);
      onContentMutated(patched);
    }
  };

  const handleAssetsSync = (nextAssets: AssetItem[]) => {
    setAssets(nextAssets);
    if (content) {
      const firstImage = nextAssets.find(
        (row) => row.kind === "image" || row.mime.startsWith("image/"),
      );
      const patched: ContentItem = {
        ...content,
        assets_count: nextAssets.length,
        thumbnail_asset_id: firstImage ? firstImage.id : null,
      };
      setContent(patched);
      onContentMutated(patched);
    }
  };

  const isArchived = content?.archived_at !== null;
  const nextStage = content ? getNextForwardStage(content.stage) : null;
  const allowedTargets = content
    ? getAllowedTransitionTargets(content.stage)
    : [];
  const doneCount = checklist.filter((row) => row.completed_at !== null).length;

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex justify-end"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <button
          type="button"
          aria-label="Tutup panel detail konten"
          onClick={requestClose}
          className="fixed inset-0 bg-ink/35"
        />

        <div className="relative z-10 flex h-full w-full max-w-[760px] flex-col border-l border-border bg-surface shadow-xl">
          {/* Drawer Header */}
          <div className="flex shrink-0 items-start justify-between gap-3 border-b border-border px-5 py-4">
            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                {content ? (
                  <StatusBadge
                    tone={CONTENT_STAGE_TONES[content.stage]}
                    label={CONTENT_STAGE_LABELS[content.stage]}
                  />
                ) : null}
                {content && isArchived ? (
                  <StatusBadge tone="warning" label="Arsip" />
                ) : null}
                {content ? (
                  <span className="text-xs text-muted tabular-nums">
                    Diperbarui{" "}
                    {formatDateTimeInTimezone(
                      content.updated_at,
                      workspace.timezone,
                    )}
                  </span>
                ) : null}
              </div>
              <h2
                id={titleId}
                className="truncate text-[17px] font-semibold tracking-tight text-ink"
              >
                {content?.title ?? "Memuat konten..."}
              </h2>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <Link
                href={`/app/${workspace.id}/content/${contentId}?tab=${mapDrawerTabToFullPageTab(activeTab)}`}
                title="Buka tampilan layar penuh"
                className="inline-flex h-8 items-center gap-1.5 rounded-[8px] border border-border bg-surface px-2.5 text-xs font-medium text-ink transition-colors hover:bg-canvas"
              >
                <Maximize2Icon className="h-3.5 w-3.5 text-muted" />
                <span className="hidden sm:inline">Layar penuh</span>
              </Link>

              <button
                type="button"
                onClick={requestClose}
                aria-label="Tutup drawer detail konten"
                className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] text-muted transition-colors hover:bg-canvas hover:text-ink cursor-pointer"
              >
                <XIcon className="h-[18px] w-[18px]" />
              </button>
            </div>
          </div>

          {/* Workflow Stage Action Strip */}
          {content && canEdit ? (
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border bg-canvas/70 px-5 py-2.5">
              <div className="flex flex-wrap items-center gap-2">
                {!isArchived && nextStage ? (
                  <Button
                    variant="primary"
                    size="sm"
                    disabled={stageBusy}
                    onClick={() => void handleStageTransition(nextStage)}
                  >
                    <span>
                      {stageBusy
                        ? "Memproses..."
                        : `Lanjut ke ${CONTENT_STAGE_LABELS[nextStage]}`}
                    </span>
                    <ArrowRightIcon className="h-3.5 w-3.5" />
                  </Button>
                ) : null}

                {!isArchived && allowedTargets.length > 0 ? (
                  <select
                    aria-label="Pindah ke tahap produksi lain"
                    value=""
                    disabled={stageBusy}
                    onChange={(e) => {
                      const val = e.target.value as ContentStage | "";
                      if (val) {
                        void handleStageTransition(val);
                      }
                    }}
                    className="h-9 rounded-[8px] border border-border bg-surface px-2.5 text-[13px] font-medium text-ink cursor-pointer"
                  >
                    <option value="">Pindah tahap...</option>
                    {allowedTargets.map((stage) => (
                      <option key={stage} value={stage}>
                        Ke {CONTENT_STAGE_LABELS[stage]}
                      </option>
                    ))}
                  </select>
                ) : null}

                {!isArchived && content.stage === "completed" ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={stageBusy}
                    onClick={() => void handleReopen()}
                  >
                    Buka kembali ke Siap
                  </Button>
                ) : null}
              </div>

              <Button
                variant="ghost"
                size="sm"
                disabled={stageBusy}
                onClick={() => void handleArchiveToggle()}
              >
                {isArchived ? (
                  <>
                    <RotateCcwIcon className="h-4 w-4 text-muted" />
                    <span>Pulihkan</span>
                  </>
                ) : (
                  <>
                    <ArchiveIcon className="h-4 w-4 text-muted" />
                    <span>Arsipkan</span>
                  </>
                )}
              </Button>
            </div>
          ) : null}

          {/* Tabs Navigation */}
          <div className="shrink-0 border-b border-border px-5">
            <div
              role="tablist"
              aria-label="Tab detail konten"
              className="-mb-px flex items-center gap-1 overflow-x-auto"
            >
              {DRAWER_TABS.map((tab) => {
                const active = activeTab === tab.id;
                let suffix = "";
                if (tab.id === "script" && scriptDirty) {
                  suffix = " •";
                } else if (tab.id === "checklist" && checklist.length > 0) {
                  suffix = ` (${doneCount}/${checklist.length})`;
                } else if (tab.id === "media" && assets.length > 0) {
                  suffix = ` (${assets.length})`;
                } else if (tab.id === "publishing" && publications.length > 0) {
                  suffix = ` (${publications.length})`;
                }

                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => handleSelectTab(tab.id)}
                    className={`relative whitespace-nowrap px-3 py-2.5 text-sm font-medium transition-colors cursor-pointer ${
                      active ? "text-app-accent" : "text-muted hover:text-ink"
                    }`}
                  >
                    <span>
                      {tab.label}
                      {suffix}
                    </span>
                    {active ? (
                      <span
                        aria-hidden="true"
                        className="absolute right-0 bottom-0 left-0 h-[2px] rounded-full bg-app-accent"
                      />
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Drawer Content Body */}
          <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5">
            {feedback ? (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <AlertBanner
                    tone={feedback.tone}
                    message={feedback.message}
                  />
                </div>
                {feedback.canReload ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => void loadAll()}
                  >
                    Muat ulang
                  </Button>
                ) : null}
              </div>
            ) : null}

            {loadError ? (
              <ErrorState
                title="Gagal memuat detail konten"
                message={loadError}
                onRetry={() => void loadAll()}
              />
            ) : loading || !content ? (
              <div className="space-y-4" aria-busy="true">
                <div className="h-9 w-2/3 animate-pulse rounded-[8px] bg-border/60" />
                <div className="grid grid-cols-2 gap-3">
                  <div className="h-10 animate-pulse rounded-[8px] bg-border/50" />
                  <div className="h-10 animate-pulse rounded-[8px] bg-border/50" />
                </div>
                <div className="h-28 animate-pulse rounded-[10px] bg-border/45" />
              </div>
            ) : activeTab === "summary" ? (
              <div className="space-y-6">
                <form onSubmit={handleMetaSubmit} className="space-y-4">
                  <InputField
                    label="Judul konten"
                    required
                    maxLength={160}
                    disabled={!canEdit}
                    value={metaTitle}
                    onChange={(e) => setMetaTitle(e.target.value)}
                    error={metaErrors.title}
                  />

                  <div className="grid gap-3 sm:grid-cols-2">
                    <SelectField
                      label="Kategori"
                      disabled={!canEdit}
                      value={metaCategory}
                      onChange={(e) =>
                        setMetaCategory(e.target.value as IdeaCategory)
                      }
                      options={IDEA_CATEGORY_OPTIONS}
                      error={metaErrors.category}
                    />
                    <SelectField
                      label="Format konten"
                      disabled={!canEdit}
                      value={metaFormat}
                      onChange={(e) =>
                        setMetaFormat(e.target.value as ContentFormat)
                      }
                      options={CONTENT_FORMAT_OPTIONS}
                      error={metaErrors.format}
                    />
                    <SelectField
                      label="Prioritas"
                      disabled={!canEdit}
                      value={metaPriority}
                      onChange={(e) =>
                        setMetaPriority(e.target.value as IdeaPriority)
                      }
                      options={IDEA_PRIORITY_OPTIONS}
                      error={metaErrors.priority}
                    />
                    <InputField
                      label="Tenggat produksi"
                      type="date"
                      disabled={!canEdit}
                      value={metaDueDate}
                      onChange={(e) => setMetaDueDate(e.target.value)}
                      error={metaErrors.due_at}
                    />
                  </div>

                  <fieldset className="space-y-1.5" disabled={!canEdit}>
                    <legend className="text-sm font-medium text-ink">
                      Platform target
                    </legend>
                    <div className="flex flex-wrap gap-2">
                      {PLATFORM_OPTIONS.map((option) => {
                        const checked = metaPlatforms.includes(option.value);
                        return (
                          <button
                            key={option.value}
                            type="button"
                            aria-pressed={checked}
                            disabled={!canEdit}
                            onClick={() => togglePlatform(option.value)}
                            className={`h-9 rounded-[8px] border px-3 text-[13px] font-medium transition-colors ${
                              canEdit ? "cursor-pointer" : "opacity-75"
                            } ${
                              checked
                                ? "border-app-accent bg-app-accent/10 text-app-accent"
                                : "border-border bg-surface text-muted hover:bg-canvas hover:text-ink"
                            }`}
                          >
                            {option.label}
                          </button>
                        );
                      })}
                    </div>
                  </fieldset>

                  <InputField
                    label="Tag (pisahkan dengan koma)"
                    disabled={!canEdit}
                    value={metaTagsText}
                    onChange={(e) => setMetaTagsText(e.target.value)}
                    placeholder="edukasi, hook, stickman"
                    error={metaErrors.tags}
                  />

                  <div className="space-y-1">
                    <InputField
                      label="Link referensi"
                      type="url"
                      disabled={!canEdit}
                      value={metaRefUrl}
                      onChange={(e) => setMetaRefUrl(e.target.value)}
                      placeholder="https://..."
                      error={metaErrors.source_reference_url}
                    />
                    {/^https?:\/\/\S+$/i.test(metaRefUrl.trim()) ? (
                      <a
                        href={metaRefUrl.trim()}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-medium text-app-accent hover:underline"
                      >
                        <span>Buka link referensi</span>
                        <ExternalLinkIcon className="h-3.5 w-3.5" />
                      </a>
                    ) : null}
                  </div>

                  <TextareaField
                    label="Catatan produksi"
                    rows={3}
                    maxLength={5000}
                    disabled={!canEdit}
                    value={metaNotes}
                    onChange={(e) => setMetaNotes(e.target.value)}
                    error={metaErrors.notes}
                  />

                  {canEdit ? (
                    <div className="flex justify-end pt-1">
                      <Button
                        type="submit"
                        variant="primary"
                        size="sm"
                        disabled={metaSaving}
                      >
                        {metaSaving ? "Menyimpan..." : "Simpan perubahan"}
                      </Button>
                    </div>
                  ) : null}
                </form>

                {/* Compact Recent Activity inside Ringkasan */}
                <div className="space-y-2.5 border-t border-border pt-4">
                  <h3 className="text-[14px] font-semibold text-ink">
                    Aktivitas terbaru
                  </h3>
                  {activity.length === 0 ? (
                    <p className="text-[13px] text-muted">
                      Belum ada catatan aktivitas pada konten ini.
                    </p>
                  ) : (
                    <ol className="divide-y divide-border rounded-[9px] border border-border bg-canvas/50">
                      {activity.slice(0, 5).map((entry) => (
                        <li key={entry.id} className="px-3.5 py-2.5 text-[13px]">
                          <p className="text-ink">{entry.summary}</p>
                          <p className="mt-0.5 text-xs text-muted tabular-nums">
                            {entry.actor_name} ·{" "}
                            {formatDateTimeInTimezone(
                              entry.created_at,
                              workspace.timezone,
                            )}
                          </p>
                        </li>
                      ))}
                    </ol>
                  )}
                </div>
              </div>
            ) : activeTab === "script" ? (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-[9px] border border-border bg-canvas/60 px-3.5 py-2.5 text-xs text-muted">
                  <span>
                    Butuh ruang lebih lega untuk menulis naskah panjang?
                  </span>
                  <Link
                    href={`/app/${workspace.id}/content/${content.id}?tab=script`}
                    className="inline-flex items-center gap-1 font-medium text-app-accent hover:underline"
                  >
                    <span>Buka Studio Naskah penuh</span>
                    <ArrowRightIcon className="h-3.5 w-3.5" />
                  </Link>
                </div>

                <ScriptEditor
                  workspaceId={workspace.id}
                  contentId={content.id}
                  timezone={workspace.timezone}
                  canEdit={canEdit}
                  initialScript={script}
                  onDirtyChange={setScriptDirty}
                  onSaved={(saved) => {
                    setScript(saved);
                    void refreshActivity();
                  }}
                />
              </div>
            ) : activeTab === "checklist" ? (
              <ChecklistPanel
                workspaceId={workspace.id}
                contentId={content.id}
                contentFormat={content.format}
                canEdit={canEdit}
                items={checklist}
                onItemsChange={handleChecklistSync}
                onActivityChanged={() => void refreshActivity()}
              />
            ) : activeTab === "media" ? (
              <AssetsPanel
                workspace={workspace}
                contentId={content.id}
                canEdit={canEdit}
                assets={assets}
                onAssetsChange={handleAssetsSync}
                onActivityChanged={() => void refreshActivity()}
              />
            ) : (
              <PublishingPanel
                workspace={workspace}
                content={content}
                canEdit={canEdit}
                publications={publications}
                onPublicationsChange={setPublications}
                onContentStageChange={(nextStage) => {
                  if (nextStage !== content.stage) {
                    void refreshContentOnly();
                  }
                }}
                onActivityChanged={() => void refreshActivity()}
              />
            )}
          </div>
        </div>
      </div>

      {/* Unsaved script confirmation guard */}
      <ModalDialog
        open={pendingAction !== null}
        onClose={() => setPendingAction(null)}
        title="Perubahan naskah belum disimpan"
        description="Simpan naskah terlebih dahulu atau buang perubahan draf sebelum berpindah."
        maxWidthClass="max-w-md"
      >
        <div className="flex flex-wrap justify-end gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setPendingAction(null)}
          >
            Tetap di Naskah
          </Button>
          <Button
            variant="danger"
            size="sm"
            onClick={() => {
              const action = pendingAction;
              setPendingAction(null);
              setScriptDirty(false);
              if (action?.type === "close") {
                onClose();
              } else if (action?.type === "tab") {
                setActiveTab(action.tab);
              }
            }}
          >
            Buang draf &amp; lanjut
          </Button>
        </div>
      </ModalDialog>
    </>
  );
}

export function ContentDetailDrawer(props: ContentDetailDrawerProps) {
  if (!props.contentId) {
    return null;
  }

  return (
    <ContentDetailDrawerInner
      key={`${props.contentId}-${props.initialTab ?? "summary"}`}
      {...props}
      contentId={props.contentId}
    />
  );
}
