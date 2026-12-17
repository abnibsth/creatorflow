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
import {
  EmptyState,
  ErrorState,
  LoadingSkeleton,
} from "@/components/ui/state-panel";
import { StatusBadge } from "@/components/ui/status-badge";
import { TextareaField } from "@/components/ui/textarea";
import {
  getWorkspaceAnalytics,
  listPublicationMetrics,
  recordPublicationMetric,
} from "@/lib/api/client";
import {
  ApiClientError,
  type AnalyticsData,
  type MetricSnapshot,
  type Platform,
  type PublicationAnalyticsItem,
  type WorkspaceSummary,
} from "@/lib/api/types";
import {
  CONTENT_FORMAT_LABELS,
  PLATFORM_LABELS,
  PLATFORM_OPTIONS,
  formatDateTimeInTimezone,
  isoToLocalDateTimeInput,
  localDateTimeInputToIso,
} from "@/lib/production-meta";

const PLATFORM_FILTER_OPTIONS = [
  { value: "", label: "Semua platform" },
  ...PLATFORM_OPTIONS.map((p) => ({ value: p.value, label: p.label })),
];

function formatNullableInteger(value: number | null | undefined): string {
  if (value === null || value === undefined) {
    return "—";
  }
  return value.toLocaleString("id-ID");
}

function formatNullableWatchTime(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined) {
    return "—";
  }
  if (seconds === 0) {
    return "0 dtk";
  }
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const rem = seconds % 60;
  if (hours > 0) {
    return minutes > 0 ? `${hours} jam ${minutes} mnt` : `${hours} jam`;
  }
  if (minutes > 0) {
    return rem > 0 ? `${minutes} mnt ${rem} dtk` : `${minutes} mnt`;
  }
  return `${rem} dtk`;
}

function parseOptionalNonNegInt(
  raw: string,
  fieldLabel: string,
): { value: number | null; error?: string } {
  const trimmed = raw.trim();
  if (trimmed === "") {
    return { value: null };
  }
  if (!/^\d+$/.test(trimmed)) {
    return {
      value: null,
      error: `${fieldLabel} harus berupa angka bulat 0 atau lebih.`,
    };
  }
  const parsed = Number.parseInt(trimmed, 10);
  if (!Number.isSafeInteger(parsed) || parsed < 0) {
    return { value: null, error: `${fieldLabel} tidak valid.` };
  }
  return { value: parsed };
}

interface AnalyticsWorkspaceProps {
  workspace: WorkspaceSummary;
  initialAnalytics: AnalyticsData;
}

