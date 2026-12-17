import type { Metadata } from "next";
import { Suspense } from "react";

import { ErrorState, LoadingSkeleton } from "@/components/ui/state-panel";
import { CalendarWorkspace } from "@/features/calendar/calendar-workspace";
import {
  getServerCalendar,
  getServerContents,
  getServerMe,
  getServerWorkspace,
} from "@/lib/api/server";
import type { CalendarStatusFilter } from "@/lib/api/types";
import { getLocalDateKeyInTimezone } from "@/lib/production-meta";

export const metadata: Metadata = {
  title: "Kalender Publikasi",
};

const VALID_CALENDAR_STATUSES = new Set<CalendarStatusFilter>([
  "active",
  "scheduled",
  "overdue",
  "published",
  "canceled",
  "all",
]);

function parseCalendarStatus(
  raw: string | string[] | undefined,
): CalendarStatusFilter {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (value && VALID_CALENDAR_STATUSES.has(value as CalendarStatusFilter)) {
    return value as CalendarStatusFilter;
  }
  return "active";
}

function buildInitialMonthQuery(
  todayKey: string,
  status: CalendarStatusFilter,
): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(todayKey);
  if (!match) {
    return `?status=${status}`;
  }
  const year = Number.parseInt(match[1], 10);
  const month = Number.parseInt(match[2], 10);

  const first = new Date(Date.UTC(year, month - 1, 1));
  const leading = (first.getUTCDay() + 6) % 7;
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const totalCells = Math.ceil((leading + daysInMonth) / 7) * 7;

  const start = new Date(Date.UTC(year, month - 1, 1 - leading));
  const end = new Date(Date.UTC(year, month - 1, 1 - leading + totalCells - 1));

  const fmt = (d: Date) =>
    `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(
      d.getUTCDate(),
    ).padStart(2, "0")}`;

  return `?from=${fmt(start)}&to=${fmt(end)}&status=${status}`;
}

async function CalendarPageContent({
  params,
  searchParams,
}: {
  params: Promise<{ workspaceId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ workspaceId }, resolvedSearch] = await Promise.all([
    params,
    searchParams,
  ]);
  const initialStatus = parseCalendarStatus(resolvedSearch.status);

  const [me, workspace] = await Promise.all([
    getServerMe(),
    getServerWorkspace(workspaceId),
  ]);
  if (!workspace.ok || !workspace.data) {
    return (
      <ErrorState
        title="Gagal memuat workspace"
        message={workspace.errorMessage ?? "Data workspace tidak dapat dimuat saat ini."}
        requestId={workspace.requestId}
      />
    );
  }

  const todayKey = getLocalDateKeyInTimezone(
    new Date().toISOString(),
    workspace.data.timezone,
  );
  const calendarQuery = buildInitialMonthQuery(todayKey, initialStatus);

  const [calendar, readyContents, completedContents] = await Promise.all([
    getServerCalendar(workspaceId, calendarQuery),
    getServerContents(workspaceId, "?stage=ready&archived=false&page=1&per_page=100"),
    getServerContents(workspaceId, "?stage=completed&archived=false&page=1&per_page=100"),
  ]);

  if (!calendar.ok || !calendar.data) {
    return (
      <ErrorState
        title="Gagal memuat kalender publikasi"
        message={calendar.errorMessage ?? "Data kalender tidak dapat dimuat saat ini."}
        requestId={calendar.requestId}
      />
    );
  }

  const schedulableContents = [
    ...(readyContents.data?.items ?? []),
    ...(completedContents.data?.items ?? []),
  ];

  return (
    <CalendarWorkspace
      key={initialStatus}
      userId={me.data?.user.id ?? "anon"}
      workspace={workspace.data}
      initialCalendar={calendar.data}
      initialReadyContents={schedulableContents}
      initialTodayKey={todayKey}
      initialStatusFilter={initialStatus}
    />
  );
}

export default function WorkspaceCalendarPage({
  params,
  searchParams,
}: {
  params: Promise<{ workspaceId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Suspense fallback={<LoadingSkeleton rows={6} />}>
      <CalendarPageContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}
