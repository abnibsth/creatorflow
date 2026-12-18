"use client";

import { useState } from "react";

import { InfoIcon, TrendingUpIcon } from "@/components/ui/icons";
import type {
  AnalyticsSeriesPoint,
  MetricSnapshot,
  Platform,
  PlatformAnalyticsSummary,
} from "@/lib/api/types";
import { PLATFORM_LABELS } from "@/lib/production-meta";

import {
  ANALYTICS_METRIC_LABELS,
  ANALYTICS_METRIC_OPTIONS,
  PLATFORM_CHART_COLORS,
  formatCompactAxisValue,
  formatMetricValue,
  formatNullableInteger,
  formatNullableWatchTime,
  formatShortDateKey,
  getSeriesMetricValue,
  getSnapshotMetricValue,
  type AnalyticsMetricKey,
} from "./analytics-utils";
import { PlatformGlyph } from "@/features/calendar/platform-badge";

interface PerformanceLineChartProps {
  series: AnalyticsSeriesPoint[];
  metricKey: AnalyticsMetricKey;
  onMetricChange: (next: AnalyticsMetricKey) => void;
  truncated?: boolean;
}

export function PerformanceLineChart({
  series,
  metricKey,
  onMetricChange,
  truncated = false,
}: PerformanceLineChartProps) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  const validPoints = series
    .map((point) => {
      const { value, covered } = getSeriesMetricValue(point, metricKey);
      return { point, value, covered };
    })
    .filter(
      (item): item is { point: AnalyticsSeriesPoint; value: number; covered: number } =>
        item.value !== null && item.covered > 0,
    );

  const hasDatasetShift = validPoints.some((item) => item.point.dataset_changed);

  // Responsive SVG viewBox geometry
  const width = 760;
  const height = 248;
  const padLeft = 56;
  const padRight = 24;
  const padTop = 20;
  const padBottom = 38;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const values = validPoints.map((p) => p.value);
  const rawMax = values.length > 0 ? Math.max(...values) : 0;
  const rawMin = values.length > 0 ? Math.min(...values) : 0;
  const yMax = rawMax === 0 ? 10 : Math.ceil(rawMax * 1.12);
  const yMin = rawMin < 0 ? rawMin : 0;
  const ySpan = Math.max(1, yMax - yMin);

  const getX = (idx: number) => {
    if (validPoints.length <= 1) return padLeft + plotW / 2;
    return padLeft + (idx / (validPoints.length - 1)) * plotW;
  };
  const getY = (val: number) => padTop + plotH - ((val - yMin) / ySpan) * plotH;

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => yMin + ySpan * t);

  const linePath = validPoints
    .map((p, idx) => `${idx === 0 ? "M" : "L"} ${getX(idx).toFixed(1)} ${getY(p.value).toFixed(1)}`)
    .join(" ");

  const areaPath =
    validPoints.length >= 2
      ? `${linePath} L ${getX(validPoints.length - 1).toFixed(1)} ${(padTop + plotH).toFixed(1)} L ${getX(0).toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`
      : "";

  const activeItem =
    activeIndex !== null && activeIndex >= 0 && activeIndex < validPoints.length
      ? validPoints[activeIndex]
      : null;

  // Choose evenly spaced x-axis labels so dates never overlap.
  const labelIndices = new Set<number>();
  if (validPoints.length > 0) {
    const maxLabels = 7;
    const step = Math.max(1, Math.ceil((validPoints.length - 1) / (maxLabels - 1)));
    for (let i = 0; i < validPoints.length; i += step) {
      labelIndices.add(i);
    }
    labelIndices.add(validPoints.length - 1);
  }

  return (
    <section className="rounded-[12px] border border-border bg-surface p-4 sm:p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-[15px] font-semibold text-ink sm:text-[16px]">
              Perkembangan {ANALYTICS_METRIC_LABELS[metricKey]}
            </h2>
            {hasDatasetShift ? (
              <span
                title="Beberapa titik mencerminkan jumlah publikasi yang berbeda karena konten baru mulai tercatat."
                className="inline-flex items-center gap-1 rounded-full bg-lime/35 px-2 py-0.5 text-[11px] font-medium text-ink"
              >
                <InfoIcon className="h-3 w-3" />
                Cakupan berubah
              </span>
            ) : null}
          </div>
          <p className="mt-0.5 text-xs text-muted">
            Berdasarkan tanggal observasi manual nyata (total kumulatif terbaru per publikasi, tanpa interpolasi harian).
          </p>
        </div>

        {/* Metric selector pills */}
        <div
          role="tablist"
          aria-label="Pilih metrik grafik"
          className="flex items-center gap-1 overflow-x-auto pb-0.5 sm:pb-0"
        >
          {ANALYTICS_METRIC_OPTIONS.map((opt) => {
            const active = opt.key === metricKey;
            return (
              <button
                key={opt.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  onMetricChange(opt.key);
                  setActiveIndex(null);
                }}
                className={`min-h-8 shrink-0 rounded-[7px] px-2.5 text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? "bg-app-accent/10 text-app-accent"
                    : "text-muted hover:bg-canvas hover:text-ink"
                }`}
              >
                {opt.shortLabel}
              </button>
            );
          })}
        </div>
      </div>

      {truncated ? (
        <p className="mt-3 rounded-[8px] border border-warning/30 bg-warning/5 px-3 py-2 text-xs text-ink">
          Menampilkan 5.000 snapshot terbaru. Gunakan filter rentang tanggal untuk melihat histori lebih spesifik.
        </p>
      ) : null}

      <div className="mt-4">
        {validPoints.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-[10px] border border-dashed border-border bg-canvas/50 px-4 py-10 text-center">
            <TrendingUpIcon className="h-5 w-5 text-muted" />
            <p className="mt-2 text-sm font-medium text-ink">
              Belum ada data {ANALYTICS_METRIC_LABELS[metricKey].toLowerCase()} pada cakupan ini
            </p>
            <p className="mt-1 max-w-md text-xs text-muted">
              Catat snapshot metrik manual untuk melihat grafik perkembangan aktual dari waktu ke waktu.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {/* Interactive hover/focus readout bar */}
            <div className="flex min-h-[28px] flex-wrap items-center justify-between gap-2 rounded-[8px] bg-canvas/70 px-3 py-1.5 text-xs">
              {activeItem ? (
                <>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className="font-semibold text-ink tabular-nums">
                      {formatShortDateKey(activeItem.point.date)}
                    </span>
                    <span className="font-semibold text-app-accent tabular-nums">
                      {formatMetricValue(activeItem.value, metricKey)}
                    </span>
                    <span className="text-muted">
                      · Cakupan {activeItem.covered} publikasi ({activeItem.point.observed_publications_count} dicatat hari itu)
                    </span>
                  </div>
                  {activeItem.point.dataset_changed ? (
                    <span className="rounded bg-lime/45 px-1.5 py-0.5 text-[11px] font-medium text-ink">
                      Publikasi baru masuk cakupan
                    </span>
                  ) : null}
                </>
              ) : (
                <span className="text-muted">
                  {validPoints.length === 1
                    ? "Baru 1 tanggal observasi tercatat. Catat observasi berikutnya pada tanggal berbeda untuk menampilkan garis tren."
                    : `Menampilkan ${validPoints.length} tanggal observasi aktual. Arahkan kursor atau gunakan Tab pada titik data untuk detail.`}
                </span>
              )}
            </div>

            <div className="relative w-full overflow-x-auto">
              <svg
                viewBox={`0 0 ${width} ${height}`}
                className="h-[220px] w-full min-w-[460px] select-none sm:h-[248px]"
                role="img"
                aria-label={`Grafik garis ${ANALYTICS_METRIC_LABELS[metricKey]} dari ${validPoints.length} tanggal observasi manual`}
              >
                {/* Horizontal gridlines + Y ticks */}
                {yTicks.map((tick, idx) => {
                  const y = getY(tick);
                  return (
                    <g key={idx}>
                      <line
                        x1={padLeft}
                        x2={width - padRight}
                        y1={y}
                        y2={y}
                        stroke="#E5E7EB"
                        strokeDasharray={idx === 0 ? undefined : "3 4"}
                      />
                      <text
                        x={padLeft - 10}
                        y={y + 4}
                        textAnchor="end"
                        fill="#626A73"
                        fontSize="11"
                        className="tabular-nums"
                      >
                        {formatCompactAxisValue(tick, metricKey)}
                      </text>
                    </g>
                  );
                })}

                {/* Dataset change vertical reference hairlines */}
                {validPoints.map((item, idx) =>
                  item.point.dataset_changed ? (
                    <line
                      key={`shift-${item.point.date}`}
                      x1={getX(idx)}
                      x2={getX(idx)}
                      y1={padTop}
                      y2={padTop + plotH}
                      stroke="#956100"
                      strokeOpacity="0.35"
                      strokeDasharray="2 3"
                    />
                  ) : null,
                )}

                {/* Subtle filled area under line when >=2 points */}
                {areaPath ? (
                  <path d={areaPath} fill="#087AB7" fillOpacity="0.06" />
                ) : null}

                {/* Line connecting actual observation dates only */}
                {validPoints.length >= 2 ? (
                  <path
                    d={linePath}
                    fill="none"
                    stroke="#087AB7"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                ) : null}

                {/* X-axis date ticks */}
                {validPoints.map((item, idx) =>
                  labelIndices.has(idx) ? (
                    <text
                      key={`label-${item.point.date}`}
                      x={getX(idx)}
                      y={height - 12}
                      textAnchor={
                        validPoints.length === 1
                          ? "middle"
                          : idx === 0
                            ? "start"
                            : idx === validPoints.length - 1
                              ? "end"
                              : "middle"
                      }
                      fill="#626A73"
                      fontSize="11"
                      className="tabular-nums"
                    >
                      {formatShortDateKey(item.point.date)}
                    </text>
                  ) : null,
                )}

                {/* Interactive snapshot points */}
                {validPoints.map((item, idx) => {
                  const cx = getX(idx);
                  const cy = getY(item.value);
                  const isActive = activeIndex === idx;
                  return (
                    <g
                      key={item.point.date}
                      tabIndex={0}
                      role="button"
                      aria-label={`${formatShortDateKey(item.point.date)}: ${formatMetricValue(item.value, metricKey)}, cakupan ${item.covered} publikasi${item.point.dataset_changed ? ", cakupan publikasi berubah" : ""}`}
                      onMouseEnter={() => setActiveIndex(idx)}
                      onMouseLeave={() => setActiveIndex(null)}
                      onFocus={() => setActiveIndex(idx)}
                      onBlur={() => setActiveIndex(null)}
                      className="cursor-pointer outline-none"
                    >
                      <circle cx={cx} cy={cy} r={14} fill="transparent" />
                      {item.point.dataset_changed ? (
                        <circle
                          cx={cx}
                          cy={cy}
                          r={isActive ? 9 : 7}
                          fill="#D6F65B"
                          fillOpacity="0.85"
                        />
                      ) : null}
                      <circle
                        cx={cx}
                        cy={cy}
                        r={isActive ? 5.5 : 4}
                        fill={isActive ? "#065F8F" : "#087AB7"}
                        stroke="#FFFFFF"
                        strokeWidth="2"
                      />
                    </g>
                  );
                })}
              </svg>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

export function SinglePublicationSparkChart({
  snapshots,
  metricKey,
  timezone,
}: {
  snapshots: MetricSnapshot[];
  metricKey: AnalyticsMetricKey;
  timezone: string;
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const ascending = [...snapshots]
    .sort((a, b) => new Date(a.observed_at).getTime() - new Date(b.observed_at).getTime())
    .map((snap) => ({
      snap,
      value: getSnapshotMetricValue(snap, metricKey),
    }))
    .filter((item): item is { snap: MetricSnapshot; value: number } => item.value !== null);

  if (ascending.length === 0) {
    return (
      <p className="rounded-[8px] border border-dashed border-border bg-canvas/50 px-3 py-5 text-center text-xs text-muted">
        Belum ada catatan {ANALYTICS_METRIC_LABELS[metricKey].toLowerCase()} untuk publikasi ini.
      </p>
    );
  }

  const width = 460;
  const height = 132;
  const padL = 42;
  const padR = 16;
  const padT = 14;
  const padB = 26;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;
  const maxVal = Math.max(...ascending.map((p) => p.value));
  const yMax = maxVal === 0 ? 10 : Math.ceil(maxVal * 1.15);

  const xOf = (i: number) =>
    ascending.length <= 1 ? padL + plotW / 2 : padL + (i / (ascending.length - 1)) * plotW;
  const yOf = (v: number) => padT + plotH - (v / yMax) * plotH;

  const line = ascending
    .map((p, i) => `${i === 0 ? "M" : "L"} ${xOf(i).toFixed(1)} ${yOf(p.value).toFixed(1)}`)
    .join(" ");

  const formatObsDate = (iso: string) =>
    new Intl.DateTimeFormat("id-ID", {
      day: "numeric",
      month: "short",
      timeZone: timezone || "Asia/Jakarta",
    }).format(new Date(iso));

  const active = hoverIdx !== null ? ascending[hoverIdx] : null;

  return (
    <div className="space-y-1.5">
      <div className="flex min-h-[20px] items-center justify-between text-xs text-muted">
        <span>
          {active
            ? `${formatObsDate(active.snap.observed_at)}: ${formatMetricValue(active.value, metricKey)}`
            : ascending.length === 1
              ? "1 observasi tercatat (butuh ≥2 untuk garis tren)"
              : `${ascending.length} observasi kumulatif aktual`}
        </span>
      </div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-[132px] w-full select-none"
        role="img"
        aria-label={`Riwayat grafik ${ANALYTICS_METRIC_LABELS[metricKey]} publikasi`}
      >
        {[0, 0.5, 1].map((t, i) => {
          const val = yMax * t;
          const y = yOf(val);
          return (
            <g key={i}>
              <line
                x1={padL}
                x2={width - padR}
                y1={y}
                y2={y}
                stroke="#E5E7EB"
                strokeDasharray={i === 0 ? undefined : "2 3"}
              />
              <text
                x={padL - 8}
                y={y + 4}
                textAnchor="end"
                fill="#626A73"
                fontSize="10"
                className="tabular-nums"
              >
                {formatCompactAxisValue(val, metricKey)}
              </text>
            </g>
          );
        })}

        {ascending.length >= 2 ? (
          <path
            d={line}
            fill="none"
            stroke="#087AB7"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ) : null}

        {ascending.map((item, idx) => {
          const showLabel = idx === 0 || idx === ascending.length - 1;
          return (
            <g
              key={item.snap.id}
              onMouseEnter={() => setHoverIdx(idx)}
              onMouseLeave={() => setHoverIdx(null)}
              className="cursor-pointer"
            >
              {showLabel ? (
                <text
                  x={xOf(idx)}
                  y={height - 7}
                  textAnchor={
                    ascending.length === 1 ? "middle" : idx === 0 ? "start" : "end"
                  }
                  fill="#626A73"
                  fontSize="10"
                >
                  {formatObsDate(item.snap.observed_at)}
                </text>
              ) : null}
              <circle cx={xOf(idx)} cy={yOf(item.value)} r={10} fill="transparent" />
              <circle
                cx={xOf(idx)}
                cy={yOf(item.value)}
                r={hoverIdx === idx ? 5 : 3.5}
                fill="#087AB7"
                stroke="#FFFFFF"
                strokeWidth="1.5"
              />
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function PlatformComparisonSection({
  byPlatform,
  selectedPlatform,
  onSelectPlatform,
}: {
  byPlatform: PlatformAnalyticsSummary[];
  selectedPlatform: Platform | "";
  onSelectPlatform: (next: Platform | "") => void;
}) {
  const activeViewsTotal = byPlatform.reduce(
    (sum, row) => sum + (row.views_total ?? 0),
    0,
  );
  const platformsWithViews = byPlatform.filter(
    (row) => row.views_total !== null && row.views_total > 0,
  );
  const showDonut = activeViewsTotal > 0 && platformsWithViews.length > 0;
  const maxViews = Math.max(1, ...byPlatform.map((row) => row.views_total ?? 0));
  const hasWatchTime = byPlatform.some(
    (row) => row.watch_time_seconds_total !== null && row.watch_time_seconds_total !== undefined,
  );

  // Build SVG donut arcs strictly from actual non-zero views totals
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const donutSegments = showDonut
    ? byPlatform.reduce<
        Array<{ platform: Platform; pct: number; dashLen: number; offset: number }>
      >((acc, row) => {
        const val = row.views_total ?? 0;
        if (val <= 0) return acc;
        const prevUsed = acc.reduce((s, item) => s + item.dashLen, 0);
        const pct = (val / activeViewsTotal) * 100;
        const dashLen = (val / activeViewsTotal) * circumference;
        acc.push({
          platform: row.platform,
          pct,
          dashLen,
          offset: -prevUsed,
        });
        return acc;
      }, [])
    : [];

  return (
    <section className="rounded-[12px] border border-border bg-surface p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-[15px] font-semibold text-ink sm:text-[16px]">
            Performa per platform
          </h2>
          <p className="mt-0.5 text-xs text-muted">
            Penjumlahan snapshot terbaru tiap publikasi (bukan audiens unik lintas platform).
          </p>
        </div>
        {selectedPlatform ? (
          <button
            type="button"
            onClick={() => onSelectPlatform("")}
            className="text-xs font-medium text-app-accent hover:underline cursor-pointer"
          >
            Tampilkan semua platform
          </button>
        ) : null}
      </div>

      <div className={`mt-4 grid gap-5 ${showDonut ? "lg:grid-cols-[200px_1fr] lg:items-center" : ""}`}>
        {showDonut ? (
          <div className="flex flex-col items-center justify-center gap-3">
            <div className="relative h-32 w-32">
              <svg viewBox="0 0 132 132" className="h-full w-full -rotate-90" role="img" aria-label="Distribusi penayangan tercatat per platform">
                <circle
                  cx="66"
                  cy="66"
                  r={radius}
                  fill="none"
                  stroke="#E5E7EB"
                  strokeWidth="16"
                />
                {donutSegments.map((seg) => (
                  <circle
                    key={seg.platform}
                    cx="66"
                    cy="66"
                    r={radius}
                    fill="none"
                    stroke={PLATFORM_CHART_COLORS[seg.platform]}
                    strokeWidth="16"
                    strokeDasharray={`${seg.dashLen} ${circumference - seg.dashLen}`}
                    strokeDashoffset={seg.offset}
                  />
                ))}
              </svg>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-[11px] text-muted">Penayangan</span>
                <span className="text-sm font-semibold text-ink tabular-nums">
                  {activeViewsTotal.toLocaleString("id-ID")}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap justify-center gap-x-3 gap-y-1 text-[11px] text-muted">
              {donutSegments.map((seg) => (
                <span key={seg.platform} className="inline-flex items-center gap-1.5">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: PLATFORM_CHART_COLORS[seg.platform] }}
                  />
                  <span>
                    {PLATFORM_LABELS[seg.platform]} {Math.round(seg.pct)}%
                  </span>
                </span>
              ))}
            </div>
          </div>
        ) : null}

        {/* Platform comparison table */}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[540px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-border text-xs font-medium text-muted">
                <th className="py-2 pr-3">Platform</th>
                <th className="px-2 py-2 text-right">Terbit</th>
                <th className="px-2 py-2 text-right">Tercatat</th>
                <th className="px-2 py-2 text-right">Penayangan</th>
                <th className="px-2 py-2 text-right">Suka</th>
                <th className="px-2 py-2 text-right">Komentar</th>
                <th className="px-2 py-2 text-right">Dibagikan</th>
                {hasWatchTime ? (
                  <th className="py-2 pl-2 text-right">Waktu tonton</th>
                ) : null}
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70 tabular-nums">
              {byPlatform.map((row) => {
                const barWidth =
                  row.views_total && row.views_total > 0
                    ? Math.max(4, (row.views_total / maxViews) * 100)
                    : 0;
                const isSelected = selectedPlatform === row.platform;
                return (
                  <tr
                    key={row.platform}
                    className={`transition-colors ${
                      isSelected ? "bg-app-accent/[0.04]" : "hover:bg-canvas/60"
                    }`}
                  >
                    <td className="py-3 pr-3">
                      <button
                        type="button"
                        onClick={() =>
                          onSelectPlatform(isSelected ? "" : row.platform)
                        }
                        className="flex w-full flex-col gap-1.5 text-left cursor-pointer"
                      >
                        <span className="inline-flex items-center gap-2 font-medium text-ink">
                          <PlatformGlyph
                            platform={row.platform}
                            className="h-4 w-4 text-ink"
                          />
                          <span>{PLATFORM_LABELS[row.platform]}</span>
                        </span>
                        {showDonut ? (
                          <span className="block h-1.5 w-full max-w-[140px] overflow-hidden rounded-full bg-canvas">
                            <span
                              className="block h-full rounded-full"
                              style={{
                                width: `${barWidth}%`,
                                backgroundColor: PLATFORM_CHART_COLORS[row.platform],
                              }}
                            />
                          </span>
                        ) : null}
                      </button>
                    </td>
                    <td className="px-2 py-3 text-right text-xs text-muted">
                      {row.publications_count}
                    </td>
                    <td className="px-2 py-3 text-right text-xs text-muted">
                      {row.publications_with_metrics}
                    </td>
                    <td className="px-2 py-3 text-right font-medium text-ink">
                      {formatNullableInteger(row.views_total)}
                    </td>
                    <td className="px-2 py-3 text-right text-ink">
                      {formatNullableInteger(row.likes_total)}
                    </td>
                    <td className="px-2 py-3 text-right text-ink">
                      {formatNullableInteger(row.comments_total)}
                    </td>
                    <td className="px-2 py-3 text-right text-ink">
                      {formatNullableInteger(row.shares_total)}
                    </td>
                    {hasWatchTime ? (
                      <td className="py-3 pl-2 text-right text-xs text-ink whitespace-nowrap">
                        {formatNullableWatchTime(row.watch_time_seconds_total)}
                      </td>
                    ) : null}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
