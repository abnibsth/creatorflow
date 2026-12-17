"use client";

import { useRouter } from "next/navigation";
import { useCallback, useMemo, useState, useSyncExternalStore } from "react";

import { AlertBanner } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ModalDialog } from "@/components/ui/dialog";
import {
  AlertTriangleIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  GlobeIcon,
  PanelRightCloseIcon,
  PanelRightOpenIcon,
  PlusIcon,
} from "@/components/ui/icons";
import { ErrorState, LoadingSkeleton } from "@/components/ui/state-panel";
import {
  getCalendar,
  listContents,
  schedulePublication,
} from "@/lib/api/client";
import {
  ApiClientError,
  type CalendarData,
  type CalendarPublicationItem,
  type CalendarStatusFilter,
  type ContentItem,
  type Platform,
  type WorkspaceSummary,
} from "@/lib/api/types";
import {
  PLATFORM_LABELS,
  PLATFORM_OPTIONS,
  formatTimeOnlyInTimezone,
  getLocalDateKeyInTimezone,
  localDateTimeInputToIso,
} from "@/lib/production-meta";
import {
  addDays,
  addMonths,
  buildCalendarRange,
  calendarViewStorageKey,
  formatFullDayLabel,
  formatRangeHeading,
  formatYMD,
  getServerCalendarView,
  getServerReadyPanelOpen,
  itemTimestamp,
  parseYMD,
  readCalendarView,
  readReadyPanelOpen,
  readyPanelStorageKey,
  subscribeCalendarView,
  subscribeReadyPanel,
  writeCalendarView,
  writeReadyPanelOpen,
  type CalendarViewMode,
  type SimpleDate,
} from "./calendar-utils";
import {
  ListCalendarView,
  MobileAgendaView,
  MonthCalendarView,
  WeekCalendarView,
} from "./calendar-views";
import { PlatformTag, publicationStatusMeta } from "./platform-badge";
import { PublicationDetailDrawer } from "./publication-detail-drawer";
import { ReadyContentPanel } from "./ready-content-panel";
import { ScheduleModal } from "./schedule-modal";

const PLATFORM_FILTER_OPTIONS = [
  { value: "", label: "Semua platform" },
  ...PLATFORM_OPTIONS.map((p) => ({ value: p.value, label: p.label })),
];

const STATUS_FILTER_OPTIONS: ReadonlyArray<{
  value: CalendarStatusFilter;
  label: string;
}> = [
  { value: "active", label: "Terjadwal & Terbit" },
  { value: "scheduled", label: "Terjadwal" },
  { value: "overdue", label: "Terlambat" },
  { value: "published", label: "Terbit" },
  { value: "canceled", label: "Dibatalkan" },
  { value: "all", label: "Semua status" },
];

interface CalendarWorkspaceProps {
  userId: string;
  workspace: WorkspaceSummary;
  initialCalendar: CalendarData;
  initialReadyContents: ContentItem[];
  initialTodayKey: string;
  initialStatusFilter?: CalendarStatusFilter;
}

