"use client";

import Link from "next/link";
import { useEffect, useId, useState, type FormEvent } from "react";

import { AlertBanner } from "@/components/ui/alert";
import { Button, buttonClasses } from "@/components/ui/button";
import {
  AlertTriangleIcon,
  BarChart3Icon,
  CalendarClockIcon,
  CheckCircle2Icon,
  ExternalLinkIcon,
  FileTextIcon,
  FolderOpenIcon,
  GlobeIcon,
  XIcon,
} from "@/components/ui/icons";
import { InputField } from "@/components/ui/input";
import { TextareaField } from "@/components/ui/textarea";
import {
  cancelPublication,
  getAssetFileUrl,
  publishPublication,
  schedulePublication,
  updatePublication,
} from "@/lib/api/client";
import { ApiClientError, type CalendarPublicationItem } from "@/lib/api/types";
import {
  PLATFORM_LABELS,
  formatDateTimeInTimezone,
  isoToLocalDateTimeInput,
  localDateTimeInputToIso,
} from "@/lib/production-meta";
import { isSafeHttpUrl, itemTimestamp } from "./calendar-utils";
import { PlatformTag, publicationStatusMeta } from "./platform-badge";

interface PublicationDetailDrawerProps {
  item: CalendarPublicationItem | null;
  workspaceId: string;
  timezone: string;
  canEdit: boolean;
  onClose: () => void;
  onMutated: (feedback: {
    tone: "success" | "info" | "warning" | "danger";
    message: string;
  }) => void;
  onReloadRequested: () => void;
  onScheduleNewForContent: (contentId: string) => void;
}

type DrawerActionTab = "reschedule" | "publish";

