"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";

import { AlertBanner } from "@/components/ui/alert";
import { Button, buttonClasses } from "@/components/ui/button";
import { ModalDialog } from "@/components/ui/dialog";
import { GlobeIcon } from "@/components/ui/icons";
import { InputField } from "@/components/ui/input";
import { SelectField } from "@/components/ui/select";
import { TextareaField } from "@/components/ui/textarea";
import {
  batchCreateContentPublications,
  createContentPublication,
  listContentPublications,
} from "@/lib/api/client";
import {
  ApiClientError,
  type ContentItem,
  type Platform,
  type PublicationItem,
} from "@/lib/api/types";
import {
  PLATFORM_LABELS,
  PLATFORM_OPTIONS,
  localDateTimeInputToIso,
} from "@/lib/production-meta";
import { PlatformGlyph } from "./platform-badge";

interface ScheduleModalProps {
  open: boolean;
  workspaceId: string;
  timezone: string;
  eligibleContents: ContentItem[];
  prefillContentId?: string;
  prefillDateYmd: string;
  onClose: () => void;
  onScheduled: (count: number, summary: string) => void;
}

interface PlatformScheduleRow {
  selected: boolean;
  time: string;
  useDateOverride: boolean;
  dateOverride: string;
}

const DEFAULT_PLATFORM_TIMES: Record<Platform, string> = {
  tiktok: "18:00",
  youtube_shorts: "19:00",
  instagram_reels: "20:00",
};

function buildInitialPlatformRows(
  content: ContentItem | undefined,
  baseDate: string,
): Record<Platform, PlatformScheduleRow> {
  const preferred =
    content && content.platforms && content.platforms.length > 0
      ? content.platforms
      : (["tiktok"] as Platform[]);

  return {
    tiktok: {
      selected: preferred.includes("tiktok"),
      time: DEFAULT_PLATFORM_TIMES.tiktok,
      useDateOverride: false,
      dateOverride: baseDate,
    },
    youtube_shorts: {
      selected: preferred.includes("youtube_shorts"),
      time: DEFAULT_PLATFORM_TIMES.youtube_shorts,
      useDateOverride: false,
      dateOverride: baseDate,
    },
    instagram_reels: {
      selected: preferred.includes("instagram_reels"),
      time: DEFAULT_PLATFORM_TIMES.instagram_reels,
      useDateOverride: false,
      dateOverride: baseDate,
    },
  };
}

