"use client";

import Link from "next/link";
import { useEffect, useId, useState } from "react";

import { AlertBanner } from "@/components/ui/alert";
import { Button, buttonClasses } from "@/components/ui/button";
import {
  ExternalLinkIcon,
  FileTextIcon,
  PenLineIcon,
  PlusIcon,
  XIcon,
} from "@/components/ui/icons";
import { PlatformTag } from "@/features/calendar/platform-badge";
import { getAssetFileUrl, listPublicationMetrics } from "@/lib/api/client";
import {
  ApiClientError,
  type MetricSnapshot,
  type PublicationAnalyticsItem,
  type WorkspaceSummary,
} from "@/lib/api/types";
import {
  CONTENT_FORMAT_LABELS,
  formatDateTimeInTimezone,
} from "@/lib/production-meta";

import { SinglePublicationSparkChart } from "./analytics-charts";
import {
  ANALYTICS_METRIC_OPTIONS,
  formatNullableInteger,
  formatNullableWatchTime,
  formatSignedDelta,
  isSafeHttpUrl,
  type AnalyticsMetricKey,
} from "./analytics-utils";

interface PublicationAnalyticsDrawerProps {
  workspace: WorkspaceSummary;
  publication: PublicationAnalyticsItem;
  canEdit: boolean;
  refreshToken: number;
  onClose: () => void;
  onRecordNew: (publication: PublicationAnalyticsItem) => void;
  onEditSnapshot: (
    publication: PublicationAnalyticsItem,
    snapshot: MetricSnapshot,
  ) => void;
}

