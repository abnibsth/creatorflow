"use client";

import Link from "next/link";
import { useState, type DragEvent } from "react";

import { Button } from "@/components/ui/button";
import {
  CalendarIcon,
  ExternalLinkIcon,
  PlusIcon,
} from "@/components/ui/icons";
import { getAssetFileUrl } from "@/lib/api/client";
import type { CalendarPublicationItem } from "@/lib/api/types";
import {
  formatDateTimeInTimezone,
  formatTimeOnlyInTimezone,
  getLocalDateKeyInTimezone,
} from "@/lib/production-meta";
import {
  DND_CONTENT_PREFIX,
  DND_PUB_PREFIX,
  WEEKDAY_LABELS,
  formatFullDayLabel,
  formatYMD,
  isWeekendDay,
  itemTimestamp,
  type SimpleDate,
} from "./calendar-utils";
import {
  PlatformGlyph,
  PlatformTag,
  publicationStatusMeta,
} from "./platform-badge";

const MAX_MONTH_CHIPS = 3;

const PLATFORM_ICON_TONE: Record<CalendarPublicationItem["platform"], string> = {
  tiktok: "text-ink",
  youtube_shorts: "text-[#B42318]",
  instagram_reels: "text-[#9D174D]",
};

function eventSurfaceClass(item: CalendarPublicationItem): string {
  if (item.is_overdue) {
    return "border-warning/35 bg-warning/[0.07] hover:border-warning/60";
  }
  switch (item.status) {
    case "published":
      return "border-success/25 bg-success/[0.05] hover:border-success/45";
    case "canceled":
      return "border-border/80 bg-canvas/70 text-muted hover:border-border";
    default:
      return "border-border bg-surface hover:border-app-accent/45 hover:bg-app-accent/[0.025]";
  }
}

function parseDropPayload(
  event: DragEvent<HTMLElement>,
): { kind: "pub"; id: string } | { kind: "content"; id: string } | null {
  const raw = event.dataTransfer.getData("text/plain").trim();
  if (raw.startsWith(DND_PUB_PREFIX)) {
    const id = raw.slice(DND_PUB_PREFIX.length);
    return id ? { kind: "pub", id } : null;
  }
  if (raw.startsWith(DND_CONTENT_PREFIX)) {
    const id = raw.slice(DND_CONTENT_PREFIX.length);
    return id ? { kind: "content", id } : null;
  }
  return null;
}

interface SharedCalendarViewProps {
  workspaceId: string;
  timezone: string;
  canEdit: boolean;
  todayKey: string;
  anchor: SimpleDate;
  days: SimpleDate[];
  itemsByDay: Record<string, CalendarPublicationItem[]>;
  busyPubIds: Record<string, boolean>;
  onSelectEvent: (item: CalendarPublicationItem) => void;
  onQuickAddDate: (date: SimpleDate) => void;
  onDropReschedule: (publicationId: string, targetDate: SimpleDate) => void;
  onDropReadyContent: (contentId: string, targetDate: SimpleDate) => void;
}

