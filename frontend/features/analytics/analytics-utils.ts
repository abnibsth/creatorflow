import type {
  AnalyticsData,
  AnalyticsDateScope,
  AnalyticsHistoryItem,
  AnalyticsMetricDelta,
  AnalyticsSeriesPoint,
  MetricSnapshot,
  Platform,
  PublicationAnalyticsItem,
} from "@/lib/api/types";
import { PLATFORM_LABELS } from "@/lib/production-meta";

export type AnalyticsMetricKey =
  | "views"
  | "likes"
  | "comments"
  | "shares"
  | "watch_time_seconds";

export const ANALYTICS_METRIC_OPTIONS: ReadonlyArray<{
  key: AnalyticsMetricKey;
  label: string;
  shortLabel: string;
}> = [
  { key: "views", label: "Penayangan", shortLabel: "Penayangan" },
  { key: "likes", label: "Suka", shortLabel: "Suka" },
  { key: "comments", label: "Komentar", shortLabel: "Komentar" },
  { key: "shares", label: "Dibagikan", shortLabel: "Dibagikan" },
  { key: "watch_time_seconds", label: "Waktu tonton", shortLabel: "Waktu tonton" },
];

export const ANALYTICS_METRIC_LABELS: Record<AnalyticsMetricKey, string> = {
  views: "Penayangan",
  likes: "Suka",
  comments: "Komentar",
  shares: "Dibagikan",
  watch_time_seconds: "Waktu tonton",
};

export function formatNullableInteger(value: number | null | undefined): string {
  if (value === null || value === undefined) {
    return "—";
  }
  return value.toLocaleString("id-ID");
}

export function formatCompactAxisValue(
  value: number,
  metricKey: AnalyticsMetricKey,
): string {
  if (metricKey === "watch_time_seconds") {
    if (value >= 3600) {
      const h = value / 3600;
      return `${Number.isInteger(h) ? h : h.toFixed(1)}j`;
    }
    if (value >= 60) {
      return `${Math.round(value / 60)}m`;
    }
    return `${Math.round(value)}d`;
  }
  if (value >= 1_000_000) {
    const m = value / 1_000_000;
    return `${m >= 10 ? Math.round(m) : m.toFixed(1).replace(/\.0$/, "")}jt`;
  }
  if (value >= 1_000) {
    const k = value / 1_000;
    return `${k >= 10 ? Math.round(k) : k.toFixed(1).replace(/\.0$/, "")}rb`;
  }
  return String(Math.round(value));
}

export function formatNullableWatchTime(seconds: number | null | undefined): string {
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

export function formatMetricValue(
  value: number | null | undefined,
  metricKey: AnalyticsMetricKey,
): string {
  if (metricKey === "watch_time_seconds") {
    return formatNullableWatchTime(value);
  }
  return formatNullableInteger(value);
}

export function formatSignedDelta(
  delta: number,
  metricKey: AnalyticsMetricKey,
): string {
  if (delta === 0) {
    return metricKey === "watch_time_seconds" ? "0 dtk" : "0";
  }
  const sign = delta > 0 ? "+" : "−";
  const abs = Math.abs(delta);
  if (metricKey === "watch_time_seconds") {
    return `${sign}${formatNullableWatchTime(abs)}`;
  }
  return `${sign}${abs.toLocaleString("id-ID")}`;
}

export function describeMetricDelta(
  delta: AnalyticsMetricDelta | undefined,
  metricKey: AnalyticsMetricKey,
): {
  hasComparison: boolean;
  tone: "positive" | "negative" | "neutral";
  primaryLabel: string;
  secondaryLabel: string;
} {
  if (!delta || delta.comparable_count === 0 || delta.delta === null) {
    return {
      hasComparison: false,
      tone: "neutral",
      primaryLabel: "",
      secondaryLabel: "",
    };
  }

  const tone =
    delta.delta > 0 ? "positive" : delta.delta < 0 ? "negative" : "neutral";
  const absText = formatSignedDelta(delta.delta, metricKey);

  const primaryLabel =
    delta.percent_change !== null
      ? `${delta.percent_change > 0 ? "+" : delta.percent_change < 0 ? "−" : ""}${Math.abs(delta.percent_change).toLocaleString("id-ID", { maximumFractionDigits: 1 })}%`
      : absText;

  const coverage =
    delta.comparable_count < delta.total_reported_count
      ? ` (${delta.comparable_count}/${delta.total_reported_count} pub.)`
      : "";

  const secondaryLabel =
    delta.percent_change !== null
      ? `${absText} ${delta.comparison_label}${coverage}`
      : `${delta.comparison_label}${coverage}`;

  return {
    hasComparison: true,
    tone,
    primaryLabel,
    secondaryLabel,
  };
}

export function getSeriesMetricValue(
  point: AnalyticsSeriesPoint,
  metricKey: AnalyticsMetricKey,
): { value: number | null; covered: number } {
  switch (metricKey) {
    case "views":
      return { value: point.views_total, covered: point.covered_views };
    case "likes":
      return { value: point.likes_total, covered: point.covered_likes };
    case "comments":
      return { value: point.comments_total, covered: point.covered_comments };
    case "shares":
      return { value: point.shares_total, covered: point.covered_shares };
    case "watch_time_seconds":
      return {
        value: point.watch_time_seconds_total,
        covered: point.covered_watch_time,
      };
  }
}

export function getSnapshotMetricValue(
  snap: MetricSnapshot | null | undefined,
  metricKey: AnalyticsMetricKey,
): number | null {
  if (!snap) return null;
  switch (metricKey) {
    case "views":
      return snap.views;
    case "likes":
      return snap.likes;
    case "comments":
      return snap.comments;
    case "shares":
      return snap.shares;
    case "watch_time_seconds":
      return snap.watch_time_seconds;
  }
}

export function formatShortDateKey(dateKey: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!match) return dateKey;
  const dt = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(dt);
}

