"use client";

import Link from "next/link";
import { useMemo, useRef, useState } from "react";

import {
  AlertTriangleIcon,
  ArrowRightIcon,
  CalendarIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ClockIcon,
  LayersIcon,
} from "@/components/ui/icons";
import { getCalendar } from "@/lib/api/client";
import {
  ApiClientError,
  type CalendarPublicationItem,
  type ContentStage,
  type PipelineSummary,
  type UpcomingPublicationItem,
} from "@/lib/api/types";
import {
  CONTENT_STAGE_LABELS,
  PLATFORM_LABELS,
  formatDateTimeInTimezone,
  formatTimeOnlyInTimezone,
  getLocalDateKeyInTimezone,
} from "@/lib/production-meta";

const WEEKDAY_SHORT = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"] as const;
const MONTH_NAMES_ID = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
] as const;
const MONTH_SHORT_ID = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
] as const;

interface SimpleDate {
  year: number;
  month: number;
  day: number;
}

function parseYMD(ymd: string): SimpleDate {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
  if (!match) {
    return { year: 2026, month: 12, day: 17 };
  }
  return {
    year: Number.parseInt(match[1], 10),
    month: Number.parseInt(match[2], 10),
    day: Number.parseInt(match[3], 10),
  };
}

function formatYMD(d: SimpleDate): string {
  return `${d.year}-${String(d.month).padStart(2, "0")}-${String(d.day).padStart(2, "0")}`;
}

function addDays(d: SimpleDate, delta: number): SimpleDate {
  const dt = new Date(Date.UTC(d.year, d.month - 1, d.day + delta));
  return {
    year: dt.getUTCFullYear(),
    month: dt.getUTCMonth() + 1,
    day: dt.getUTCDate(),
  };
}

function startOfWeekMonday(d: SimpleDate): SimpleDate {
  const dow = new Date(Date.UTC(d.year, d.month - 1, d.day)).getUTCDay();
  const offsetFromMonday = (dow + 6) % 7;
  return addDays(d, -offsetFromMonday);
}

function formatWeekHeading(start: SimpleDate, end: SimpleDate): string {
  if (start.year === end.year && start.month === end.month) {
    return `${MONTH_NAMES_ID[start.month - 1]} ${start.year}`;
  }
  if (start.year === end.year) {
    return `${MONTH_SHORT_ID[start.month - 1]} – ${MONTH_SHORT_ID[end.month - 1]} ${start.year}`;
  }
  return `${MONTH_SHORT_ID[start.month - 1]} ${start.year} – ${MONTH_SHORT_ID[end.month - 1]} ${end.year}`;
}

function formatSelectedDayLabel(ymd: string, weekdayIdx: number): string {
  const d = parseYMD(ymd);
  return `${WEEKDAY_SHORT[weekdayIdx]}, ${d.day} ${MONTH_SHORT_ID[d.month - 1]}`;
}

function itemTimestamp(item: CalendarPublicationItem): string | null {
  return item.scheduled_at ?? item.published_at ?? null;
}

const PIPELINE_STAGES: ReadonlyArray<{
  key: ContentStage;
  barClass: string;
  dotClass: string;
  hrefSuffix: string;
}> = [
  {
    key: "draft",
    barClass: "bg-muted/45",
    dotClass: "bg-muted/65",
    hrefSuffix: "?stage=draft",
  },
  {
    key: "scripting",
    barClass: "bg-app-accent/60",
    dotClass: "bg-app-accent/70",
    hrefSuffix: "?stage=scripting&view=list",
  },
  {
    key: "production",
    barClass: "bg-warning/80",
    dotClass: "bg-warning",
    hrefSuffix: "?stage=production",
  },
  {
    key: "review",
    barClass: "bg-sky-deep/80",
    dotClass: "bg-sky-deep",
    hrefSuffix: "?stage=review",
  },
  {
    key: "ready",
    barClass: "bg-app-accent",
    dotClass: "bg-app-accent",
    hrefSuffix: "?stage=ready",
  },
  {
    key: "completed",
    barClass: "bg-success",
    dotClass: "bg-success",
    hrefSuffix: "?stage=completed",
  },
];

