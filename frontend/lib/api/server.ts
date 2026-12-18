import { headers } from "next/headers";

import { getBackendInternalUrl, SSR_HEALTH_TIMEOUT_MS } from "@/lib/config.server";
import {
  type AnalyticsData,
  type AnalyticsHistoryItem,
  type ApiListResponse,
  type ApiMeta,
  type ApiSuccess,
  type AssetItem,
  type CalendarData,
  type ChecklistItem,
  type ContentActivityEvent,
  type ContentItem,
  type HealthLiveData,
  type HealthReadyData,
  type IdeaItem,
  type IdeaRecommendationsData,
  type MeData,
  type MediaFolderItem,
  type PublicationItem,
  type ScriptDetail,
  type ScriptListItem,
  type WorkspaceOverviewData,
  type WorkspaceSummary,
  isApiErrorEnvelope,
} from "./types";

export interface ProbeResult<T> {
  ok: boolean;
  status: number;
  data: T | null;
  errorCode: string | null;
  errorMessage: string | null;
  requestId: string | null;
}

export interface ListProbeData<T> {
  items: T[];
  meta: ApiMeta;
}

async function serverApiRequestRaw(path: string): Promise<{
  ok: boolean;
  status: number;
  payload: unknown;
  requestId: string | null;
  networkFailed?: boolean;
}> {
  const incomingHeaders = await headers();
  const forwardHeaders = new Headers({
    Accept: "application/json",
  });

  const cookie = incomingHeaders.get("cookie");
  if (cookie) {
    forwardHeaders.set("cookie", cookie);
  }

  const baseUrl = getBackendInternalUrl();
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;

  try {
    const response = await fetch(`${baseUrl}/api/v1${normalizedPath}`, {
      method: "GET",
      headers: forwardHeaders,
      cache: "no-store",
      signal: AbortSignal.timeout(SSR_HEALTH_TIMEOUT_MS),
    });

    const requestId = response.headers.get("x-request-id");
    const payload: unknown = await response.json().catch(() => null);

    return {
      ok: response.ok,
      status: response.status,
      payload,
      requestId,
    };
  } catch {
    return {
      ok: false,
      status: 502,
      payload: null,
      requestId: null,
      networkFailed: true,
    };
  }
}

function buildErrorProbe<T>(raw: {
  status: number;
  payload: unknown;
  requestId: string | null;
  networkFailed?: boolean;
}): ProbeResult<T> {
  if (raw.networkFailed) {
    return {
      ok: false,
      status: 502,
      data: null,
      errorCode: "BACKEND_UNREACHABLE",
      errorMessage: "Server Laravel Go belum aktif atau belum dapat dijangkau dari Next.js.",
      requestId: null,
    };
  }

  if (isApiErrorEnvelope(raw.payload)) {
    return {
      ok: false,
      status: raw.status,
      data: null,
      errorCode: raw.payload.error.code,
      errorMessage: raw.payload.error.message,
      requestId: raw.payload.error.request_id || raw.requestId,
    };
  }

  return {
    ok: false,
    status: raw.status,
    data: null,
    errorCode: "UPSTREAM_ERROR",
    errorMessage: `Backend merespons dengan status ${raw.status}.`,
    requestId: raw.requestId,
  };
}

async function serverApiGet<T>(path: string): Promise<ProbeResult<T>> {
  const raw = await serverApiRequestRaw(path);

  if (
    raw.ok &&
    typeof raw.payload === "object" &&
    raw.payload !== null &&
    "data" in raw.payload
  ) {
    return {
      ok: true,
      status: raw.status,
      data: (raw.payload as ApiSuccess<T>).data,
      errorCode: null,
      errorMessage: null,
      requestId: raw.requestId,
    };
  }

  return buildErrorProbe<T>(raw);
}

async function serverApiGetList<T>(path: string): Promise<ProbeResult<ListProbeData<T>>> {
  const raw = await serverApiRequestRaw(path);

  if (
    raw.ok &&
    typeof raw.payload === "object" &&
    raw.payload !== null &&
    "data" in raw.payload &&
    "meta" in raw.payload
  ) {
    const list = raw.payload as ApiListResponse<T>;
    return {
      ok: true,
      status: raw.status,
      data: {
        items: Array.isArray(list.data) ? list.data : [],
        meta: list.meta,
      },
      errorCode: null,
      errorMessage: null,
      requestId: raw.requestId,
    };
  }

  return buildErrorProbe<ListProbeData<T>>(raw);
}

export interface ServerConnectivitySummary {
  live: ProbeResult<HealthLiveData>;
  ready: ProbeResult<HealthReadyData>;
}

export async function getServerConnectivitySummary(): Promise<ServerConnectivitySummary> {
  const [live, ready] = await Promise.all([
    serverApiGet<HealthLiveData>("/health/live"),
    serverApiGet<HealthReadyData>("/health/ready"),
  ]);

  return { live, ready };
}

export async function getServerMe(): Promise<ProbeResult<MeData>> {
  return serverApiGet<MeData>("/me");
}