export function getDateRangePresetBounds(
  days: number,
  timezone: string,
): { from: string; to: string } {
  const now = new Date();
  const fmt = new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: timezone || "Asia/Jakarta",
  });
  const toStr = fmt.format(now);
  const start = new Date(now.getTime() - (days - 1) * 86_400_000);
  const fromStr = fmt.format(start);
  return { from: fromStr, to: toStr };
}

export function parseOptionalNonNegInt(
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

export function isSafeHttpUrl(raw: string | null | undefined): boolean {
  if (!raw) return false;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export const PLATFORM_CHART_COLORS: Record<Platform, string> = {
  tiktok: "#141719",
  youtube_shorts: "#087AB7",
  instagram_reels: "#A3C418",
};

function escapeCsvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) {
    return "";
  }
  const str = String(value);
  // Mitigate CSV formula injection for spreadsheet apps.
  const neutralized = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(neutralized)) {
    return `"${neutralized.replace(/"/g, '""')}"`;
  }
  return neutralized;
}

function triggerCsvDownload(filename: string, rows: Array<Array<string | number | null | undefined>>) {
  const csv = "\uFEFF" + rows.map((row) => row.map(escapeCsvCell).join(",")).join("\r\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportPublicationsCsv(
  workspaceName: string,
  analytics: AnalyticsData,
  publications: PublicationAnalyticsItem[],
  dateScope: AnalyticsDateScope,
) {
  const scopeTag = dateScope === "observed_at" ? "tanggal-pencatatan" : "tanggal-terbit";
  const slug = workspaceName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "workspace";

  const rows: Array<Array<string | number | null | undefined>> = [
    [
      "Judul Konten",
      "Platform",
      "Format",
      "Tanggal Terbit (UTC)",
      "Terakhir Diperbarui (UTC)",
      "Sumber",
      "Penayangan",
      "Suka",
      "Komentar",
      "Dibagikan",
      "Waktu Tonton (detik)",
      "Total Pencatatan",
      "URL Publikasi",
    ],
    ...publications.map((pub) => [
      pub.content_title,
      PLATFORM_LABELS[pub.platform],
      pub.content_format,
      pub.published_at ?? "",
      pub.latest_snapshot?.observed_at ?? "",
      pub.latest_snapshot?.source ?? "",
      pub.latest_snapshot?.views ?? null,
      pub.latest_snapshot?.likes ?? null,
      pub.latest_snapshot?.comments ?? null,
      pub.latest_snapshot?.shares ?? null,
      pub.latest_snapshot?.watch_time_seconds ?? null,
      pub.snapshot_count,
      pub.published_url ?? "",
    ]),
  ];

  const suffix =
    analytics.from || analytics.to
      ? `_${analytics.from || "awal"}_${analytics.to || "kini"}`
      : "";
  triggerCsvDownload(`creatorflow-analitik-${slug}-${scopeTag}${suffix}.csv`, rows);
}

export function exportHistoryCsv(
  workspaceName: string,
  history: AnalyticsHistoryItem[],
) {
  const slug = workspaceName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "workspace";

  const rows: Array<Array<string | number | null | undefined>> = [
    [
      "Waktu Pencatatan (UTC)",
      "Judul Konten",
      "Platform",
      "Sumber",
      "Penayangan",
      "Selisih Penayangan",
      "Suka",
      "Selisih Suka",
      "Komentar",
      "Dibagikan",
      "Waktu Tonton (detik)",
      "Catatan",
    ],
    ...history.map((row) => [
      row.observed_at,
      row.content_title,
      PLATFORM_LABELS[row.platform],
      row.source,
      row.views ?? null,
      row.delta_views ?? null,
      row.likes ?? null,
      row.delta_likes ?? null,
      row.comments ?? null,
      row.shares ?? null,
      row.watch_time_seconds ?? null,
      row.notes ?? "",
    ]),
  ];

  triggerCsvDownload(`creatorflow-riwayat-metrik-${slug}.csv`, rows);
}