export function CalendarWorkspace({
  userId,
  workspace,
  initialCalendar,
  initialReadyContents,
  initialTodayKey,
  initialStatusFilter = "active",
}: CalendarWorkspaceProps) {
  const router = useRouter();
  const canEdit = workspace.role === "owner" || workspace.role === "editor";
  const todayDate = useMemo(() => parseYMD(initialTodayKey), [initialTodayKey]);

  // Persisted per-user calendar view mode (month | week | list)
  const viewKey = calendarViewStorageKey(userId);
  const subscribeView = useCallback(
    (cb: () => void) => subscribeCalendarView(viewKey, cb),
    [viewKey],
  );
  const getViewSnapshot = useCallback(() => readCalendarView(viewKey), [viewKey]);
  const viewMode = useSyncExternalStore<CalendarViewMode>(
    subscribeView,
    getViewSnapshot,
    getServerCalendarView,
  );

  // Persisted per-user collapsible Ready panel state (desktop)
  const panelKey = readyPanelStorageKey(userId);
  const subscribePanel = useCallback(
    (cb: () => void) => subscribeReadyPanel(panelKey, cb),
    [panelKey],
  );
  const getPanelSnapshot = useCallback(
    () => readReadyPanelOpen(panelKey),
    [panelKey],
  );
  const readyPanelOpen = useSyncExternalStore<boolean>(
    subscribePanel,
    getPanelSnapshot,
    getServerReadyPanelOpen,
  );
  const [mobileReadyOpen, setMobileReadyOpen] = useState(false);

  // Navigation & filter state
  const [anchor, setAnchor] = useState<SimpleDate>(todayDate);
  const [platformFilter, setPlatformFilter] = useState<Platform | "">("");
  const [statusFilter, setStatusFilter] =
    useState<CalendarStatusFilter>(initialStatusFilter);

  // Data state
  const [items, setItems] = useState<CalendarPublicationItem[]>(
    initialCalendar.items,
  );
  const [readyContents, setReadyContents] =
    useState<ContentItem[]>(initialReadyContents);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busyPubIds, setBusyPubIds] = useState<Record<string, boolean>>({});
  const [feedback, setFeedback] = useState<{
    tone: "success" | "danger" | "warning" | "info";
    message: string;
  } | null>(null);

  // Modals & Drawers
  const [scheduleModalState, setScheduleModalState] = useState<{
    open: boolean;
    contentId?: string;
    dateYmd: string;
  }>({
    open: false,
    dateYmd: formatYMD(addDays(todayDate, 1)),
  });
  const [selectedEvent, setSelectedEvent] =
    useState<CalendarPublicationItem | null>(null);
  const [overflowDay, setOverflowDay] = useState<{
    day: SimpleDate;
    items: CalendarPublicationItem[];
  } | null>(null);

  const range = useMemo(
    () => buildCalendarRange(anchor, viewMode),
    [anchor, viewMode],
  );

  const refreshReadyContents = useCallback(async () => {
    try {
      const [readyRes, completedRes] = await Promise.all([
        listContents(workspace.id, {
          stage: "ready",
          archived: "false",
          page: 1,
          per_page: 100,
        }),
        listContents(workspace.id, {
          stage: "completed",
          archived: "false",
          page: 1,
          per_page: 100,
        }),
      ]);
      setReadyContents([...readyRes.data, ...completedRes.data]);
    } catch {
      // Keep previous list if background refresh fails
    }
  }, [workspace.id]);

  const fetchRange = useCallback(
    async (next: {
      anchor: SimpleDate;
      mode: CalendarViewMode;
      platform: Platform | "";
      status: CalendarStatusFilter;
    }) => {
      const nextRange = buildCalendarRange(next.anchor, next.mode);
      setLoading(true);
      setLoadError(null);

      try {
        const data = await getCalendar(workspace.id, {
          from: formatYMD(nextRange.from),
          to: formatYMD(nextRange.to),
          platform: next.platform || undefined,
          status: next.status,
        });
        setItems(data.items);
        setAnchor(next.anchor);
        setPlatformFilter(next.platform);
        setStatusFilter(next.status);
      } catch (err) {
        setLoadError(
          err instanceof ApiClientError
            ? err.message
            : "Gagal memuat data kalender publikasi.",
        );
      } finally {
        setLoading(false);
      }
    },
    [workspace.id],
  );

  const reloadAll = useCallback(async () => {
    await Promise.all([
      fetchRange({
        anchor,
        mode: viewMode,
        platform: platformFilter,
        status: statusFilter,
      }),
      refreshReadyContents(),
    ]);
    router.refresh();
  }, [
    anchor,
    fetchRange,
    platformFilter,
    refreshReadyContents,
    router,
    statusFilter,
    viewMode,
  ]);

  const handleNavigate = (direction: -1 | 0 | 1) => {
    const nextAnchor =
      direction === 0
        ? todayDate
        : viewMode === "week"
          ? addDays(anchor, direction * 7)
          : addMonths(anchor, direction);
    void fetchRange({
      anchor: nextAnchor,
      mode: viewMode,
      platform: platformFilter,
      status: statusFilter,
    });
  };

  const handleViewModeChange = (nextMode: CalendarViewMode) => {
    writeCalendarView(viewKey, nextMode);
    void fetchRange({
      anchor,
      mode: nextMode,
      platform: platformFilter,
      status: statusFilter,
    });
  };

  const openScheduleModal = (opts?: {
    date?: SimpleDate;
    contentId?: string;
  }) => {
    const chosenDate = opts?.date ?? addDays(todayDate, 1);
    setScheduleModalState({
      open: true,
      contentId: opts?.contentId,
      dateYmd: formatYMD(chosenDate),
    });
  };

  // Drag-and-drop rescheduling with optimistic update + API rollback on error
  const handleDropReschedule = async (
    publicationId: string,
    targetDate: SimpleDate,
  ) => {
    if (!canEdit || busyPubIds[publicationId]) {
      return;
    }

    const target = items.find((row) => row.id === publicationId);
    if (!target || target.status !== "scheduled") {
      return;
    }

    const targetYmd = formatYMD(targetDate);
    const currentDateKey = target.scheduled_at
      ? getLocalDateKeyInTimezone(target.scheduled_at, workspace.timezone)
      : "";
    if (currentDateKey === targetYmd) {
      return;
    }

    const preservedTime = target.scheduled_at
      ? formatTimeOnlyInTimezone(target.scheduled_at, workspace.timezone) ||
        "18:00"
      : "18:00";

    const nextIso = localDateTimeInputToIso(
      `${targetYmd}T${preservedTime}`,
      workspace.timezone,
    );
    if (!nextIso) {
      setFeedback({
        tone: "danger",
        message: "Waktu tujuan tidak valid untuk penjadwalan ulang.",
      });
      return;
    }

    if (new Date(nextIso).getTime() <= Date.now()) {
      setFeedback({
        tone: "warning",
        message: `Slot ${targetYmd} pukul ${preservedTime} sudah terlewat. Klik jadwal untuk memilih tanggal & jam baru.`,
      });
      return;
    }

    const previousItems = items;
    setFeedback(null);
    setBusyPubIds((prev) => ({ ...prev, [publicationId]: true }));

    // Optimistic update
    setItems((prev) =>
      prev.map((row) =>
        row.id === publicationId
          ? { ...row, scheduled_at: nextIso, is_overdue: false }
          : row,
      ),
    );

    try {
      const result = await schedulePublication(workspace.id, target.id, {
        scheduled_at: nextIso,
        caption: target.caption,
        notes: target.notes ?? null,
        version: target.version,
      });

      setItems((prev) =>
        prev.map((row) =>
          row.id === publicationId
            ? {
                ...row,
                scheduled_at: result.publication.scheduled_at,
                version: result.publication.version,
                is_overdue: result.publication.is_overdue,
                status: result.publication.status,
              }
            : row,
        ),
      );
      setFeedback({
        tone: "success",
        message: `Jadwal ${PLATFORM_LABELS[target.platform]} "${target.content_title}" dipindahkan ke ${formatFullDayLabel(targetDate)} pukul ${preservedTime}.`,
      });
      router.refresh();
    } catch (err) {
      // Roll back optimistic state on API failure
      setItems(previousItems);
      setFeedback({
        tone: "danger",
        message:
          err instanceof ApiClientError
            ? err.message
            : "Gagal memindahkan jadwal publikasi. Perubahan dikembalikan.",
      });
    } finally {
      setBusyPubIds((prev) => {
        const next = { ...prev };
        delete next[publicationId];
        return next;
      });
    }
  };

  const handleDropReadyContent = (
    contentId: string,
    targetDate: SimpleDate,
  ) => {
    if (!canEdit) return;
    const match = readyContents.find((item) => item.id === contentId);
    if (!match) return;
    openScheduleModal({ date: targetDate, contentId: match.id });
  };

  const itemsByDay = useMemo(() => {
    const grouped: Record<string, CalendarPublicationItem[]> = {};
    for (const item of items) {
      const ts = itemTimestamp(item);
      if (!ts) continue;
      const key = getLocalDateKeyInTimezone(ts, workspace.timezone);
      if (!key) continue;
      if (!grouped[key]) {
        grouped[key] = [];
      }
      grouped[key].push(item);
    }
    return grouped;
  }, [items, workspace.timezone]);

  const overdueCount = useMemo(
    () => items.filter((item) => item.is_overdue).length,
    [items],
  );

  const hasActiveFilter =
    platformFilter !== "" || statusFilter !== "active";

  const eligibleReadyCount = useMemo(
    () =>
      readyContents.filter(
        (c) =>
          c.archived_at === null &&
          (c.stage === "ready" || c.stage === "completed"),
      ).length,
    [readyContents],
  );

  return (
    <div className="space-y-4">
      {/* Compact Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-[26px] font-semibold leading-tight tracking-tight text-ink sm:text-[28px]">
            Kalender Publikasi
          </h1>
          <p className="mt-1 text-sm text-muted">
            Jadwalkan konten siap tayang lintas platform dan konfirmasi terbit secara manual.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Desktop Ready Panel toggle */}
          <button
            type="button"
            onClick={() => writeReadyPanelOpen(panelKey, !readyPanelOpen)}
            aria-expanded={readyPanelOpen}
            className="hidden h-9 items-center gap-1.5 rounded-[8px] border border-border bg-surface px-3 text-xs font-medium text-ink transition-colors hover:bg-canvas lg:inline-flex cursor-pointer"
          >
            {readyPanelOpen ? (
              <PanelRightCloseIcon className="h-4 w-4 text-muted" />
            ) : (
              <PanelRightOpenIcon className="h-4 w-4 text-muted" />
            )}
            <span>Siap dijadwalkan</span>
            <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-canvas px-1.5 text-[11px] font-semibold text-ink ring-1 ring-border tabular-nums">
              {eligibleReadyCount}
            </span>
          </button>

          {/* Mobile/Tablet Ready Panel drawer trigger */}
          <button
            type="button"
            onClick={() => setMobileReadyOpen(true)}
            className="inline-flex h-9 items-center gap-1.5 rounded-[8px] border border-border bg-surface px-3 text-xs font-medium text-ink transition-colors hover:bg-canvas lg:hidden cursor-pointer"
          >
            <PanelRightOpenIcon className="h-4 w-4 text-muted" />
            <span>Siap</span>
            <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-canvas px-1.5 text-[11px] font-semibold text-ink ring-1 ring-border tabular-nums">
              {eligibleReadyCount}
            </span>
          </button>

          {canEdit ? (
            <Button
              variant="primary"
              size="sm"
              onClick={() => openScheduleModal()}
            >
              <PlusIcon className="h-4 w-4" />
              <span>Jadwalkan konten</span>
            </Button>
          ) : null}
        </div>
      </div>

      {/* Compact Borderless Toolbar */}
      <div className="flex flex-col gap-3 border-b border-border pb-3.5 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center overflow-hidden rounded-[8px] border border-border bg-surface">
            <button
              type="button"
              disabled={loading}
              onClick={() => handleNavigate(-1)}
              aria-label="Periode sebelumnya"
              className="inline-flex h-9 w-8 items-center justify-center text-muted transition-colors hover:bg-canvas hover:text-ink disabled:opacity-50 cursor-pointer"
            >
              <ChevronLeftIcon className="h-4 w-4" />
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() => handleNavigate(0)}
              className="h-9 border-x border-border px-3 text-xs font-medium text-ink transition-colors hover:bg-canvas disabled:opacity-50 cursor-pointer"
            >
              Hari ini
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() => handleNavigate(1)}
              aria-label="Periode berikutnya"
              className="inline-flex h-9 w-8 items-center justify-center text-muted transition-colors hover:bg-canvas hover:text-ink disabled:opacity-50 cursor-pointer"
            >
              <ChevronRightIcon className="h-4 w-4" />
            </button>
          </div>

          <h2 className="text-lg font-semibold tracking-tight text-ink sm:text-xl">
            {formatRangeHeading(anchor, viewMode)}
          </h2>

          {/* Single compact workspace timezone indicator */}
          <span
            title="Zona waktu workspace"
            className="inline-flex h-7 items-center gap-1 rounded-[7px] border border-border bg-surface px-2 text-xs font-medium text-muted"
          >
            <GlobeIcon className="h-3.5 w-3.5 shrink-0" />
            <span>{workspace.timezone}</span>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Mode tampilan kalender"
            className="inline-flex rounded-[8px] border border-border bg-surface p-0.5"
          >
            {(
              [
                { id: "month", label: "Bulan" },
                { id: "week", label: "Minggu" },
                { id: "list", label: "Daftar" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={viewMode === opt.id}
                disabled={loading}
                onClick={() => handleViewModeChange(opt.id)}
                className={`h-8 rounded-[6px] px-2.5 text-xs font-medium transition-colors cursor-pointer ${
                  viewMode === opt.id
                    ? "bg-app-accent/12 text-app-accent"
                    : "text-muted hover:text-ink"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <label className="sr-only" htmlFor="calendar-platform-filter">
            Filter platform
          </label>
          <select
            id="calendar-platform-filter"
            value={platformFilter}
            disabled={loading}
            onChange={(e) => {
              const nextPlatform = e.target.value as Platform | "";
              void fetchRange({
                anchor,
                mode: viewMode,
                platform: nextPlatform,
                status: statusFilter,
              });
            }}
            className="h-9 rounded-[8px] border border-border bg-surface px-2.5 text-xs font-medium text-ink"
          >
            {PLATFORM_FILTER_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          <label className="sr-only" htmlFor="calendar-status-filter">
            Filter status publikasi
          </label>
          <select
            id="calendar-status-filter"
            value={statusFilter}
            disabled={loading}
            onChange={(e) => {
              const nextStatus = e.target.value as CalendarStatusFilter;
              void fetchRange({
                anchor,
                mode: viewMode,
                platform: platformFilter,
                status: nextStatus,
              });
            }}
            className="h-9 rounded-[8px] border border-border bg-surface px-2.5 text-xs font-medium text-ink"
          >
            {STATUS_FILTER_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Subtle Overdue Strip */}
      {overdueCount > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-warning/35 bg-warning/[0.08] px-3.5 py-2.5 text-xs text-ink">
          <div className="flex items-center gap-2">
            <AlertTriangleIcon className="h-4 w-4 shrink-0 text-warning" />
            <span>
              <span className="font-semibold">{overdueCount} jadwal melewati waktu target.</span>{" "}
              Status tetap Terjadwal sampai dijadwalkan ulang atau dikonfirmasi terbit manual.
            </span>
          </div>
          {statusFilter !== "overdue" ? (
            <button
              type="button"
              onClick={() =>
                void fetchRange({
                  anchor,
                  mode: viewMode,
                  platform: platformFilter,
                  status: "overdue",
                })
              }
              className="font-semibold text-warning hover:underline cursor-pointer"
            >
              Filter terlambat
            </button>
          ) : null}
        </div>
      ) : null}

      {feedback ? (
        <AlertBanner tone={feedback.tone} message={feedback.message} />
      ) : null}

      {/* Fluid Main Calendar + Collapsible Right Ready-to-Schedule Panel */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
        <div className="min-w-0 flex-1">
          {loadError ? (
            <ErrorState
              title="Gagal memuat kalender"
              message={loadError}
              onRetry={() => void reloadAll()}
            />
          ) : loading ? (
            <LoadingSkeleton rows={6} />
          ) : viewMode === "list" ? (
            <ListCalendarView
              workspaceId={workspace.id}
              timezone={workspace.timezone}
              canEdit={canEdit}
              todayKey={initialTodayKey}
              items={items}
              hasActiveFilter={hasActiveFilter}
              onSelectEvent={setSelectedEvent}
              onQuickAddDate={(date) => openScheduleModal({ date })}
              onOpenScheduleModal={() => openScheduleModal()}
              onResetFilters={() =>
                void fetchRange({
                  anchor,
                  mode: viewMode,
                  platform: "",
                  status: "active",
                })
              }
            />
          ) : (
            <>
              {viewMode === "week" ? (
                <WeekCalendarView
                  workspaceId={workspace.id}
                  timezone={workspace.timezone}
                  canEdit={canEdit}
                  todayKey={initialTodayKey}
                  anchor={anchor}
                  days={range.days}
                  itemsByDay={itemsByDay}
                  busyPubIds={busyPubIds}
                  onSelectEvent={setSelectedEvent}
                  onQuickAddDate={(date) => openScheduleModal({ date })}
                  onDropReschedule={(id, date) =>
                    void handleDropReschedule(id, date)
                  }
                  onDropReadyContent={handleDropReadyContent}
                />
              ) : (
                <MonthCalendarView
                  workspaceId={workspace.id}
                  timezone={workspace.timezone}
                  canEdit={canEdit}
                  todayKey={initialTodayKey}
                  anchor={anchor}
                  days={range.days}
                  itemsByDay={itemsByDay}
                  busyPubIds={busyPubIds}
                  onSelectEvent={setSelectedEvent}
                  onQuickAddDate={(date) => openScheduleModal({ date })}
                  onDropReschedule={(id, date) =>
                    void handleDropReschedule(id, date)
                  }
                  onDropReadyContent={handleDropReadyContent}
                  onOpenDayOverflow={(day, dayItems) =>
                    setOverflowDay({ day, items: dayItems })
                  }
                />
              )}

              {/* Responsive Mobile Agenda View (< md) */}
              <MobileAgendaView
                timezone={workspace.timezone}
                canEdit={canEdit}
                todayKey={initialTodayKey}
                days={range.days}
                itemsByDay={itemsByDay}
                items={items}
                onSelectEvent={setSelectedEvent}
                onQuickAddDate={(date) => openScheduleModal({ date })}
                onOpenScheduleModal={() => openScheduleModal()}
              />
            </>
          )}
        </div>

        {/* Desktop Collapsible Ready-to-Schedule Panel */}
        {readyPanelOpen ? (
          <div className="hidden w-[300px] shrink-0 lg:sticky lg:top-[76px] lg:block lg:max-h-[calc(100vh-96px)] xl:w-[316px]">
            <ReadyContentPanel
              workspaceId={workspace.id}
              canEdit={canEdit}
              items={readyContents}
              onSelectContentToSchedule={(content) =>
                openScheduleModal({ contentId: content.id })
              }
              onClose={() => writeReadyPanelOpen(panelKey, false)}
            />
          </div>
        ) : null}
      </div>

      {/* Mobile/Tablet Slide-Over Ready-to-Schedule Panel */}
      {mobileReadyOpen ? (
        <div
          className="fixed inset-0 z-50 flex justify-end lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Konten siap dijadwalkan"
        >
          <button
            type="button"
            aria-label="Tutup panel konten siap"
            onClick={() => setMobileReadyOpen(false)}
            className="fixed inset-0 bg-ink/35"
          />
          <div className="relative z-10 h-full w-full max-w-[340px] p-2">
            <ReadyContentPanel
              workspaceId={workspace.id}
              canEdit={canEdit}
              items={readyContents}
              onSelectContentToSchedule={(content) => {
                setMobileReadyOpen(false);
                openScheduleModal({ contentId: content.id });
              }}
              onClose={() => setMobileReadyOpen(false)}
            />
          </div>
        </div>
      ) : null}

      {/* Day Overflow Modal ("+N lainnya") */}
      <ModalDialog
        open={Boolean(overflowDay)}
        onClose={() => setOverflowDay(null)}
        title={overflowDay ? formatFullDayLabel(overflowDay.day) : "Jadwal harian"}
        description={
          overflowDay
            ? `${overflowDay.items.length} jadwal publikasi pada tanggal ini.`
            : undefined
        }
        maxWidthClass="max-w-md"
      >
        {overflowDay ? (
          <div className="space-y-3">
            <ul className="divide-y divide-border rounded-[10px] border border-border">
              {overflowDay.items.map((item) => {
                const ts = itemTimestamp(item);
                const timeStr = ts
                  ? formatTimeOnlyInTimezone(ts, workspace.timezone)
                  : "—";
                const statusMeta = publicationStatusMeta(
                  item.status,
                  item.is_overdue,
                );

                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setOverflowDay(null);
                        setSelectedEvent(item);
                      }}
                      className="flex w-full items-center justify-between gap-2.5 px-3.5 py-2.5 text-left transition-colors hover:bg-canvas/60 cursor-pointer"
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <p className="truncate text-sm font-semibold text-ink">
                          {item.content_title}
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <PlatformTag platform={item.platform} compact />
                          <span className="text-xs text-muted tabular-nums">
                            {timeStr}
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
                  </li>
                );
              })}
            </ul>

            {canEdit && formatYMD(overflowDay.day) >= initialTodayKey ? (
              <div className="flex justify-end">
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    const targetDay = overflowDay.day;
                    setOverflowDay(null);
                    openScheduleModal({ date: targetDay });
                  }}
                >
                  <PlusIcon className="h-3.5 w-3.5" />
                  <span>Jadwalkan di tanggal ini</span>
                </Button>
              </div>
            ) : null}
          </div>
        ) : null}
      </ModalDialog>

      {/* Multi-Platform Scheduling Modal */}
      <ScheduleModal
        open={scheduleModalState.open}
        workspaceId={workspace.id}
        timezone={workspace.timezone}
        eligibleContents={readyContents}
        prefillContentId={scheduleModalState.contentId}
        prefillDateYmd={scheduleModalState.dateYmd}
        onClose={() =>
          setScheduleModalState((prev) => ({ ...prev, open: false }))
        }
        onScheduled={(_count, summary) => {
          setFeedback({ tone: "success", message: summary });
          void reloadAll();
        }}
      />

      {/* Right-Side Publication Detail Drawer */}
      <PublicationDetailDrawer
        item={selectedEvent}
        workspaceId={workspace.id}
        timezone={workspace.timezone}
        canEdit={canEdit}
        onClose={() => setSelectedEvent(null)}
        onMutated={(nextFeedback) => {
          setFeedback(nextFeedback);
          void reloadAll();
        }}
        onReloadRequested={() => void reloadAll()}
        onScheduleNewForContent={(contentId) =>
          openScheduleModal({ contentId })
        }
      />
    </div>
  );
}