export async function getServerWorkspace(
  workspaceId: string,
): Promise<ProbeResult<WorkspaceSummary>> {
  return serverApiGet<WorkspaceSummary>(
    `/workspaces/${encodeURIComponent(workspaceId)}`,
  );
}

export async function getServerWorkspaceOverview(
  workspaceId: string,
): Promise<ProbeResult<WorkspaceOverviewData>> {
  return serverApiGet<WorkspaceOverviewData>(
    `/workspaces/${encodeURIComponent(workspaceId)}/overview`,
  );
}

export async function getServerIdeas(
  workspaceId: string,
  query = "?status=active&page=1&per_page=25",
): Promise<ProbeResult<ListProbeData<IdeaItem>>> {
  return serverApiGetList<IdeaItem>(
    `/workspaces/${encodeURIComponent(workspaceId)}/ideas${query}`,
  );
}

export async function getServerIdeaRecommendations(
  workspaceId: string,
  query = "?limit=3",
): Promise<ProbeResult<IdeaRecommendationsData>> {
  return serverApiGet<IdeaRecommendationsData>(
    `/workspaces/${encodeURIComponent(workspaceId)}/ideas/recommendations${query}`,
  );
}

export async function getServerContents(
  workspaceId: string,
  query = "?archived=false&page=1&per_page=100",
): Promise<ProbeResult<ListProbeData<ContentItem>>> {
  return serverApiGetList<ContentItem>(
    `/workspaces/${encodeURIComponent(workspaceId)}/contents${query}`,
  );
}

export async function getServerContent(
  workspaceId: string,
  contentId: string,
): Promise<ProbeResult<ContentItem>> {
  return serverApiGet<ContentItem>(
    `/workspaces/${encodeURIComponent(workspaceId)}/contents/${encodeURIComponent(contentId)}`,
  );
}

export async function getServerScripts(
  workspaceId: string,
  query = "?page=1&per_page=100",
): Promise<ProbeResult<ListProbeData<ScriptListItem>>> {
  return serverApiGetList<ScriptListItem>(
    `/workspaces/${encodeURIComponent(workspaceId)}/scripts${query}`,
  );
}

export async function getServerContentScript(
  workspaceId: string,
  contentId: string,
): Promise<ProbeResult<ScriptDetail>> {
  return serverApiGet<ScriptDetail>(
    `/workspaces/${encodeURIComponent(workspaceId)}/contents/${encodeURIComponent(contentId)}/script`,
  );
}

export async function getServerContentChecklist(
  workspaceId: string,
  contentId: string,
): Promise<ProbeResult<ChecklistItem[]>> {
  return serverApiGet<ChecklistItem[]>(
    `/workspaces/${encodeURIComponent(workspaceId)}/contents/${encodeURIComponent(contentId)}/checklist`,
  );
}

export async function getServerContentActivity(
  workspaceId: string,
  contentId: string,
): Promise<ProbeResult<ContentActivityEvent[]>> {
  return serverApiGet<ContentActivityEvent[]>(
    `/workspaces/${encodeURIComponent(workspaceId)}/contents/${encodeURIComponent(contentId)}/activity`,
  );
}

export async function getServerContentPublications(
  workspaceId: string,
  contentId: string,
): Promise<ProbeResult<PublicationItem[]>> {
  return serverApiGet<PublicationItem[]>(
    `/workspaces/${encodeURIComponent(workspaceId)}/contents/${encodeURIComponent(contentId)}/publications`,
  );
}

export async function getServerCalendar(
  workspaceId: string,
  query = "",
): Promise<ProbeResult<CalendarData>> {
  return serverApiGet<CalendarData>(
    `/workspaces/${encodeURIComponent(workspaceId)}/calendar${query}`,
  );
}

export async function getServerAssets(
  workspaceId: string,
  query = "?page=1&per_page=30",
): Promise<ProbeResult<ListProbeData<AssetItem>>> {
  return serverApiGetList<AssetItem>(
    `/workspaces/${encodeURIComponent(workspaceId)}/assets${query}`,
  );
}

export async function getServerMediaFolders(
  workspaceId: string,
): Promise<ProbeResult<MediaFolderItem[]>> {
  return serverApiGet<MediaFolderItem[]>(
    `/workspaces/${encodeURIComponent(workspaceId)}/media-folders`,
  );
}

export async function getServerContentAssets(
  workspaceId: string,
  contentId: string,
): Promise<ProbeResult<AssetItem[]>> {
  return serverApiGet<AssetItem[]>(
    `/workspaces/${encodeURIComponent(workspaceId)}/contents/${encodeURIComponent(contentId)}/assets`,
  );
}

export async function getServerAnalytics(
  workspaceId: string,
  query = "",
): Promise<ProbeResult<AnalyticsData>> {
  return serverApiGet<AnalyticsData>(
    `/workspaces/${encodeURIComponent(workspaceId)}/analytics${query}`,
  );
}

export async function getServerAnalyticsHistory(
  workspaceId: string,
  query = "?page=1&per_page=25",
): Promise<ProbeResult<ListProbeData<AnalyticsHistoryItem>>> {
  return serverApiGetList<AnalyticsHistoryItem>(
    `/workspaces/${encodeURIComponent(workspaceId)}/analytics/history${query}`,
  );
}
