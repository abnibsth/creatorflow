import type { Metadata } from "next";
import { Suspense } from "react";

import { ErrorState } from "@/components/ui/state-panel";
import { ActivityAndStorage } from "@/features/overview/activity-and-storage";
import { AgendaAndPipeline } from "@/features/overview/agenda-and-pipeline";
import { DashboardGreeting } from "@/features/overview/dashboard-greeting";
import { KpiCards } from "@/features/overview/kpi-cards";
import { OnboardingBanner } from "@/features/overview/onboarding-banner";
import { OverviewSkeleton } from "@/features/overview/overview-skeleton";
import { RecentContentsTable } from "@/features/overview/recent-contents-table";
import {
  getServerAssets,
  getServerCalendar,
  getServerContents,
  getServerIdeas,
  getServerMe,
  getServerWorkspaceOverview,
} from "@/lib/api/server";
import type {
  CalendarPublicationItem,
  ContentItem,
  OnboardingProgress,
  PipelineSummary,
  StorageUsage,
} from "@/lib/api/types";
import {
  formatFullDateInTimezone,
  getGreetingInTimezone,
  getLocalDateKeyInTimezone,
} from "@/lib/production-meta";

export const metadata: Metadata = {
  title: "Ringkasan",
};

function extractFirstName(fullName: string | undefined): string {
  const trimmed = (fullName ?? "").trim();
  if (!trimmed) {
    return "Kreator";
  }
  const first = trimmed.split(/\s+/)[0] ?? trimmed;
  return first.charAt(0).toUpperCase() + first.slice(1);
}

function buildFallbackPipeline(items: ContentItem[]): PipelineSummary {
  const summary: PipelineSummary = {
    draft: 0,
    scripting: 0,
    production: 0,
    review: 0,
    ready: 0,
    completed: 0,
    total: 0,
  };
  for (const item of items) {
    summary[item.stage] += 1;
    summary.total += 1;
  }
  return summary;
}

function getMondayWeekRange(todayKey: string): {
  startKey: string;
  endKey: string;
} {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(todayKey);
  if (!match) {
    return { startKey: todayKey, endKey: todayKey };
  }
  const year = Number.parseInt(match[1], 10);
  const month = Number.parseInt(match[2], 10);
  const day = Number.parseInt(match[3], 10);

  const utcDate = new Date(Date.UTC(year, month - 1, day));
  const offsetFromMonday = (utcDate.getUTCDay() + 6) % 7;

  const start = new Date(Date.UTC(year, month - 1, day - offsetFromMonday));
  const end = new Date(Date.UTC(year, month - 1, day - offsetFromMonday + 6));

  const fmt = (d: Date) =>
    `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(
      d.getUTCDate(),
    ).padStart(2, "0")}`;

  return {
    startKey: fmt(start),
    endKey: fmt(end),
  };
}

