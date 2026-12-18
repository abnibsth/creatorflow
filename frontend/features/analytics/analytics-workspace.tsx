"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { AlertBanner } from "@/components/ui/alert";
import { Button, buttonClasses } from "@/components/ui/button";
import {
  ArrowDownIcon,
  ArrowUpIcon,
  CalendarIcon,
  ClockIcon,
  DownloadIcon,
  EyeIcon,
  HeartIcon,
  HistoryIcon,
  InfoIcon,
  MessageSquareIcon,
  PenLineIcon,
  PlusIcon,
  SearchIcon,
  Share2Icon,
  TrendingDownIcon,
  TrendingUpIcon,
  TrophyIcon,
  XIcon,
} from "@/components/ui/icons";
import { ErrorState } from "@/components/ui/state-panel";
import { PlatformTag } from "@/features/calendar/platform-badge";
import {
  getAssetFileUrl,
  getWorkspaceAnalytics,
  listAnalyticsHistory,
} from "@/lib/api/client";
import {
  ApiClientError,
  type AnalyticsData,
  type AnalyticsDateScope,
  type AnalyticsHistoryItem,
  type ApiMeta,
  type MetricSnapshot,
  type Platform,
  type PublicationAnalyticsItem,
  type PublishedOptionItem,
  type WorkspaceSummary,
} from "@/lib/api/types";
import {
  CONTENT_FORMAT_LABELS,
  PLATFORM_LABELS,
  PLATFORM_OPTIONS,
  formatDateTimeInTimezone,
  formatShortDateInTimezone,
} from "@/lib/production-meta";

import {
  PerformanceLineChart,
  PlatformComparisonSection,
} from "./analytics-charts";
import {
  ANALYTICS_METRIC_LABELS,
  ANALYTICS_METRIC_OPTIONS,
  describeMetricDelta,
  exportHistoryCsv,
  exportPublicationsCsv,
  formatMetricValue,
  formatNullableInteger,
  formatNullableWatchTime,
  formatSignedDelta,
  getDateRangePresetBounds,
  getSnapshotMetricValue,
  type AnalyticsMetricKey,
} from "./analytics-utils";
import { MetricRecordModal } from "./metric-record-modal";
import { PublicationAnalyticsDrawer } from "./publication-analytics-drawer";

type AnalyticsTabKey = "overview" | "content" | "history";
type DatePresetKey = "all" | "7d" | "30d" | "90d" | "custom";
type SortField =
  | "published_at"
  | "views"
  | "likes"
  | "comments"
  | "shares"
  | "observed_at";

const DATE_PRESETS: ReadonlyArray<{ key: DatePresetKey; label: string }> = [
  { key: "all", label: "Semua" },
  { key: "7d", label: "7 hari" },
  { key: "30d", label: "30 hari" },
  { key: "90d", label: "90 hari" },
  { key: "custom", label: "Kustom" },
];

const HISTORY_PER_PAGE = 25;

interface AnalyticsWorkspaceProps {
  workspace: WorkspaceSummary;
  initialAnalytics: AnalyticsData;
}

function DataSourceIndicator({ sourceNote }: { sourceNote: string }) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onOutside = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };
    const onEsc = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("mousedown", onOutside);
    window.addEventListener("keydown", onEsc);
    return () => {
      window.removeEventListener("mousedown", onOutside);
      window.removeEventListener("keydown", onEsc);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative inline-flex items-center">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => setOpen(false)}
        aria-expanded={open}
        aria-describedby={open ? "analytics-source-tooltip" : undefined}
        className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-border bg-surface px-2.5 text-xs font-medium text-muted transition-colors hover:border-ink/30 hover:text-ink cursor-pointer"
      >
        <InfoIcon className="h-3.5 w-3.5 text-app-accent" />
        <span>Data manual</span>
      </button>

      {open ? (
        <div
          id="analytics-source-tooltip"
          role="tooltip"
          className="absolute top-10 left-0 z-30 w-72 rounded-[10px] border border-border bg-surface p-3 text-xs leading-relaxed text-muted shadow-[0_10px_28px_rgba(20,23,25,0.14)] sm:left-auto sm:right-0"
        >
          <p className="font-semibold text-ink">Sumber data: Catatan Manual</p>
          <p className="mt-1">{sourceNote}</p>
          <p className="mt-1.5 border-t border-border/80 pt-1.5 text-[11px]">
            Integrasi otomatis resmi (TikTok, YouTube, Instagram) belum diaktifkan pada workspace ini.
          </p>
        </div>
      ) : null}
    </div>
  );
}

function AnalyticsSkeleton() {
  return (
    <div role="status" aria-label="Memuat analitik" className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {Array.from({ length: 5 }).map((_, i) => (
          <div
            key={i}
            className="rounded-[12px] border border-border bg-surface p-4"
          >
            <div className="h-3 w-20 animate-pulse rounded bg-border/60" />
            <div className="mt-3 h-7 w-24 animate-pulse rounded bg-border/60" />
            <div className="mt-2 h-3 w-28 animate-pulse rounded bg-border/40" />
          </div>
        ))}
      </div>
      <div className="h-64 animate-pulse rounded-[12px] border border-border bg-surface" />
    </div>
  );
}

function ContentThumb({
  workspaceId,
  assetId,
  title,
}: {
  workspaceId: string;
  assetId?: string | null;
  title: string;
}) {
  const [errored, setErrored] = useState(false);
  if (!assetId || errored) {
    return null;
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={getAssetFileUrl(workspaceId, assetId, false)}
      alt={title}
      loading="lazy"
      onError={() => setErrored(true)}
      className="h-10 w-10 shrink-0 rounded-[7px] border border-border object-cover"
    />
  );
}

