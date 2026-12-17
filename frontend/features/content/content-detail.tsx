"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useState, type FormEvent } from "react";

import { AlertBanner } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ModalDialog } from "@/components/ui/dialog";
import { InputField } from "@/components/ui/input";
import { SelectField } from "@/components/ui/select";
import { EmptyState } from "@/components/ui/state-panel";
import { StatusBadge } from "@/components/ui/status-badge";
import { TextareaField } from "@/components/ui/textarea";
import { AssetsPanel } from "@/features/content/assets-panel";
import { ChecklistPanel } from "@/features/content/checklist-panel";
import { PublishingPanel } from "@/features/content/publishing-panel";
import { ScriptEditor } from "@/features/content/script-editor";
import {
  archiveContent,
  getContent,
  listContentActivity,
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
  CONTENT_FORMAT_LABELS,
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

type DetailTab = "overview" | "script" | "assets" | "publishing" | "activity";

const DETAIL_TABS: ReadonlyArray<{ id: DetailTab; label: string }> = [
  { id: "overview", label: "Ringkasan & Checklist" },
  { id: "script", label: "Naskah & Scene" },
  { id: "assets", label: "Aset Media" },
  { id: "publishing", label: "Publikasi" },
  { id: "activity", label: "Aktivitas" },
];

interface ContentDetailProps {
  workspace: WorkspaceSummary;
  initialContent: ContentItem;
  initialScript: ScriptDetail;
  initialChecklist: ChecklistItem[];
  initialActivity: ContentActivityEvent[];
  initialPublications: PublicationItem[];
  initialAssets: AssetItem[];
  initialTab?: DetailTab;
}

export function ContentDetail({
  workspace,
  initialContent,
  initialScript,
  initialChecklist,
  initialActivity,
  initialPublications,
  initialAssets,
  initialTab = "overview",
}: ContentDetailProps) {
  const router = useRouter();
  const canEdit = workspace.role === "owner" || workspace.role === "editor";

  const [content, setContent] = useState<ContentItem>(initialContent);
  const [scriptState, setScriptState] = useState<ScriptDetail>(initialScript);
  const [checklist, setChecklist] = useState<ChecklistItem[]>(initialChecklist);
  const [activity, setActivity] = useState<ContentActivityEvent[]>(initialActivity);
  const [publications, setPublications] =
    useState<PublicationItem[]>(initialPublications);
  const [attachedAssets, setAttachedAssets] =
    useState<AssetItem[]>(initialAssets);

  const [activeTab, setActiveTab] = useState<DetailTab>(initialTab);
  const [scriptDirty, setScriptDirty] = useState(false);
  const [pendingTab, setPendingTab] = useState<DetailTab | null>(null);

  const [headerFeedback, setHeaderFeedback] = useState<{
    tone: "success" | "danger" | "warning" | "info";
    message: string;
    canReload?: boolean;
  } | null>(null);
  const [stageBusy, setStageBusy] = useState(false);

  // Metadata form state
  const [metaTitle, setMetaTitle] = useState(initialContent.title);
  const [metaCategory, setMetaCategory] = useState<IdeaCategory>(
    initialContent.category ?? "umum",
  );
  const [metaFormat, setMetaFormat] = useState<ContentFormat>(initialContent.format);
  const [metaPriority, setMetaPriority] = useState<IdeaPriority>(
    initialContent.priority ?? "medium",
  );
  const [metaPlatforms, setMetaPlatforms] = useState<Platform[]>(
    initialContent.platforms ?? [],
  );
  const [metaDueDate, setMetaDueDate] = useState(() =>
    isoToLocalDateInput(initialContent.due_at, workspace.timezone),
  );
  const [metaTagsText, setMetaTagsText] = useState(
    (initialContent.tags ?? []).join(", "),
  );
  const [metaRefUrl, setMetaRefUrl] = useState(
    initialContent.source_reference_url ?? "",
  );
  const [metaNotes, setMetaNotes] = useState(initialContent.notes ?? "");
  const [metaErrors, setMetaErrors] = useState<Record<string, string>>({});
  const [metaSaving, setMetaSaving] = useState(false);
  const [metaFeedback, setMetaFeedback] = useState<{
    tone: "success" | "danger" | "warning";
    message: string;
    canReload?: boolean;
  } | null>(null);

  // Activity state
  const [activityLoading, setActivityLoading] = useState(false);

  const syncMetaFromContent = (next: ContentItem) => {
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
  };

  const refreshActivity = useCallback(async () => {
    setActivityLoading(true);
    try {
      const latest = await listContentActivity(workspace.id, content.id);
      setActivity(latest);
    } catch {
      // Keep existing timeline visible on transient refresh error.
    } finally {
      setActivityLoading(false);
    }
  }, [workspace.id, content.id]);

  const reloadContentFromServer = async () => {
    try {
      const latest = await getContent(workspace.id, content.id);
      syncMetaFromContent(latest);
      setHeaderFeedback({
        tone: "info",
        message: "Data konten terbaru dari server berhasil dimuat.",
      });
      setMetaFeedback(null);
      await refreshActivity();
    } catch (err) {
      setHeaderFeedback({
        tone: "danger",
        message:
          err instanceof ApiClientError
            ? err.message
            : "Gagal memuat data konten terbaru.",
      });
    }
  };

  const handleSelectTab = (nextTab: DetailTab) => {
    if (nextTab === activeTab) {
      return;
    }
    if (activeTab === "script" && scriptDirty) {
      setPendingTab(nextTab);
      return;
    }
    setActiveTab(nextTab);
    if (nextTab === "activity") {
      void refreshActivity();
    }
  };

  const handleStageTransition = async (targetStage: ContentStage) => {
    if (!canEdit || content.archived_at !== null) {
      return;
    }
    setHeaderFeedback(null);
    setStageBusy(true);

    try {
      const updated = await transitionContentStage(workspace.id, content.id, {
        stage: targetStage,
        version: content.version,
      });
      syncMetaFromContent(updated);
      setHeaderFeedback({
        tone: "success",
        message: `Tahap produksi berpindah ke ${CONTENT_STAGE_LABELS[updated.stage]}.`,
      });
      void refreshActivity();
      router.refresh();
    } catch (err) {
      setHeaderFeedback({
        tone:
          err instanceof ApiClientError && err.code === "VERSION_CONFLICT"
            ? "warning"
            : "danger",
        message:
          err instanceof ApiClientError
            ? err.message
            : "Gagal memindahkan tahap produksi.",
        canReload: err instanceof ApiClientError && err.code === "VERSION_CONFLICT",
      });
    } finally {
      setStageBusy(false);
    }
  };

  const handleReopen = async () => {
    if (!canEdit || content.stage !== "completed") {
      return;
    }
    setHeaderFeedback(null);
    setStageBusy(true);

    try {
      const updated = await reopenContent(workspace.id, content.id, {
        version: content.version,
      });
      syncMetaFromContent(updated);
      setHeaderFeedback({
        tone: "success",
        message: "Konten dibuka kembali ke tahap Siap.",
      });
      void refreshActivity();
      router.refresh();
    } catch (err) {
      setHeaderFeedback({
        tone: "danger",
        message:
          err instanceof ApiClientError
            ? err.message
            : "Gagal membuka kembali konten.",
        canReload: err instanceof ApiClientError && err.code === "VERSION_CONFLICT",
      });
    } finally {
      setStageBusy(false);
    }
  };

  const handleArchiveToggle = async () => {
    if (!canEdit) {
      return;
    }
    setHeaderFeedback(null);
    setStageBusy(true);

    try {
      const updated = content.archived_at
        ? await restoreContent(workspace.id, content.id)
        : await archiveContent(workspace.id, content.id);
      syncMetaFromContent(updated);
      setHeaderFeedback({
        tone: updated.archived_at ? "info" : "success",
        message: updated.archived_at
          ? "Konten diarsipkan dengan tahap terakhir tetap tersimpan."
          : `Konten dipulihkan kembali ke tahap ${CONTENT_STAGE_LABELS[updated.stage]}.`,
      });
      void refreshActivity();
      router.refresh();
    } catch (err) {
      setHeaderFeedback({
        tone: "danger",
        message:
          err instanceof ApiClientError
            ? err.message
            : "Gagal memperbarui status arsip konten.",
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

  const handleMetadataSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canEdit) {
      return;
    }
    setMetaFeedback(null);

    const errors: Record<string, string> = {};
    const title = metaTitle.trim();
    if (!title) {
      errors.title = "Judul konten wajib diisi.";
    } else if (title.length > 160) {
      errors.title = "Judul konten maksimal 160 karakter.";
    }

    const ref = metaRefUrl.trim();
    if (ref && !/^https?:\/\/\S+$/i.test(ref)) {
      errors.source_reference_url = "URL referensi harus diawali http:// atau https://.";
    }

    if (Object.keys(errors).length > 0) {
      setMetaErrors(errors);
      return;
    }

    setMetaErrors({});
    setMetaSaving(true);

    try {
      const updated = await updateContent(workspace.id, content.id, {
        title,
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
      syncMetaFromContent(updated);
      setMetaFeedback({
        tone: "success",
        message: "Metadata konten berhasil disimpan.",
      });
      router.refresh();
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
        setMetaFeedback({
          tone: err.code === "VERSION_CONFLICT" ? "warning" : "danger",
          message: err.message,
          canReload: err.code === "VERSION_CONFLICT",
        });
      } else {
        setMetaFeedback({
          tone: "danger",
          message: "Gagal menyimpan metadata konten.",
        });
      }
    } finally {
      setMetaSaving(false);
    }
  };

  const handleChecklistChange = (nextItems: ChecklistItem[]) => {
    setChecklist(nextItems);
    setContent((prev) => ({
      ...prev,
      checklist_total: nextItems.length,
      checklist_done: nextItems.filter((item) => item.completed_at !== null)
        .length,
    }));
  };

  const isArchived = content.archived_at !== null;
  const nextStage = getNextForwardStage(content.stage);
  const allowedTargets = getAllowedTransitionTargets(content.stage);
  const doneCount = checklist.filter((item) => item.completed_at !== null).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href={`/app/${workspace.id}/content`}
          className="text-sm font-medium text-muted hover:text-ink"
        >
          ← Kembali ke Produksi
        </Link>
        <span className="text-xs text-muted tabular-nums">
          Versi {content.version} · Diperbarui{" "}
          {formatDateTimeInTimezone(content.updated_at, workspace.timezone)}
        </span>
      </div>

      <Card>
        <CardContent className="flex flex-col gap-4 py-5 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge
                tone={CONTENT_STAGE_TONES[content.stage]}
                label={CONTENT_STAGE_LABELS[content.stage]}
              />
              <StatusBadge
                tone="neutral"
                label={CONTENT_FORMAT_LABELS[content.format] ?? content.format}
              />
              {isArchived ? <StatusBadge tone="warning" label="Diarsipkan" /> : null}
            </div>
            <h1 className="text-xl font-semibold tracking-tight text-ink sm:text-2xl">
              {content.title}
            </h1>
          </div>

          {canEdit ? (
            <div className="flex flex-wrap items-center gap-2">
              {!isArchived && nextStage ? (
                <Button
                  variant="primary"
                  size="sm"
                  disabled={stageBusy}
                  onClick={() => void handleStageTransition(nextStage)}
                >
                  {stageBusy
                    ? "Memproses..."
                    : `Lanjut ke ${CONTENT_STAGE_LABELS[nextStage]} →`}
                </Button>
              ) : null}

              {!isArchived && allowedTargets.length > 0 ? (
                <select
                  aria-label="Pindahkan tahap produksi"
                  value=""
                  disabled={stageBusy}
                  onChange={(e) => {
                    const value = e.target.value as ContentStage | "";
                    if (value) {
                      void handleStageTransition(value);
                    }
                  }}
                  className="min-h-11 sm:min-h-9 rounded-[8px] border border-border bg-surface px-3 text-sm font-medium text-ink"
                >
                  <option value="">Pindah tahap...</option>
                  {allowedTargets.map((target) => (
                    <option key={target} value={target}>
                      Ke {CONTENT_STAGE_LABELS[target]}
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

              <Button
                variant="ghost"
                size="sm"
                disabled={stageBusy}
                onClick={() => void handleArchiveToggle()}
              >
                {isArchived ? "Pulihkan dari arsip" : "Arsipkan"}
              </Button>
            </div>
          ) : null}
        </CardContent>
      </Card>

      {headerFeedback ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0 flex-1">
            <AlertBanner
              tone={headerFeedback.tone}
              message={headerFeedback.message}
            />
          </div>
          {headerFeedback.canReload ? (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void reloadContentFromServer()}
            >
              Muat ulang data
            </Button>
          ) : null}
        </div>
      ) : null}

      <div
        role="tablist"
        aria-label="Bagian detail konten"
        className="flex flex-wrap gap-1.5 border-b border-border pb-3"
      >
        {DETAIL_TABS.map((tab) => {
          const selected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => handleSelectTab(tab.id)}
              className={`min-h-11 sm:min-h-9 rounded-[8px] border px-3.5 text-sm font-medium transition-colors cursor-pointer ${
                selected
                  ? "border-app-accent bg-app-accent/10 text-app-accent"
                  : "border-transparent bg-transparent text-muted hover:bg-surface hover:text-ink"
              }`}
            >
              {tab.label}
              {tab.id === "script" && scriptDirty ? " •" : ""}
              {tab.id === "overview" && checklist.length > 0
                ? ` (${doneCount}/${checklist.length})`
                : ""}
              {tab.id === "assets" && attachedAssets.length > 0
                ? ` (${attachedAssets.length})`
                : ""}
              {tab.id === "publishing" && publications.length > 0
                ? ` (${publications.length})`
                : ""}
            </button>
          );
        })}
      </div>

      {activeTab === "overview" ? (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
          <Card>
            <CardHeader>
              <CardTitle>Metadata Konten</CardTitle>
              <CardDescription>
                Atur judul, format, tenggat produksi, platform target, dan catatan produksi.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleMetadataSubmit} className="space-y-4">
                {metaFeedback ? (
                  <div className="space-y-2">
                    <AlertBanner
                      tone={metaFeedback.tone}
                      message={metaFeedback.message}
                    />
                    {metaFeedback.canReload ? (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => void reloadContentFromServer()}
                      >
                        Muat ulang data terbaru
                      </Button>
                    ) : null}
                  </div>
                ) : null}

                <InputField
                  label="Judul konten"
                  required
                  maxLength={160}
                  disabled={!canEdit}
                  value={metaTitle}
                  onChange={(e) => setMetaTitle(e.target.value)}
                  error={metaErrors.title}
                />

                <div className="grid gap-4 sm:grid-cols-2">
                  <SelectField
                    label="Kategori"
                    disabled={!canEdit}
                    value={metaCategory}
                    onChange={(e) => setMetaCategory(e.target.value as IdeaCategory)}
                    options={IDEA_CATEGORY_OPTIONS}
                    error={metaErrors.category}
                  />

                  <SelectField
                    label="Format konten"
                    disabled={!canEdit}
                    value={metaFormat}
                    onChange={(e) => setMetaFormat(e.target.value as ContentFormat)}
                    options={CONTENT_FORMAT_OPTIONS}
                    error={metaErrors.format}
                  />

                  <SelectField
                    label="Prioritas"
                    disabled={!canEdit}
                    value={metaPriority}
                    onChange={(e) => setMetaPriority(e.target.value as IdeaPriority)}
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

                <fieldset className="space-y-2" disabled={!canEdit}>
                  <legend className="text-sm font-medium text-ink">
                    Platform target
                  </legend>
                  <div className="flex flex-wrap gap-2">
                    {PLATFORM_OPTIONS.map((platform) => {
                      const checked = metaPlatforms.includes(platform.value);
                      return (
                        <label
                          key={platform.value}
                          className={`inline-flex min-h-10 items-center gap-2 rounded-[8px] border px-3 text-sm font-medium transition-colors ${
                            canEdit ? "cursor-pointer" : "opacity-75"
                          } ${
                            checked
                              ? "border-app-accent bg-app-accent/10 text-app-accent"
                              : "border-border bg-surface text-ink"
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => togglePlatform(platform.value)}
                            className="h-4 w-4 accent-app-accent"
                          />
                          <span>{platform.label}</span>
                        </label>
                      );
                    })}
                  </div>
                </fieldset>

                <InputField
                  label="Tag (pisahkan dengan koma)"
                  disabled={!canEdit}
                  value={metaTagsText}
                  onChange={(e) => setMetaTagsText(e.target.value)}
                  placeholder="stickman, edukasi"
                  error={metaErrors.tags}
                />

                <InputField
                  label="Link referensi"
                  type="url"
                  disabled={!canEdit}
                  value={metaRefUrl}
                  onChange={(e) => setMetaRefUrl(e.target.value)}
                  placeholder="https://..."
                  error={metaErrors.source_reference_url}
                />

                <TextareaField
                  label="Catatan produksi"
                  rows={4}
                  maxLength={5000}
                  disabled={!canEdit}
                  value={metaNotes}
                  onChange={(e) => setMetaNotes(e.target.value)}
                  error={metaErrors.notes}
                />

                {canEdit ? (
                  <div className="flex justify-end pt-2">
                    <Button
                      type="submit"
                      variant="primary"
                      size="md"
                      disabled={metaSaving}
                    >
                      {metaSaving ? "Menyimpan..." : "Simpan metadata"}
                    </Button>
                  </div>
                ) : null}
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="py-5">
              <ChecklistPanel
                workspaceId={workspace.id}
                contentId={content.id}
                contentFormat={content.format}
                canEdit={canEdit}
                items={checklist}
                onItemsChange={handleChecklistChange}
                onActivityChanged={() => void refreshActivity()}
              />
            </CardContent>
          </Card>
        </div>
      ) : null}

      {activeTab === "script" ? (
        <ScriptEditor
          workspaceId={workspace.id}
          contentId={content.id}
          timezone={workspace.timezone}
          canEdit={canEdit}
          initialScript={scriptState}
          onDirtyChange={setScriptDirty}
          onSaved={(saved) => {
            setScriptState(saved);
            void refreshActivity();
          }}
        />
      ) : null}

      {activeTab === "assets" ? (
        <AssetsPanel
          workspace={workspace}
          contentId={content.id}
          canEdit={canEdit}
          assets={attachedAssets}
          onAssetsChange={setAttachedAssets}
          onActivityChanged={() => {
            void refreshActivity();
            router.refresh();
          }}
        />
      ) : null}

      {activeTab === "publishing" ? (
        <PublishingPanel
          workspace={workspace}
          content={content}
          canEdit={canEdit}
          publications={publications}
          onPublicationsChange={setPublications}
          onContentStageChange={(nextStage) => {
            if (nextStage !== content.stage) {
              void reloadContentFromServer();
              router.refresh();
            }
          }}
          onActivityChanged={() => {
            void refreshActivity();
            router.refresh();
          }}
        />
      ) : null}

      {activeTab === "activity" ? (
        <Card>
          <CardHeader className="sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle>Riwayat Aktivitas Konten</CardTitle>
              <CardDescription>
                Catatan perubahan status, checklist, dan penyimpanan naskah dalam zona waktu{" "}
                {workspace.timezone}.
              </CardDescription>
            </div>
            <Button
              variant="secondary"
              size="sm"
              disabled={activityLoading}
              onClick={() => void refreshActivity()}
            >
              {activityLoading ? "Memuat..." : "Segarkan"}
            </Button>
          </CardHeader>
          <CardContent>
            {activity.length === 0 ? (
              <EmptyState
                title="Belum ada riwayat aktivitas"
                description="Perubahan pada konten ini akan tercatat secara otomatis di sini."
              />
            ) : (
              <ol className="divide-y divide-border rounded-[8px] border border-border bg-canvas">
                {activity.map((event) => (
                  <li key={event.id} className="space-y-1 px-4 py-3">
                    <p className="text-sm text-ink">{event.summary}</p>
                    <p className="text-xs text-muted tabular-nums">
                      {event.actor_name} ·{" "}
                      {formatDateTimeInTimezone(event.created_at, workspace.timezone)}
                    </p>
                  </li>
                ))}
              </ol>
            )}
          </CardContent>
        </Card>
      ) : null}

      <ModalDialog
        open={pendingTab !== null}
        onClose={() => setPendingTab(null)}
        title="Perubahan naskah belum disimpan"
        description="Jika Anda pindah tab sekarang, draf naskah yang belum disimpan akan hilang."
        maxWidthClass="max-w-md"
      >
        <div className="flex flex-wrap justify-end gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setPendingTab(null)}
          >
            Tetap di Editor Naskah
          </Button>
          <Button
            variant="danger"
            size="sm"
            onClick={() => {
              const target = pendingTab;
              setPendingTab(null);
              setScriptDirty(false);
              if (target) {
                setActiveTab(target);
                if (target === "activity") {
                  void refreshActivity();
                }
              }
            }}
          >
            Buang perubahan &amp; pindah
          </Button>
        </div>
      </ModalDialog>
    </div>
  );
}