interface AgendaAndPipelineProps {
  workspaceId: string;
  timezone: string;
  todayDateKey: string;
  initialWeekStartKey: string;
  initialWeekItems: CalendarPublicationItem[];
  overduePublications: UpcomingPublicationItem[];
  pipeline: PipelineSummary;
}

export function AgendaAndPipeline({
  workspaceId,
  timezone,
  todayDateKey,
  initialWeekStartKey,
  initialWeekItems,
  overduePublications,
  pipeline,
}: AgendaAndPipelineProps) {
  const calendarHref = `/app/${workspaceId}/calendar`;
  const contentHref = `/app/${workspaceId}/content`;

  const abortRef = useRef<AbortController | null>(null);
  const initialWeekStart = useMemo(
    () => parseYMD(initialWeekStartKey),
    [initialWeekStartKey],
  );

  const [weekStart, setWeekStart] = useState<SimpleDate>(initialWeekStart);
  const [weekItems, setWeekItems] =
    useState<CalendarPublicationItem[]>(initialWeekItems);
  const [selectedDateKey, setSelectedDateKey] = useState<string | null>(null);
  const [loadingWeek, setLoadingWeek] = useState(false);
  const [weekError, setWeekError] = useState<string | null>(null);

  const weekDays = useMemo(() => {
    return Array.from({ length: 7 }).map((_, index) => {
      const date = addDays(weekStart, index);
      const key = formatYMD(date);
      return {
        key,
        date,
        weekdayIndex: index,
        weekdayShort: WEEKDAY_SHORT[index],
        isToday: key === todayDateKey,
      };
    });
  }, [todayDateKey, weekStart]);

  const weekEnd = weekDays[6].date;
  const isCurrentWeek = formatYMD(weekStart) === initialWeekStartKey;

  const itemsByDay = useMemo(() => {
    const grouped: Record<string, CalendarPublicationItem[]> = {};
    for (const item of weekItems) {
      const ts = itemTimestamp(item);
      if (!ts) {
        continue;
      }
      const key = getLocalDateKeyInTimezone(ts, timezone);
      if (!grouped[key]) {
        grouped[key] = [];
      }
      grouped[key].push(item);
    }
    return grouped;
  }, [timezone, weekItems]);

  const loadWeek = async (targetStart: SimpleDate) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    const targetEnd = addDays(targetStart, 6);
    setWeekStart(targetStart);
    setSelectedDateKey(null);
    setLoadingWeek(true);
    setWeekError(null);

    try {
      const data = await getCalendar(
        workspaceId,
        {
          from: formatYMD(targetStart),
          to: formatYMD(targetEnd),
          status: "active",
        },
        controller.signal,
      );
      if (!controller.signal.aborted) {
        setWeekItems(data.items);
      }
    } catch (err) {
      if (!controller.signal.aborted) {
        setWeekError(
          err instanceof ApiClientError
            ? err.message
            : "Gagal memuat jadwal minggu ini.",
        );
      }
    } finally {
      if (!controller.signal.aborted) {
        setLoadingWeek(false);
      }
    }
  };

  const handleShiftWeek = (deltaWeeks: number) => {
    const nextStart = addDays(weekStart, deltaWeeks * 7);
    void loadWeek(nextStart);
  };

  const handleJumpToday = () => {
    const todayStart = startOfWeekMonday(parseYMD(todayDateKey));
    void loadWeek(todayStart);
  };

  const visibleItems = useMemo(() => {
    if (selectedDateKey) {
      return itemsByDay[selectedDateKey] ?? [];
    }
    return weekItems;
  }, [itemsByDay, selectedDateKey, weekItems]);

  const selectedDayMeta = selectedDateKey
    ? weekDays.find((d) => d.key === selectedDateKey) ?? null
    : null;

  const stageCount = (stage: ContentStage): number => {
    switch (stage) {
      case "draft":
        return pipeline.draft;
      case "scripting":
        return pipeline.scripting;
      case "production":
        return pipeline.production;
      case "review":
        return pipeline.review;
      case "ready":
        return pipeline.ready;
      case "completed":
        return pipeline.completed;
    }
  };

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      {/* 4. Publication schedule with functional weekly date strip (60%) */}
      <section
        aria-labelledby="schedule-heading"
        className="rounded-[12px] border border-border bg-surface p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2">
            <CalendarIcon className="h-[18px] w-[18px] shrink-0 text-muted" />
            <h2
              id="schedule-heading"
              className="text-[15px] font-semibold tracking-[-0.01em] text-ink sm:text-base"
            >
              Jadwal Publikasi
            </h2>
            <span className="text-[13px] text-muted">
              · {formatWeekHeading(weekStart, weekEnd)}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            {!isCurrentWeek ? (
              <button
                type="button"
                onClick={handleJumpToday}
                disabled={loadingWeek}
                className="rounded-[7px] px-2 py-1 text-[13px] font-medium text-app-accent transition-colors hover:bg-app-accent/[0.08] disabled:opacity-50 cursor-pointer"
              >
                Hari ini
              </button>
            ) : null}

            <div className="inline-flex items-center rounded-[8px] border border-border bg-canvas p-0.5">
              <button
                type="button"
                aria-label="Minggu sebelumnya"
                disabled={loadingWeek}
                onClick={() => handleShiftWeek(-1)}
                className="inline-flex h-7 w-7 items-center justify-center rounded-[6px] text-muted transition-colors hover:bg-surface hover:text-ink disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeftIcon className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label="Minggu berikutnya"
                disabled={loadingWeek}
                onClick={() => handleShiftWeek(1)}
                className="inline-flex h-7 w-7 items-center justify-center rounded-[6px] text-muted transition-colors hover:bg-surface hover:text-ink disabled:opacity-40 cursor-pointer"
              >
                <ChevronRightIcon className="h-4 w-4" />
              </button>
            </div>

            <Link
              href={calendarHref}
              prefetch={false}
              className="ml-1 inline-flex items-center gap-1 text-[13px] font-medium text-app-accent hover:underline"
            >
              <span>Kalender</span>
              <ArrowRightIcon className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>

        {/* Functional 7-day weekly date strip */}
        <div
          role="group"
          aria-label="Pilih hari pada minggu ini"
          className="mt-4 grid grid-cols-7 gap-1.5"
        >
          {weekDays.map((day) => {
            const dayEntries = itemsByDay[day.key] ?? [];
            const hasOverdue = dayEntries.some((entry) => entry.is_overdue);
            const hasScheduled = dayEntries.some(
              (entry) => entry.status === "scheduled",
            );
            const hasPublished = dayEntries.some(
              (entry) => entry.status === "published",
            );
            const isSelected = selectedDateKey === day.key;

            return (
              <button
                key={day.key}
                type="button"
                aria-pressed={isSelected}
                onClick={() =>
                  setSelectedDateKey((prev) =>
                    prev === day.key ? null : day.key,
                  )
                }
                className={`flex flex-col items-center rounded-[10px] py-2 transition-colors cursor-pointer ${
                  isSelected
                    ? "bg-app-accent text-white"
                    : day.isToday
                      ? "bg-app-accent/[0.08] text-app-accent ring-1 ring-inset ring-app-accent/30 hover:bg-app-accent/[0.12]"
                      : "bg-canvas text-ink hover:bg-border/45"
                }`}
              >
                <span
                  className={`text-[12px] font-medium ${
                    isSelected
                      ? "text-white/85"
                      : day.isToday
                        ? "text-app-accent"
                        : "text-muted"
                  }`}
                >
                  {day.weekdayShort}
                </span>
                <span className="mt-0.5 text-sm font-semibold tabular-nums">
                  {day.date.day}
                </span>
                <span
                  aria-hidden="true"
                  className={`mt-1 h-1.5 w-1.5 rounded-full ${
                    dayEntries.length === 0
                      ? "bg-transparent"
                      : isSelected
                        ? "bg-lime"
                        : hasOverdue
                          ? "bg-warning"
                          : hasScheduled
                            ? "bg-app-accent"
                            : hasPublished
                              ? "bg-success"
                              : "bg-muted"
                  }`}
                />
              </button>
            );
          })}
        </div>

        {/* Overdue attention bar if any scheduled publication passed its time */}
        {overduePublications.length > 0 && !selectedDateKey ? (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-[9px] bg-warning/[0.08] px-3.5 py-2.5 text-[13px]">
            <span className="inline-flex items-center gap-2 font-medium text-warning">
              <AlertTriangleIcon className="h-[18px] w-[18px] shrink-0" />
              <span>
                {overduePublications.length} jadwal telah melewati waktu tayang
              </span>
            </span>
            <Link
              href={`/app/${workspaceId}/content/${overduePublications[0].content_id}?tab=publishing`}
              prefetch={false}
              className="font-medium text-warning underline-offset-2 hover:underline"
            >
              Periksa sekarang
            </Link>
          </div>
        ) : null}

        {/* Active day filter pill */}
        {selectedDayMeta ? (
          <div className="mt-4 flex items-center justify-between gap-2 text-[13px]">
            <span className="font-medium text-ink">
              {formatSelectedDayLabel(
                selectedDayMeta.key,
                selectedDayMeta.weekdayIndex,
              )}
            </span>
            <button
              type="button"
              onClick={() => setSelectedDateKey(null)}
              className="font-medium text-app-accent hover:underline cursor-pointer"
            >
              Tampilkan seminggu
            </button>
          </div>
        ) : null}

        {/* Schedule list or compact contextual empty state */}
        <div className="mt-4">
          {loadingWeek ? (
            <div className="space-y-2" aria-busy="true">
              <div className="h-12 animate-pulse rounded-[8px] bg-canvas" />
              <div className="h-12 animate-pulse rounded-[8px] bg-canvas" />
            </div>
          ) : weekError ? (
            <div
              role="alert"
              className="flex items-center justify-between gap-3 rounded-[8px] bg-danger/5 px-3.5 py-3 text-[13px] text-danger"
            >
              <span>{weekError}</span>
              <button
                type="button"
                onClick={() => void loadWeek(weekStart)}
                className="shrink-0 font-medium underline cursor-pointer"
              >
                Coba lagi
              </button>
            </div>
          ) : visibleItems.length === 0 ? (
            <div className="flex flex-col items-start justify-between gap-3 border-t border-border pt-4 sm:flex-row sm:items-center">
              <div className="space-y-0.5">
                <p className="text-sm font-medium text-ink">
                  {selectedDayMeta
                    ? `Tidak ada jadwal pada ${formatSelectedDayLabel(
                        selectedDayMeta.key,
                        selectedDayMeta.weekdayIndex,
                      )}`
                    : "Belum ada konten terjadwal minggu ini"}
                </p>
                <p className="text-[13px] text-muted">
                  Jadwalkan konten yang sudah siap untuk TikTok, Shorts, atau Reels.
                </p>
              </div>
              <Link
                href={calendarHref}
                prefetch={false}
                className="inline-flex h-9 shrink-0 items-center rounded-[8px] border border-border bg-surface px-3 text-[13px] font-medium text-ink transition-colors hover:bg-canvas"
              >
                Atur jadwal
              </Link>
            </div>
          ) : (
            <ul className="divide-y divide-border border-t border-border">
              {visibleItems.slice(0, 6).map((item) => {
                const ts = itemTimestamp(item);
                const isTodayItem =
                  ts !== null &&
                  getLocalDateKeyInTimezone(ts, timezone) === todayDateKey;

                return (
                  <li
                    key={item.id}
                    className="flex items-center justify-between gap-3 py-3 first:pt-3 last:pb-0"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`/app/${workspaceId}/content/${item.content_id}?tab=publishing`}
                          prefetch={false}
                          className="truncate text-sm font-medium text-ink hover:text-app-accent"
                        >
                          {item.content_title}
                        </Link>
                        {item.is_overdue ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-warning/10 px-2 py-0.5 text-xs font-medium text-warning">
                            Terlambat
                          </span>
                        ) : item.status === "published" ? (
                          <span className="inline-flex items-center rounded-full bg-success/10 px-2 py-0.5 text-xs font-medium text-success">
                            Terbit
                          </span>
                        ) : isTodayItem ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-app-accent/10 px-2 py-0.5 text-xs font-medium text-app-accent">
                            <ClockIcon className="h-3.5 w-3.5" />
                            <span>Hari ini</span>
                          </span>
                        ) : null}
                      </div>
                      <p className="text-[13px] text-muted tabular-nums">
                        {PLATFORM_LABELS[item.platform] ?? item.platform}
                        {ts
                          ? ` · ${
                              isTodayItem && !item.is_overdue
                                ? `Pukul ${formatTimeOnlyInTimezone(ts, timezone)}`
                                : formatDateTimeInTimezone(ts, timezone)
                            }`
                          : ""}
                      </p>
                    </div>

                    <Link
                      href={`/app/${workspaceId}/content/${item.content_id}?tab=publishing`}
                      prefetch={false}
                      className="shrink-0 text-[13px] font-medium text-app-accent hover:underline"
                    >
                      Buka
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>

      {/* 5. Compact production pipeline (40%) */}
      <section
        aria-labelledby="pipeline-heading"
        className="rounded-[12px] border border-border bg-surface p-5"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2">
            <LayersIcon className="h-[18px] w-[18px] shrink-0 text-muted" />
            <h2
              id="pipeline-heading"
              className="truncate text-[15px] font-semibold tracking-[-0.01em] text-ink sm:text-base"
            >
              Alur produksi
            </h2>
          </div>

          <Link
            href={contentHref}
            prefetch={false}
            className="inline-flex shrink-0 items-center gap-1 text-[13px] font-medium text-app-accent hover:underline"
          >
            <span>Board</span>
            <ArrowRightIcon className="h-3.5 w-3.5" />
          </Link>
        </div>

        {/* Show proportion bar only when real content exists */}
        {pipeline.total > 0 ? (
          <div className="mt-4 space-y-1.5">
            <div className="flex items-center justify-between text-[13px] text-muted tabular-nums">
              <span>Distribusi tahap</span>
              <span className="font-medium text-ink">
                {pipeline.total} konten
              </span>
            </div>
            <div className="flex h-2 w-full overflow-hidden rounded-full bg-canvas">
              {PIPELINE_STAGES.map((stage) => {
                const count = stageCount(stage.key);
                if (count === 0) {
                  return null;
                }
                return (
                  <div
                    key={stage.key}
                    className={`h-full ${stage.barClass}`}
                    style={{ width: `${(count / pipeline.total) * 100}%` }}
                    title={`${CONTENT_STAGE_LABELS[stage.key]}: ${count}`}
                  />
                );
              })}
            </div>
          </div>
        ) : null}

        {/* Compact 2-column stage grid matching calendar height */}
        <ul className="mt-4 grid grid-cols-2 gap-2">
          {PIPELINE_STAGES.map((stage) => {
            const count = stageCount(stage.key);
            return (
              <li key={stage.key}>
                <Link
                  href={`${contentHref}${stage.hrefSuffix}`}
                  prefetch={false}
                  className="group flex items-center justify-between gap-2 rounded-[8px] bg-canvas px-3 py-2.5 transition-colors hover:bg-app-accent/[0.08]"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <span
                      aria-hidden="true"
                      className={`h-2 w-2 shrink-0 rounded-full ${stage.dotClass}`}
                    />
                    <span className="truncate text-sm font-medium text-ink group-hover:text-app-accent transition-colors">
                      {CONTENT_STAGE_LABELS[stage.key]}
                    </span>
                  </span>

                  <span className="shrink-0 text-sm font-semibold text-ink tabular-nums">
                    {count}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>

        {pipeline.total === 0 ? (
          <p className="mt-3 text-[13px] text-muted">
            Pilih tahap mana pun untuk membuka tampilan board produksi.
          </p>
        ) : null}
      </section>
    </div>
  );
}
