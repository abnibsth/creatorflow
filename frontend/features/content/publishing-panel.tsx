"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";

import { AlertBanner } from "@/components/ui/alert";
import { Button, buttonClasses } from "@/components/ui/button";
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
import {
  cancelPublication,
  correctPublication,
  createContentPublication,
  listContentPublications,
  publishPublication,
  schedulePublication,
  updatePublication,
} from "@/lib/api/client";
import {
  ApiClientError,
  type ContentItem,
  type ContentStage,
  type Platform,
  type PublicationItem,
  type WorkspaceSummary,
} from "@/lib/api/types";
import {
  PLATFORM_LABELS,
  PLATFORM_OPTIONS,
  PUBLICATION_STATUS_LABELS,
  PUBLICATION_STATUS_TONES,
  formatDateTimeInTimezone,
  isoToLocalDateTimeInput,
  localDateTimeInputToIso,
} from "@/lib/production-meta";

interface PublishingPanelProps {
  workspace: WorkspaceSummary;
  content: ContentItem;
  canEdit: boolean;
  publications: PublicationItem[];
  onPublicationsChange: (items: PublicationItem[]) => void;
  onContentStageChange: (nextStage: ContentStage) => void;
  onActivityChanged: () => void;
}

const PLATFORM_SELECT_OPTIONS = PLATFORM_OPTIONS.map((p) => ({
  value: p.value,
  label: p.label,
}));

function isSafeHttpUrl(url: string | null): url is string {
  if (!url) {
    return false;
  }
  return /^https?:\/\//i.test(url.trim());
}

function nowAsLocalInput(timezone: string): string {
  return isoToLocalDateTimeInput(new Date().toISOString(), timezone);
}

function tomorrowMorningLocalInput(timezone: string): string {
  const next = new Date(Date.now() + 24 * 60 * 60 * 1000);
  return isoToLocalDateTimeInput(next.toISOString(), timezone);
}

