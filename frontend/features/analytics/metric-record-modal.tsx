"use client";

import { useState, type FormEvent } from "react";

import { AlertBanner } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ModalDialog } from "@/components/ui/dialog";
import { InputField } from "@/components/ui/input";
import { TextareaField } from "@/components/ui/textarea";
import { PlatformTag } from "@/features/calendar/platform-badge";
import {
  recordPublicationMetric,
  updatePublicationMetric,
} from "@/lib/api/client";
import {
  ApiClientError,
  type MetricSnapshot,
  type PublishedOptionItem,
} from "@/lib/api/types";
import {
  PLATFORM_LABELS,
  formatDateTimeInTimezone,
  isoToLocalDateTimeInput,
  localDateTimeInputToIso,
} from "@/lib/production-meta";

import { parseOptionalNonNegInt } from "./analytics-utils";

interface MetricRecordModalProps {
  open: boolean;
  onClose: () => void;
  workspaceId: string;
  timezone: string;
  publishedOptions: PublishedOptionItem[];
  initialPublicationId?: string | null;
  editingSnapshot?: {
    publication: PublishedOptionItem;
    snapshot: MetricSnapshot;
  } | null;
  onSaved: (message: string, publicationId: string) => void;
}

export function MetricRecordModal({
  open,
  onClose,
  workspaceId,
  timezone,
  publishedOptions,
  initialPublicationId,
  editingSnapshot,
  onSaved,
}: MetricRecordModalProps) {
  const isEdit = Boolean(editingSnapshot);

  const [selectedPubId, setSelectedPubId] = useState<string>(() => {
    if (editingSnapshot) return editingSnapshot.publication.publication_id;
    if (initialPublicationId) return initialPublicationId;
    return publishedOptions[0]?.publication_id ?? "";
  });

  const [observedAtLocal, setObservedAtLocal] = useState<string>(() => {
    if (editingSnapshot) {
      return isoToLocalDateTimeInput(editingSnapshot.snapshot.observed_at, timezone);
    }
    return isoToLocalDateTimeInput(new Date().toISOString(), timezone);
  });

  const [viewsInput, setViewsInput] = useState<string>(() =>
    editingSnapshot?.snapshot.views !== null &&
    editingSnapshot?.snapshot.views !== undefined
      ? String(editingSnapshot.snapshot.views)
      : "",
  );
  const [likesInput, setLikesInput] = useState<string>(() =>
    editingSnapshot?.snapshot.likes !== null &&
    editingSnapshot?.snapshot.likes !== undefined
      ? String(editingSnapshot.snapshot.likes)
      : "",
  );
  const [commentsInput, setCommentsInput] = useState<string>(() =>
    editingSnapshot?.snapshot.comments !== null &&
    editingSnapshot?.snapshot.comments !== undefined
      ? String(editingSnapshot.snapshot.comments)
      : "",
  );
  const [sharesInput, setSharesInput] = useState<string>(() =>
    editingSnapshot?.snapshot.shares !== null &&
    editingSnapshot?.snapshot.shares !== undefined
      ? String(editingSnapshot.snapshot.shares)
      : "",
  );
  const [watchTimeInput, setWatchTimeInput] = useState<string>(() =>
    editingSnapshot?.snapshot.watch_time_seconds !== null &&
    editingSnapshot?.snapshot.watch_time_seconds !== undefined
      ? String(editingSnapshot.snapshot.watch_time_seconds)
      : "",
  );
  const [notesInput, setNotesInput] = useState<string>(
    () => editingSnapshot?.snapshot.notes ?? "",
  );

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const activePub =
    editingSnapshot?.publication ??
    publishedOptions.find((opt) => opt.publication_id === selectedPubId) ??
    null;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!activePub) {
      setBannerError("Pilih publikasi berstatus Terbit terlebih dahulu.");
      return;
    }

    setBannerError(null);
    const nextErrors: Record<string, string> = {};

    let observedIso: string | null = null;
    if (!isEdit) {
      observedIso = localDateTimeInputToIso(observedAtLocal, timezone);
      if (!observedIso) {
        nextErrors.observed_at = "Waktu pencatatan wajib diisi.";
      }
    }

    const views = parseOptionalNonNegInt(viewsInput, "Penayangan");
    const likes = parseOptionalNonNegInt(likesInput, "Suka");
    const comments = parseOptionalNonNegInt(commentsInput, "Komentar");
    const shares = parseOptionalNonNegInt(sharesInput, "Dibagikan");
    const watchTime = parseOptionalNonNegInt(watchTimeInput, "Waktu tonton");

    if (views.error) nextErrors.views = views.error;
    if (likes.error) nextErrors.likes = likes.error;
    if (comments.error) nextErrors.comments = comments.error;
    if (shares.error) nextErrors.shares = shares.error;
    if (watchTime.error) nextErrors.watch_time_seconds = watchTime.error;

    if (
      Object.keys(nextErrors).length === 0 &&
      views.value === null &&
      likes.value === null &&
      comments.value === null &&
      shares.value === null &&
      watchTime.value === null
    ) {
      nextErrors.views =
        "Isi minimal satu angka metrik. Biarkan kosong untuk data yang belum tersedia.";
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    setSubmitting(true);

    try {
      if (isEdit && editingSnapshot) {
        await updatePublicationMetric(
          workspaceId,
          editingSnapshot.publication.publication_id,
          editingSnapshot.snapshot.id,
          {
            views: views.value,
            likes: likes.value,
            comments: comments.value,
            shares: shares.value,
            watch_time_seconds: watchTime.value,
            notes: notesInput.trim() || null,
          },
        );
        onSaved(
          `Koreksi pencatatan metrik untuk "${activePub.content_title}" (${PLATFORM_LABELS[activePub.platform]}) disimpan.`,
          activePub.publication_id,
        );
      } else {
        await recordPublicationMetric(workspaceId, activePub.publication_id, {
          observed_at: observedIso!,
          views: views.value,
          likes: likes.value,
          comments: comments.value,
          shares: shares.value,
          watch_time_seconds: watchTime.value,
          notes: notesInput.trim() || null,
        });
        onSaved(
          `Pencatatan metrik manual untuk "${activePub.content_title}" (${PLATFORM_LABELS[activePub.platform]}) berhasil disimpan.`,
          activePub.publication_id,
        );
      }
      onClose();
    } catch (err) {
      if (err instanceof ApiClientError) {
        if (err.fields) {
          const mapped: Record<string, string> = {};
          for (const [k, msgs] of Object.entries(err.fields)) {
            if (msgs.length > 0) mapped[k] = msgs[0];
          }
          setErrors(mapped);
        }
        setBannerError(err.message);
      } else {
        setBannerError("Gagal menyimpan snapshot metrik manual.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={() => {
        if (!submitting) onClose();
      }}
      title={isEdit ? "Koreksi pencatatan metrik" : "Catat metrik manual"}
      description="Kosongkan kolom bila metrik belum tersedia (disimpan sebagai —). Isi 0 hanya jika nilainya memang nol."
      maxWidthClass="max-w-lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {bannerError ? <AlertBanner tone="danger" message={bannerError} /> : null}

        {/* Publication selector */}
        {isEdit && activePub ? (
          <div className="rounded-[10px] border border-border bg-canvas/60 px-3.5 py-2.5 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-semibold text-ink">{activePub.content_title}</p>
              <PlatformTag platform={activePub.platform} compact />
            </div>
            {editingSnapshot ? (
              <p className="mt-1 text-xs text-muted tabular-nums">
                Pencatatan:{" "}
                {formatDateTimeInTimezone(
                  editingSnapshot.snapshot.observed_at,
                  timezone,
                )}
              </p>
            ) : null}
          </div>
        ) : (
          <div className="space-y-1.5">
            <label
              htmlFor="metric-publication-select"
              className="block text-sm font-medium text-ink"
            >
              Publikasi terbit
            </label>
            <select
              id="metric-publication-select"
              value={selectedPubId}
              onChange={(e) => setSelectedPubId(e.target.value)}
              disabled={submitting || publishedOptions.length === 0}
              required
              className="block min-h-10 w-full rounded-[8px] border border-border bg-surface px-3 text-sm text-ink focus:border-app-accent focus:outline-none"
            >
              {publishedOptions.length === 0 ? (
                <option value="">Belum ada publikasi berstatus Terbit</option>
              ) : (
                publishedOptions.map((opt) => (
                  <option key={opt.publication_id} value={opt.publication_id}>
                    {opt.content_title} — {PLATFORM_LABELS[opt.platform]}
                  </option>
                ))
              )}
            </select>

            {activePub ? (
              <div className="flex flex-wrap items-center gap-2 pt-0.5 text-xs text-muted">
                <PlatformTag platform={activePub.platform} compact />
                {activePub.published_at ? (
                  <span className="tabular-nums">
                    Terbit {formatDateTimeInTimezone(activePub.published_at, timezone)}
                  </span>
                ) : null}
              </div>
            ) : null}
          </div>
        )}

        {/* Observation timestamp */}
        {!isEdit ? (
          <InputField
            id="metric-observed-at"
            label={`Tanggal & waktu pencatatan (${timezone})`}
            type="datetime-local"
            required
            value={observedAtLocal}
            onChange={(e) => setObservedAtLocal(e.target.value)}
            hint="Waktu saat angka dibaca di platform. Mendukung pencatatan historis (bukan masa depan)."
            error={errors.observed_at}
          />
        ) : null}

        {/* Numeric metrics */}
        <div className="grid gap-3 sm:grid-cols-2">
          <InputField
            id="metric-views"
            label="Penayangan"
            type="number"
            min={0}
            step={1}
            value={viewsInput}
            onChange={(e) => setViewsInput(e.target.value)}
            placeholder="Kosong = belum ada data"
            error={errors.views}
          />
          <InputField
            id="metric-likes"
            label="Suka"
            type="number"
            min={0}
            step={1}
            value={likesInput}
            onChange={(e) => setLikesInput(e.target.value)}
            placeholder="Kosong = belum ada data"
            error={errors.likes}
          />
          <InputField
            id="metric-comments"
            label="Komentar"
            type="number"
            min={0}
            step={1}
            value={commentsInput}
            onChange={(e) => setCommentsInput(e.target.value)}
            placeholder="Kosong = belum ada data"
            error={errors.comments}
          />
          <InputField
            id="metric-shares"
            label="Dibagikan"
            type="number"
            min={0}
            step={1}
            value={sharesInput}
            onChange={(e) => setSharesInput(e.target.value)}
            placeholder="Kosong = belum ada data"
            error={errors.shares}
          />
        </div>

        <InputField
          id="metric-watch-time"
          label="Waktu tonton total dalam detik (opsional)"
          type="number"
          min={0}
          step={1}
          value={watchTimeInput}
          onChange={(e) => setWatchTimeInput(e.target.value)}
          placeholder="Contoh: 3600 untuk 1 jam"
          error={errors.watch_time_seconds}
        />

        <TextareaField
          id="metric-notes"
          label="Catatan (opsional)"
          rows={2}
          maxLength={1000}
          value={notesInput}
          onChange={(e) => setNotesInput(e.target.value)}
          placeholder="Contoh: Cek 24 jam setelah tayang atau alasan koreksi."
          error={errors.notes}
        />

        <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-3">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={submitting}
            onClick={onClose}
          >
            Batal
          </Button>
          <Button
            type="submit"
            variant="primary"
            size="sm"
            disabled={submitting || !activePub}
          >
            {submitting
              ? "Menyimpan..."
              : isEdit
                ? "Simpan koreksi"
                : "Simpan pencatatan"}
          </Button>
        </div>
      </form>
    </ModalDialog>
  );
}