export function MonthCalendarView({
  timezone,
  canEdit,
  todayKey,
  anchor,
  days,
  itemsByDay,
  busyPubIds,
  onSelectEvent,
  onQuickAddDate,
  onDropReschedule,
  onDropReadyContent,
  onOpenDayOverflow,
}: SharedCalendarViewProps & {
  onOpenDayOverflow: (day: SimpleDate, items: CalendarPublicationItem[]) => void;
}) {
  const [dragOverKey, setDragOverKey] = useState<string | null>(null);
  const [draggingPubId, setDraggingPubId] = useState<string | null>(null);

  const handleDragOver = (event: DragEvent<HTMLDivElement>, key: string) => {
    if (!canEdit) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    if (dragOverKey !== key) {
      setDragOverKey(key);
    }
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>, day: SimpleDate) => {
    setDragOverKey(null);
    setDraggingPubId(null);
    if (!canEdit) return;
    event.preventDefault();
    const payload = parseDropPayload(event);
    if (!payload) return;
    if (payload.kind === "pub") {
      onDropReschedule(payload.id, day);
    } else {
      onDropReadyContent(payload.id, day);
    }
  };

  return (
    <div className="hidden md:block">
      <div className="overflow-hidden rounded-[12px] border border-border bg-surface">
        {/* Weekday header */}
        <div className="grid grid-cols-7 border-b border-border">
          {WEEKDAY_LABELS.map((dayName, idx) => {
            const weekend = idx === 5 || idx === 6;
            return (
              <div
                key={dayName}
                className={`px-3 py-2 text-[11px] font-semibold uppercase tracking-wider ${
                  weekend
                    ? "bg-canvas/85 text-muted/80"
                    : "bg-canvas/45 text-muted"
                }`}
              >
                {dayName}
              </div>
            );
          })}
        </div>

        {/* Day grid */}
        <div className="grid grid-cols-7 divide-x divide-y divide-border">
          {days.map((day) => {
            const key = formatYMD(day);
            const isToday = key === todayKey;
            const isCurrentMonth = day.month === anchor.month;
            const weekend = isWeekendDay(day);
            const dayItems = itemsByDay[key] ?? [];
            const visibleItems = dayItems.slice(0, MAX_MONTH_CHIPS);
            const overflowCount = dayItems.length - visibleItems.length;
            const isDropTarget = dragOverKey === key;

            return (
              <div
                key={key}
                onDragOver={(e) => handleDragOver(e, key)}
                onDragLeave={() => {
                  if (dragOverKey === key) setDragOverKey(null);
                }}
                onDrop={(e) => handleDrop(e, day)}
                className={`group relative flex min-h-[126px] flex-col p-2 transition-colors ${
                  isDropTarget
                    ? "bg-app-accent/[0.08] ring-2 ring-inset ring-app-accent/55"
                    : isToday
                      ? "bg-app-accent/[0.025]"
                      : !isCurrentMonth
                        ? "bg-canvas/75"
                        : weekend
                          ? "bg-canvas/40"
                          : "bg-surface"
                }`}
              >
                {/* Date number row */}
                <div className="mb-1.5 flex items-center justify-between gap-1">
                  <span
                    className={`inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1.5 text-xs tabular-nums ${
                      isToday
                        ? "bg-app-accent font-semibold text-white"
                        : isCurrentMonth
                          ? "font-medium text-ink"
                          : "font-normal text-muted/65"
                    }`}
                  >
                    {day.day}
                  </span>

                  {canEdit && key >= todayKey ? (
                    <button
                      type="button"
                      onClick={() => onQuickAddDate(day)}
                      title={`Jadwalkan pada ${formatFullDayLabel(day)}`}
                      aria-label={`Jadwalkan konten pada ${formatFullDayLabel(day)}`}
                      className="inline-flex h-6 w-6 items-center justify-center rounded-[6px] text-muted opacity-0 transition-all hover:bg-surface hover:text-app-accent group-hover:opacity-100 focus:opacity-100 cursor-pointer"
                    >
                      <PlusIcon className="h-3.5 w-3.5" />
                    </button>
                  ) : null}
                </div>

                {/* Event chips */}
                <div className="flex flex-1 flex-col gap-1">
                  {visibleItems.map((item) => {
                    const ts = itemTimestamp(item);
                    const timeStr = ts
                      ? formatTimeOnlyInTimezone(ts, timezone)
                      : "";
                    const statusMeta = publicationStatusMeta(
                      item.status,
                      item.is_overdue,
                    );
                    const isBusy = Boolean(busyPubIds[item.id]);
                    const draggable =
                      canEdit && item.status === "scheduled" && !isBusy;

                    return (
                      <button
                        key={item.id}
                        type="button"
                        draggable={draggable}
                        onDragStart={(e) => {
                          if (!draggable) {
                            e.preventDefault();
                            return;
                          }
                          setDraggingPubId(item.id);
                          e.dataTransfer.effectAllowed = "move";
                          e.dataTransfer.setData(
                            "text/plain",
                            `${DND_PUB_PREFIX}${item.id}`,
                          );
                        }}
                        onDragEnd={() => {
                          setDraggingPubId(null);
                          setDragOverKey(null);
                        }}
                        onClick={() => onSelectEvent(item)}
                        className={`w-full rounded-[7px] border px-2 py-1 text-left transition-all cursor-pointer ${eventSurfaceClass(item)} ${
                          draggingPubId === item.id || isBusy
                            ? "opacity-45"
                            : ""
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1 text-[10px]">
                          <span className="inline-flex items-center gap-1 min-w-0">
                            <PlatformGlyph
                              platform={item.platform}
                              className={`h-3 w-3 shrink-0 ${PLATFORM_ICON_TONE[item.platform]}`}
                            />
                            <span className="font-medium text-muted tabular-nums">
                              {timeStr}
                            </span>
                          </span>
                          <span
                            title={statusMeta.label}
                            className={`inline-flex items-center gap-1 font-medium ${statusMeta.textClass}`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${statusMeta.dotClass}`}
                            />
                            {item.is_overdue ? <span>Lewat</span> : null}
                          </span>
                        </div>
                        <p
                          className={`mt-0.5 truncate text-[11px] font-medium leading-tight ${
                            item.status === "canceled"
                              ? "text-muted line-through"
                              : "text-ink"
                          }`}
                        >
                          {item.content_title}
                        </p>
                      </button>
                    );
                  })}

                  {overflowCount > 0 ? (
                    <button
                      type="button"
                      onClick={() => onOpenDayOverflow(day, dayItems)}
                      className="mt-0.5 w-full rounded-[6px] px-1.5 py-0.5 text-left text-[11px] font-medium text-app-accent transition-colors hover:bg-app-accent/10 cursor-pointer"
                    >
                      +{overflowCount} lainnya
                    </button>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function WeekCalendarView({
  workspaceId,
  timezone,
  canEdit,
  todayKey,
  days,
  itemsByDay,
  busyPubIds,
  onSelectEvent,
  onQuickAddDate,
  onDropReschedule,
  onDropReadyContent,
}: SharedCalendarViewProps) {
  const [dragOverKey, setDragOverKey] = useState<string | null>(null);
  const [draggingPubId, setDraggingPubId] = useState<string | null>(null);
  const [brokenThumbs, setBrokenThumbs] = useState<Record<string, boolean>>({});

  const handleDragOver = (event: DragEvent<HTMLDivElement>, key: string) => {
    if (!canEdit) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    if (dragOverKey !== key) {
      setDragOverKey(key);
    }
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>, day: SimpleDate) => {
    setDragOverKey(null);
    setDraggingPubId(null);
    if (!canEdit) return;
    event.preventDefault();
    const payload = parseDropPayload(event);
    if (!payload) return;
    if (payload.kind === "pub") {
      onDropReschedule(payload.id, day);
    } else {
      onDropReadyContent(payload.id, day);
    }
  };

  return (
    <div className="hidden md:block">
      <div className="overflow-hidden rounded-[12px] border border-border bg-surface">
        <div className="grid grid-cols-7 divide-x divide-border">
          {days.map((day, idx) => {
            const key = formatYMD(day);
            const isToday = key === todayKey;
            const weekend = idx === 5 || idx === 6;
            const dayItems = itemsByDay[key] ?? [];
            const isDropTarget = dragOverKey === key;

            return (
              <div
                key={key}
                onDragOver={(e) => handleDragOver(e, key)}
                onDragLeave={() => {
                  if (dragOverKey === key) setDragOverKey(null);
                }}
                onDrop={(e) => handleDrop(e, day)}
                className={`group flex min-h-[420px] flex-col transition-colors ${
                  isDropTarget
                    ? "bg-app-accent/[0.08] ring-2 ring-inset ring-app-accent/55"
                    : isToday
                      ? "bg-app-accent/[0.02]"
                      : weekend
                        ? "bg-canvas/45"
                        : "bg-surface"
                }`}
              >
                {/* Column header */}
                <div
                  className={`flex items-center justify-between border-b border-border px-2.5 py-2.5 ${
                    isToday ? "bg-app-accent/[0.06]" : "bg-canvas/55"
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                      {WEEKDAY_LABELS[idx]}
                    </span>
                    <span
                      className={`inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1.5 text-xs tabular-nums ${
                        isToday
                          ? "bg-app-accent font-semibold text-white"
                          : "font-semibold text-ink"
                      }`}
                    >
                      {day.day}
                    </span>
                  </div>

                  {canEdit && key >= todayKey ? (
                    <button
                      type="button"
                      onClick={() => onQuickAddDate(day)}
                      title={`Jadwalkan pada ${formatFullDayLabel(day)}`}
                      aria-label={`Jadwalkan konten pada ${formatFullDayLabel(day)}`}
                      className="inline-flex h-6 w-6 items-center justify-center rounded-[6px] text-muted opacity-0 transition-all hover:bg-surface hover:text-app-accent group-hover:opacity-100 focus:opacity-100 cursor-pointer"
                    >
                      <PlusIcon className="h-3.5 w-3.5" />
                    </button>
                  ) : null}
                </div>

                {/* Cards */}
                <div className="flex flex-1 flex-col gap-2 p-2">
                  {dayItems.length === 0 ? (
                    <div className="flex flex-1 items-start justify-center pt-6">
                      <span className="text-[11px] text-muted/55">—</span>
                    </div>
                  ) : (
                    dayItems.map((item) => {
                      const ts = itemTimestamp(item);
                      const timeStr = ts
                        ? formatTimeOnlyInTimezone(ts, timezone)
                        : "";
                      const statusMeta = publicationStatusMeta(
                        item.status,
                        item.is_overdue,
                      );
                      const isBusy = Boolean(busyPubIds[item.id]);
                      const draggable =
                        canEdit && item.status === "scheduled" && !isBusy;
                      const showThumb =
                        Boolean(item.thumbnail_asset_id) &&
                        !brokenThumbs[item.id];

                      return (
                        <button
                          key={item.id}
                          type="button"
                          draggable={draggable}
                          onDragStart={(e) => {
                            if (!draggable) {
                              e.preventDefault();
                              return;
                            }
                            setDraggingPubId(item.id);
                            e.dataTransfer.effectAllowed = "move";
                            e.dataTransfer.setData(
                              "text/plain",
                              `${DND_PUB_PREFIX}${item.id}`,
                            );
                          }}
                          onDragEnd={() => {
                            setDraggingPubId(null);
                            setDragOverKey(null);
                          }}
                          onClick={() => onSelectEvent(item)}
                          className={`w-full overflow-hidden rounded-[9px] border p-2 text-left transition-all cursor-pointer ${eventSurfaceClass(item)} ${
                            draggingPubId === item.id || isBusy
                              ? "opacity-45"
                              : ""
                          }`}
                        >
                          {showThumb && item.thumbnail_asset_id ? (
                            <div className="mb-2 aspect-video w-full overflow-hidden rounded-[6px] border border-border/70 bg-canvas">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={getAssetFileUrl(
                                  workspaceId,
                                  item.thumbnail_asset_id,
                                )}
                                alt={item.content_title}
                                loading="lazy"
                                onError={() =>
                                  setBrokenThumbs((prev) => ({
                                    ...prev,
                                    [item.id]: true,
                                  }))
                                }
                                className="h-full w-full object-cover"
                              />
                            </div>
                          ) : null}

                          <div className="flex items-center justify-between gap-1 text-[11px]">
                            <span className="inline-flex items-center gap-1">
                              <PlatformGlyph
                                platform={item.platform}
                                className={`h-3.5 w-3.5 shrink-0 ${PLATFORM_ICON_TONE[item.platform]}`}
                              />
                              <span className="font-medium text-muted tabular-nums">
                                {timeStr}
                              </span>
                            </span>
                            <span
                              className={`inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[10px] font-medium ${statusMeta.chipClass}`}
                            >
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${statusMeta.dotClass}`}
                              />
                              <span>{statusMeta.label}</span>
                            </span>
                          </div>

                          <p
                            className={`mt-1.5 line-clamp-2 text-xs font-semibold leading-snug ${
                              item.status === "canceled"
                                ? "text-muted line-through"
                                : "text-ink"
                            }`}
                          >
                            {item.content_title}
                          </p>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function ListCalendarView({
  workspaceId,
  timezone,
  canEdit,
  todayKey,
  items,
  hasActiveFilter,
  onSelectEvent,
  onQuickAddDate,
  onOpenScheduleModal,
  onResetFilters,
}: {
  workspaceId: string;
  timezone: string;
  canEdit: boolean;
  todayKey: string;
  items: CalendarPublicationItem[];
  hasActiveFilter: boolean;
  onSelectEvent: (item: CalendarPublicationItem) => void;
  onQuickAddDate: (date: SimpleDate) => void;
  onOpenScheduleModal: () => void;
  onResetFilters: () => void;
}) {
  const [brokenThumbs, setBrokenThumbs] = useState<Record<string, boolean>>({});

  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-[12px] border border-border bg-surface px-6 py-10 text-center">
        <CalendarIcon className="h-6 w-6 text-muted" />
        <p className="mt-2.5 text-sm font-semibold text-ink">
          {hasActiveFilter
            ? "Tidak ada jadwal yang sesuai filter"
            : "Belum ada jadwal publikasi di periode ini"}
        </p>
        <p className="mt-1 max-w-md text-xs leading-relaxed text-muted">
          {hasActiveFilter
            ? "Coba ubah filter platform atau status untuk melihat jadwal lainnya."
            : "Jadwalkan konten berstatus Siap untuk mulai menyusun agenda tayang lintas platform."}
        </p>
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          {hasActiveFilter ? (
            <Button variant="secondary" size="sm" onClick={onResetFilters}>
              Reset filter
            </Button>
          ) : null}
          {canEdit ? (
            <Button variant="primary" size="sm" onClick={onOpenScheduleModal}>
              Jadwalkan konten
            </Button>
          ) : null}
        </div>
      </div>
    );
  }

  // Group chronologically by workspace local date
  const grouped: Array<{ dateKey: string; items: CalendarPublicationItem[] }> = [];
  const indexByKey = new Map<string, number>();

  for (const item of items) {
    const ts = itemTimestamp(item);
    const key = ts
      ? getLocalDateKeyInTimezone(ts, timezone) || "tanpa-tanggal"
      : "tanpa-tanggal";
    const existingIdx = indexByKey.get(key);
    if (existingIdx !== undefined) {
      grouped[existingIdx].items.push(item);
    } else {
      indexByKey.set(key, grouped.length);
      grouped.push({ dateKey: key, items: [item] });
    }
  }

  return (
    <div className="space-y-4">
      {grouped.map((group) => {
        const parsedDay = parseSimpleDateOrNull(group.dateKey);
        const isToday = group.dateKey === todayKey;

        return (
          <section
            key={group.dateKey}
            className="overflow-hidden rounded-[12px] border border-border bg-surface"
          >
            <div className="flex items-center justify-between gap-2 border-b border-border bg-canvas/55 px-4 py-2.5">
              <div className="flex items-center gap-2">
                <h3 className="text-xs font-semibold text-ink">
                  {parsedDay
                    ? formatFullDayLabel(parsedDay)
                    : "Tanggal belum ditentukan"}
                </h3>
                {isToday ? (
                  <span className="rounded-full bg-app-accent px-2 py-0.5 text-[10px] font-semibold text-white">
                    Hari ini
                  </span>
                ) : null}
              </div>

              {canEdit && parsedDay && group.dateKey >= todayKey ? (
                <button
                  type="button"
                  onClick={() => onQuickAddDate(parsedDay)}
                  className="inline-flex items-center gap-1 rounded-[6px] px-2 py-1 text-xs font-medium text-app-accent transition-colors hover:bg-app-accent/10 cursor-pointer"
                >
                  <PlusIcon className="h-3.5 w-3.5" />
                  <span>Tambah</span>
                </button>
              ) : null}
            </div>

            <ul className="divide-y divide-border">
              {group.items.map((item) => {
                const ts = itemTimestamp(item);
                const timeStr = ts ? formatTimeOnlyInTimezone(ts, timezone) : "—";
                const statusMeta = publicationStatusMeta(
                  item.status,
                  item.is_overdue,
                );
                const showThumb =
                  Boolean(item.thumbnail_asset_id) && !brokenThumbs[item.id];

                return (
                  <li
                    key={item.id}
                    className="flex flex-col gap-3 px-4 py-3.5 transition-colors hover:bg-canvas/40 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <button
                      type="button"
                      onClick={() => onSelectEvent(item)}
                      className="flex min-w-0 flex-1 items-start gap-3 text-left cursor-pointer"
                    >
                      <span className="w-12 shrink-0 pt-0.5 text-xs font-semibold text-muted tabular-nums">
                        {timeStr}
                      </span>

                      {showThumb && item.thumbnail_asset_id ? (
                        <div className="h-11 w-16 shrink-0 overflow-hidden rounded-[6px] border border-border bg-canvas">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={getAssetFileUrl(
                              workspaceId,
                              item.thumbnail_asset_id,
                            )}
                            alt={item.content_title}
                            loading="lazy"
                            onError={() =>
                              setBrokenThumbs((prev) => ({
                                ...prev,
                                [item.id]: true,
                              }))
                            }
                            className="h-full w-full object-cover"
                          />
                        </div>
                      ) : null}

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`text-sm font-semibold ${
                              item.status === "canceled"
                                ? "text-muted line-through"
                                : "text-ink"
                            }`}
                          >
                            {item.content_title}
                          </span>
                          <PlatformTag platform={item.platform} compact />
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${statusMeta.chipClass}`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${statusMeta.dotClass}`}
                            />
                            <span>{statusMeta.label}</span>
                          </span>
                        </div>

                        {item.caption || item.notes ? (
                          <p className="line-clamp-1 text-xs text-muted">
                            {item.caption || item.notes}
                          </p>
                        ) : null}
                      </div>
                    </button>

                    <div className="flex shrink-0 items-center gap-2">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => onSelectEvent(item)}
                      >
                        {item.status === "scheduled" && canEdit
                          ? "Atur"
                          : "Rincian"}
                      </Button>
                      <Link
                        href={`/app/${workspaceId}/content/${item.content_id}`}
                        aria-label={`Buka detail konten ${item.content_title}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] border border-border text-muted transition-colors hover:bg-canvas hover:text-ink"
                      >
                        <ExternalLinkIcon className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

export function MobileAgendaView({
  timezone,
  canEdit,
  todayKey,
  days,
  itemsByDay,
  items,
  onSelectEvent,
  onQuickAddDate,
  onOpenScheduleModal,
}: {
  timezone: string;
  canEdit: boolean;
  todayKey: string;
  days: SimpleDate[];
  itemsByDay: Record<string, CalendarPublicationItem[]>;
  items: CalendarPublicationItem[];
  onSelectEvent: (item: CalendarPublicationItem) => void;
  onQuickAddDate: (date: SimpleDate) => void;
  onOpenScheduleModal: () => void;
}) {
  // Show compact 7-day selector strip around today/anchor, plus day-grouped agenda
  const [selectedDayKey, setSelectedDayKey] = useState<string | null>(null);

  // Pick 7 days for the strip: if days has 7 entries (week), use directly; else take week containing today or first 7 days
  const stripDays =
    days.length === 7
      ? days
      : (() => {
          const todayIdx = days.findIndex((d) => formatYMD(d) === todayKey);
          const weekStart =
            todayIdx >= 0 ? Math.floor(todayIdx / 7) * 7 : 0;
          return days.slice(weekStart, weekStart + 7);
        })();

  const activeDayObj = selectedDayKey
    ? days.find((d) => formatYMD(d) === selectedDayKey) ?? null
    : null;

  const daysToDisplay = activeDayObj
    ? [activeDayObj]
    : days.filter((d) => (itemsByDay[formatYMD(d)]?.length ?? 0) > 0);

  return (
    <div className="space-y-3 md:hidden">
      {/* Compact 7-day strip (zero horizontal overflow at 360px) */}
      <div className="rounded-[12px] border border-border bg-surface p-2">
        <div className="grid grid-cols-7 gap-1">
          {stripDays.map((day, idx) => {
            const key = formatYMD(day);
            const isToday = key === todayKey;
            const isSelected = selectedDayKey === key;
            const count = itemsByDay[key]?.length ?? 0;

            return (
              <button
                key={key}
                type="button"
                onClick={() =>
                  setSelectedDayKey((prev) => (prev === key ? null : key))
                }
                className={`flex flex-col items-center rounded-[8px] py-1.5 text-center transition-colors cursor-pointer ${
                  isSelected
                    ? "bg-app-accent text-white"
                    : isToday
                      ? "bg-app-accent/10 text-app-accent"
                      : "text-ink hover:bg-canvas"
                }`}
              >
                <span
                  className={`text-[10px] font-medium ${
                    isSelected ? "text-white/80" : "text-muted"
                  }`}
                >
                  {WEEKDAY_LABELS[idx]}
                </span>
                <span className="mt-0.5 text-xs font-semibold tabular-nums">
                  {day.day}
                </span>
                <span
                  className={`mt-1 h-1.5 w-1.5 rounded-full ${
                    count > 0
                      ? isSelected
                        ? "bg-white"
                        : "bg-app-accent"
                      : "bg-transparent"
                  }`}
                />
              </button>
            );
          })}
        </div>

        {selectedDayKey ? (
          <div className="mt-2 flex items-center justify-between border-t border-border pt-2 px-1">
            <span className="text-xs font-medium text-ink">
              {activeDayObj ? formatFullDayLabel(activeDayObj) : selectedDayKey}
            </span>
            <button
              type="button"
              onClick={() => setSelectedDayKey(null)}
              className="text-xs font-medium text-app-accent cursor-pointer"
            >
              Lihat semua hari
            </button>
          </div>
        ) : null}
      </div>

      {/* Agenda items */}
      {daysToDisplay.length === 0 ? (
        <div className="rounded-[12px] border border-border bg-surface px-4 py-6 text-center">
          <p className="text-sm font-semibold text-ink">
            {activeDayObj
              ? `Tidak ada jadwal pada ${formatFullDayLabel(activeDayObj)}`
              : items.length === 0
                ? "Belum ada jadwal publikasi di periode ini"
                : "Pilih tanggal untuk melihat jadwal"}
          </p>
          {canEdit && (!activeDayObj || formatYMD(activeDayObj) >= todayKey) ? (
            <Button
              variant="primary"
              size="sm"
              className="mt-3"
              onClick={() =>
                activeDayObj
                  ? onQuickAddDate(activeDayObj)
                  : onOpenScheduleModal()
              }
            >
              Jadwalkan konten
            </Button>
          ) : null}
        </div>
      ) : (
        <div className="space-y-2.5">
          {daysToDisplay.map((day) => {
            const key = formatYMD(day);
            const dayItems = itemsByDay[key] ?? [];
            const isToday = key === todayKey;

            return (
              <div
                key={key}
                className="overflow-hidden rounded-[12px] border border-border bg-surface"
              >
                <div className="flex items-center justify-between border-b border-border bg-canvas/55 px-3.5 py-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="truncate text-xs font-semibold text-ink">
                      {formatFullDayLabel(day)}
                    </span>
                    {isToday ? (
                      <span className="shrink-0 rounded-full bg-app-accent px-2 py-0.5 text-[10px] font-semibold text-white">
                        Hari ini
                      </span>
                    ) : null}
                  </div>
                  {canEdit && key >= todayKey ? (
                    <button
                      type="button"
                      onClick={() => onQuickAddDate(day)}
                      className="inline-flex h-7 items-center gap-1 rounded-[6px] px-2 text-xs font-medium text-app-accent hover:bg-app-accent/10 cursor-pointer"
                    >
                      <PlusIcon className="h-3.5 w-3.5" />
                      <span>Jadwalkan</span>
                    </button>
                  ) : null}
                </div>

                {dayItems.length === 0 ? (
                  <p className="px-3.5 py-4 text-xs text-muted">
                    Belum ada jadwal di tanggal ini.
                  </p>
                ) : (
                  <div className="divide-y divide-border">
                    {dayItems.map((item) => {
                      const ts = itemTimestamp(item);
                      const statusMeta = publicationStatusMeta(
                        item.status,
                        item.is_overdue,
                      );

                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => onSelectEvent(item)}
                          className="flex w-full items-start justify-between gap-2.5 px-3.5 py-3 text-left transition-colors hover:bg-canvas/50 cursor-pointer"
                        >
                          <div className="min-w-0 flex-1 space-y-1">
                            <p
                              className={`truncate text-sm font-semibold ${
                                item.status === "canceled"
                                  ? "text-muted line-through"
                                  : "text-ink"
                              }`}
                            >
                              {item.content_title}
                            </p>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <PlatformTag platform={item.platform} compact />
                              <span className="text-xs text-muted tabular-nums">
                                {formatDateTimeInTimezone(ts, timezone)}
                              </span>
                            </div>
                          </div>
                          <span
                            className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${statusMeta.chipClass}`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${statusMeta.dotClass}`}
                            />
                            <span>{statusMeta.label}</span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function parseSimpleDateOrNull(ymd: string): SimpleDate | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
  if (!m) return null;
  return {
    year: Number.parseInt(m[1], 10),
    month: Number.parseInt(m[2], 10),
    day: Number.parseInt(m[3], 10),
  };
}