export function PublishingPanel({
  workspace,
  content,
  canEdit,
  publications,
  onPublicationsChange,
  onContentStageChange,
  onActivityChanged,
}: PublishingPanelProps) {
  const [reloading, setReloading] = useState(false);
  const [feedback, setFeedback] = useState<{
    tone: "success" | "danger" | "warning" | "info";
    message: string;
    canReload?: boolean;
  } | null>(null);

  // Create / Direct-publish modal
  const [createMode, setCreateMode] = useState<"plan" | "direct_publish" | null>(
    null,
  );
  const [createPlatform, setCreatePlatform] = useState<Platform>("tiktok");
  const [createCaption, setCreateCaption] = useState("");
  const [createScheduleLocal, setCreateScheduleLocal] = useState("");
  const [createPublishedUrl, setCreatePublishedUrl] = useState("");
  const [createPublishedAtLocal, setCreatePublishedAtLocal] = useState("");
  const [createErrors, setCreateErrors] = useState<Record<string, string>>({});
  const [createBanner, setCreateBanner] = useState<string | null>(null);
  const [createSaving, setCreateSaving] = useState(false);

  // Schedule / Edit modal
  const [editingPub, setEditingPub] = useState<PublicationItem | null>(null);
  const [editMode, setEditMode] = useState<"caption" | "schedule">("schedule");
  const [editCaption, setEditCaption] = useState("");
  const [editScheduleLocal, setEditScheduleLocal] = useState("");
  const [editErrors, setEditErrors] = useState<Record<string, string>>({});
  const [editBanner, setEditBanner] = useState<string | null>(null);
  const [editSaving, setEditSaving] = useState(false);

  // Manual Publish modal
  const [publishingPub, setPublishingPub] = useState<PublicationItem | null>(null);
  const [publishUrl, setPublishUrl] = useState("");
  const [publishAtLocal, setPublishAtLocal] = useState("");
  const [publishCaption, setPublishCaption] = useState("");
  const [publishConfirmed, setPublishConfirmed] = useState(false);
  const [publishErrors, setPublishErrors] = useState<Record<string, string>>({});
  const [publishBanner, setPublishBanner] = useState<string | null>(null);
  const [publishSaving, setPublishSaving] = useState(false);

  // Cancel confirmation modal
  const [cancelingPub, setCancelingPub] = useState<PublicationItem | null>(null);
  const [cancelSaving, setCancelSaving] = useState(false);

  // Audited correction modal
  const [correctingPub, setCorrectingPub] = useState<PublicationItem | null>(null);
  const [correctUrl, setCorrectUrl] = useState("");
  const [correctAtLocal, setCorrectAtLocal] = useState("");
  const [correctCaption, setCorrectCaption] = useState("");
  const [correctReason, setCorrectReason] = useState("");
  const [correctErrors, setCorrectErrors] = useState<Record<string, string>>({});
  const [correctBanner, setCorrectBanner] = useState<string | null>(null);
  const [correctSaving, setCorrectSaving] = useState(false);

  const isArchived = content.archived_at !== null;
  const isReadyForPublishing =
    content.stage === "ready" || content.stage === "completed";

  const reloadPublications = async () => {
    setReloading(true);
    try {
      const latest = await listContentPublications(workspace.id, content.id);
      onPublicationsChange(latest);
      setFeedback(null);
    } catch (err) {
      setFeedback({
        tone: "danger",
        message:
          err instanceof ApiClientError
            ? err.message
            : "Gagal memuat daftar publikasi terbaru.",
      });
    } finally {
      setReloading(false);
    }
  };

  const openCreateModal = (mode: "plan" | "direct_publish") => {
    const defaultPlatform = content.platforms?.[0] ?? "tiktok";
    setCreateMode(mode);
    setCreatePlatform(defaultPlatform);
    setCreateCaption("");
    setCreateScheduleLocal(
      mode === "plan" && isReadyForPublishing
        ? tomorrowMorningLocalInput(workspace.timezone)
        : "",
    );
    setCreatePublishedUrl("");
    setCreatePublishedAtLocal(nowAsLocalInput(workspace.timezone));
    setCreateErrors({});
    setCreateBanner(null);
  };

  const handleCreateSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!createMode) {
      return;
    }

    setCreateBanner(null);
    const errors: Record<string, string> = {};

    if (createMode === "plan") {
      let scheduledIso: string | null = null;
      if (createScheduleLocal.trim() !== "") {
        if (!isReadyForPublishing) {
          errors.scheduled_at =
            "Konten harus berada di tahap Siap sebelum dapat dijadwalkan.";
        } else {
          scheduledIso = localDateTimeInputToIso(
            createScheduleLocal,
            workspace.timezone,
          );
          if (!scheduledIso) {
            errors.scheduled_at = "Format tanggal dan jam jadwal tidak valid.";
          }
        }
      }

      if (Object.keys(errors).length > 0) {
        setCreateErrors(errors);
        return;
      }

      setCreateErrors({});
      setCreateSaving(true);
      try {
        const result = await createContentPublication(workspace.id, content.id, {
          platform: createPlatform,
          caption: createCaption,
          scheduled_at: scheduledIso,
        });
        onPublicationsChange([...publications, result.publication]);
        onContentStageChange(result.content_stage);
        onActivityChanged();
        setCreateMode(null);
        setFeedback({
          tone: "success",
          message: scheduledIso
            ? `Publikasi ${PLATFORM_LABELS[result.publication.platform]} berhasil dijadwalkan.`
            : `Draf publikasi ${PLATFORM_LABELS[result.publication.platform]} berhasil ditambahkan.`,
        });
      } catch (err) {
        if (err instanceof ApiClientError) {
          if (err.fields) {
            const mapped: Record<string, string> = {};
            for (const [k, msgs] of Object.entries(err.fields)) {
              if (msgs.length > 0) mapped[k] = msgs[0];
            }
            setCreateErrors(mapped);
          }
          setCreateBanner(err.message);
        } else {
          setCreateBanner("Gagal menambahkan rencana publikasi.");
        }
      } finally {
        setCreateSaving(false);
      }
      return;
    }

    // Direct manual publication (without prior schedule): create draft -> confirm publish.
    const url = createPublishedUrl.trim();
    if (!url || !/^https?:\/\/\S+$/i.test(url)) {
      errors.published_url =
        "Masukkan tautan publikasi aktual diawali http:// atau https://.";
    }
    const publishedIso = localDateTimeInputToIso(
      createPublishedAtLocal,
      workspace.timezone,
    );
    if (!publishedIso) {
      errors.published_at = "Waktu terbit aktual wajib diisi.";
    }

    if (Object.keys(errors).length > 0) {
      setCreateErrors(errors);
      return;
    }

    setCreateErrors({});
    setCreateSaving(true);

    try {
      const created = await createContentPublication(workspace.id, content.id, {
        platform: createPlatform,
        caption: createCaption,
      });

      const published = await publishPublication(
        workspace.id,
        created.publication.id,
        {
          published_url: url,
          published_at: publishedIso!,
          caption: createCaption,
          version: created.publication.version,
        },
      );

      onPublicationsChange([...publications, published.publication]);
      onContentStageChange(published.content_stage);
      onActivityChanged();
      setCreateMode(null);
      setFeedback({
        tone: "success",
        message: `Publikasi manual di ${PLATFORM_LABELS[published.publication.platform]} berhasil dicatat terbit.`,
      });
    } catch (err) {
      await reloadPublications();
      if (err instanceof ApiClientError) {
        if (err.fields) {
          const mapped: Record<string, string> = {};
          for (const [k, msgs] of Object.entries(err.fields)) {
            if (msgs.length > 0) mapped[k] = msgs[0];
          }
          setCreateErrors(mapped);
        }
        setCreateBanner(err.message);
      } else {
        setCreateBanner("Gagal mencatat publikasi manual.");
      }
    } finally {
      setCreateSaving(false);
    }
  };

  const openEditModal = (pub: PublicationItem, mode: "caption" | "schedule") => {
    setEditingPub(pub);
    setEditMode(mode);
    setEditCaption(pub.caption ?? "");
    setEditScheduleLocal(
      pub.scheduled_at
        ? isoToLocalDateTimeInput(pub.scheduled_at, workspace.timezone)
        : tomorrowMorningLocalInput(workspace.timezone),
    );
    setEditErrors({});
    setEditBanner(null);
  };

  const handleEditSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editingPub) {
      return;
    }

    setEditBanner(null);
    setEditErrors({});

    if (editMode === "schedule") {
      const iso = localDateTimeInputToIso(editScheduleLocal, workspace.timezone);
      if (!iso) {
        setEditErrors({ scheduled_at: "Waktu jadwal publikasi wajib diisi." });
        return;
      }

      setEditSaving(true);
      try {
        const result = await schedulePublication(workspace.id, editingPub.id, {
          scheduled_at: iso,
          caption: editCaption,
          version: editingPub.version,
        });
        onPublicationsChange(
          publications.map((item) =>
            item.id === editingPub.id ? result.publication : item,
          ),
        );
        onContentStageChange(result.content_stage);
        onActivityChanged();
        setEditingPub(null);
        setFeedback({
          tone: "success",
          message: `Jadwal ${PLATFORM_LABELS[result.publication.platform]} berhasil diperbarui.`,
        });
      } catch (err) {
        if (err instanceof ApiClientError) {
          if (err.fields) {
            const mapped: Record<string, string> = {};
            for (const [k, msgs] of Object.entries(err.fields)) {
              if (msgs.length > 0) mapped[k] = msgs[0];
            }
            setEditErrors(mapped);
          }
          setEditBanner(err.message);
        } else {
          setEditBanner("Gagal memperbarui jadwal publikasi.");
        }
      } finally {
        setEditSaving(false);
      }
      return;
    }

    setEditSaving(true);
    try {
      const result = await updatePublication(workspace.id, editingPub.id, {
        caption: editCaption,
        version: editingPub.version,
      });
      onPublicationsChange(
        publications.map((item) =>
          item.id === editingPub.id ? result.publication : item,
        ),
      );
      onContentStageChange(result.content_stage);
      onActivityChanged();
      setEditingPub(null);
      setFeedback({
        tone: "success",
        message: `Caption ${PLATFORM_LABELS[result.publication.platform]} berhasil diperbarui.`,
      });
    } catch (err) {
      setEditBanner(
        err instanceof ApiClientError
          ? err.message
          : "Gagal memperbarui caption publikasi.",
      );
    } finally {
      setEditSaving(false);
    }
  };

  const openPublishModal = (pub: PublicationItem) => {
    setPublishingPub(pub);
    setPublishUrl(pub.published_url ?? "");
    setPublishAtLocal(nowAsLocalInput(workspace.timezone));
    setPublishCaption(pub.caption ?? "");
    setPublishConfirmed(false);
    setPublishErrors({});
    setPublishBanner(null);
  };

  const handlePublishSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!publishingPub) {
      return;
    }

    setPublishBanner(null);
    const errors: Record<string, string> = {};

    const url = publishUrl.trim();
    if (!url || !/^https?:\/\/\S+$/i.test(url)) {
      errors.published_url =
        "Masukkan tautan publikasi aktual diawali http:// atau https://.";
    }
    const iso = localDateTimeInputToIso(publishAtLocal, workspace.timezone);
    if (!iso) {
      errors.published_at = "Waktu terbit aktual wajib diisi.";
    }
    if (!publishConfirmed) {
      errors.confirm =
        "Centang konfirmasi bahwa konten memang sudah Anda terbitkan secara manual di platform tujuan.";
    }

    if (Object.keys(errors).length > 0) {
      setPublishErrors(errors);
      return;
    }

    setPublishErrors({});
    setPublishSaving(true);

    try {
      const result = await publishPublication(workspace.id, publishingPub.id, {
        published_url: url,
        published_at: iso!,
        caption: publishCaption,
        version: publishingPub.version,
      });
      onPublicationsChange(
        publications.map((item) =>
          item.id === publishingPub.id ? result.publication : item,
        ),
      );
      onContentStageChange(result.content_stage);
      onActivityChanged();
      setPublishingPub(null);
      setFeedback({
        tone: "success",
        message:
          result.content_stage === "completed"
            ? `Publikasi ${PLATFORM_LABELS[result.publication.platform]} dicatat terbit. Semua publikasi aktif selesai — tahap konten otomatis menjadi Selesai.`
            : `Publikasi ${PLATFORM_LABELS[result.publication.platform]} berhasil dikonfirmasi terbit.`,
      });
    } catch (err) {
      if (err instanceof ApiClientError) {
        if (err.fields) {
          const mapped: Record<string, string> = {};
          for (const [k, msgs] of Object.entries(err.fields)) {
            if (msgs.length > 0) mapped[k] = msgs[0];
          }
          setPublishErrors(mapped);
        }
        setPublishBanner(err.message);
      } else {
        setPublishBanner("Gagal mengonfirmasi publikasi terbit.");
      }
    } finally {
      setPublishSaving(false);
    }
  };

  const handleConfirmCancel = async () => {
    if (!cancelingPub) {
      return;
    }
    setCancelSaving(true);
    try {
      const result = await cancelPublication(workspace.id, cancelingPub.id, {
        version: cancelingPub.version,
      });
      onPublicationsChange(
        publications.map((item) =>
          item.id === cancelingPub.id ? result.publication : item,
        ),
      );
      onContentStageChange(result.content_stage);
      onActivityChanged();
      setCancelingPub(null);
      setFeedback({
        tone: "info",
        message: `Publikasi ${PLATFORM_LABELS[result.publication.platform]} dibatalkan.`,
      });
    } catch (err) {
      setCancelingPub(null);
      setFeedback({
        tone: "danger",
        message:
          err instanceof ApiClientError
            ? err.message
            : "Gagal membatalkan publikasi.",
        canReload: err instanceof ApiClientError && err.code === "VERSION_CONFLICT",
      });
    } finally {
      setCancelSaving(false);
    }
  };

  const openCorrectModal = (pub: PublicationItem) => {
    setCorrectingPub(pub);
    setCorrectUrl(pub.published_url ?? "");
    setCorrectAtLocal(
      pub.published_at
        ? isoToLocalDateTimeInput(pub.published_at, workspace.timezone)
        : nowAsLocalInput(workspace.timezone),
    );
    setCorrectCaption(pub.caption ?? "");
    setCorrectReason("");
    setCorrectErrors({});
    setCorrectBanner(null);
  };

  const handleCorrectSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!correctingPub) {
      return;
    }

    setCorrectBanner(null);
    const errors: Record<string, string> = {};

    const reason = correctReason.trim();
    if (reason.length < 3) {
      errors.reason = "Tuliskan alasan koreksi minimal 3 karakter untuk jejak audit.";
    }

    const url = correctUrl.trim();
    if (!url || !/^https?:\/\/\S+$/i.test(url)) {
      errors.published_url = "Tautan publikasi harus diawali http:// atau https://.";
    }

    const iso = localDateTimeInputToIso(correctAtLocal, workspace.timezone);
    if (!iso) {
      errors.published_at = "Waktu terbit tidak valid.";
    }

    if (Object.keys(errors).length > 0) {
      setCorrectErrors(errors);
      return;
    }

    setCorrectErrors({});
    setCorrectSaving(true);

    try {
      const result = await correctPublication(workspace.id, correctingPub.id, {
        published_url: url,
        published_at: iso!,
        caption: correctCaption,
        reason,
        version: correctingPub.version,
      });
      onPublicationsChange(
        publications.map((item) =>
          item.id === correctingPub.id ? result.publication : item,
        ),
      );
      onActivityChanged();
      setCorrectingPub(null);
      setFeedback({
        tone: "success",
        message: `Koreksi metadata publikasi ${PLATFORM_LABELS[result.publication.platform]} berhasil dicatat di log aktivitas.`,
      });
    } catch (err) {
      if (err instanceof ApiClientError) {
        if (err.fields) {
          const mapped: Record<string, string> = {};
          for (const [k, msgs] of Object.entries(err.fields)) {
            if (msgs.length > 0) mapped[k] = msgs[0];
          }
          setCorrectErrors(mapped);
        }
        setCorrectBanner(err.message);
      } else {
        setCorrectBanner("Gagal menyimpan koreksi metadata.");
      }
    } finally {
      setCorrectSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <AlertBanner
        tone="info"
        title="Alur publikasi manual (tanpa auto-post)"
        message={`CreatorFlow mencatat jadwal per platform, caption khusus, dan bukti tautan terbit dalam zona waktu ${workspace.timezone}. Sistem tidak pernah mengunggah otomatis ke TikTok, YouTube, atau Instagram.`}
      />

      {!isReadyForPublishing && !isArchived ? (
        <AlertBanner
          tone="warning"
          message="Konten masih dalam proses produksi. Anda dapat menyiapkan draf caption terlebih dahulu, lalu ubah tahap konten menjadi Siap agar dapat menjadwalkan atau mengonfirmasi publikasi terbit."
        />
      ) : null}

      {isArchived ? (
        <AlertBanner
          tone="warning"
          message="Konten sedang diarsipkan. Pulihkan konten terlebih dahulu untuk menambah atau mengubah publikasi."
        />
      ) : null}

      {feedback ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0 flex-1">
            <AlertBanner tone={feedback.tone} message={feedback.message} />
          </div>
          {feedback.canReload ? (
            <Button
              variant="secondary"
              size="sm"
              disabled={reloading}
              onClick={() => void reloadPublications()}
            >
              Muat ulang
            </Button>
          ) : null}
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold tracking-tight text-ink">
            Catatan Publikasi Lintas Platform ({publications.length})
          </h3>
          <p className="text-xs text-muted">
            Satu konten dapat memiliki jadwal dan caption berbeda untuk TikTok, YouTube Shorts, dan Instagram Reels.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={`/app/${workspace.id}/calendar`}
            className={buttonClasses("secondary", "sm")}
          >
            Lihat Kalender
          </Link>
          {canEdit && !isArchived ? (
            <>
              {isReadyForPublishing ? (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => openCreateModal("direct_publish")}
                >
                  Catat terbit langsung
                </Button>
              ) : null}
              <Button
                variant="primary"
                size="sm"
                onClick={() => openCreateModal("plan")}
              >
                + Tambah rencana / jadwal
              </Button>
            </>
          ) : null}
        </div>
      </div>

      {publications.length === 0 ? (
        <EmptyState
          title="Belum ada rencana atau catatan publikasi"
          description="Tambahkan rencana publikasi per platform untuk menyiapkan caption dan mengatur tanggal tayang di Kalender."
          action={
            canEdit && !isArchived ? (
              <Button
                variant="primary"
                size="sm"
                onClick={() => openCreateModal("plan")}
              >
                Tambah rencana publikasi
              </Button>
            ) : undefined
          }
        />
      ) : (
        <ul className="space-y-3">
          {publications.map((pub) => {
            const isDraft = pub.status === "draft";
            const isScheduled = pub.status === "scheduled";
            const isPublished = pub.status === "published";
            const isCanceled = pub.status === "canceled";

            return (
              <li key={pub.id}>
                <Card>
                  <CardHeader className="sm:flex-row sm:items-start sm:justify-between">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <CardTitle>{PLATFORM_LABELS[pub.platform] ?? pub.platform}</CardTitle>
                        {pub.is_overdue ? (
                          <StatusBadge tone="warning" label="Terlambat (Terjadwal)" />
                        ) : (
                          <StatusBadge
                            tone={PUBLICATION_STATUS_TONES[pub.status]}
                            label={PUBLICATION_STATUS_LABELS[pub.status]}
                          />
                        )}
                        <span className="text-xs text-muted tabular-nums">
                          v{pub.version}
                        </span>
                      </div>

                      <CardDescription className="tabular-nums">
                        {isPublished && pub.published_at
                          ? `Terbit aktual: ${formatDateTimeInTimezone(pub.published_at, workspace.timezone)}`
                          : pub.scheduled_at
                            ? `Jadwal target: ${formatDateTimeInTimezone(pub.scheduled_at, workspace.timezone)}`
                            : "Belum dijadwalkan"}
                      </CardDescription>
                    </div>

                    {canEdit && !isArchived ? (
                      <div className="flex flex-wrap gap-2 pt-2 sm:pt-0">
                        {(isDraft || isScheduled) && isReadyForPublishing ? (
                          <Button
                            variant="primary"
                            size="sm"
                            onClick={() => openPublishModal(pub)}
                          >
                            Konfirmasi terbit
                          </Button>
                        ) : null}

                        {(isDraft || isScheduled) && isReadyForPublishing ? (
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => openEditModal(pub, "schedule")}
                          >
                            {isScheduled ? "Jadwalkan ulang" : "Jadwalkan"}
                          </Button>
                        ) : null}

                        {isDraft || isScheduled ? (
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => openEditModal(pub, "caption")}
                          >
                            Edit caption
                          </Button>
                        ) : null}

                        {isDraft || isScheduled ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setCancelingPub(pub)}
                          >
                            Batalkan
                          </Button>
                        ) : null}

                        {isPublished ? (
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => openCorrectModal(pub)}
                          >
                            Koreksi metadata
                          </Button>
                        ) : null}
                      </div>
                    ) : null}
                  </CardHeader>

                  <CardContent className="space-y-2.5 pt-0">
                    {pub.is_overdue ? (
                      <p className="rounded-[8px] border border-warning/30 bg-warning/5 px-3 py-2 text-xs text-warning">
                        Waktu jadwal telah lewat. Status tetap Terjadwal (tidak ditandai terbit otomatis) sampai Anda menjadwalkan ulang atau mengonfirmasi terbit manual.
                      </p>
                    ) : null}

                    {pub.caption ? (
                      <div className="rounded-[8px] border border-border bg-canvas px-3.5 py-2.5">
                        <p className="text-xs font-medium text-muted">Caption platform</p>
                        <p className="mt-1 text-sm text-ink whitespace-pre-line">
                          {pub.caption}
                        </p>
                      </div>
                    ) : (
                      <p className="text-xs text-muted">Belum ada caption khusus platform.</p>
                    )}

                    {isPublished && isSafeHttpUrl(pub.published_url) ? (
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-medium text-muted">Tautan terbit:</span>
                        <a
                          href={pub.published_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="break-all font-medium text-app-accent hover:underline"
                        >
                          {pub.published_url} ↗
                        </a>
                      </div>
                    ) : null}

                    {isCanceled ? (
                      <p className="text-xs text-muted">
                        Catatan publikasi ini telah dibatalkan dan disimpan sebagai riwayat.
                      </p>
                    ) : null}
                  </CardContent>
                </Card>
              </li>
            );
          })}
        </ul>
      )}

      {/* Create Plan / Direct Manual Publish Dialog */}
      <ModalDialog
        open={createMode !== null}
        onClose={() => {
          if (!createSaving) setCreateMode(null);
        }}
        title={
          createMode === "direct_publish"
            ? "Catat Publikasi Manual (Langsung Terbit)"
            : "Tambah Rencana / Jadwal Publikasi"
        }
        description={
          createMode === "direct_publish"
            ? `Gunakan jika konten sudah langsung Anda unggah di platform tanpa jadwal sebelumnya. Zona waktu: ${workspace.timezone}.`
            : `Pilih platform dan caption. Isi tanggal & jam (${workspace.timezone}) jika konten sudah Siap untuk langsung masuk Kalender.`
        }
      >
        <form onSubmit={handleCreateSubmit} className="space-y-4">
          {createBanner ? <AlertBanner tone="danger" message={createBanner} /> : null}

          <SelectField
            label="Platform tujuan"
            value={createPlatform}
            onChange={(e) => setCreatePlatform(e.target.value as Platform)}
            options={PLATFORM_SELECT_OPTIONS}
            error={createErrors.platform}
          />

          <TextareaField
            label="Caption & tagar khusus platform"
            rows={4}
            maxLength={5000}
            value={createCaption}
            onChange={(e) => setCreateCaption(e.target.value)}
            placeholder="Tulis caption, kredit, atau hashtag khusus untuk platform ini..."
            error={createErrors.caption}
          />

          {createMode === "plan" ? (
            <InputField
              label={`Jadwal target (${workspace.timezone}) — opsional`}
              type="datetime-local"
              disabled={!isReadyForPublishing}
              value={createScheduleLocal}
              onChange={(e) => setCreateScheduleLocal(e.target.value)}
              hint={
                isReadyForPublishing
                  ? "Kosongkan bila hanya ingin menyimpan sebagai draf caption. Waktu jadwal harus di masa mendatang."
                  : "Ubah tahap konten ke Siap terlebih dahulu untuk mengisi jadwal."
              }
              error={createErrors.scheduled_at}
            />
          ) : (
            <>
              <InputField
                label="Tautan publikasi aktual"
                type="url"
                required
                value={createPublishedUrl}
                onChange={(e) => setCreatePublishedUrl(e.target.value)}
                placeholder="https://www.tiktok.com/@akun/video/..."
                hint="Wajib tautan http:// atau https:// dari postingan yang benar-benar sudah terbit."
                error={createErrors.published_url}
              />
              <InputField
                label={`Waktu terbit aktual (${workspace.timezone})`}
                type="datetime-local"
                required
                value={createPublishedAtLocal}
                onChange={(e) => setCreatePublishedAtLocal(e.target.value)}
                hint="Tidak boleh lebih baru dari waktu saat ini."
                error={createErrors.published_at}
              />
            </>
          )}

          <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-4">
            <Button
              type="button"
              variant="secondary"
              size="md"
              disabled={createSaving}
              onClick={() => setCreateMode(null)}
            >
              Batal
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="md"
              disabled={createSaving}
            >
              {createSaving
                ? "Menyimpan..."
                : createMode === "direct_publish"
                  ? "Simpan & konfirmasi terbit"
                  : createScheduleLocal.trim()
                    ? "Simpan jadwal"
                    : "Simpan draf"}
            </Button>
          </div>
        </form>
      </ModalDialog>

      {/* Schedule / Edit Caption Dialog */}
      <ModalDialog
        open={editingPub !== null}
        onClose={() => {
          if (!editSaving) setEditingPub(null);
        }}
        title={
          editingPub
            ? editMode === "schedule"
              ? `Atur Jadwal — ${PLATFORM_LABELS[editingPub.platform]}`
              : `Edit Caption — ${PLATFORM_LABELS[editingPub.platform]}`
            : ""
        }
        description={`Perubahan jadwal hanya berlaku pada platform ini. Zona waktu: ${workspace.timezone}.`}
      >
        <form onSubmit={handleEditSubmit} className="space-y-4">
          {editBanner ? <AlertBanner tone="danger" message={editBanner} /> : null}

          {editMode === "schedule" ? (
            <InputField
              label={`Waktu jadwal baru (${workspace.timezone})`}
              type="datetime-local"
              required
              value={editScheduleLocal}
              onChange={(e) => setEditScheduleLocal(e.target.value)}
              hint="Waktu jadwal harus berada di masa mendatang."
              error={editErrors.scheduled_at}
            />
          ) : null}

          <TextareaField
            label="Caption platform"
            rows={4}
            maxLength={5000}
            value={editCaption}
            onChange={(e) => setEditCaption(e.target.value)}
            error={editErrors.caption}
          />

          <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-4">
            <Button
              type="button"
              variant="secondary"
              size="md"
              disabled={editSaving}
              onClick={() => setEditingPub(null)}
            >
              Batal
            </Button>
            <Button type="submit" variant="primary" size="md" disabled={editSaving}>
              {editSaving ? "Menyimpan..." : "Simpan perubahan"}
            </Button>
          </div>
        </form>
      </ModalDialog>

      {/* Manual Publish Confirmation Dialog */}
      <ModalDialog
        open={publishingPub !== null}
        onClose={() => {
          if (!publishSaving) setPublishingPub(null);
        }}
        title={
          publishingPub
            ? `Konfirmasi Terbit Manual — ${PLATFORM_LABELS[publishingPub.platform]}`
            : ""
        }
        description="Catat tautan postingan asli setelah Anda mengunggahnya sendiri ke platform. Sistem tidak melakukan auto-post."
      >
        <form onSubmit={handlePublishSubmit} className="space-y-4">
          {publishBanner ? (
            <AlertBanner tone="danger" message={publishBanner} />
          ) : null}

          <InputField
            label="Tautan publikasi aktual"
            type="url"
            required
            value={publishUrl}
            onChange={(e) => setPublishUrl(e.target.value)}
            placeholder="https://youtube.com/shorts/..."
            hint="Masukkan URL lengkap (http:// atau https://) dari video yang sudah terbit."
            error={publishErrors.published_url}
          />

          <InputField
            label={`Waktu terbit aktual (${workspace.timezone})`}
            type="datetime-local"
            required
            value={publishAtLocal}
            onChange={(e) => setPublishAtLocal(e.target.value)}
            hint="Waktu tidak boleh di masa mendatang."
            error={publishErrors.published_at}
          />

          <TextareaField
            label="Caption final (opsional)"
            rows={3}
            maxLength={5000}
            value={publishCaption}
            onChange={(e) => setPublishCaption(e.target.value)}
            error={publishErrors.caption}
          />

          <div className="space-y-1">
            <label className="flex items-start gap-2.5 rounded-[8px] border border-border bg-canvas px-3.5 py-3 text-sm text-ink cursor-pointer">
              <input
                type="checkbox"
                checked={publishConfirmed}
                onChange={(e) => setPublishConfirmed(e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 accent-app-accent"
              />
              <span>
                Saya mengonfirmasi konten ini sudah terbit secara manual di platform tujuan dan tautan di atas benar.
              </span>
            </label>
            {publishErrors.confirm ? (
              <p role="alert" className="text-xs font-medium text-danger">
                {publishErrors.confirm}
              </p>
            ) : null}
          </div>

          <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-4">
            <Button
              type="button"
              variant="secondary"
              size="md"
              disabled={publishSaving}
              onClick={() => setPublishingPub(null)}
            >
              Batal
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="md"
              disabled={publishSaving}
            >
              {publishSaving ? "Mencatat..." : "Konfirmasi terbit"}
            </Button>
          </div>
        </form>
      </ModalDialog>

      {/* Cancel Confirmation Dialog */}
      <ModalDialog
        open={cancelingPub !== null}
        onClose={() => {
          if (!cancelSaving) setCancelingPub(null);
        }}
        title="Batalkan jadwal publikasi?"
        description={
          cancelingPub
            ? `Rencana publikasi untuk ${PLATFORM_LABELS[cancelingPub.platform]} akan ditandai dibatalkan dan tidak tampil sebagai jadwal aktif.`
            : ""
        }
        maxWidthClass="max-w-md"
      >
        <div className="flex flex-wrap justify-end gap-2">
          <Button
            variant="secondary"
            size="sm"
            disabled={cancelSaving}
            onClick={() => setCancelingPub(null)}
          >
            Kembali
          </Button>
          <Button
            variant="danger"
            size="sm"
            disabled={cancelSaving}
            onClick={() => void handleConfirmCancel()}
          >
            {cancelSaving ? "Membatalkan..." : "Ya, batalkan"}
          </Button>
        </div>
      </ModalDialog>

      {/* Audited Correction Dialog */}
      <ModalDialog
        open={correctingPub !== null}
        onClose={() => {
          if (!correctSaving) setCorrectingPub(null);
        }}
        title={
          correctingPub
            ? `Koreksi Metadata Terbit — ${PLATFORM_LABELS[correctingPub.platform]}`
            : ""
        }
        description="Catatan publikasi terbit tidak dapat dihapus. Koreksi ini akan disimpan bersama alasan audit di log aktivitas."
      >
        <form onSubmit={handleCorrectSubmit} className="space-y-4">
          {correctBanner ? (
            <AlertBanner tone="danger" message={correctBanner} />
          ) : null}

          <InputField
            label="Tautan publikasi aktual"
            type="url"
            required
            value={correctUrl}
            onChange={(e) => setCorrectUrl(e.target.value)}
            error={correctErrors.published_url}
          />

          <InputField
            label={`Waktu terbit aktual (${workspace.timezone})`}
            type="datetime-local"
            required
            value={correctAtLocal}
            onChange={(e) => setCorrectAtLocal(e.target.value)}
            error={correctErrors.published_at}
          />

          <TextareaField
            label="Caption tercatat"
            rows={3}
            maxLength={5000}
            value={correctCaption}
            onChange={(e) => setCorrectCaption(e.target.value)}
            error={correctErrors.caption}
          />

          <InputField
            label="Alasan koreksi (wajib untuk jejak audit)"
            required
            maxLength={500}
            value={correctReason}
            onChange={(e) => setCorrectReason(e.target.value)}
            placeholder="Contoh: Memperbaiki typo URL postingan"
            error={correctErrors.reason}
          />

          <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-4">
            <Button
              type="button"
              variant="secondary"
              size="md"
              disabled={correctSaving}
              onClick={() => setCorrectingPub(null)}
            >
              Batal
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="md"
              disabled={correctSaving}
            >
              {correctSaving ? "Menyimpan..." : "Simpan koreksi teraudit"}
            </Button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