export function PublicationAnalyticsDrawer({
  workspace,
  publication,
  canEdit,
  refreshToken,
  onClose,
  onRecordNew,
  onEditSnapshot,
}: PublicationAnalyticsDrawerProps) {
  const titleId = useId();
  const [snapshots, setSnapshots] = useState<MetricSnapshot[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [chartMetric, setChartMetric] = useState<AnalyticsMetricKey>("views");

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  useEffect(() => {
    const controller = new AbortController();
    void listPublicationMetrics(
      workspace.id,
      publication.publication_id,
      controller.signal,
    )
      .then((list) => {
        if (!controller.signal.aborted) {
          setSnapshots(list);
          setError(null);
        }
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          setError(
            err instanceof ApiClientError
              ? err.message
              : "Gagal memuat riwayat snapshot publikasi.",
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [workspace.id, publication.publication_id, refreshToken]);

  const latest = snapshots[0] ?? publication.latest_snapshot;
  const previous = snapshots[1] ?? publication.previous_snapshot ?? null;

  const thumbnailUrl = publication.thumbnail_asset_id
    ? getAssetFileUrl(workspace.id, publication.thumbnail_asset_id, false)
    : null;

  const safeLiveUrl = isSafeHttpUrl(publication.published_url)
    ? publication.published_url!
    : null;

  const kpiItems: Array<{
    key: AnalyticsMetricKey;
    label: string;
    value: string;
    delta: string | null;
  }> = [
    {
      key: "views",
      label: "Penayangan",
      value: formatNullableInteger(latest?.views),
      delta:
        latest?.views !== null &&
        latest?.views !== undefined &&
        previous?.views !== null &&
        previous?.views !== undefined
          ? formatSignedDelta(latest.views - previous.views, "views")
          : null,
    },
    {
      key: "likes",
      label: "Suka",
      value: formatNullableInteger(latest?.likes),
      delta:
        latest?.likes !== null &&
        latest?.likes !== undefined &&
        previous?.likes !== null &&
        previous?.likes !== undefined
          ? formatSignedDelta(latest.likes - previous.likes, "likes")
          : null,
    },
    {
      key: "comments",
      label: "Komentar",
      value: formatNullableInteger(latest?.comments),
      delta:
        latest?.comments !== null &&
        latest?.comments !== undefined &&
        previous?.comments !== null &&
        previous?.comments !== undefined
          ? formatSignedDelta(latest.comments - previous.comments, "comments")
          : null,
    },
    {
      key: "shares",
      label: "Dibagikan",
      value: formatNullableInteger(latest?.shares),
      delta:
        latest?.shares !== null &&
        latest?.shares !== undefined &&
        previous?.shares !== null &&
        previous?.shares !== undefined
          ? formatSignedDelta(latest.shares - previous.shares, "shares")
          : null,
    },
    {
      key: "watch_time_seconds",
      label: "Waktu tonton",
      value: formatNullableWatchTime(latest?.watch_time_seconds),
      delta:
        latest?.watch_time_seconds !== null &&
        latest?.watch_time_seconds !== undefined &&
        previous?.watch_time_seconds !== null &&
        previous?.watch_time_seconds !== undefined
          ? formatSignedDelta(
              latest.watch_time_seconds - previous.watch_time_seconds,
              "watch_time_seconds",
            )
          : null,
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-ink/40 backdrop-blur-[1px]"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="flex h-full w-full max-w-xl flex-col border-l border-border bg-surface shadow-[0_12px_40px_rgba(20,23,25,0.2)]"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-border px-5 py-4">
          <div className="flex min-w-0 items-start gap-3">
            {thumbnailUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={thumbnailUrl}
                alt={publication.content_title}
                className="h-12 w-12 shrink-0 rounded-[8px] border border-border object-cover"
              />
            ) : null}
            <div className="min-w-0 space-y-1">
              <h2
                id={titleId}
                className="text-base font-semibold leading-snug text-ink"
              >
                {publication.content_title}
              </h2>
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                <PlatformTag platform={publication.platform} compact />
                <span>
                  {CONTENT_FORMAT_LABELS[publication.content_format] ??
                    publication.content_format}
                </span>
                {publication.published_at ? (
                  <span className="tabular-nums">
                    · Terbit{" "}
                    {formatDateTimeInTimezone(
                      publication.published_at,
                      workspace.timezone,
                    )}
                  </span>
                ) : null}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup detail analitik"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] text-muted hover:bg-canvas hover:text-ink cursor-pointer"
          >
            <XIcon className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
          {/* Quick links & action */}
          <div className="flex flex-wrap items-center gap-2">
            {canEdit ? (
              <Button
                variant="primary"
                size="sm"
                onClick={() => onRecordNew(publication)}
              >
                <PlusIcon className="h-4 w-4" />
                Catat snapshot
              </Button>
            ) : null}
            <Link
              href={`/app/${workspace.id}/content/${publication.content_id}`}
              className={buttonClasses("secondary", "sm")}
            >
              Detail konten
            </Link>
            <Link
              href={`/app/${workspace.id}/scripts/${publication.content_id}`}
              className={buttonClasses("ghost", "sm")}
            >
              <FileTextIcon className="h-4 w-4" />
              Naskah
            </Link>
            {safeLiveUrl ? (
              <a
                href={safeLiveUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={buttonClasses("ghost", "sm")}
              >
                <ExternalLinkIcon className="h-3.5 w-3.5" />
                Tautan terbit
              </a>
            ) : null}
          </div>

          {/* Latest KPI summary */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {kpiItems.map((item) => (
              <div
                key={item.key}
                className="rounded-[10px] border border-border bg-canvas/50 px-3 py-2.5"
              >
                <p className="text-[11px] font-medium text-muted">{item.label}</p>
                <p className="mt-1 text-lg font-semibold text-ink tabular-nums">
                  {item.value}
                </p>
                {item.delta ? (
                  <p className="mt-0.5 text-[11px] text-muted tabular-nums">
                    {item.delta} vs sblmnya
                  </p>
                ) : null}
              </div>
            ))}
          </div>

          {/* Single-publication chart */}
          <section className="space-y-2.5 rounded-[10px] border border-border bg-surface p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">
                Riwayat grafik publikasi
              </h3>
              <div className="flex flex-wrap gap-1">
                {ANALYTICS_METRIC_OPTIONS.map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setChartMetric(opt.key)}
                    className={`rounded-[6px] px-2 py-0.5 text-[11px] font-medium cursor-pointer ${
                      chartMetric === opt.key
                        ? "bg-app-accent/10 text-app-accent"
                        : "text-muted hover:text-ink"
                    }`}
                  >
                    {opt.shortLabel}
                  </button>
                ))}
              </div>
            </div>

            {loading ? (
              <p className="py-6 text-center text-xs text-muted">
                Memuat grafik riwayat...
              </p>
            ) : (
              <SinglePublicationSparkChart
                snapshots={snapshots}
                metricKey={chartMetric}
                timezone={workspace.timezone}
              />
            )}
          </section>

          {/* Snapshot timeline table */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">
                Riwayat snapshot manual ({snapshots.length})
              </h3>
            </div>

            {error ? <AlertBanner tone="danger" message={error} /> : null}

            {loading ? (
              <p className="py-4 text-xs text-muted">Memuat riwayat snapshot...</p>
            ) : snapshots.length === 0 ? (
              <p className="rounded-[10px] border border-dashed border-border bg-canvas/50 px-4 py-6 text-center text-xs text-muted">
                Belum ada snapshot metrik untuk publikasi ini.
              </p>
            ) : (
              <ul className="space-y-2">
                {snapshots.map((snap, idx) => (
                  <li
                    key={snap.id}
                    className="rounded-[10px] border border-border bg-surface px-3.5 py-3 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-ink tabular-nums">
                          {formatDateTimeInTimezone(
                            snap.observed_at,
                            workspace.timezone,
                          )}
                        </span>
                        <span className="rounded bg-canvas px-1.5 py-0.5 text-[10px] font-medium text-muted ring-1 ring-border">
                          Manual
                        </span>
                        {idx === 0 ? (
                          <span className="rounded bg-app-accent/10 px-1.5 py-0.5 text-[10px] font-medium text-app-accent">
                            Terbaru
                          </span>
                        ) : null}
                      </div>

                      {canEdit ? (
                        <button
                          type="button"
                          onClick={() => onEditSnapshot(publication, snap)}
                          className="inline-flex shrink-0 items-center gap-1 rounded-[6px] px-2 py-1 text-[11px] font-medium text-muted hover:bg-canvas hover:text-ink cursor-pointer"
                        >
                          <PenLineIcon className="h-3 w-3" />
                          Koreksi
                        </button>
                      ) : null}
                    </div>

                    <dl className="mt-2.5 grid grid-cols-2 gap-x-4 gap-y-1.5 tabular-nums sm:grid-cols-5">
                      <div>
                        <dt className="text-[10.5px] text-muted">Penayangan</dt>
                        <dd className="font-medium text-ink">
                          {formatNullableInteger(snap.views)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[10.5px] text-muted">Suka</dt>
                        <dd className="font-medium text-ink">
                          {formatNullableInteger(snap.likes)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[10.5px] text-muted">Komentar</dt>
                        <dd className="font-medium text-ink">
                          {formatNullableInteger(snap.comments)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[10.5px] text-muted">Dibagikan</dt>
                        <dd className="font-medium text-ink">
                          {formatNullableInteger(snap.shares)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[10.5px] text-muted">Waktu tonton</dt>
                        <dd className="font-medium text-ink">
                          {formatNullableWatchTime(snap.watch_time_seconds)}
                        </dd>
                      </div>
                    </dl>

                    {snap.notes ? (
                      <p className="mt-2 rounded-[6px] bg-canvas/70 px-2.5 py-1.5 text-[11.5px] text-muted">
                        {snap.notes}
                      </p>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </aside>
    </div>
  );
}