async function OverviewContent({
  params,
}: {
  params: Promise<{ workspaceId: string }>;
}) {
  const { workspaceId } = await params;

  const [me, overview] = await Promise.all([
    getServerMe(),
    getServerWorkspaceOverview(workspaceId),
  ]);

  if (!overview.ok || !overview.data) {
    return (
      <ErrorState
        title="Gagal memuat ringkasan workspace"
        message={
          overview.errorMessage ?? "Data ringkasan tidak dapat dimuat saat ini."
        }
        requestId={overview.requestId}
      />
    );
  }

  const data = overview.data;
  const timezone = data.workspace.timezone || "Asia/Jakarta";
  const userId = me.data?.user.id ?? data.workspace.owner_id;
  const firstName = extractFirstName(me.data?.user.name);

  const now = new Date();
  const greeting = getGreetingInTimezone(now, timezone);
  const formattedDate = formatFullDateInTimezone(now, timezone);
  const todayDateKey = getLocalDateKeyInTimezone(now.toISOString(), timezone);
  const { startKey: weekStartKey, endKey: weekEndKey } =
    getMondayWeekRange(todayDateKey);

  const weekCalendarPromise = getServerCalendar(
    workspaceId,
    `?from=${weekStartKey}&to=${weekEndKey}&status=active`,
  );

  // Graceful fallback if the running Go backend binary has not yet been rebuilt
  // after adding additive overview fields.
  let pipeline: PipelineSummary;
  let onboarding: OnboardingProgress;
  let recentContents: ContentItem[];
  let totalIdeas: number;
  let storage: StorageUsage = data.storage;
  let initialWeekItems: CalendarPublicationItem[] = [];

  if (
    data.pipeline !== undefined &&
    data.onboarding !== undefined &&
    data.recent_contents !== undefined &&
    data.counts.total_ideas !== undefined
  ) {
    const weekCalendar = await weekCalendarPromise;
    initialWeekItems = weekCalendar.data?.items ?? [];
    pipeline = data.pipeline;
    onboarding = data.onboarding;
    recentContents = data.recent_contents;
    totalIdeas = data.counts.total_ideas;
  } else {
    const [weekCalendar, contentsRes, ideasRes, assetsRes] = await Promise.all([
      weekCalendarPromise,
      getServerContents(workspaceId, "?archived=false&page=1&per_page=100"),
      getServerIdeas(workspaceId, "?status=active&page=1&per_page=1"),
      getServerAssets(workspaceId, "?page=1&per_page=1"),
    ]);

    initialWeekItems = weekCalendar.data?.items ?? [];
    const allContents = contentsRes.data?.items ?? [];
    pipeline = data.pipeline ?? buildFallbackPipeline(allContents);
    recentContents = data.recent_contents ?? allContents.slice(0, 6);
    totalIdeas =
      data.counts.total_ideas ??
      ideasRes.data?.meta.total ??
      data.counts.ideas_unconverted;

    const hasScriptFallback =
      (data.counts.scripts_count ?? 0) > 0 ||
      data.recent_activity.some((entry) => entry.action.startsWith("script."));
    const hasIdea = totalIdeas > 0;
    const hasContent = allContents.length > 0;
    const hasScheduled =
      data.counts.scheduled > 0 ||
      data.counts.published > 0 ||
      data.upcoming_publications.length > 0;
    const hasPublished = data.counts.published > 0;
    const completedSteps = [
      hasIdea,
      hasScriptFallback,
      hasContent,
      hasScheduled,
      hasPublished,
    ].filter(Boolean).length;

    onboarding = data.onboarding ?? {
      has_idea: hasIdea,
      has_script: hasScriptFallback,
      has_content: hasContent,
      has_scheduled: hasScheduled,
      has_published: hasPublished,
      completed_steps: completedSteps,
      total_steps: 5,
    };

    if (typeof storage.assets_count !== "number" && assetsRes.data) {
      storage = { ...storage, assets_count: assetsRes.data.meta.total };
    }
  }

  const overduePublications = data.upcoming_publications.filter(
    (item) => item.is_overdue,
  );
  const todayScheduledCount = data.upcoming_publications.filter(
    (item) =>
      !item.is_overdue &&
      getLocalDateKeyInTimezone(item.scheduled_at, timezone) === todayDateKey,
  ).length;

  const contextLine =
    overduePublications.length > 0
      ? `Ada ${overduePublications.length} jadwal melewati waktu tayang yang perlu ditinjau.`
      : todayScheduledCount > 0
        ? `Ada ${todayScheduledCount} konten dijadwalkan tayang hari ini.`
        : data.counts.active_production > 0
          ? `${data.counts.active_production} konten sedang berjalan di ruang produksi.`
          : "Siap merencanakan konten berikutnya?";

  const firstContentId = recentContents[0]?.id ?? null;

  return (
    <div className="space-y-6">
      {/* 1. Personalized greeting and one primary create-content action */}
      <DashboardGreeting
        greeting={greeting}
        firstName={firstName}
        formattedDate={formattedDate}
        contextLine={contextLine}
      />

      {/* 2. Compact branded welcome and collapsible onboarding */}
      <OnboardingBanner
        userId={userId}
        workspaceId={data.workspace.id}
        workspaceName={data.workspace.name}
        isEmpty={data.is_empty}
        onboarding={onboarding}
        firstContentId={firstContentId}
      />

      {/* 3. Four clean content KPI cards */}
      <KpiCards
        workspaceId={data.workspace.id}
        totalIdeas={totalIdeas}
        ideasUnconverted={data.counts.ideas_unconverted}
        activeProduction={data.counts.active_production}
        readyCount={pipeline.ready}
        scheduledCount={data.counts.scheduled}
        overdueCount={overduePublications.length}
        publishedCount={data.counts.published}
      />

      {/* 4. Publication schedule with weekly strip + 5. Compact production pipeline (60/40) */}
      <AgendaAndPipeline
        workspaceId={data.workspace.id}
        timezone={timezone}
        todayDateKey={todayDateKey}
        initialWeekStartKey={weekStartKey}
        initialWeekItems={initialWeekItems}
        overduePublications={overduePublications}
        pipeline={pipeline}
      />

      {/* 6. Recent content list / table */}
      <RecentContentsTable
        workspaceId={data.workspace.id}
        timezone={timezone}
        items={recentContents}
      />

      {/* 7. Recent activity and media storage (60/40) */}
      <ActivityAndStorage
        workspaceId={data.workspace.id}
        timezone={timezone}
        recentActivity={data.recent_activity}
        storage={storage}
      />
    </div>
  );
}

export default function WorkspaceOverviewPage({
  params,
}: {
  params: Promise<{ workspaceId: string }>;
}) {
  return (
    <Suspense fallback={<OverviewSkeleton />}>
      <OverviewContent params={params} />
    </Suspense>
  );
}