export function AnalyticsWorkspace({
  workspace,
  initialAnalytics,
}: AnalyticsWorkspaceProps) {
  const canEdit = workspace.role === "owner" || workspace.role === "editor";

  const [data, setData] = useState<AnalyticsData>(initialAnalytics);
  const [platformFilter, setPlatformFilter] = useState<Platform | "">("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [appliedFrom, setAppliedFrom] = useState("");
  const [appliedTo, setAppliedTo] = useState("");

  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    tone: "success" | "danger";
    message: string;
  } | null>(null);

  // Record manual snapshot dialog
  const [recordingPub, setRecordingPub] =
    useState<PublicationAnalyticsItem | null>(null);
  const [observedAtLocal, setObservedAtLocal] = useState("");
  const [viewsInput, setViewsInput] = useState("");
  const [likesInput, setLikesInput] = useState("");
  const [commentsInput, setCommentsInput] = useState("");
  const [sharesInput, setSharesInput] = useState("");
  const [watchTimeInput, setWatchTimeInput] = useState("");
  const [notesInput, setNotesInput] = useState("");
  const [recordErrors, setRecordErrors] = useState<Record<string, string>>({});
  const [recordBanner, setRecordBanner] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);

  // Snapshot history dialog
  const [historyPub, setHistoryPub] =
    useState<PublicationAnalyticsItem | null>(null);
  const [historySnapshots, setHistorySnapshots] = useState<MetricSnapshot[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);

  const fetchAnalytics = async (next: {
    platform: Platform | "";
    from: string;
    to: string;
  }) => {
    setLoading(true);
    setLoadError(null);

    try {
      const updated = await getWorkspaceAnalytics(workspace.id, {
        platform: next.platform || undefined,
        from: next.from || undefined,
        to: next.to || undefined,
      });
      setData(updated);
      setPlatformFilter(next.platform);
      setAppliedFrom(next.from);
      setAppliedTo(next.to);
    } catch (err) {
      setLoadError(
        err instanceof ApiClientError
          ? err.message
          : "Gagal memuat ringkasan analitik.",
      );
    } finally {
      setLoading(false);
    }
  };

  const handleFilterSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFeedback(null);
    void fetchAnalytics({
      platform: platformFilter,
      from: fromDate.trim(),
      to: toDate.trim(),
    });
  };

  const handleResetFilters = () => {
    setFromDate("");
    setToDate("");
    setFeedback(null);
    void fetchAnalytics({ platform: "", from: "", to: "" });
  };

  const openRecordModal = (pub: PublicationAnalyticsItem) => {
    setRecordingPub(pub);
    setObservedAtLocal(
      isoToLocalDateTimeInput(new Date().toISOString(), workspace.timezone),
    );
    setViewsInput("");
    setLikesInput("");
    setCommentsInput("");
    setSharesInput("");
    setWatchTimeInput("");
    setNotesInput("");
    setRecordErrors({});
    setRecordBanner(null);
  };

  const handleRecordSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!recordingPub) return;

    setRecordBanner(null);
    const errors: Record<string, string> = {};

    const observedIso = localDateTimeInputToIso(
      observedAtLocal,
      workspace.timezone,
    );
    if (!observedIso) {
      errors.observed_at = "Waktu observasi wajib diisi.";
    }

    const views = parseOptionalNonNegInt(viewsInput, "Views");
    const likes = parseOptionalNonNegInt(likesInput, "Likes");
    const comments = parseOptionalNonNegInt(commentsInput, "Comments");
    const shares = parseOptionalNonNegInt(sharesInput, "Shares");
    const watchTime = parseOptionalNonNegInt(watchTimeInput, "Watch time");

    if (views.error) errors.views = views.error;
    if (likes.error) errors.likes = likes.error;
    if (comments.error) errors.comments = comments.error;
    if (shares.error) errors.shares = shares.error;
    if (watchTime.error) errors.watch_time_seconds = watchTime.error;

    if (
      !Object.keys(errors).length &&
      views.value === null &&
      likes.value === null &&
      comments.value === null &&
      shares.value === null &&
      watchTime.value === null
    ) {
      errors.views =
        "Isi minimal satu metrik (kosongkan metrik yang tidak tersedia).";
    }

    if (Object.keys(errors).length > 0) {
      setRecordErrors(errors);
      return;
    }

    setRecordErrors({});
    setRecording(true);

    try {
      await recordPublicationMetric(workspace.id, recordingPub.publication_id, {
        observed_at: observedIso!,
        views: views.value,
        likes: likes.value,
        comments: comments.value,
        shares: shares.value,
        watch_time_seconds: watchTime.value,
        notes: notesInput.trim() || null,
      });
      setRecordingPub(null);
      setFeedback({
        tone: "success",
        message: `Snapshot metrik manual untuk "${recordingPub.content_title}" (${PLATFORM_LABELS[recordingPub.platform]}) berhasil dicatat.`,
      });
      await fetchAnalytics({
        platform: platformFilter,
        from: appliedFrom,
        to: appliedTo,
      });
    } catch (err) {
      if (err instanceof ApiClientError) {
        if (err.fields) {
          const mapped: Record<string, string> = {};
          for (const [k, msgs] of Object.entries(err.fields)) {
            if (msgs.length > 0) mapped[k] = msgs[0];
          }
          setRecordErrors(mapped);
        }
        setRecordBanner(err.message);
      } else {
        setRecordBanner("Gagal menyimpan snapshot metrik manual.");
      }
    } finally {
      setRecording(false);
    }
  };

  const openHistoryModal = async (pub: PublicationAnalyticsItem) => {
    setHistoryPub(pub);
    setHistorySnapshots([]);
    setHistoryError(null);
    setHistoryLoading(true);

    try {
      const list = await listPublicationMetrics(workspace.id, pub.publication_id);
      setHistorySnapshots(list);
    } catch (err) {
      setHistoryError(
        err instanceof ApiClientError
          ? err.message
          : "Gagal memuat riwayat snapshot metrik.",
      );
    } finally {
      setHistoryLoading(false);
    }
  };

  const hasFilter = platformFilter !== "" || appliedFrom !== "" || appliedTo !== "";
  const { summary } = data;

  const summaryCards = [
    {
      label: "Total Views (terbaru)",
      value: formatNullableInteger(summary.views_total),
      note:
        summary.reported_counts.views > 0
          ? `Dari ${summary.reported_counts.views} publikasi tercatat`
          : "Belum ada data views",
    },
    {
      label: "Total Likes (terbaru)",
      value: formatNullableInteger(summary.likes_total),
      note:
        summary.reported_counts.likes > 0
          ? `Dari ${summary.reported_counts.likes} publikasi tercatat`
          : "Belum ada data likes",
    },
    {
      label: "Total Komentar (terbaru)",
      value: formatNullableInteger(summary.comments_total),
      note:
        summary.reported_counts.comments > 0
          ? `Dari ${summary.reported_counts.comments} publikasi tercatat`
          : "Belum ada data komentar",
    },
    {
      label: "Total Shares (terbaru)",
      value: formatNullableInteger(summary.shares_total),
      note:
        summary.reported_counts.shares > 0
          ? `Dari ${summary.reported_counts.shares} publikasi tercatat`
          : "Belum ada data shares",
    },
    {
      label: "Total Watch Time (terbaru)",
      value: formatNullableWatchTime(summary.watch_time_seconds_total),
      note:
        summary.reported_counts.watch_time_seconds > 0
          ? `Dari ${summary.reported_counts.watch_time_seconds} publikasi tercatat`
          : "Belum ada data watch time",
    },
  ];

  return (
    <div className="space-y-6">
      <AlertBanner
        tone="info"
        title="Sumber data: Catatan Manual"
        message={data.source_note}
      />

      {feedback ? (
        <AlertBanner tone={feedback.tone} message={feedback.message} />
      ) : null}

      <Card>
        <CardContent className="py-4">
          <form
            onSubmit={handleFilterSubmit}
            className="grid gap-3 md:grid-cols-[180px_170px_170px_auto]"
          >
            <div>
              <label
                htmlFor="analytics-platform-filter"
                className="block text-xs font-medium text-muted"
              >
                Platform
              </label>
              <select
                id="analytics-platform-filter"
                value={platformFilter}
                disabled={loading}
                onChange={(e) => {
                  const val = e.target.value as Platform | "";
                  void fetchAnalytics({
                    platform: val,
                    from: appliedFrom,
                    to: appliedTo,
                  });
                }}
                className="mt-1 block w-full min-h-10 rounded-[8px] border border-border bg-surface px-3 text-sm text-ink"
              >
                {PLATFORM_FILTER_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="analytics-from-date"
                className="block text-xs font-medium text-muted"
              >
                Terbit dari
              </label>
              <input
                id="analytics-from-date"
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="mt-1 block w-full min-h-10 rounded-[8px] border border-border bg-surface px-3 text-sm text-ink"
              />
            </div>

            <div>
              <label
                htmlFor="analytics-to-date"
                className="block text-xs font-medium text-muted"
              >
                Terbit sampai
              </label>
              <input
                id="analytics-to-date"
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="mt-1 block w-full min-h-10 rounded-[8px] border border-border bg-surface px-3 text-sm text-ink"
              />
            </div>

            <div className="flex items-end gap-2">
              <Button type="submit" variant="secondary" size="md" disabled={loading}>
                Terapkan
              </Button>
              {hasFilter ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="md"
                  disabled={loading}
                  onClick={handleResetFilters}
                >
                  Reset
                </Button>
              ) : null}
            </div>
          </form>
        </CardContent>
      </Card>

      {loadError ? (
        <ErrorState
          title="Gagal memuat analitik manual"
          message={loadError}
          onRetry={() =>
            void fetchAnalytics({
              platform: platformFilter,
              from: appliedFrom,
              to: appliedTo,
            })
          }
        />
      ) : loading ? (
        <LoadingSkeleton rows={5} />
      ) : (
        <>
          <section
            aria-label="Ringkasan metrik manual terbaru"
            className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5"
          >
            {summaryCards.map((card) => (
              <Card key={card.label}>
                <CardContent className="py-4">
                  <p className="text-xs font-medium text-muted">{card.label}</p>
                  <p className="mt-2 text-2xl font-semibold tracking-tight text-ink tabular-nums">
                    {card.value}
                  </p>
                  <p className="mt-1 text-xs text-muted">{card.note}</p>
                </CardContent>
              </Card>
            ))}
          </section>

          <Card>
            <CardHeader>
              <CardTitle>Ringkasan per Platform (Penjumlahan Manual Terbaru)</CardTitle>
              <CardDescription>
                Hanya menjumlahkan snapshot terbaru dari tiap publikasi terbit agar angka kumulatif tidak terhitung ganda.
              </CardDescription>
            </CardHeader>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-y border-border bg-canvas text-xs font-semibold uppercase tracking-wider text-muted">
                    <th className="px-4 py-3">Platform</th>
                    <th className="px-4 py-3">Publikasi Terbit</th>
                    <th className="px-4 py-3">Ada Catatan Metrik</th>
                    <th className="px-4 py-3 text-right">Views</th>
                    <th className="px-4 py-3 text-right">Likes</th>
                    <th className="px-4 py-3 text-right">Komentar</th>
                    <th className="px-4 py-3 text-right">Shares</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border tabular-nums">
                  {data.by_platform.map((row) => (
                    <tr key={row.platform}>
                      <td className="px-4 py-3 font-semibold text-ink">
                        {PLATFORM_LABELS[row.platform]}
                      </td>
                      <td className="px-4 py-3 text-muted">{row.publications_count}</td>
                      <td className="px-4 py-3 text-muted">
                        {row.publications_with_metrics}
                      </td>
                      <td className="px-4 py-3 text-right text-ink">
                        {formatNullableInteger(row.views_total)}
                      </td>
                      <td className="px-4 py-3 text-right text-ink">
                        {formatNullableInteger(row.likes_total)}
                      </td>
                      <td className="px-4 py-3 text-right text-ink">
                        {formatNullableInteger(row.comments_total)}
                      </td>
                      <td className="px-4 py-3 text-right text-ink">
                        {formatNullableInteger(row.shares_total)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <Card>
            <CardHeader className="sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle>
                  Daftar Publikasi Terbit ({data.publications.length})
                </CardTitle>
                <CardDescription>
                  Catat snapshot performa berkala (misal 24 jam, 7 hari) dan bandingkan perkembangannya.
                </CardDescription>
              </div>
              <Link
                href={`/app/${workspace.id}/calendar`}
                className={buttonClasses("secondary", "sm")}
              >
                Buka Kalender
              </Link>
            </CardHeader>

            {data.publications.length === 0 ? (
              <CardContent>
                <EmptyState
                  title={
                    hasFilter
                      ? "Tidak ada publikasi terbit pada filter ini"
                      : "Belum ada publikasi berstatus Terbit"
                  }
                  description={
                    hasFilter
                      ? "Coba longgarkan filter platform atau rentang tanggal."
                      : "Konfirmasi minimal satu publikasi manual sebagai Terbit dari Detail Konten atau Kalender untuk mulai mencatat metrik performa."
                  }
                  action={
                    hasFilter ? (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={handleResetFilters}
                      >
                        Reset filter
                      </Button>
                    ) : (
                      <Link
                        href={`/app/${workspace.id}/content`}
                        className={buttonClasses("primary", "sm")}
                      >
                        Buka Board Produksi
                      </Link>
                    )
                  }
                />
              </CardContent>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-y border-border bg-canvas text-xs font-semibold uppercase tracking-wider text-muted">
                      <th className="px-4 py-3">Konten &amp; Platform</th>
                      <th className="px-4 py-3">Terbit &amp; Observasi Terbaru</th>
                      <th className="px-4 py-3 text-right">Views</th>
                      <th className="px-4 py-3 text-right">Likes</th>
                      <th className="px-4 py-3 text-right">Komentar</th>
                      <th className="px-4 py-3 text-right">Shares</th>
                      <th className="px-4 py-3 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {data.publications.map((pub) => {
                      const latest = pub.latest_snapshot;
                      return (
                        <tr key={pub.publication_id} className="hover:bg-canvas/60">
                          <td className="px-4 py-3.5 align-top">
                            <Link
                              href={`/app/${workspace.id}/content/${pub.content_id}`}
                              className="font-semibold text-ink hover:text-app-accent"
                            >
                              {pub.content_title}
                            </Link>
                            <div className="mt-1 flex flex-wrap items-center gap-1.5">
                              <StatusBadge
                                tone="neutral"
                                label={PLATFORM_LABELS[pub.platform]}
                              />
                              <span className="text-xs text-muted">
                                {CONTENT_FORMAT_LABELS[pub.content_format] ??
                                  pub.content_format}
                              </span>
                            </div>
                          </td>

                          <td className="px-4 py-3.5 align-top text-xs text-muted tabular-nums">
                            <p>
                              Terbit:{" "}
                              {formatDateTimeInTimezone(
                                pub.published_at,
                                workspace.timezone,
                              )}
                            </p>
                            {latest ? (
                              <p className="mt-1 text-ink">
                                Manual ·{" "}
                                {formatDateTimeInTimezone(
                                  latest.observed_at,
                                  workspace.timezone,
                                )}
                              </p>
                            ) : (
                              <p className="mt-1">Belum ada snapshot</p>
                            )}
                          </td>

                          <td className="px-4 py-3.5 align-top text-right tabular-nums text-ink">
                            {formatNullableInteger(latest?.views)}
                          </td>
                          <td className="px-4 py-3.5 align-top text-right tabular-nums text-ink">
                            {formatNullableInteger(latest?.likes)}
                          </td>
                          <td className="px-4 py-3.5 align-top text-right tabular-nums text-ink">
                            {formatNullableInteger(latest?.comments)}
                          </td>
                          <td className="px-4 py-3.5 align-top text-right tabular-nums text-ink">
                            {formatNullableInteger(latest?.shares)}
                          </td>

                          <td className="px-4 py-3.5 align-top text-right">
                            <div className="flex flex-wrap justify-end gap-1.5">
                              {canEdit ? (
                                <Button
                                  variant="primary"
                                  size="sm"
                                  onClick={() => openRecordModal(pub)}
                                >
                                  + Catat metrik
                                </Button>
                              ) : null}
                              <Button
                                variant="secondary"
                                size="sm"
                                onClick={() => void openHistoryModal(pub)}
                              >
                                Riwayat ({pub.snapshot_count})
                              </Button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      )}

      {/* Record Manual Snapshot Dialog */}
      <ModalDialog
        open={recordingPub !== null}
        onClose={() => {
          if (!recording) setRecordingPub(null);
        }}
        title={
          recordingPub
            ? `Catat Metrik Manual — ${PLATFORM_LABELS[recordingPub.platform]}`
            : ""
        }
        description={
          recordingPub
            ? `Konten: ${recordingPub.content_title}. Kosongkan kolom jika angkanya tidak diketahui (disimpan sebagai belum ada data / —). Isi 0 hanya jika nilainya memang nol.`
            : ""
        }
      >
        <form onSubmit={handleRecordSubmit} className="space-y-4">
          {recordBanner ? (
            <AlertBanner tone="danger" message={recordBanner} />
          ) : null}

          <InputField
            label={`Waktu observasi (${workspace.timezone})`}
            type="datetime-local"
            required
            value={observedAtLocal}
            onChange={(e) => setObservedAtLocal(e.target.value)}
            hint="Waktu saat Anda membaca angka di aplikasi platform (tidak boleh di masa depan)."
            error={recordErrors.observed_at}
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <InputField
              label="Views (opsional)"
              type="number"
              min={0}
              step={1}
              value={viewsInput}
              onChange={(e) => setViewsInput(e.target.value)}
              placeholder="Kosong = belum ada data"
              error={recordErrors.views}
            />
            <InputField
              label="Likes (opsional)"
              type="number"
              min={0}
              step={1}
              value={likesInput}
              onChange={(e) => setLikesInput(e.target.value)}
              placeholder="Kosong = belum ada data"
              error={recordErrors.likes}
            />
            <InputField
              label="Komentar (opsional)"
              type="number"
              min={0}
              step={1}
              value={commentsInput}
              onChange={(e) => setCommentsInput(e.target.value)}
              placeholder="Kosong = belum ada data"
              error={recordErrors.comments}
            />
            <InputField
              label="Shares (opsional)"
              type="number"
              min={0}
              step={1}
              value={sharesInput}
              onChange={(e) => setSharesInput(e.target.value)}
              placeholder="Kosong = belum ada data"
              error={recordErrors.shares}
            />
          </div>

          <InputField
            label="Total watch time dalam detik (opsional)"
            type="number"
            min={0}
            step={1}
            value={watchTimeInput}
            onChange={(e) => setWatchTimeInput(e.target.value)}
            placeholder="Contoh: 3600 untuk 1 jam"
            error={recordErrors.watch_time_seconds}
          />

          <TextareaField
            label="Catatan observasi (opsional)"
            rows={2}
            maxLength={1000}
            value={notesInput}
            onChange={(e) => setNotesInput(e.target.value)}
            placeholder="Contoh: Cek 24 jam setelah tayang, retensi 3 detik pertama 68%."
            error={recordErrors.notes}
          />

          <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-4">
            <Button
              type="button"
              variant="secondary"
              size="md"
              disabled={recording}
              onClick={() => setRecordingPub(null)}
            >
              Batal
            </Button>
            <Button type="submit" variant="primary" size="md" disabled={recording}>
              {recording ? "Menyimpan..." : "Simpan snapshot manual"}
            </Button>
          </div>
        </form>
      </ModalDialog>

      {/* Snapshot History Dialog */}
      <ModalDialog
        open={historyPub !== null}
        onClose={() => setHistoryPub(null)}
        title={
          historyPub
            ? `Riwayat Metrik — ${historyPub.content_title} (${PLATFORM_LABELS[historyPub.platform]})`
            : ""
        }
        description={`Setiap baris adalah snapshot kumulatif yang dicatat secara manual (${workspace.timezone}).`}
        maxWidthClass="max-w-3xl"
      >
        {historyError ? (
          <AlertBanner tone="danger" message={historyError} />
        ) : historyLoading ? (
          <LoadingSkeleton rows={4} />
        ) : historySnapshots.length === 0 ? (
          <EmptyState
            title="Belum ada riwayat snapshot"
            description="Catat snapshot metrik manual pertama untuk publikasi ini."
            action={
              canEdit && historyPub ? (
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    const pub = historyPub;
                    setHistoryPub(null);
                    openRecordModal(pub);
                  }}
                >
                  + Catat metrik sekarang
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="overflow-x-auto rounded-[8px] border border-border">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-border bg-canvas text-xs font-semibold uppercase tracking-wider text-muted">
                  <th className="px-3.5 py-2.5">Waktu Observasi</th>
                  <th className="px-3.5 py-2.5">Sumber</th>
                  <th className="px-3.5 py-2.5 text-right">Views</th>
                  <th className="px-3.5 py-2.5 text-right">Likes</th>
                  <th className="px-3.5 py-2.5 text-right">Komentar</th>
                  <th className="px-3.5 py-2.5 text-right">Shares</th>
                  <th className="px-3.5 py-2.5 text-right">Watch Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border tabular-nums">
                {historySnapshots.map((snap) => (
                  <tr key={snap.id}>
                    <td className="px-3.5 py-2.5 text-xs text-ink whitespace-nowrap">
                      {formatDateTimeInTimezone(snap.observed_at, workspace.timezone)}
                      {snap.notes ? (
                        <p className="mt-0.5 text-[11px] text-muted whitespace-normal">
                          {snap.notes}
                        </p>
                      ) : null}
                    </td>
                    <td className="px-3.5 py-2.5 text-xs">
                      <StatusBadge tone="neutral" label="Manual" />
                    </td>
                    <td className="px-3.5 py-2.5 text-right text-ink">
                      {formatNullableInteger(snap.views)}
                    </td>
                    <td className="px-3.5 py-2.5 text-right text-ink">
                      {formatNullableInteger(snap.likes)}
                    </td>
                    <td className="px-3.5 py-2.5 text-right text-ink">
                      {formatNullableInteger(snap.comments)}
                    </td>
                    <td className="px-3.5 py-2.5 text-right text-ink">
                      {formatNullableInteger(snap.shares)}
                    </td>
                    <td className="px-3.5 py-2.5 text-right text-ink whitespace-nowrap">
                      {formatNullableWatchTime(snap.watch_time_seconds)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </ModalDialog>
    </div>
  );
}