function PublicationDetailDrawerBody({
  item,
  workspaceId,
  timezone,
  canEdit,
  onClose,
  onMutated,
  onReloadRequested,
  onScheduleNewForContent,
}: Omit<PublicationDetailDrawerProps, "item"> & {
  item: CalendarPublicationItem;
}) {
  const titleId = useId();
  const [initialScheduledLocal] = useState(() =>
    item.scheduled_at
      ? isoToLocalDateTimeInput(item.scheduled_at, timezone)
      : isoToLocalDateTimeInput(
          new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
          timezone,
        ),
  );

  const [activeTab, setActiveTab] = useState<DrawerActionTab>("reschedule");
  const [thumbBroken, setThumbBroken] = useState(false);

  // Reschedule / edit state
  const [scheduledLocal, setScheduledLocal] = useState(initialScheduledLocal);
  const [caption, setCaption] = useState(item.caption ?? "");
  const [notes, setNotes] = useState(item.notes ?? "");

  // Manual publish confirmation state
  const [publishedUrl, setPublishedUrl] = useState(item.published_url ?? "");
  const [publishedAtLocal, setPublishedAtLocal] = useState(() =>
    isoToLocalDateTimeInput(new Date().toISOString(), timezone),
  );
  const [publishConfirmed, setPublishConfirmed] = useState(false);

  // Cancel confirmation + API feedback
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [versionConflict, setVersionConflict] = useState(false);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !saving) {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose, saving]);

  const statusMeta = publicationStatusMeta(item.status, item.is_overdue);
  const displayTs = itemTimestamp(item);
  const showThumb = Boolean(item.thumbnail_asset_id) && !thumbBroken;

  const mapApiError = (err: unknown, fallback: string) => {
    if (err instanceof ApiClientError) {
      if (err.status === 409 && err.code === "VERSION_CONFLICT") {
        setVersionConflict(true);
      }
      if (err.fields) {
        const mapped: Record<string, string> = {};
        for (const [k, msgs] of Object.entries(err.fields)) {
          if (msgs.length > 0) {
            mapped[k] = msgs[0];
          }
        }
        setErrors(mapped);
      }
      setBannerError(err.message);
    } else {
      setBannerError(fallback);
    }
  };

  const handleSaveSchedule = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBannerError(null);
    setVersionConflict(false);

    const nextIso = localDateTimeInputToIso(scheduledLocal, timezone);
    if (!nextIso) {
      setErrors({ scheduled_at: "Waktu jadwal wajib diisi dengan format yang valid." });
      return;
    }

    const timestampUnchanged = scheduledLocal === initialScheduledLocal;
    const trimmedNotes = notes.trim();
    const notesPayload = trimmedNotes.length > 0 ? trimmedNotes : null;

    // If overdue item's timestamp was NOT changed, allow saving caption/notes via PATCH
    // without rejecting the past timestamp. If user changed timestamp or wants reschedule, validate future.
    const shouldPatchOnly = item.is_overdue && timestampUnchanged;
    if (!shouldPatchOnly && new Date(nextIso).getTime() <= Date.now()) {
      setErrors({
        scheduled_at:
          "Waktu jadwal baru harus berada di masa mendatang. Pilih tanggal & jam yang belum lewat.",
      });
      return;
    }

    setErrors({});
    setSaving(true);

    try {
      if (shouldPatchOnly) {
        await updatePublication(workspaceId, item.id, {
          caption,
          notes: notesPayload,
          version: item.version,
        });
        onMutated({
          tone: "success",
          message: `Caption dan catatan ${PLATFORM_LABELS[item.platform]} berhasil diperbarui.`,
        });
      } else {
        await schedulePublication(workspaceId, item.id, {
          scheduled_at: nextIso,
          caption,
          notes: notesPayload,
          version: item.version,
        });
        onMutated({
          tone: "success",
          message: `Jadwal ${PLATFORM_LABELS[item.platform]} untuk "${item.content_title}" berhasil diperbarui.`,
        });
      }
      onClose();
    } catch (err) {
      mapApiError(err, "Gagal memperbarui jadwal publikasi.");
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmPublish = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBannerError(null);
    setVersionConflict(false);

    const nextErrors: Record<string, string> = {};
    const url = publishedUrl.trim();
    if (!url || !isSafeHttpUrl(url)) {
      nextErrors.published_url =
        "Masukkan URL publikasi aktual diawali http:// atau https://.";
    }
    const iso = localDateTimeInputToIso(publishedAtLocal, timezone);
    if (!iso) {
      nextErrors.published_at = "Waktu terbit aktual wajib diisi.";
    } else if (new Date(iso).getTime() > Date.now() + 60_000) {
      nextErrors.published_at = "Waktu terbit aktual tidak boleh di masa depan.";
    }
    if (!publishConfirmed) {
      nextErrors.confirm =
        "Centang konfirmasi bahwa konten sudah diunggah manual ke platform tujuan.";
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    setSaving(true);

    try {
      const result = await publishPublication(workspaceId, item.id, {
        published_url: url,
        published_at: iso!,
        version: item.version,
      });
      onMutated({
        tone: "success",
        message:
          result.content_stage === "completed"
            ? `"${item.content_title}" (${PLATFORM_LABELS[item.platform]}) dikonfirmasi terbit. Tahap konten otomatis menjadi Selesai.`
            : `"${item.content_title}" (${PLATFORM_LABELS[item.platform]}) berhasil dikonfirmasi terbit.`,
      });
      onClose();
    } catch (err) {
      mapApiError(err, "Gagal mengonfirmasi publikasi terbit.");
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = async () => {
    setBannerError(null);
    setVersionConflict(false);
    setSaving(true);

    try {
      await cancelPublication(workspaceId, item.id, { version: item.version });
      onMutated({
        tone: "info",
        message: `Jadwal ${PLATFORM_LABELS[item.platform]} untuk "${item.content_title}" dibatalkan.`,
      });
      onClose();
    } catch (err) {
      mapApiError(err, "Gagal membatalkan jadwal publikasi.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      <button
        type="button"
        aria-label="Tutup panel rincian publikasi"
        onClick={() => {
          if (!saving) onClose();
        }}
        className="fixed inset-0 bg-ink/35"
      />

      <div className="relative z-10 flex h-full w-full max-w-[480px] flex-col border-l border-border bg-surface shadow-xl">
        {/* Drawer Header */}
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-border px-5 py-4">
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <PlatformTag platform={item.platform} compact />
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium ${statusMeta.chipClass}`}
              >
                <span className={`h-1.5 w-1.5 rounded-full ${statusMeta.dotClass}`} />
                <span>{statusMeta.label}</span>
              </span>
            </div>
            <h2
              id={titleId}
              className="text-[17px] font-semibold leading-snug tracking-tight text-ink"
            >
              {item.content_title}
            </h2>
            <p className="text-xs text-muted tabular-nums">
              {item.status === "published" ? "Terbit pada" : "Dijadwalkan"}:{" "}
              <span className="font-medium text-ink">
                {formatDateTimeInTimezone(displayTs, timezone)}
              </span>
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Tutup rincian"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] text-muted transition-colors hover:bg-canvas hover:text-ink cursor-pointer"
          >
            <XIcon className="h-4 w-4" />
          </button>
        </div>

        {/* Drawer Content */}
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
          {/* Real thumbnail & cross-module links */}
          <div className="rounded-[10px] border border-border bg-canvas/50 p-3">
            <div className="flex items-start gap-3">
              {showThumb && item.thumbnail_asset_id ? (
                <div className="h-16 w-24 shrink-0 overflow-hidden rounded-[7px] border border-border bg-surface">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={getAssetFileUrl(workspaceId, item.thumbnail_asset_id)}
                    alt={item.content_title}
                    onError={() => setThumbBroken(true)}
                    className="h-full w-full object-cover"
                  />
                </div>
              ) : null}

              <div className="min-w-0 flex-1 space-y-2">
                <p className="text-xs font-medium text-muted">
                  Tautan modul terkait
                </p>
                <div className="flex flex-wrap gap-1.5">
                  <Link
                    href={`/app/${workspaceId}/content/${item.content_id}`}
                    className="inline-flex h-7 items-center gap-1 rounded-[7px] border border-border bg-surface px-2.5 text-xs font-medium text-ink transition-colors hover:border-app-accent/40 hover:text-app-accent"
                  >
                    <ExternalLinkIcon className="h-3.5 w-3.5" />
                    <span>Produksi</span>
                  </Link>
                  <Link
                    href={`/app/${workspaceId}/scripts/${item.content_id}`}
                    className="inline-flex h-7 items-center gap-1 rounded-[7px] border border-border bg-surface px-2.5 text-xs font-medium text-ink transition-colors hover:border-app-accent/40 hover:text-app-accent"
                  >
                    <FileTextIcon className="h-3.5 w-3.5" />
                    <span>Naskah</span>
                  </Link>
                  <Link
                    href={`/app/${workspaceId}/content/${item.content_id}?tab=assets`}
                    className="inline-flex h-7 items-center gap-1 rounded-[7px] border border-border bg-surface px-2.5 text-xs font-medium text-ink transition-colors hover:border-app-accent/40 hover:text-app-accent"
                  >
                    <FolderOpenIcon className="h-3.5 w-3.5" />
                    <span>Media</span>
                  </Link>
                  {item.status === "published" ? (
                    <Link
                      href={`/app/${workspaceId}/analytics`}
                      className="inline-flex h-7 items-center gap-1 rounded-[7px] border border-border bg-surface px-2.5 text-xs font-medium text-ink transition-colors hover:border-app-accent/40 hover:text-app-accent"
                    >
                      <BarChart3Icon className="h-3.5 w-3.5" />
                      <span>Analitik</span>
                    </Link>
                  ) : null}
                </div>
              </div>
            </div>
          </div>

          {bannerError ? (
            <div className="space-y-2">
              <AlertBanner tone="danger" message={bannerError} />
              {versionConflict ? (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    onReloadRequested();
                    onClose();
                  }}
                >
                  Muat ulang kalender
                </Button>
              ) : null}
            </div>
          ) : null}

          {/* Scheduled & editable */}
          {item.status === "scheduled" && canEdit ? (
            <div className="space-y-4">
              {item.is_overdue ? (
                <div className="flex items-start gap-2.5 rounded-[9px] border border-warning/35 bg-warning/[0.08] px-3 py-2.5 text-xs text-ink">
                  <AlertTriangleIcon className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
                  <p className="leading-relaxed">
                    Jadwal melewati waktu target. Status tetap{" "}
                    <span className="font-semibold">Terjadwal</span> dan tidak otomatis dianggap terbit — silakan jadwalkan ulang atau konfirmasi terbit manual.
                  </p>
                </div>
              ) : null}

              {/* Action tabs */}
              <div
                role="tablist"
                aria-label="Aksi publikasi"
                className="grid grid-cols-2 rounded-[9px] border border-border bg-canvas p-1"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === "reschedule"}
                  onClick={() => {
                    setActiveTab("reschedule");
                    setErrors({});
                    setBannerError(null);
                  }}
                  className={`inline-flex h-8 items-center justify-center gap-1.5 rounded-[7px] text-xs font-medium transition-colors cursor-pointer ${
                    activeTab === "reschedule"
                      ? "bg-surface text-ink shadow-xs ring-1 ring-border"
                      : "text-muted hover:text-ink"
                  }`}
                >
                  <CalendarClockIcon className="h-3.5 w-3.5" />
                  <span>Atur &amp; Jadwal ulang</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === "publish"}
                  onClick={() => {
                    setActiveTab("publish");
                    setErrors({});
                    setBannerError(null);
                  }}
                  className={`inline-flex h-8 items-center justify-center gap-1.5 rounded-[7px] text-xs font-medium transition-colors cursor-pointer ${
                    activeTab === "publish"
                      ? "bg-surface text-ink shadow-xs ring-1 ring-border"
                      : "text-muted hover:text-ink"
                  }`}
                >
                  <CheckCircle2Icon className="h-3.5 w-3.5" />
                  <span>Konfirmasi terbit</span>
                </button>
              </div>

              {activeTab === "reschedule" ? (
                <form onSubmit={handleSaveSchedule} className="space-y-4">
                  <div className="space-y-1.5">
                    <InputField
                      label="Waktu jadwal publikasi"
                      type="datetime-local"
                      required
                      value={scheduledLocal}
                      onChange={(e) => setScheduledLocal(e.target.value)}
                      error={errors.scheduled_at}
                    />
                    <p className="inline-flex items-center gap-1 text-xs text-muted">
                      <GlobeIcon className="h-3 w-3" />
                      <span>Zona waktu workspace: {timezone}</span>
                    </p>
                  </div>

                  <TextareaField
                    label="Caption"
                    rows={3}
                    maxLength={5000}
                    value={caption}
                    onChange={(e) => setCaption(e.target.value)}
                    placeholder="Tulis caption atau hashtag khusus untuk platform ini..."
                    error={errors.caption}
                  />

                  <TextareaField
                    label="Catatan publikasi"
                    rows={3}
                    maxLength={2000}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Catatan persiapan tayang (cover, pin komentar, CTA, dsb.)..."
                    error={errors.notes}
                  />

                  <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                    <Button
                      type="submit"
                      variant="primary"
                      size="sm"
                      disabled={saving}
                    >
                      {saving ? "Menyimpan..." : "Simpan jadwal"}
                    </Button>
                  </div>
                </form>
              ) : (
                <form onSubmit={handleConfirmPublish} className="space-y-4">
                  <p className="text-xs leading-relaxed text-muted">
                    Konfirmasi terbit menandai konten sudah Anda unggah secara manual di{" "}
                    <span className="font-medium text-ink">
                      {PLATFORM_LABELS[item.platform]}
                    </span>
                    . CreatorFlow tidak mengunggah otomatis ke platform pihak ketiga.
                  </p>

                  <InputField
                    label="URL publikasi aktual"
                    type="url"
                    required
                    value={publishedUrl}
                    onChange={(e) => setPublishedUrl(e.target.value)}
                    placeholder="https://www.tiktok.com/@akun/video/..."
                    error={errors.published_url}
                  />

                  <InputField
                    label={`Waktu terbit aktual (${timezone})`}
                    type="datetime-local"
                    required
                    value={publishedAtLocal}
                    onChange={(e) => setPublishedAtLocal(e.target.value)}
                    error={errors.published_at}
                  />

                  <div className="rounded-[9px] border border-border bg-canvas/60 p-3">
                    <label className="flex cursor-pointer items-start gap-2.5 text-xs leading-relaxed text-ink">
                      <input
                        type="checkbox"
                        checked={publishConfirmed}
                        onChange={(e) => setPublishConfirmed(e.target.checked)}
                        className="mt-0.5 h-4 w-4 rounded accent-app-accent"
                      />
                      <span>
                        Saya mengonfirmasi konten ini sudah diunggah manual ke{" "}
                        <span className="font-medium">
                          {PLATFORM_LABELS[item.platform]}
                        </span>{" "}
                        dan tautan di atas aktif.
                      </span>
                    </label>
                    {errors.confirm ? (
                      <p role="alert" className="mt-1.5 text-xs font-medium text-danger">
                        {errors.confirm}
                      </p>
                    ) : null}
                  </div>

                  <div className="flex justify-end pt-1">
                    <Button
                      type="submit"
                      variant="primary"
                      size="sm"
                      disabled={saving}
                    >
                      {saving ? "Mengonfirmasi..." : "Konfirmasi terbit"}
                    </Button>
                  </div>
                </form>
              )}

              {/* Cancel schedule inline 2-step confirmation */}
              <div className="border-t border-border pt-4">
                {!confirmCancel ? (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-muted">
                      Tidak jadi tayang di slot ini?
                    </span>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => setConfirmCancel(true)}
                      className="text-xs font-medium text-danger hover:underline cursor-pointer"
                    >
                      Batalkan jadwal
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2.5 rounded-[9px] border border-danger/30 bg-danger/[0.05] p-3">
                    <p className="text-xs leading-relaxed text-ink">
                      Batalkan jadwal{" "}
                      <span className="font-semibold">
                        {PLATFORM_LABELS[item.platform]}
                      </span>{" "}
                      untuk &ldquo;{item.content_title}&rdquo;? Data konten produksi tetap aman dan dapat dijadwalkan kembali kapan saja.
                    </p>
                    <div className="flex justify-end gap-2">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        disabled={saving}
                        onClick={() => setConfirmCancel(false)}
                      >
                        Kembali
                      </Button>
                      <Button
                        type="button"
                        variant="danger"
                        size="sm"
                        disabled={saving}
                        onClick={() => void handleCancel()}
                      >
                        {saving ? "Membatalkan..." : "Ya, batalkan"}
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          ) : (
            /* Published, canceled, or read-only viewer */
            <div className="space-y-4">
              <dl className="divide-y divide-border rounded-[10px] border border-border bg-surface text-sm">
                <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                  <dt className="text-xs text-muted">Platform</dt>
                  <dd className="font-medium text-ink">
                    {PLATFORM_LABELS[item.platform]}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                  <dt className="text-xs text-muted">
                    {item.status === "published" ? "Waktu terbit" : "Waktu jadwal"}
                  </dt>
                  <dd className="text-xs font-medium text-ink tabular-nums">
                    {formatDateTimeInTimezone(displayTs, timezone)}
                  </dd>
                </div>
                {item.published_url ? (
                  <div className="space-y-1 px-3.5 py-2.5">
                    <dt className="text-xs text-muted">URL publikasi</dt>
                    <dd className="break-all text-xs">
                      {isSafeHttpUrl(item.published_url) ? (
                        <a
                          href={item.published_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-medium text-app-accent hover:underline"
                        >
                          <span>{item.published_url}</span>
                          <ExternalLinkIcon className="h-3 w-3 shrink-0" />
                        </a>
                      ) : (
                        <span className="text-muted">{item.published_url}</span>
                      )}
                    </dd>
                  </div>
                ) : null}
              </dl>

              {item.caption ? (
                <div className="space-y-1">
                  <p className="text-xs font-medium text-muted">Caption</p>
                  <p className="whitespace-pre-wrap rounded-[9px] border border-border bg-canvas/50 p-3 text-xs leading-relaxed text-ink">
                    {item.caption}
                  </p>
                </div>
              ) : null}

              {item.notes ? (
                <div className="space-y-1">
                  <p className="text-xs font-medium text-muted">
                    Catatan publikasi
                  </p>
                  <p className="whitespace-pre-wrap rounded-[9px] border border-border bg-canvas/50 p-3 text-xs leading-relaxed text-ink">
                    {item.notes}
                  </p>
                </div>
              ) : null}

              {item.status === "published" ? (
                <div className="space-y-2.5 rounded-[10px] border border-border bg-canvas/60 p-3.5">
                  <p className="text-xs leading-relaxed text-muted">
                    Publikasi yang sudah terbit dikunci agar riwayat tetap akurat. Untuk koreksi URL atau waktu terbit berjejak audit, buka tab Publikasi di Detail Konten.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Link
                      href={`/app/${workspaceId}/content/${item.content_id}?tab=publishing`}
                      className={buttonClasses("secondary", "sm")}
                    >
                      Koreksi teraudit
                    </Link>
                    <Link
                      href={`/app/${workspaceId}/analytics`}
                      className={buttonClasses("ghost", "sm")}
                    >
                      Lihat Analitik
                    </Link>
                  </div>
                </div>
              ) : item.status === "canceled" && canEdit ? (
                <div className="flex items-center justify-between gap-2 rounded-[10px] border border-border bg-canvas/60 p-3.5">
                  <p className="text-xs text-muted">
                    Jadwal ini dibatalkan. Anda dapat membuat jadwal baru untuk konten ini.
                  </p>
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    onClick={() => {
                      const targetContentId = item.content_id;
                      onClose();
                      onScheduleNewForContent(targetContentId);
                    }}
                  >
                    Jadwalkan lagi
                  </Button>
                </div>
              ) : null}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function PublicationDetailDrawer({
  item,
  ...rest
}: PublicationDetailDrawerProps) {
  if (!item) {
    return null;
  }

  return (
    <PublicationDetailDrawerBody
      key={`${item.id}-${item.version}-${item.status}`}
      item={item}
      {...rest}
    />
  );
}