export function AnalyticsWorkspace({
  workspace,
  initialAnalytics,
}: AnalyticsWorkspaceProps) {
  const canEdit = workspace.role === "owner" || workspace.role === "editor";

  const [activeTab, setActiveTab] = useState<AnalyticsTabKey>("overview");
  const [data, setData] = useState<AnalyticsData>(initialAnalytics);
  const [chartMetric, setChartMetric] = useState<AnalyticsMetricKey>("views");
  const [topMetric, setTopMetric] = useState<AnalyticsMetricKey>("views");

  // Filters
  const [platformFilter, setPlatformFilter] = useState<Platform | "">("");
  const [dateScope, setDateScope] = useState<AnalyticsDateScope>("published_at");
  const [datePreset, setDatePreset] = useState<DatePresetKey>("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [appliedFrom, setAppliedFrom] = useState("");
  const [appliedTo, setAppliedTo] = useState("");

  // Content table search & sort
  const [tableQuery, setTableQuery] = useState("");
  const [sortField, setSortField] = useState<SortField>("published_at");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");

  // History tab state
  const [historyItems, setHistoryItems] = useState<AnalyticsHistoryItem[]>([]);
  const [historyMeta, setHistoryMeta] = useState<ApiMeta>({
    page: 1,
    per_page: HISTORY_PER_PAGE,
    total: 0,
  });
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [historyPage, setHistoryPage] = useState(1);

  // Loading & feedback
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    tone: "success" | "danger";
    message: string;
  } | null>(null);

  // Record / Edit Modal & Publication Detail Drawer
  const [recordModal, setRecordModal] = useState<{
    open: boolean;
    sessionKey: number;
    initialPublicationId: string | null;
    editingSnapshot: {
      publication: PublishedOptionItem;
      snapshot: MetricSnapshot;
    } | null;
  }>({
    open: false,
    sessionKey: 0,
    initialPublicationId: null,
    editingSnapshot: null,
  });

  const [drawerPubId, setDrawerPubId] = useState<string | null>(null);
  const [drawerRefreshToken, setDrawerRefreshToken] = useState(0);

  const analyticsAbortRef = useRef<AbortController | null>(null);
  const historyAbortRef = useRef<AbortController | null>(null);

  const publishedOptions = useMemo<PublishedOptionItem[]>(() => {
    if (data.published_options && data.published_options.length > 0) {
      return data.published_options;
    }
    return data.publications.map((pub) => ({
      publication_id: pub.publication_id,
      content_id: pub.content_id,
      content_title: pub.content_title,
      platform: pub.platform,
      published_at: pub.published_at,
    }));
  }, [data.published_options, data.publications]);

  const drawerPub = useMemo(
    () =>
      drawerPubId
        ? data.publications.find((p) => p.publication_id === drawerPubId) ?? null
        : null,
    [data.publications, drawerPubId],
  );

  const fetchAnalytics = useCallback(
    async (next: {
      platform: Platform | "";
      dateScope: AnalyticsDateScope;
      from: string;
      to: string;
    }) => {
      analyticsAbortRef.current?.abort();
      const controller = new AbortController();
      analyticsAbortRef.current = controller;

      setLoading(true);
      setLoadError(null);
      try {
        const updated = await getWorkspaceAnalytics(
          workspace.id,
          {
            platform: next.platform || undefined,
            date_scope: next.dateScope,
            from: next.from || undefined,
            to: next.to || undefined,
          },
          controller.signal,
        );
        if (controller.signal.aborted) return;
        setData(updated);
      } catch (err) {
        if (controller.signal.aborted) return;
        setLoadError(
          err instanceof ApiClientError
            ? err.message
            : "Gagal memuat data analitik.",
        );
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    },
    [workspace.id],
  );

  const fetchHistory = useCallback(
    async (next: {
      platform: Platform | "";
      from: string;
      to: string;
      page: number;
    }) => {
      historyAbortRef.current?.abort();
      const controller = new AbortController();
      historyAbortRef.current = controller;

      setHistoryLoading(true);
      setHistoryError(null);
      try {
        const res = await listAnalyticsHistory(
          workspace.id,
          {
            platform: next.platform || undefined,
            from: next.from || undefined,
            to: next.to || undefined,
            page: next.page,
            per_page: HISTORY_PER_PAGE,
          },
          controller.signal,
        );
        if (controller.signal.aborted) return;
        setHistoryItems(res.data);
        setHistoryMeta(res.meta);
      } catch (err) {
        if (controller.signal.aborted) return;
        setHistoryError(
          err instanceof ApiClientError
            ? err.message
            : "Gagal memuat riwayat metrik.",
        );
      } finally {
        if (!controller.signal.aborted) {
          setHistoryLoading(false);
        }
      }
    },
    [workspace.id],
  );

  useEffect(() => {
    return () => {
      analyticsAbortRef.current?.abort();
      historyAbortRef.current?.abort();
    };
  }, []);

  const applyFilters = (next: {
    platform: Platform | "";
    dateScope: AnalyticsDateScope;
    from: string;
    to: string;
    preset: DatePresetKey;
  }) => {
    setPlatformFilter(next.platform);
    setDateScope(next.dateScope);
    setDatePreset(next.preset);
    setFromDate(next.from);
    setToDate(next.to);
    setAppliedFrom(next.from);
    setAppliedTo(next.to);
    setHistoryPage(1);

    void fetchAnalytics({
      platform: next.platform,
      dateScope: next.dateScope,
      from: next.from,
      to: next.to,
    });

    if (activeTab === "history") {
      void fetchHistory({
        platform: next.platform,
        from: next.from,
        to: next.to,
        page: 1,
      });
    }
  };

  const handlePresetClick = (preset: DatePresetKey) => {
    if (preset === "custom") {
      setDatePreset("custom");
      return;
    }
    if (preset === "all") {
      applyFilters({
        platform: platformFilter,
        dateScope,
        from: "",
        to: "",
        preset: "all",
      });
      return;
    }
    const days = preset === "7d" ? 7 : preset === "30d" ? 30 : 90;
    const bounds = getDateRangePresetBounds(days, workspace.timezone);
    applyFilters({
      platform: platformFilter,
      dateScope,
      from: bounds.from,
      to: bounds.to,
      preset,
    });
  };

  const handleTabSwitch = (nextTab: AnalyticsTabKey) => {
    setActiveTab(nextTab);
    if (nextTab === "history") {
      void fetchHistory({
        platform: platformFilter,
        from: appliedFrom,
        to: appliedTo,
        page: historyPage,
      });
    }
  };

  const handleResetFilters = () => {
    setTableQuery("");
    applyFilters({
      platform: "",
      dateScope: "published_at",
      from: "",
      to: "",
      preset: "all",
    });
  };

  const openRecordNew = (publicationId?: string | null) => {
    setRecordModal((prev) => ({
      open: true,
      sessionKey: prev.sessionKey + 1,
      initialPublicationId: publicationId ?? null,
      editingSnapshot: null,
    }));
  };

  const openEditSnapshot = (
    publication: PublishedOptionItem,
    snapshot: MetricSnapshot,
  ) => {
    setRecordModal((prev) => ({
      open: true,
      sessionKey: prev.sessionKey + 1,
      initialPublicationId: publication.publication_id,
      editingSnapshot: { publication, snapshot },
    }));
  };

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir((prev) => (prev === "desc" ? "asc" : "desc"));
    } else {
      setSortField(field);
      setSortDir("desc");
    }
  };

  const filteredAndSortedPubs = useMemo(() => {
    const q = tableQuery.trim().toLowerCase();
    const list = q
      ? data.publications.filter(
          (p) =>
            p.content_title.toLowerCase().includes(q) ||
            PLATFORM_LABELS[p.platform].toLowerCase().includes(q),
        )
      : [...data.publications];

    list.sort((a, b) => {
      const dir = sortDir === "asc" ? 1 : -1;
      const numVal = (val: number | null | undefined) => {
        if (val === null || val === undefined) return Number.NEGATIVE_INFINITY;
        return val;
      };
      const timeVal = (iso: string | null | undefined) => {
        if (!iso) return 0;
        const ms = new Date(iso).getTime();
        return Number.isNaN(ms) ? 0 : ms;
      };

      switch (sortField) {
        case "views":
          return (
            (numVal(a.latest_snapshot?.views) -
              numVal(b.latest_snapshot?.views)) *
            dir
          );
        case "likes":
          return (
            (numVal(a.latest_snapshot?.likes) -
              numVal(b.latest_snapshot?.likes)) *
            dir
          );
        case "comments":
          return (
            (numVal(a.latest_snapshot?.comments) -
              numVal(b.latest_snapshot?.comments)) *
            dir
          );
        case "shares":
          return (
            (numVal(a.latest_snapshot?.shares) -
              numVal(b.latest_snapshot?.shares)) *
            dir
          );
        case "observed_at":
          return (
            (timeVal(a.latest_snapshot?.observed_at) -
              timeVal(b.latest_snapshot?.observed_at)) *
            dir
          );
        default:
          return (timeVal(a.published_at) - timeVal(b.published_at)) * dir;
      }
    });

    return list;
  }, [data.publications, tableQuery, sortField, sortDir]);

  const topPerformers = useMemo(() => {
    return data.publications
      .map((pub) => ({
        pub,
        val: getSnapshotMetricValue(pub.latest_snapshot, topMetric),
      }))
      .filter(
        (entry): entry is { pub: PublicationAnalyticsItem; val: number } =>
          entry.val !== null,
      )
      .sort((a, b) => b.val - a.val)
      .slice(0, 5);
  }, [data.publications, topMetric]);

  const hasFilter =
    platformFilter !== "" ||
    appliedFrom !== "" ||
    appliedTo !== "" ||
    dateScope !== "published_at";
  const totalPublishedWorkspace =
    data.summary.total_published_workspace ?? data.summary.publications_count;
  const hasAnyPublished = totalPublishedWorkspace > 0;
  const hasAnyMetrics = data.summary.publications_with_metrics > 0;
  const historyTotalPages = Math.max(
    1,
    Math.ceil(historyMeta.total / (historyMeta.per_page || HISTORY_PER_PAGE)),
  );

  const kpiCards = [
    {
      key: "views" as const,
      label: "Penayangan",
      icon: EyeIcon,
      value: formatNullableInteger(data.summary.views_total),
      reported: data.summary.reported_counts.views,
      delta: describeMetricDelta(data.summary.deltas?.views, "views"),
    },
    {
      key: "likes" as const,
      label: "Suka",
      icon: HeartIcon,
      value: formatNullableInteger(data.summary.likes_total),
      reported: data.summary.reported_counts.likes,
      delta: describeMetricDelta(data.summary.deltas?.likes, "likes"),
    },
    {
      key: "comments" as const,
      label: "Komentar",
      icon: MessageSquareIcon,
      value: formatNullableInteger(data.summary.comments_total),
      reported: data.summary.reported_counts.comments,
      delta: describeMetricDelta(data.summary.deltas?.comments, "comments"),
    },
    {
      key: "shares" as const,
      label: "Dibagikan",
      icon: Share2Icon,
      value: formatNullableInteger(data.summary.shares_total),
      reported: data.summary.reported_counts.shares,
      delta: describeMetricDelta(data.summary.deltas?.shares, "shares"),
    },
    {
      key: "watch_time_seconds" as const,
      label: "Waktu tonton",
      icon: ClockIcon,
      value: formatNullableWatchTime(data.summary.watch_time_seconds_total),
      reported: data.summary.reported_counts.watch_time_seconds,
      delta: describeMetricDelta(
        data.summary.deltas?.watch_time_seconds,
        "watch_time_seconds",
      ),
    },
  ];

  const handleExport = () => {
    if (activeTab === "history") {
      exportHistoryCsv(workspace.name, historyItems);
    } else {
      exportPublicationsCsv(
        workspace.name,
        data,
        filteredAndSortedPubs,
        dateScope,
      );
    }
  };

  const canExport =
    activeTab === "history"
      ? historyItems.length > 0
      : filteredAndSortedPubs.length > 0;

  const reportingScopeLabel = useMemo(() => {
    const scopeWord =
      dateScope === "observed_at" ? "tanggal observasi" : "tanggal terbit";
    const rangeWord =
      appliedFrom && appliedTo
        ? `${appliedFrom} s.d. ${appliedTo}`
        : appliedFrom
          ? `mulai ${appliedFrom}`
          : appliedTo
            ? `hingga ${appliedTo}`
            : "semua waktu";
    const platformWord = platformFilter
      ? ` · ${PLATFORM_LABELS[platformFilter]}`
      : " · semua platform";
    return `Cakupan laporan: ${scopeWord} (${rangeWord})${platformWord} · Zona waktu ${workspace.timezone}`;
  }, [dateScope, appliedFrom, appliedTo, platformFilter, workspace.timezone]);

  const sortIcon = (field: SortField) => {
    if (sortField !== field) return null;
    return sortDir === "desc" ? (
      <ArrowDownIcon className="h-3 w-3 shrink-0" />
    ) : (
      <ArrowUpIcon className="h-3 w-3 shrink-0" />
    );
  };

  return (
    <div className="space-y-5">
      {/* 1. Compact Header */}
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-[28px] font-semibold tracking-tight text-ink leading-tight sm:text-[30px]">
              Analitik
            </h1>
            <DataSourceIndicator sourceNote={data.source_note} />
          </div>
          <p className="mt-0.5 text-[14px] text-muted">
            Pantau performa publikasi lintas platform berdasarkan catatan metrik aktual.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            disabled={!canExport}
            onClick={handleExport}
          >
            <DownloadIcon className="h-4 w-4" />
            Ekspor CSV
          </Button>
          {canEdit ? (
            <Button
              variant="primary"
              size="sm"
              disabled={!hasAnyPublished}
              onClick={() => openRecordNew(null)}
            >
              <PlusIcon className="h-4 w-4" />
              Catat metrik
            </Button>
          ) : null}
        </div>
      </header>

      {feedback ? (
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <AlertBanner tone={feedback.tone} message={feedback.message} />
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Tutup notifikasi"
            className="mt-2 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[7px] text-muted hover:bg-canvas hover:text-ink cursor-pointer"
          >
            <XIcon className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : null}

      {/* 2. View Tabs & Compact Filter Toolbar */}
      <div className="space-y-3 border-b border-border/80 pb-3">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          {/* 3 Main Views */}
          <div
            role="tablist"
            aria-label="Tampilan analitik"
            className="flex items-center gap-1 overflow-x-auto pb-0.5 lg:pb-0"
          >
            {[
              { key: "overview" as const, label: "Ringkasan" },
              { key: "content" as const, label: "Performa Konten" },
              { key: "history" as const, label: "Riwayat Metrik" },
            ].map((tab) => {
              const active = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => handleTabSwitch(tab.key)}
                  className={`inline-flex min-h-8 shrink-0 items-center gap-1.5 rounded-[8px] px-3 text-[13px] font-medium transition-colors cursor-pointer ${
                    active
                      ? "bg-app-accent/10 text-app-accent"
                      : "text-muted hover:bg-surface hover:text-ink"
                  }`}
                >
                  {tab.key === "history" ? (
                    <HistoryIcon className="h-3.5 w-3.5" />
                  ) : null}
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Filters */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Platform filter */}
            <label htmlFor="analytics-platform-select" className="sr-only">
              Filter platform
            </label>
            <select
              id="analytics-platform-select"
              value={platformFilter}
              disabled={loading}
              onChange={(e) =>
                applyFilters({
                  platform: e.target.value as Platform | "",
                  dateScope,
                  from: appliedFrom,
                  to: appliedTo,
                  preset: datePreset,
                })
              }
              className="min-h-8 rounded-[8px] border border-border bg-surface px-2.5 text-[12.5px] font-medium text-ink focus:border-app-accent focus:outline-none cursor-pointer"
            >
              <option value="">Semua platform</option>
              {PLATFORM_OPTIONS.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </select>

            {/* Date scope switch */}
            {activeTab !== "history" ? (
              <div
                role="group"
                aria-label="Cakupan tanggal"
                className="inline-flex rounded-[8px] border border-border bg-surface p-0.5 text-[12px]"
              >
                <button
                  type="button"
                  aria-pressed={dateScope === "published_at"}
                  onClick={() =>
                    applyFilters({
                      platform: platformFilter,
                      dateScope: "published_at",
                      from: appliedFrom,
                      to: appliedTo,
                      preset: datePreset,
                    })
                  }
                  className={`rounded-[6px] px-2 py-1 font-medium transition-colors cursor-pointer ${
                    dateScope === "published_at"
                      ? "bg-app-accent/10 text-app-accent"
                      : "text-muted hover:text-ink"
                  }`}
                >
                  Tgl terbit
                </button>
                <button
                  type="button"
                  aria-pressed={dateScope === "observed_at"}
                  onClick={() =>
                    applyFilters({
                      platform: platformFilter,
                      dateScope: "observed_at",
                      from: appliedFrom,
                      to: appliedTo,
                      preset: datePreset,
                    })
                  }
                  className={`rounded-[6px] px-2 py-1 font-medium transition-colors cursor-pointer ${
                    dateScope === "observed_at"
                      ? "bg-app-accent/10 text-app-accent"
                      : "text-muted hover:text-ink"
                  }`}
                >
                  Tgl observasi
                </button>
              </div>
            ) : null}

            {/* Preset range pills */}
            <div
              role="group"
              aria-label="Rentang waktu"
              className="inline-flex rounded-[8px] border border-border bg-surface p-0.5 text-[12px]"
            >
              {DATE_PRESETS.map((preset) => (
                <button
                  key={preset.key}
                  type="button"
                  aria-pressed={datePreset === preset.key}
                  onClick={() => handlePresetClick(preset.key)}
                  className={`rounded-[6px] px-2 py-1 font-medium transition-colors cursor-pointer ${
                    datePreset === preset.key
                      ? "bg-app-accent/10 text-app-accent"
                      : "text-muted hover:text-ink"
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            {hasFilter ? (
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex min-h-8 items-center gap-1 rounded-[8px] px-2 text-xs font-medium text-muted hover:bg-surface hover:text-ink cursor-pointer"
              >
                <XIcon className="h-3.5 w-3.5" />
                Hapus filter
              </button>
            ) : null}
          </div>
        </div>

        {/* Custom date inputs row */}
        {datePreset === "custom" ? (
          <div className="flex flex-wrap items-end gap-2 pt-1">
            <div>
              <label
                htmlFor="analytics-custom-from"
                className="block text-[11px] font-medium text-muted"
              >
                Dari ({dateScope === "observed_at" ? "observasi" : "terbit"})
              </label>
              <input
                id="analytics-custom-from"
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="mt-1 min-h-8 rounded-[8px] border border-border bg-surface px-2.5 text-xs text-ink focus:border-app-accent focus:outline-none"
              />
            </div>
            <div>
              <label
                htmlFor="analytics-custom-to"
                className="block text-[11px] font-medium text-muted"
              >
                Sampai
              </label>
              <input
                id="analytics-custom-to"
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="mt-1 min-h-8 rounded-[8px] border border-border bg-surface px-2.5 text-xs text-ink focus:border-app-accent focus:outline-none"
              />
            </div>
            <Button
              variant="secondary"
              size="sm"
              disabled={loading}
              onClick={() =>
                applyFilters({
                  platform: platformFilter,
                  dateScope,
                  from: fromDate.trim(),
                  to: toDate.trim(),
                  preset: "custom",
                })
              }
            >
              Terapkan rentang
            </Button>
          </div>
        ) : null}

        <p className="text-[11.5px] text-muted">{reportingScopeLabel}</p>
      </div>

      {/* Main Content Area */}
      {loadError ? (
        <ErrorState
          title="Gagal memuat analitik"
          message={loadError}
          onRetry={() =>
            void fetchAnalytics({
              platform: platformFilter,
              dateScope,
              from: appliedFrom,
              to: appliedTo,
            })
          }
        />
      ) : loading ? (
        <AnalyticsSkeleton />
      ) : !hasAnyPublished ? (
        /* Empty Workspace — Zero Published Content */
        <div className="flex flex-col items-center justify-center rounded-[12px] border border-dashed border-border bg-surface px-6 py-14 text-center">
          <div className="flex h-11 w-11 items-center justify-center rounded-[10px] border border-border bg-canvas text-ink">
            <CalendarIcon className="h-5 w-5" />
          </div>
          <h2 className="mt-4 text-base font-semibold text-ink">
            Belum ada konten yang terbit
          </h2>
          <p className="mt-1 max-w-md text-sm text-muted">
            Konfirmasi publikasi pertamamu di Kalender atau Produksi agar kamu bisa mulai mencatat dan memantau metrik performa di sini.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Link
              href={`/app/${workspace.id}/calendar`}
              className={buttonClasses("primary", "sm")}
            >
              Buka Kalender
            </Link>
            <Link
              href={`/app/${workspace.id}/content`}
              className={buttonClasses("secondary", "sm")}
            >
              Buka Produksi
            </Link>
          </div>
        </div>
      ) : activeTab === "history" ? (
        /* VIEW 3: Riwayat Metrik */
        <section aria-label="Riwayat snapshot metrik" className="space-y-3">
          {historyError ? (
            <ErrorState
              title="Gagal memuat riwayat metrik"
              message={historyError}
              onRetry={() =>
                void fetchHistory({
                  platform: platformFilter,
                  from: appliedFrom,
                  to: appliedTo,
                  page: historyPage,
                })
              }
            />
          ) : historyLoading ? (
            <AnalyticsSkeleton />
          ) : historyItems.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-[12px] border border-border bg-surface px-6 py-12 text-center">
              <HistoryIcon className="h-5 w-5 text-muted" />
              <h2 className="mt-2.5 text-sm font-semibold text-ink">
                {hasFilter
                  ? "Tidak ada riwayat pada filter ini"
                  : "Belum ada snapshot metrik yang dicatat"}
              </h2>
              <p className="mt-1 max-w-sm text-xs text-muted">
                {hasFilter
                  ? "Coba perluas rentang tanggal atau pilih semua platform."
                  : "Catat performa pertama untuk salah satu publikasi terbit agar riwayat observasi tersimpan di sini."}
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                {hasFilter ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={handleResetFilters}
                  >
                    Hapus filter
                  </Button>
                ) : null}
                {canEdit ? (
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => openRecordNew(null)}
                  >
                    <PlusIcon className="h-4 w-4" />
                    Catat metrik
                  </Button>
                ) : null}
              </div>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-[12px] border border-border bg-surface">
              <table className="w-full min-w-[780px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-border bg-canvas/70 text-xs font-medium text-muted">
                    <th className="px-4 py-2.5">Waktu observasi</th>
                    <th className="px-3 py-2.5">Konten &amp; Platform</th>
                    <th className="px-3 py-2.5 text-right">Penayangan</th>
                    <th className="px-3 py-2.5 text-right">Suka</th>
                    <th className="px-3 py-2.5 text-right">Komentar</th>
                    <th className="px-3 py-2.5 text-right">Dibagikan</th>
                    <th className="px-3 py-2.5 text-right">Waktu tonton</th>
                    <th className="px-3 py-2.5">Catatan</th>
                    <th className="px-4 py-2.5 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/80 tabular-nums">
                  {historyItems.map((row) => (
                    <tr key={row.id} className="hover:bg-canvas/50">
                      <td className="px-4 py-3 text-xs whitespace-nowrap">
                        <p className="font-medium text-ink">
                          {formatDateTimeInTimezone(
                            row.observed_at,
                            workspace.timezone,
                          )}
                        </p>
                        <p className="mt-0.5 text-[11px] text-muted">Manual</p>
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <ContentThumb
                            workspaceId={workspace.id}
                            assetId={row.thumbnail_asset_id}
                            title={row.content_title}
                          />
                          <div className="min-w-0">
                            <p className="max-w-[210px] truncate text-[13px] font-medium text-ink">
                              {row.content_title}
                            </p>
                            <div className="mt-0.5">
                              <PlatformTag platform={row.platform} compact />
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3 text-right">
                        <p className="font-medium text-ink">
                          {formatNullableInteger(row.views)}
                        </p>
                        {row.delta_views !== null ? (
                          <p
                            className={`text-[11px] ${
                              row.delta_views > 0
                                ? "text-success"
                                : row.delta_views < 0
                                  ? "text-danger"
                                  : "text-muted"
                            }`}
                          >
                            {formatSignedDelta(row.delta_views, "views")}
                          </p>
                        ) : null}
                      </td>
                      <td className="px-3 py-3 text-right">
                        <p className="text-ink">
                          {formatNullableInteger(row.likes)}
                        </p>
                        {row.delta_likes !== null ? (
                          <p
                            className={`text-[11px] ${
                              row.delta_likes > 0
                                ? "text-success"
                                : row.delta_likes < 0
                                  ? "text-danger"
                                  : "text-muted"
                            }`}
                          >
                            {formatSignedDelta(row.delta_likes, "likes")}
                          </p>
                        ) : null}
                      </td>
                      <td className="px-3 py-3 text-right text-ink">
                        {formatNullableInteger(row.comments)}
                      </td>
                      <td className="px-3 py-3 text-right text-ink">
                        {formatNullableInteger(row.shares)}
                      </td>
                      <td className="px-3 py-3 text-right text-xs text-ink whitespace-nowrap">
                        {formatNullableWatchTime(row.watch_time_seconds)}
                      </td>
                      <td className="max-w-[180px] truncate px-3 py-3 text-xs text-muted">
                        {row.notes ?? "—"}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        {canEdit ? (
                          <button
                            type="button"
                            onClick={() =>
                              openEditSnapshot(
                                {
                                  publication_id: row.publication_id,
                                  content_id: row.content_id,
                                  content_title: row.content_title,
                                  platform: row.platform,
                                  published_at: null,
                                },
                                {
                                  id: row.id,
                                  workspace_id: workspace.id,
                                  publication_id: row.publication_id,
                                  source: row.source,
                                  observed_at: row.observed_at,
                                  views: row.views,
                                  likes: row.likes,
                                  comments: row.comments,
                                  shares: row.shares,
                                  watch_time_seconds: row.watch_time_seconds,
                                  notes: row.notes,
                                  created_by: "",
                                  created_at: row.created_at,
                                  updated_at: row.updated_at,
                                },
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-[7px] px-2 py-1 text-xs font-medium text-muted hover:bg-canvas hover:text-ink cursor-pointer"
                          >
                            <PenLineIcon className="h-3.5 w-3.5" />
                            Koreksi
                          </button>
                        ) : (
                          "—"
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {historyTotalPages > 1 ? (
            <div className="flex items-center justify-between pt-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={historyPage <= 1 || historyLoading}
                onClick={() => {
                  const nextPage = Math.max(1, historyPage - 1);
                  setHistoryPage(nextPage);
                  void fetchHistory({
                    platform: platformFilter,
                    from: appliedFrom,
                    to: appliedTo,
                    page: nextPage,
                  });
                }}
              >
                Sebelumnya
              </Button>
              <span className="text-xs text-muted tabular-nums">
                Halaman {historyPage} dari {historyTotalPages} · {historyMeta.total} snapshot
              </span>
              <Button
                variant="secondary"
                size="sm"
                disabled={historyPage >= historyTotalPages || historyLoading}
                onClick={() => {
                  const nextPage = Math.min(historyTotalPages, historyPage + 1);
                  setHistoryPage(nextPage);
                  void fetchHistory({
                    platform: platformFilter,
                    from: appliedFrom,
                    to: appliedTo,
                    page: nextPage,
                  });
                }}
              >
                Berikutnya
              </Button>
            </div>
          ) : null}
        </section>
      ) : data.publications.length === 0 && hasFilter ? (
        /* Filtered Empty State */
        <div className="flex flex-col items-center justify-center rounded-[12px] border border-border bg-surface px-6 py-12 text-center">
          <SearchIcon className="h-5 w-5 text-muted" />
          <h2 className="mt-2.5 text-sm font-semibold text-ink">
            Tidak ada publikasi pada filter ini
          </h2>
          <p className="mt-1 max-w-sm text-xs text-muted">
            Coba ubah platform, cakupan tanggal ({dateScope === "observed_at" ? "tanggal observasi" : "tanggal terbit"}), atau perluas rentang waktu.
          </p>
          <div className="mt-4">
            <Button variant="secondary" size="sm" onClick={handleResetFilters}>
              Hapus filter
            </Button>
          </div>
        </div>
      ) : activeTab === "overview" ? (
        /* VIEW 1: Ringkasan */
        <div className="space-y-5">
          {/* Prompt banner only when published content exists but zero metrics recorded yet */}
          {!hasAnyMetrics && canEdit ? (
            <div className="flex flex-col gap-3 rounded-[12px] border border-app-accent/25 bg-app-accent/[0.045] px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-semibold text-ink">
                  {data.summary.publications_count} publikasi terbit belum memiliki catatan metrik
                </p>
                <p className="mt-0.5 text-xs text-muted">
                  Tambahkan snapshot performa manual pertamamu agar grafik dan perbandingan platform mulai terbentuk.
                </p>
              </div>
              <Button
                variant="primary"
                size="sm"
                onClick={() => openRecordNew(data.publications[0]?.publication_id ?? null)}
              >
                <PlusIcon className="h-4 w-4" />
                Catat metrik pertama
              </Button>
            </div>
          ) : null}

          {/* 5 KPI Cards */}
          <section
            aria-label="Ringkasan metrik utama"
            className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5"
          >
            {kpiCards.map((card) => {
              const Icon = card.icon;
              return (
                <button
                  key={card.key}
                  type="button"
                  onClick={() => setChartMetric(card.key)}
                  className={`flex flex-col justify-between rounded-[12px] border bg-surface p-4 text-left transition-colors cursor-pointer ${
                    chartMetric === card.key
                      ? "border-app-accent/60 ring-1 ring-app-accent/15"
                      : "border-border hover:border-ink/25"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[12.5px] font-medium text-muted">
                      {card.label}
                    </span>
                    <Icon className="h-[18px] w-[18px] text-muted" />
                  </div>

                  <p className="mt-2.5 text-2xl font-semibold tracking-tight text-ink tabular-nums">
                    {card.value}
                  </p>

                  <div className="mt-2 space-y-1">
                    {card.delta.hasComparison ? (
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        <span
                          className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 font-semibold tabular-nums ${
                            card.delta.tone === "positive"
                              ? "bg-success/10 text-success"
                              : card.delta.tone === "negative"
                                ? "bg-danger/10 text-danger"
                                : "bg-canvas text-muted"
                          }`}
                        >
                          {card.delta.tone === "positive" ? (
                            <TrendingUpIcon className="h-3 w-3" />
                          ) : card.delta.tone === "negative" ? (
                            <TrendingDownIcon className="h-3 w-3" />
                          ) : null}
                          {card.delta.primaryLabel}
                        </span>
                        <span className="text-muted">
                          {card.delta.secondaryLabel}
                        </span>
                      </div>
                    ) : (
                      <p className="text-[11px] text-muted tabular-nums">
                        {card.reported > 0
                          ? `Dari ${card.reported} publikasi tercatat`
                          : "Belum ada data"}
                      </p>
                    )}
                  </div>
                </button>
              );
            })}
          </section>

          {/* Performance Line Chart */}
          <PerformanceLineChart
            series={data.series ?? []}
            metricKey={chartMetric}
            onMetricChange={setChartMetric}
            truncated={data.series_truncated}
          />

          {/* Platform Performance & Top Performing Split */}
          <div className="grid gap-5 xl:grid-cols-[1.45fr_1fr] xl:items-start">
            <PlatformComparisonSection
              byPlatform={data.by_platform}
              selectedPlatform={platformFilter}
              onSelectPlatform={(next) =>
                applyFilters({
                  platform: next,
                  dateScope,
                  from: appliedFrom,
                  to: appliedTo,
                  preset: datePreset,
                })
              }
            />

            {/* Top Performing Preview */}
            <section className="rounded-[12px] border border-border bg-surface p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <TrophyIcon className="h-[18px] w-[18px] text-ink" />
                  <h2 className="text-[15px] font-semibold text-ink sm:text-[16px]">
                    Konten teratas
                  </h2>
                </div>
                <select
                  aria-label="Urutkan konten teratas berdasarkan metrik"
                  value={topMetric}
                  onChange={(e) =>
                    setTopMetric(e.target.value as AnalyticsMetricKey)
                  }
                  className="min-h-8 rounded-[7px] border border-border bg-canvas px-2 text-xs font-medium text-ink focus:border-app-accent focus:outline-none cursor-pointer"
                >
                  {ANALYTICS_METRIC_OPTIONS.map((opt) => (
                    <option key={opt.key} value={opt.key}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              {topPerformers.length === 0 ? (
                <p className="mt-4 rounded-[8px] border border-dashed border-border bg-canvas/50 px-3 py-6 text-center text-xs text-muted">
                  Belum ada catatan {ANALYTICS_METRIC_LABELS[topMetric].toLowerCase()} untuk dibandingkan.
                </p>
              ) : (
                <ul className="mt-3 divide-y divide-border/70">
                  {topPerformers.map(({ pub, val }, idx) => (
                    <li key={pub.publication_id}>
                      <button
                        type="button"
                        onClick={() => setDrawerPubId(pub.publication_id)}
                        className="flex w-full items-center gap-3 py-2.5 text-left transition-colors hover:bg-canvas/60 cursor-pointer"
                      >
                        <span className="w-5 shrink-0 text-center text-xs font-semibold text-muted tabular-nums">
                          {idx + 1}
                        </span>
                        <ContentThumb
                          workspaceId={workspace.id}
                          assetId={pub.thumbnail_asset_id}
                          title={pub.content_title}
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[13px] font-medium text-ink">
                            {pub.content_title}
                          </p>
                          <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-muted">
                            <PlatformTag platform={pub.platform} compact />
                            <span>{formatShortDateInTimezone(pub.published_at, workspace.timezone)}</span>
                          </div>
                        </div>
                        <span className="shrink-0 text-sm font-semibold text-ink tabular-nums">
                          {formatMetricValue(val, topMetric)}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              {data.publications.length > 0 ? (
                <div className="mt-3 border-t border-border/70 pt-2.5">
                  <button
                    type="button"
                    onClick={() => setActiveTab("content")}
                    className="text-xs font-medium text-app-accent hover:underline cursor-pointer"
                  >
                    Lihat semua performa konten ({data.publications.length}) →
                  </button>
                </div>
              ) : null}
            </section>
          </div>
        </div>
      ) : (
        /* VIEW 2: Performa Konten */
        <div className="space-y-4">
          {/* Top 3 cards */}
          {topPerformers.length > 0 ? (
            <section
              aria-label="Tiga konten teratas"
              className="grid gap-3 md:grid-cols-3"
            >
              {topPerformers.slice(0, 3).map(({ pub, val }, idx) => (
                <button
                  key={pub.publication_id}
                  type="button"
                  onClick={() => setDrawerPubId(pub.publication_id)}
                  className="flex items-start gap-3 rounded-[12px] border border-border bg-surface p-3.5 text-left transition-colors hover:border-app-accent/50 cursor-pointer"
                >
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular-nums ${
                      idx === 0
                        ? "bg-lime text-ink"
                        : "bg-canvas text-muted ring-1 ring-border"
                    }`}
                  >
                    {idx + 1}
                  </span>
                  <ContentThumb
                    workspaceId={workspace.id}
                    assetId={pub.thumbnail_asset_id}
                    title={pub.content_title}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-semibold text-ink">
                      {pub.content_title}
                    </p>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      <PlatformTag platform={pub.platform} compact />
                      <span className="text-xs font-semibold text-app-accent tabular-nums">
                        {formatMetricValue(val, topMetric)}
                      </span>
                    </div>
                  </div>
                </button>
              ))}
            </section>
          ) : null}

          {/* Search & metric selector for top performers */}
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative min-w-0 flex-1 sm:max-w-sm">
              <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-muted" />
              <label htmlFor="analytics-content-search" className="sr-only">
                Cari konten terbit
              </label>
              <input
                id="analytics-content-search"
                type="text"
                value={tableQuery}
                onChange={(e) => setTableQuery(e.target.value)}
                placeholder="Cari judul konten atau platform..."
                className="block min-h-9 w-full rounded-[8px] border border-border bg-surface py-1.5 pr-3 pl-8 text-sm text-ink placeholder:text-muted/70 focus:border-app-accent focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-2 text-xs text-muted">
              <span>Urutkan teratas:</span>
              <select
                aria-label="Metrik unggulan"
                value={topMetric}
                onChange={(e) =>
                  setTopMetric(e.target.value as AnalyticsMetricKey)
                }
                className="min-h-8 rounded-[7px] border border-border bg-surface px-2 text-xs font-medium text-ink focus:border-app-accent focus:outline-none cursor-pointer"
              >
                {ANALYTICS_METRIC_OPTIONS.map((opt) => (
                  <option key={opt.key} value={opt.key}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Sortable content table */}
          {filteredAndSortedPubs.length === 0 ? (
            <p className="rounded-[10px] border border-border bg-surface py-10 text-center text-xs text-muted">
              Tidak ada konten terbit yang cocok dengan pencarian &ldquo;{tableQuery}&rdquo;.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-[12px] border border-border bg-surface">
              <table className="w-full min-w-[780px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-border bg-canvas/70 text-xs font-medium text-muted">
                    <th className="px-4 py-2.5">Konten &amp; Platform</th>
                    <th className="px-3 py-2.5">
                      <button
                        type="button"
                        onClick={() => handleSort("published_at")}
                        className="inline-flex items-center gap-1 hover:text-ink cursor-pointer"
                      >
                        Tgl terbit {sortIcon("published_at")}
                      </button>
                    </th>
                    <th className="px-3 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => handleSort("views")}
                        className="inline-flex items-center gap-1 hover:text-ink cursor-pointer"
                      >
                        Penayangan {sortIcon("views")}
                      </button>
                    </th>
                    <th className="px-3 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => handleSort("likes")}
                        className="inline-flex items-center gap-1 hover:text-ink cursor-pointer"
                      >
                        Suka {sortIcon("likes")}
                      </button>
                    </th>
                    <th className="px-3 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => handleSort("comments")}
                        className="inline-flex items-center gap-1 hover:text-ink cursor-pointer"
                      >
                        Komentar {sortIcon("comments")}
                      </button>
                    </th>
                    <th className="px-3 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => handleSort("shares")}
                        className="inline-flex items-center gap-1 hover:text-ink cursor-pointer"
                      >
                        Dibagikan {sortIcon("shares")}
                      </button>
                    </th>
                    <th className="px-3 py-2.5">
                      <button
                        type="button"
                        onClick={() => handleSort("observed_at")}
                        className="inline-flex items-center gap-1 hover:text-ink cursor-pointer"
                      >
                        Observasi terakhir {sortIcon("observed_at")}
                      </button>
                    </th>
                    <th className="px-4 py-2.5 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/80 tabular-nums">
                  {filteredAndSortedPubs.map((pub) => {
                    const latest = pub.latest_snapshot;
                    return (
                      <tr
                        key={pub.publication_id}
                        className="transition-colors hover:bg-canvas/55"
                      >
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            onClick={() => setDrawerPubId(pub.publication_id)}
                            className="flex min-w-0 items-center gap-2.5 text-left cursor-pointer"
                          >
                            <ContentThumb
                              workspaceId={workspace.id}
                              assetId={pub.thumbnail_asset_id}
                              title={pub.content_title}
                            />
                            <div className="min-w-0">
                              <p className="max-w-[230px] truncate text-[13px] font-semibold text-ink hover:text-app-accent">
                                {pub.content_title}
                              </p>
                              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                                <PlatformTag platform={pub.platform} compact />
                                <span className="text-[11px] text-muted">
                                  {CONTENT_FORMAT_LABELS[pub.content_format] ??
                                    pub.content_format}
                                </span>
                              </div>
                            </div>
                          </button>
                        </td>

                        <td className="px-3 py-3 text-xs text-muted whitespace-nowrap">
                          {formatShortDateInTimezone(
                            pub.published_at,
                            workspace.timezone,
                          )}
                        </td>

                        <td className="px-3 py-3 text-right font-medium text-ink">
                          {formatNullableInteger(latest?.views)}
                        </td>
                        <td className="px-3 py-3 text-right text-ink">
                          {formatNullableInteger(latest?.likes)}
                        </td>
                        <td className="px-3 py-3 text-right text-ink">
                          {formatNullableInteger(latest?.comments)}
                        </td>
                        <td className="px-3 py-3 text-right text-ink">
                          {formatNullableInteger(latest?.shares)}
                        </td>

                        <td className="px-3 py-3 text-xs text-muted whitespace-nowrap">
                          {latest ? (
                            <span>
                              {formatDateTimeInTimezone(
                                latest.observed_at,
                                workspace.timezone,
                              )}
                              <span className="ml-1 text-[11px]">
                                ({pub.snapshot_count})
                              </span>
                            </span>
                          ) : (
                            "Belum dicatat"
                          )}
                        </td>

                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            {canEdit ? (
                              <Button
                                variant="secondary"
                                size="sm"
                                onClick={() => openRecordNew(pub.publication_id)}
                              >
                                Catat
                              </Button>
                            ) : null}
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setDrawerPubId(pub.publication_id)}
                            >
                              Detail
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
        </div>
      )}

      {/* Manual Metric Record / Edit Modal */}
      {recordModal.open ? (
        <MetricRecordModal
          key={recordModal.sessionKey}
          open={recordModal.open}
          onClose={() =>
            setRecordModal((prev) => ({ ...prev, open: false }))
          }
          workspaceId={workspace.id}
          timezone={workspace.timezone}
          publishedOptions={publishedOptions}
          initialPublicationId={recordModal.initialPublicationId}
          editingSnapshot={recordModal.editingSnapshot}
          onSaved={(message) => {
            setFeedback({ tone: "success", message });
            setDrawerRefreshToken((t) => t + 1);
            void fetchAnalytics({
              platform: platformFilter,
              dateScope,
              from: appliedFrom,
              to: appliedTo,
            });
            if (activeTab === "history") {
              void fetchHistory({
                platform: platformFilter,
                from: appliedFrom,
                to: appliedTo,
                page: historyPage,
              });
            }
          }}
        />
      ) : null}

      {/* Publication Detail Slide-Over Drawer */}
      {drawerPub ? (
        <PublicationAnalyticsDrawer
          key={`${drawerPub.publication_id}-${drawerRefreshToken}`}
          workspace={workspace}
          publication={drawerPub}
          canEdit={canEdit}
          refreshToken={drawerRefreshToken}
          onClose={() => setDrawerPubId(null)}
          onRecordNew={(pub) => openRecordNew(pub.publication_id)}
          onEditSnapshot={(pub, snapshot) =>
            openEditSnapshot(
              {
                publication_id: pub.publication_id,
                content_id: pub.content_id,
                content_title: pub.content_title,
                platform: pub.platform,
                published_at: pub.published_at,
              },
              snapshot,
            )
          }
        />
      ) : null}
    </div>
  );
}