function ScheduleModalBody({
  workspaceId,
  timezone,
  eligibleContents,
  prefillContentId,
  prefillDateYmd,
  onClose,
  onScheduled,
}: Omit<ScheduleModalProps, "open">) {
  const initialContent =
    eligibleContents.find((c) => c.id === prefillContentId) ??
    eligibleContents[0];

  const [contentId, setContentId] = useState(initialContent?.id ?? "");
  const [baseDate, setBaseDate] = useState(prefillDateYmd);
  const [platformRows, setPlatformRows] = useState<
    Record<Platform, PlatformScheduleRow>
  >(() => buildInitialPlatformRows(initialContent, prefillDateYmd));
  const [caption, setCaption] = useState("");
  const [notes, setNotes] = useState("");

  const [existingPubs, setExistingPubs] = useState<PublicationItem[]>([]);
  const [loadedForContentId, setLoadedForContentId] = useState<string | null>(
    null,
  );

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const loadingPubs = Boolean(contentId) && loadedForContentId !== contentId;

  // Load existing publications for the selected content to guard against duplicates
  useEffect(() => {
    if (!contentId) {
      return;
    }
    const controller = new AbortController();
    void listContentPublications(workspaceId, contentId, controller.signal)
      .then((pubs) => {
        if (!controller.signal.aborted) {
          setExistingPubs(pubs);
          setLoadedForContentId(contentId);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setExistingPubs([]);
          setLoadedForContentId(contentId);
        }
      });
    return () => controller.abort();
  }, [workspaceId, contentId]);

  const activeScheduledPlatforms = new Set<Platform>(
    (loadedForContentId === contentId ? existingPubs : [])
      .filter((p) => p.status === "scheduled")
      .map((p) => p.platform),
  );

  const handleContentChange = (nextId: string) => {
    setContentId(nextId);
    const chosen = eligibleContents.find((c) => c.id === nextId);
    setPlatformRows(buildInitialPlatformRows(chosen, baseDate));
    setErrors({});
    setBannerError(null);
  };

  const togglePlatform = (platform: Platform) => {
    setPlatformRows((prev) => ({
      ...prev,
      [platform]: {
        ...prev[platform],
        selected: !prev[platform].selected,
      },
    }));
  };

  const updatePlatformRow = (
    platform: Platform,
    patch: Partial<PlatformScheduleRow>,
  ) => {
    setPlatformRows((prev) => ({
      ...prev,
      [platform]: {
        ...prev[platform],
        ...patch,
      },
    }));
  };

  const selectedPlatforms = PLATFORM_OPTIONS.map((p) => p.value).filter(
    (p) => platformRows[p].selected,
  );

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBannerError(null);

    const nextErrors: Record<string, string> = {};
    if (!contentId) {
      nextErrors.content_id = "Pilih konten berstatus Siap terlebih dahulu.";
    }
    if (selectedPlatforms.length === 0) {
      nextErrors.platforms = "Pilih minimal satu platform publikasi.";
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(baseDate)) {
      nextErrors.base_date = "Tanggal publikasi wajib diisi.";
    }

    const nowMs = Date.now();
    const payloadItems: Array<{
      platform: Platform;
      scheduled_at: string;
      caption: string;
      notes: string | null;
    }> = [];

    for (const platform of selectedPlatforms) {
      if (activeScheduledPlatforms.has(platform)) {
        nextErrors[`platform_${platform}`] =
          `${PLATFORM_LABELS[platform]} sudah memiliki jadwal aktif untuk konten ini.`;
        continue;
      }

      const row = platformRows[platform];
      const dateStr = row.useDateOverride ? row.dateOverride : baseDate;
      const timeStr = row.time.trim();
      const iso = localDateTimeInputToIso(`${dateStr}T${timeStr}`, timezone);
      if (!iso) {
        nextErrors[`platform_${platform}`] =
          `Tanggal atau jam untuk ${PLATFORM_LABELS[platform]} tidak valid.`;
        continue;
      }
      if (new Date(iso).getTime() <= nowMs) {
        nextErrors[`platform_${platform}`] =
          `Waktu jadwal ${PLATFORM_LABELS[platform]} harus berada di masa mendatang.`;
        continue;
      }

      payloadItems.push({
        platform,
        scheduled_at: iso,
        caption,
        notes: notes.trim() || null,
      });
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    setSaving(true);

    try {
      if (payloadItems.length === 1) {
        const single = payloadItems[0];
        await createContentPublication(workspaceId, contentId, {
          platform: single.platform,
          caption: single.caption,
          notes: single.notes,
          scheduled_at: single.scheduled_at,
        });
        onScheduled(
          1,
          `Jadwal ${PLATFORM_LABELS[single.platform]} berhasil ditambahkan ke kalender.`,
        );
      } else {
        await batchCreateContentPublications(workspaceId, contentId, {
          items: payloadItems,
        });
        const names = payloadItems
          .map((item) => PLATFORM_LABELS[item.platform])
          .join(", ");
        onScheduled(
          payloadItems.length,
          `${payloadItems.length} jadwal publikasi (${names}) berhasil ditambahkan.`,
        );
      }
      onClose();
    } catch (err) {
      if (err instanceof ApiClientError) {
        if (err.status === 404 && payloadItems.length > 1) {
          setBannerError(
            "Endpoint penjadwalan multi-platform belum aktif di backend. Jalankan migrasi dan mulai ulang server Laravel Go, atau jadwalkan satu platform dulu.",
          );
        } else {
          setBannerError(err.message);
        }
      } else {
        setBannerError("Gagal menyimpan jadwal publikasi. Silakan coba lagi.");
      }
    } finally {
      setSaving(false);
    }
  };

  if (eligibleContents.length === 0) {
    return (
      <div className="space-y-4 py-2 text-center">
        <p className="text-sm font-semibold text-ink">
          Belum ada konten yang siap dijadwalkan
        </p>
        <p className="text-sm text-muted">
          Hanya konten berstatus <span className="font-medium text-ink">Siap</span> atau{" "}
          <span className="font-medium text-ink">Selesai</span> (untuk cross-post) yang dapat dijadwalkan ke kalender.
        </p>
        <div className="flex justify-center gap-2 pt-1">
          <Button variant="secondary" size="sm" onClick={onClose}>
            Tutup
          </Button>
          <Link
            href={`/app/${workspaceId}/content`}
            onClick={onClose}
            className={buttonClasses("primary", "sm")}
          >
            Buka Produksi Konten
          </Link>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {bannerError ? <AlertBanner tone="danger" message={bannerError} /> : null}

      {/* Content selector */}
      <SelectField
        label="Konten produksi siap tayang"
        value={contentId}
        onChange={(e) => handleContentChange(e.target.value)}
        options={eligibleContents.map((item) => ({
          value: item.id,
          label: `${item.title}${item.stage === "completed" ? " (Terbit · Cross-post)" : ""}`,
        }))}
        error={errors.content_id}
      />

      {/* Base date + single timezone indicator */}
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
        <InputField
          label="Tanggal publikasi utama"
          type="date"
          required
          value={baseDate}
          onChange={(e) => setBaseDate(e.target.value)}
          error={errors.base_date}
        />
        <div className="inline-flex h-10 items-center gap-1.5 rounded-[8px] border border-border bg-canvas px-3 text-xs font-medium text-muted">
          <GlobeIcon className="h-3.5 w-3.5 shrink-0" />
          <span>{timezone}</span>
        </div>
      </div>

      {/* Multi-platform picker + platform-specific time & optional date override */}
      <fieldset className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <legend className="text-sm font-medium text-ink">
            Platform &amp; jam tayang
          </legend>
          {loadingPubs ? (
            <span className="text-xs text-muted">Memeriksa jadwal aktif...</span>
          ) : null}
        </div>

        <div className="space-y-2">
          {PLATFORM_OPTIONS.map((opt) => {
            const row = platformRows[opt.value];
            const alreadyScheduled = activeScheduledPlatforms.has(opt.value);
            const rowError = errors[`platform_${opt.value}`];

            return (
              <div
                key={opt.value}
                className={`rounded-[9px] border p-3 transition-colors ${
                  alreadyScheduled
                    ? "border-border bg-canvas/70 opacity-75"
                    : row.selected
                      ? "border-app-accent/45 bg-app-accent/[0.03]"
                      : "border-border bg-surface"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    className={`inline-flex items-center gap-2.5 text-sm font-medium ${
                      alreadyScheduled ? "cursor-not-allowed text-muted" : "cursor-pointer text-ink"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={row.selected && !alreadyScheduled}
                      disabled={alreadyScheduled}
                      onChange={() => togglePlatform(opt.value)}
                      className="h-4 w-4 rounded accent-app-accent"
                    />
                    <PlatformGlyph platform={opt.value} className="h-4 w-4" />
                    <span>{opt.label}</span>
                  </label>

                  {alreadyScheduled ? (
                    <span className="rounded-full border border-warning/30 bg-warning/10 px-2 py-0.5 text-[11px] font-medium text-warning">
                      Sudah terjadwal aktif
                    </span>
                  ) : row.selected ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="sr-only" htmlFor={`time-${opt.value}`}>
                        Jam tayang {opt.label}
                      </label>
                      <input
                        id={`time-${opt.value}`}
                        type="time"
                        required
                        value={row.time}
                        onChange={(e) =>
                          updatePlatformRow(opt.value, { time: e.target.value })
                        }
                        className="h-8 rounded-[7px] border border-border bg-surface px-2 text-xs font-medium text-ink tabular-nums"
                      />

                      <button
                        type="button"
                        onClick={() =>
                          updatePlatformRow(opt.value, {
                            useDateOverride: !row.useDateOverride,
                            dateOverride: row.useDateOverride
                              ? baseDate
                              : row.dateOverride || baseDate,
                          })
                        }
                        className="text-xs font-medium text-app-accent hover:underline cursor-pointer"
                      >
                        {row.useDateOverride ? "Ikuti tanggal utama" : "Beda tanggal"}
                      </button>
                    </div>
                  ) : null}
                </div>

                {row.selected && !alreadyScheduled && row.useDateOverride ? (
                  <div className="mt-2.5 flex items-center gap-2 border-t border-border/70 pt-2.5">
                    <label
                      htmlFor={`date-override-${opt.value}`}
                      className="text-xs text-muted"
                    >
                      Tanggal khusus {opt.shortLabel}:
                    </label>
                    <input
                      id={`date-override-${opt.value}`}
                      type="date"
                      required
                      value={row.dateOverride}
                      onChange={(e) =>
                        updatePlatformRow(opt.value, {
                          dateOverride: e.target.value,
                        })
                      }
                      className="h-8 rounded-[7px] border border-border bg-surface px-2 text-xs text-ink"
                    />
                  </div>
                ) : null}

                {rowError ? (
                  <p role="alert" className="mt-1.5 text-xs font-medium text-danger">
                    {rowError}
                  </p>
                ) : null}
              </div>
            );
          })}
        </div>

        {errors.platforms ? (
          <p role="alert" className="text-xs font-medium text-danger">
            {errors.platforms}
          </p>
        ) : null}
      </fieldset>

      <TextareaField
        label="Caption (opsional)"
        rows={2}
        maxLength={5000}
        value={caption}
        onChange={(e) => setCaption(e.target.value)}
        placeholder="Caption atau hashtag yang bisa disesuaikan lagi per platform nanti..."
      />

      <TextareaField
        label="Catatan publikasi (opsional)"
        rows={2}
        maxLength={2000}
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        placeholder="Mis. pin komentar tautan, cek audio trending, atau unggah cover terpisah."
      />

      <p className="text-xs text-muted">
        CreatorFlow mencatat jadwal dan pengingat produksi; unggahan ke platform dilakukan secara manual lalu dikonfirmasi terbit.
      </p>

      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-4">
        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={saving}
          onClick={onClose}
        >
          Batal
        </Button>
        <Button type="submit" variant="primary" size="sm" disabled={saving}>
          {saving
            ? "Menyimpan..."
            : selectedPlatforms.length > 1
              ? `Jadwalkan ${selectedPlatforms.length} platform`
              : "Simpan jadwal"}
        </Button>
      </div>
    </form>
  );
}

export function ScheduleModal({
  open,
  onClose,
  ...rest
}: ScheduleModalProps) {
  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Jadwalkan Publikasi"
      description="Pilih konten siap tayang, satu atau beberapa platform, serta waktu tayang per platform."
      maxWidthClass="max-w-xl"
    >
      {open ? (
        <ScheduleModalBody
          key={`${rest.prefillContentId ?? "auto"}-${rest.prefillDateYmd}`}
          onClose={onClose}
          {...rest}
        />
      ) : null}
    </ModalDialog>
  );
}
