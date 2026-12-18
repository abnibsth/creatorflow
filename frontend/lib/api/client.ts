import {
  ApiClientError,
  type AnalyticsData,
  type AnalyticsDateScope,
  type AnalyticsHistoryItem,
  type ApiListResponse,
  type ApiSuccess,
  type AssetDeleteResult,
  type AssetDetailData,
  type AssetItem,
  type AssetKind,
  type AssetScope,
  type AssetSortOption,
  type AssetUploadResult,
  type AttachAssetResult,
  type BatchPublicationMutationResult,
  type BatchSchedulePublicationsPayload,
  type BulkAssetsPayload,
  type BulkAssetsResult,
  type CalendarData,
  type CalendarStatusFilter,
  type ChecklistItem,
  type ContentActivityEvent,
  type ContentArchivedFilter,
  type ContentDeadlineFilter,
  type ContentFormat,
  type ContentItem,
  type ContentSortOption,
  type ContentStage,
  type ConvertIdeaResult,
  type CorrectPublicationPayload,
  type CreateContentPayload,
  type CreateIdeaPayload,
  type CreatePublicationPayload,
  type CsrfHandshakeData,
  type HealthLiveData,
  type HealthReadyData,
  type IdeaCategory,
  type IdeaDurationBucket,
  type IdeaItem,
  type IdeaPlatform,
  type IdeaPriority,
  type IdeaRecommendationsData,
  type IdeaSortOption,
  type IdeaStatusFilter,
  type LoginPayload,
  type MeData,
  type MediaFolderItem,
  type MetricSnapshot,
  type Platform,
  type PublicationItem,
  type PublicationMutationResult,
  type PublishPublicationPayload,
  type RecordMetricSnapshotPayload,
  type RegisterPayload,
  type RegisterResponseData,
  type SaveScriptPayload,
  type SchedulePublicationPayload,
  type ScriptDetail,
  type ScriptListItem,
  type ScriptSortOption,
  type ScriptStatus,
  type UpdateAssetPayload,
  type UpdateContentPayload,
  type UpdateMetricSnapshotPayload,
  type UpdateIdeaPayload,
  type UpdatePublicationPayload,
  type UserProfile,
  type WorkspaceSummary,
  isApiErrorEnvelope,
} from "./types";

const API_BASE = "/api/v1";
const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export interface ApiRequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  headers?: Record<string, string>;
  signal?: AbortSignal;
}

function readCookieValue(name: string): string | null {
  if (typeof document === "undefined") {
    return null;
  }

  const prefix = `${name}=`;
  const parts = document.cookie.split(";");
  for (const part of parts) {
    const trimmed = part.trim();
    if (trimmed.startsWith(prefix)) {
      const raw = trimmed.slice(prefix.length);
      try {
        return decodeURIComponent(raw);
      } catch {
        return raw;
      }
    }
  }

  return null;
}

export function hasXsrfCookie(): boolean {
  return readCookieValue("XSRF-TOKEN") !== null;
}

function buildQuery(params: Record<string, string | number | undefined | null>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && String(value).trim() !== "") {
      search.set(key, String(value));
    }
  }
  const encoded = search.toString();
  return encoded ? `?${encoded}` : "";
}

export async function apiRequest<T>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<T> {
  const method = options.method ?? "GET";
  const headers = new Headers({
    Accept: "application/json",
    ...options.headers,
  });

  let body: BodyInit | undefined;
  if (options.body !== undefined) {
    if (options.body instanceof FormData) {
      body = options.body;
    } else {
      headers.set("Content-Type", "application/json");
      body = JSON.stringify(options.body);
    }
  }

  if (MUTATING_METHODS.has(method)) {
    const xsrf = readCookieValue("XSRF-TOKEN");
    if (xsrf) {
      headers.set("X-XSRF-TOKEN", xsrf);
    }
  }

  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  let response: Response;
  try {
    response = await fetch(`${API_BASE}${normalizedPath}`, {
      method,
      headers,
      body,
      credentials: "include",
      cache: "no-store",
      signal: options.signal,
    });
  } catch {
    throw new ApiClientError({
      status: 0,
      code: "NETWORK_ERROR",
      message: "Gagal terhubung ke server. Periksa koneksi lalu coba lagi.",
    });
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const contentType = response.headers.get("content-type") ?? "";
  const isJson = contentType.includes("application/json");
  const payload: unknown = isJson
    ? await response.json().catch(() => null)
    : null;

  if (!response.ok) {
    if (isApiErrorEnvelope(payload)) {
      throw new ApiClientError({
        status: response.status,
        code: payload.error.code,
        message: payload.error.message,
        fields: payload.error.fields,
        requestId: payload.error.request_id,
      });
    }

    throw new ApiClientError({
      status: response.status,
      code: "HTTP_ERROR",
      message: `Permintaan gagal dengan status ${response.status}.`,
      requestId: response.headers.get("x-request-id") ?? undefined,
    });
  }

  return payload as T;
}

export async function getHealthLive(signal?: AbortSignal): Promise<HealthLiveData> {
  const result = await apiRequest<ApiSuccess<HealthLiveData>>("/health/live", { signal });
  return result.data;
}

export async function getHealthReady(signal?: AbortSignal): Promise<HealthReadyData> {
  const result = await apiRequest<ApiSuccess<HealthReadyData>>("/health/ready", { signal });
  return result.data;
}

export async function initCsrfSession(signal?: AbortSignal): Promise<CsrfHandshakeData> {
  const result = await apiRequest<ApiSuccess<CsrfHandshakeData>>("/auth/csrf", { signal });
  return result.data;
}

async function ensureCsrfCookie(signal?: AbortSignal): Promise<void> {
  if (!hasXsrfCookie()) {
    await initCsrfSession(signal);
  }
}

export async function registerAccount(
  payload: RegisterPayload,
  signal?: AbortSignal,
): Promise<RegisterResponseData> {
  await ensureCsrfCookie(signal);
  const result = await apiRequest<ApiSuccess<RegisterResponseData>>("/auth/register", {
    method: "POST",
    body: payload,
    signal,
  });
  return result.data;
}

export async function loginAccount(
  payload: LoginPayload,
  signal?: AbortSignal,
): Promise<MeData> {
  await ensureCsrfCookie(signal);
  const result = await apiRequest<ApiSuccess<MeData>>("/auth/login", {
    method: "POST",
    body: payload,
    signal,
  });
  return result.data;
}

export async function logoutAccount(signal?: AbortSignal): Promise<void> {
  await ensureCsrfCookie(signal);
  await apiRequest<void>("/auth/logout", {
    method: "POST",
    signal,
  });
}

export async function getMe(signal?: AbortSignal): Promise<MeData> {
  const result = await apiRequest<ApiSuccess<MeData>>("/me", { signal });
  return result.data;
}

export async function updateMe(
  payload: { name: string },
  signal?: AbortSignal,
): Promise<UserProfile> {
  await ensureCsrfCookie(signal);
  const result = await apiRequest<ApiSuccess<{ user: UserProfile }>>("/me", {
    method: "PATCH",
    body: payload,
    signal,
  });
  return result.data.user;
}

export async function updateWorkspace(
  workspaceId: string,
  payload: { name?: string; timezone?: string },
  signal?: AbortSignal,
): Promise<WorkspaceSummary> {
  await ensureCsrfCookie(signal);
  const result = await apiRequest<ApiSuccess<WorkspaceSummary>>(
    `/workspaces/${encodeURIComponent(workspaceId)}`,
    {
      method: "PATCH",
      body: payload,
      signal,
    },
  );
  return result.data;
}

// --- Ideas API ---

export interface ListIdeasParams {
  q?: string;
  tag?: string;
  status?: IdeaStatusFilter;
  category?: IdeaCategory | "";
  platform?: IdeaPlatform | "";
  priority?: IdeaPriority | "";
  sort?: IdeaSortOption;
  page?: number;
  per_page?: number;
}

export async function listIdeas(
  workspaceId: string,
  params: ListIdeasParams = {},
  signal?: AbortSignal,
): Promise<ApiListResponse<IdeaItem>> {
  const query = buildQuery({
    q: params.q,
    tag: params.tag,
    status: params.status,
    category: params.category,
    platform: params.platform,
    priority: params.priority,
    sort: params.sort,
    page: params.page,
    per_page: params.per_page,
  });

  return apiRequest<ApiListResponse<IdeaItem>>(
    `/workspaces/${encodeURIComponent(workspaceId)}/ideas${query}`,
    { signal },
  );
}

export interface GetIdeaRecommendationsParams {
  category?: IdeaCategory | "" | "all";
  platform?: IdeaPlatform | "" | "all";
  style?: ContentFormat | "" | "all";
  duration?: IdeaDurationBucket | "" | "all";
  topic?: string;
  audience?: string;
  exclude?: string[];
  limit?: number;
}

export async function getIdeaRecommendations(
  workspaceId: string,
  params: GetIdeaRecommendationsParams = {},
  signal?: AbortSignal,
): Promise<IdeaRecommendationsData> {
  const query = buildQuery({
    category: params.category,
    platform: params.platform,
    style: params.style,
    duration: params.duration,
    topic: params.topic,
    audience: params.audience,
    exclude:
      params.exclude && params.exclude.length > 0
        ? params.exclude.join(",")
        : undefined,
    limit: params.limit,
  });

  const result = await apiRequest<ApiSuccess<IdeaRecommendationsData>>(
    `/workspaces/${encodeURIComponent(workspaceId)}/ideas/recommendations${query}`,
    { signal },
  );
  return result.data;
}

export async function createIdea(
  workspaceId: string,
  payload: CreateIdeaPayload,
  signal?: AbortSignal,
): Promise<IdeaItem> {
  await ensureCsrfCookie(signal);
  const result = await apiRequest<ApiSuccess<IdeaItem>>(
    `/workspaces/${encodeURIComponent(workspaceId)}/ideas`,
    {
      method: "POST",
      body: payload,
      signal,
    },
  );
  return result.data;
}

export async function updateIdea(
  workspaceId: string,
  ideaId: string,
  payload: UpdateIdeaPayload,
  signal?: AbortSignal,
): Promise<IdeaItem> {
  await ensureCsrfCookie(signal);
  const result = await apiRequest<ApiSuccess<IdeaItem>>(
    `/workspaces/${encodeURIComponent(workspaceId)}/ideas/${encodeURIComponent(ideaId)}`,
    {
      method: "PATCH",
      body: payload,
      signal,
    },
  );
  return result.data;
}

export async function archiveIdea(
  workspaceId: string,
  ideaId: string,
  signal?: AbortSignal,
): Promise<IdeaItem> {
  await ensureCsrfCookie(signal);
  const result = await apiRequest<ApiSuccess<IdeaItem>>(
    `/workspaces/${encodeURIComponent(workspaceId)}/ideas/${encodeURIComponent(ideaId)}`,
    {
      method: "DELETE",
      signal,
    },
  );
  return result.data;
}

export async function deleteIdeaPermanently(
  workspaceId: string,
  ideaId: string,
  signal?: AbortSignal,
): Promise<void> {
  await ensureCsrfCookie(signal);
  await apiRequest<void>(
    `/workspaces/${encodeURIComponent(workspaceId)}/ideas/${encodeURIComponent(ideaId)}?permanent=true`,
    {
      method: "DELETE",
      signal,
    },
  );
}

export async function restoreIdea(
  workspaceId: string,
  ideaId: string,
  signal?: AbortSignal,
): Promise<IdeaItem> {
  await ensureCsrfCookie(signal);
  const result = await apiRequest<ApiSuccess<IdeaItem>>(
    `/workspaces/${encodeURIComponent(workspaceId)}/ideas/${encodeURIComponent(ideaId)}/restore`,
    {
      method: "POST",
      signal,
    },
  );
  return result.data;
}

export async function convertIdea(
  workspaceId: string,
  ideaId: string,
  signal?: AbortSignal,
): Promise<ConvertIdeaResult> {
  await ensureCsrfCookie(signal);
  const result = await apiRequest<ApiSuccess<ConvertIdeaResult>>(
    `/workspaces/${encodeURIComponent(workspaceId)}/ideas/${encodeURIComponent(ideaId)}/convert`,
    {
      method: "POST",
      signal,
    },
  );
  return result.data;
}

// --- Contents API ---

export interface ListContentsParams {
  q?: string;
  stage?: ContentStage | "";
  category?: IdeaCategory | "";
  format?: ContentFormat | "";
  platform?: Platform | "";
  priority?: IdeaPriority | "";
  deadline?: ContentDeadlineFilter;
  sort?: ContentSortOption;
  archived?: ContentArchivedFilter;
  page?: number;
  per_page?: number;
}

export async function listContents(
  workspaceId: string,
  params: ListContentsParams = {},
  signal?: AbortSignal,
): Promise<ApiListResponse<ContentItem>> {
  const query = buildQuery({
    q: params.q,
    stage: params.stage,
    category: params.category,
    format: params.format,
    platform: params.platform,
    priority: params.priority,
    deadline: params.deadline,
    sort: params.sort,
    archived: params.archived,
    page: params.page,
    per_page: params.per_page,
  });

  return apiRequest<ApiListResponse<ContentItem>>(
    `/workspaces/${encodeURIComponent(workspaceId)}/contents${query}`,
    { signal },
  );
}

export async function getContent(
  workspaceId: string,
  contentId: string,
  signal?: AbortSignal,
): Promise<ContentItem> {
  const result = await apiRequest<ApiSuccess<ContentItem>>(
    `/workspaces/${encodeURIComponent(workspaceId)}/contents/${encodeURIComponent(contentId)}`,
    { signal },
  );
  return result.data;
}

export async function createContent(
  workspaceId: string,
  payload: CreateContentPayload,
  signal?: AbortSignal,
): Promise<ContentItem> {
  await ensureCsrfCookie(signal);
  const result = await apiRequest<ApiSuccess<ContentItem>>(
    `/workspaces/${encodeURIComponent(workspaceId)}/contents`,
    {
      method: "POST",
      body: payload,
      signal,
    },
  );
  return result.data;
}

export async function updateContent(
  workspaceId: string,
  contentId: string,
  payload: UpdateContentPayload,
  signal?: AbortSignal,
): Promise<ContentItem> {
  await ensureCsrfCookie(signal);
  const result = await apiRequest<ApiSuccess<ContentItem>>(
    `/workspaces/${encodeURIComponent(workspaceId)}/contents/${encodeURIComponent(contentId)}`,
    {
      method: "PATCH",
      body: payload,
      signal,
    },
  );
  return result.data;
}

export async function archiveContent(
  workspaceId: string,
  contentId: string,
  signal?: AbortSignal,
): Promise<ContentItem> {
  await ensureCsrfCookie(signal);
  const result = await apiRequest<ApiSuccess<ContentItem>>(
    `/workspaces/${encodeURIComponent(workspaceId)}/contents/${encodeURIComponent(contentId)}`,
    {
      method: "DELETE",
      signal,
    },
  );
  return result.data;
}

export async function restoreContent(
  workspaceId: string,
  contentId: string,
  signal?: AbortSignal,
): Promise<ContentItem> {
  await ensureCsrfCookie(signal);
  const result = await apiRequest<ApiSuccess<ContentItem>>(
    `/workspaces/${encodeURIComponent(workspaceId)}/contents/${encodeURIComponent(contentId)}/restore`,
    {
      method: "POST",
      signal,
    },
  );
  return result.data;
}

export async function transitionContentStage(
  workspaceId: string,
  contentId: string,
  payload: { stage: ContentStage; position?: number; version: number },
  signal?: AbortSignal,
): Promise<ContentItem> {
  await ensureCsrfCookie(signal);
  const result = await apiRequest<ApiSuccess<ContentItem>>(
    `/workspaces/${encodeURIComponent(workspaceId)}/contents/${encodeURIComponent(contentId)}/transition`,
    {
      method: "POST",
      body: payload,
      signal,
    },
  );
  return result.data;
}

export async function reorderContent(
  workspaceId: string,
  contentId: string,
  payload: { position: number; version: number },
  signal?: AbortSignal,
): Promise<ContentItem> {
  await ensureCsrfCookie(signal);
  const result = await apiRequest<ApiSuccess<ContentItem>>(
    `/workspaces/${encodeURIComponent(workspaceId)}/contents/${encodeURIComponent(contentId)}/reorder`,
    {
      method: "POST",
      body: payload,
      signal,
    },
  );
  return result.data;
}

export async function reopenContent(
  workspaceId: string,
  contentId: string,
  payload: { version: number },
  signal?: AbortSignal,
): Promise<ContentItem> {
  await ensureCsrfCookie(signal);
  const result = await apiRequest<ApiSuccess<ContentItem>>(
    `/workspaces/${encodeURIComponent(workspaceId)}/contents/${encodeURIComponent(contentId)}/reopen`,
    {
      method: "POST",
      body: payload,
      signal,
    },
  );
  return result.data;
}

// --- Script, Checklist, Activity API ---

export interface ListScriptsParams {
  q?: string;
  status?: ScriptStatus | "all" | "";
  platform?: Platform | "";
  sort?: ScriptSortOption;
  page?: number;
  per_page?: number;
}

export async function listScripts(
  workspaceId: string,
  params: ListScriptsParams = {},
  signal?: AbortSignal,
): Promise<ApiListResponse<ScriptListItem>> {
  const query = buildQuery({
    q: params.q,
    status: params.status,
    platform: params.platform,
    sort: params.sort,
    page: params.page,
    per_page: params.per_page,
  });

  return apiRequest<ApiListResponse<ScriptListItem>>(
    `/workspaces/${encodeURIComponent(workspaceId)}/scripts${query}`,
    { signal },
  );
}

export async function getContentScript(
  workspaceId: string,
  contentId: string,
  signal?: AbortSignal,
): Promise<ScriptDetail> {
  const result = await apiRequest<ApiSuccess<ScriptDetail>>(
    `/workspaces/${encodeURIComponent(workspaceId)}/contents/${encodeURIComponent(contentId)}/script`,
    { signal },
  );
  return result.data;
}

export async function saveContentScript(
  workspaceId: string,
  contentId: string,
  payload: SaveScriptPayload,
  signal?: AbortSignal,
): Promise<ScriptDetail> {
  await ensureCsrfCookie(signal);
  const result = await apiRequest<ApiSuccess<ScriptDetail>>(
    `/workspaces/${encodeURIComponent(workspaceId)}/contents/${encodeURIComponent(contentId)}/script`,
    {
      method: "PUT",
      body: payload,
      signal,
    },
  );
  return result.data;
}

export async function listChecklistItems(
  workspaceId: string,
  contentId: string,
  signal?: AbortSignal,
): Promise<ChecklistItem[]> {
  const result = await apiRequest<ApiSuccess<ChecklistItem[]>>(
    `/workspaces/${encodeURIComponent(workspaceId)}/contents/${encodeURIComponent(contentId)}/checklist`,
    { signal },
  );
  return result.data;
}

export async function createChecklistItem(
  workspaceId: string,
  contentId: string,
  payload: { title: string },
  signal?: AbortSignal,
): Promise<ChecklistItem> {
  await ensureCsrfCookie(signal);
  const result = await apiRequest<ApiSuccess<ChecklistItem>>(
    `/workspaces/${encodeURIComponent(workspaceId)}/contents/${encodeURIComponent(contentId)}/checklist`,
    {
      method: "POST",
      body: payload,
      signal,
    },
  );
  return result.data;
}

export async function batchCreateChecklistItems(
  workspaceId: string,
  contentId: string,
  payload: { titles: string[] },
  signal?: AbortSignal,
): Promise<ChecklistItem[]> {
  await ensureCsrfCookie(signal);
  const result = await apiRequest<ApiSuccess<ChecklistItem[]>>(
    `/workspaces/${encodeURIComponent(workspaceId)}/contents/${encodeURIComponent(contentId)}/checklist/batch`,
    {
      method: "POST",
      body: payload,
      signal,
    },
  );
  return result.data;
}

export async function reorderChecklistItems(
  workspaceId: string,
  contentId: string,
  payload: { item_ids: string[] },
  signal?: AbortSignal,
): Promise<ChecklistItem[]> {
  await ensureCsrfCookie(signal);
  const result = await apiRequest<ApiSuccess<ChecklistItem[]>>(
    `/workspaces/${encodeURIComponent(workspaceId)}/contents/${encodeURIComponent(contentId)}/checklist/reorder`,
    {
      method: "POST",
      body: payload,
      signal,
    },
  );
  return result.data;
}

export async function updateChecklistItem(
  workspaceId: string,
  contentId: string,
  itemId: string,
  payload: { title?: string; completed?: boolean; position?: number },
  signal?: AbortSignal,
): Promise<ChecklistItem> {
  await ensureCsrfCookie(signal);
  const result = await apiRequest<ApiSuccess<ChecklistItem>>(
    `/workspaces/${encodeURIComponent(workspaceId)}/contents/${encodeURIComponent(contentId)}/checklist/${encodeURIComponent(itemId)}`,
    {
      method: "PATCH",
      body: payload,
      signal,
    },
  );
  return result.data;
}

export async function deleteChecklistItem(
  workspaceId: string,
  contentId: string,
  itemId: string,
  signal?: AbortSignal,
): Promise<void> {
  await ensureCsrfCookie(signal);
  await apiRequest<void>(
    `/workspaces/${encodeURIComponent(workspaceId)}/contents/${encodeURIComponent(contentId)}/checklist/${encodeURIComponent(itemId)}`,
    {
      method: "DELETE",
      signal,
    },
  );
}

export async function listContentActivity(
  workspaceId: string,
  contentId: string,
  signal?: AbortSignal,
): Promise<ContentActivityEvent[]> {
  const result = await apiRequest<ApiSuccess<ContentActivityEvent[]>>(
    `/workspaces/${encodeURIComponent(workspaceId)}/contents/${encodeURIComponent(contentId)}/activity`,
    { signal },
  );
  return result.data;
}

// --- Publications & Calendar API (Phase 3) ---

export async function listContentPublications(
  workspaceId: string,
  contentId: string,
  signal?: AbortSignal,
): Promise<PublicationItem[]> {
  const result = await apiRequest<ApiSuccess<PublicationItem[]>>(
    `/workspaces/${encodeURIComponent(workspaceId)}/contents/${encodeURIComponent(contentId)}/publications`,
    { signal },
  );
  return result.data;
}

export async function createContentPublication(
  workspaceId: string,
  contentId: string,
  payload: CreatePublicationPayload,
  signal?: AbortSignal,
): Promise<PublicationMutationResult> {
  await ensureCsrfCookie(signal);
  const result = await apiRequest<ApiSuccess<PublicationMutationResult>>(
    `/workspaces/${encodeURIComponent(workspaceId)}/contents/${encodeURIComponent(contentId)}/publications`,
    {
      method: "POST",
      body: payload,
      signal,
    },
  );
  return result.data;
}

export async function batchCreateContentPublications(
  workspaceId: string,
  contentId: string,
  payload: BatchSchedulePublicationsPayload,
  signal?: AbortSignal,
): Promise<BatchPublicationMutationResult> {
  await ensureCsrfCookie(signal);
  const result = await apiRequest<ApiSuccess<BatchPublicationMutationResult>>(
    `/workspaces/${encodeURIComponent(workspaceId)}/contents/${encodeURIComponent(contentId)}/publications/batch`,
    {
      method: "POST",
      body: payload,
      signal,
    },
  );
  return result.data;
}

export async function updatePublication(
  workspaceId: string,
  publicationId: string,
  payload: UpdatePublicationPayload,
  signal?: AbortSignal,
): Promise<PublicationMutationResult> {
  await ensureCsrfCookie(signal);
  const result = await apiRequest<ApiSuccess<PublicationMutationResult>>(
    `/workspaces/${encodeURIComponent(workspaceId)}/publications/${encodeURIComponent(publicationId)}`,
    {
      method: "PATCH",
      body: payload,
      signal,
    },
  );
  return result.data;
}

export async function schedulePublication(
  workspaceId: string,
  publicationId: string,
  payload: SchedulePublicationPayload,
  signal?: AbortSignal,
): Promise<PublicationMutationResult> {
  await ensureCsrfCookie(signal);
  const result = await apiRequest<ApiSuccess<PublicationMutationResult>>(
    `/workspaces/${encodeURIComponent(workspaceId)}/publications/${encodeURIComponent(publicationId)}/schedule`,
    {
      method: "POST",
      body: payload,
      signal,
    },
  );
  return result.data;
}

export async function publishPublication(
  workspaceId: string,
  publicationId: string,
  payload: PublishPublicationPayload,
  signal?: AbortSignal,
): Promise<PublicationMutationResult> {
  await ensureCsrfCookie(signal);
  const result = await apiRequest<ApiSuccess<PublicationMutationResult>>(
    `/workspaces/${encodeURIComponent(workspaceId)}/publications/${encodeURIComponent(publicationId)}/publish`,
    {
      method: "POST",
      body: payload,
      signal,
    },
  );
  return result.data;
}

export async function cancelPublication(
  workspaceId: string,
  publicationId: string,
  payload: { version: number },
  signal?: AbortSignal,
): Promise<PublicationMutationResult> {
  await ensureCsrfCookie(signal);
  const result = await apiRequest<ApiSuccess<PublicationMutationResult>>(
    `/workspaces/${encodeURIComponent(workspaceId)}/publications/${encodeURIComponent(publicationId)}/cancel`,
    {
      method: "POST",
      body: payload,
      signal,
    },
  );
  return result.data;
}

export async function correctPublication(
  workspaceId: string,
  publicationId: string,
  payload: CorrectPublicationPayload,
  signal?: AbortSignal,
): Promise<{ publication: PublicationItem }> {
  await ensureCsrfCookie(signal);
  const result = await apiRequest<ApiSuccess<{ publication: PublicationItem }>>(
    `/workspaces/${encodeURIComponent(workspaceId)}/publications/${encodeURIComponent(publicationId)}/correct`,
    {
      method: "POST",
      body: payload,
      signal,
    },
  );
  return result.data;
}

export interface GetCalendarParams {
  from?: string;
  to?: string;
  platform?: Platform | "";
  status?: CalendarStatusFilter;
}

export async function getCalendar(
  workspaceId: string,
  params: GetCalendarParams = {},
  signal?: AbortSignal,
): Promise<CalendarData> {
  const query = buildQuery({
    from: params.from,
    to: params.to,
    platform: params.platform,
    status: params.status,
  });

  const result = await apiRequest<ApiSuccess<CalendarData>>(
    `/workspaces/${encodeURIComponent(workspaceId)}/calendar${query}`,
    { signal },
  );
  return result.data;
}

// --- Private Media API (Phase 4) ---

export interface ListAssetsParams {
  q?: string;
  kind?: AssetKind | "all";
  folder_id?: string;
  scope?: AssetScope;
  favorite?: boolean;
  sort?: AssetSortOption;
  page?: number;
  per_page?: number;
}

export async function listAssets(
  workspaceId: string,
  params: ListAssetsParams = {},
  signal?: AbortSignal,
): Promise<ApiListResponse<AssetItem>> {
  const query = buildQuery({
    q: params.q,
    kind: params.kind,
    folder_id: params.folder_id,
    scope: params.scope,
    favorite: params.favorite ? "true" : undefined,
    sort: params.sort,
    page: params.page,
    per_page: params.per_page,
  });

  return apiRequest<ApiListResponse<AssetItem>>(
    `/workspaces/${encodeURIComponent(workspaceId)}/assets${query}`,
    { signal },
  );
}

export async function getAssetDetail(
  workspaceId: string,
  assetId: string,
  signal?: AbortSignal,
): Promise<AssetDetailData> {
  const result = await apiRequest<ApiSuccess<AssetDetailData>>(
    `/workspaces/${encodeURIComponent(workspaceId)}/assets/${encodeURIComponent(assetId)}`,
    { signal },
  );
  return result.data;
}

export function getAssetFileUrl(
  workspaceId: string,
  assetId: string,
  download = false,
): string {
  const base = `${API_BASE}/workspaces/${encodeURIComponent(workspaceId)}/assets/${encodeURIComponent(assetId)}/file`;
  return download ? `${base}?download=1` : base;
}

export async function uploadAssetWithProgress(
  workspaceId: string,
  file: File,
  options: {
    contentId?: string;
    folderId?: string | null;
    width?: number | null;
    height?: number | null;
    durationSeconds?: number | null;
    onProgress?: (percent: number) => void;
    signal?: AbortSignal;
  } = {},
): Promise<AssetUploadResult> {
  if (options.signal?.aborted) {
    throw new ApiClientError({
      status: 0,
      code: "UPLOAD_ABORTED",
      message: "Unggahan dibatalkan.",
    });
  }

  await ensureCsrfCookie(options.signal);

  const formData = new FormData();
  formData.append("file", file);
  if (options.contentId) {
    formData.append("content_id", options.contentId);
  }
  if (options.folderId) {
    formData.append("folder_id", options.folderId);
  }
  if (typeof options.width === "number" && options.width > 0) {
    formData.append("width", String(Math.round(options.width)));
  }
  if (typeof options.height === "number" && options.height > 0) {
    formData.append("height", String(Math.round(options.height)));
  }
  if (typeof options.durationSeconds === "number" && options.durationSeconds >= 0) {
    formData.append("duration_seconds", String(Math.round(options.durationSeconds)));
  }

  return new Promise<AssetUploadResult>((resolve, reject) => {
    const xhr = new XMLHttpRequest();

    const cleanupAbort = () => {
      options.signal?.removeEventListener("abort", handleAbort);
    };

    const handleAbort = () => {
      xhr.abort();
    };

    if (options.signal) {
      if (options.signal.aborted) {
        reject(
          new ApiClientError({
            status: 0,
            code: "UPLOAD_ABORTED",
            message: "Unggahan dibatalkan.",
          }),
        );
        return;
      }
      options.signal.addEventListener("abort", handleAbort, { once: true });
    }

    xhr.open(
      "POST",
      `${API_BASE}/workspaces/${encodeURIComponent(workspaceId)}/assets`,
      true,
    );
    xhr.withCredentials = true;
    xhr.setRequestHeader("Accept", "application/json");

    const xsrf = readCookieValue("XSRF-TOKEN");
    if (xsrf) {
      xhr.setRequestHeader("X-XSRF-TOKEN", xsrf);
    }

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        const pct = Math.min(100, Math.round((event.loaded / event.total) * 100));
        options.onProgress?.(pct);
      }
    };

    xhr.onabort = () => {
      cleanupAbort();
      reject(
        new ApiClientError({
          status: 0,
          code: "UPLOAD_ABORTED",
          message: "Unggahan dibatalkan.",
        }),
      );
    };

    xhr.onerror = () => {
      cleanupAbort();
      reject(
        new ApiClientError({
          status: 0,
          code: "NETWORK_ERROR",
          message: "Unggahan terputus karena gangguan jaringan. Coba unggah ulang.",
        }),
      );
    };

    xhr.onload = () => {
      cleanupAbort();
      let parsed: unknown = null;
      try {
        parsed = xhr.responseText ? JSON.parse(xhr.responseText) : null;
      } catch {
        parsed = null;
      }

      if (xhr.status >= 200 && xhr.status < 300 && parsed && typeof parsed === "object" && "data" in parsed) {
        options.onProgress?.(100);
        resolve((parsed as ApiSuccess<AssetUploadResult>).data);
        return;
      }

      if (isApiErrorEnvelope(parsed)) {
        reject(
          new ApiClientError({
            status: xhr.status,
            code: parsed.error.code,
            message: parsed.error.message,
            fields: parsed.error.fields,
            requestId: parsed.error.request_id,
          }),
        );
        return;
      }

      reject(
        new ApiClientError({
          status: xhr.status,
          code: xhr.status === 413 ? "PAYLOAD_TOO_LARGE" : "HTTP_ERROR",
          message:
            xhr.status === 413
              ? "Ukuran file melebihi batas unggahan server."
              : `Unggahan gagal dengan status ${xhr.status}.`,
        }),
      );
    };

    xhr.send(formData);
  });
}

export async function updateAsset(
  workspaceId: string,
  assetId: string,
  payload: UpdateAssetPayload,
  signal?: AbortSignal,
): Promise<AssetItem> {
  await ensureCsrfCookie(signal);
  const result = await apiRequest<ApiSuccess<{ asset: AssetItem }>>(
    `/workspaces/${encodeURIComponent(workspaceId)}/assets/${encodeURIComponent(assetId)}`,
    {
      method: "PATCH",
      body: payload,
      signal,
    },
  );
  return result.data.asset;
}

export async function trashAsset(
  workspaceId: string,
  assetId: string,
  force = false,
  signal?: AbortSignal,
): Promise<AssetItem> {
  await ensureCsrfCookie(signal);
  const query = force ? "?force=true" : "";
  const result = await apiRequest<ApiSuccess<{ asset: AssetItem }>>(
    `/workspaces/${encodeURIComponent(workspaceId)}/assets/${encodeURIComponent(assetId)}/trash${query}`,
    {
      method: "POST",
      signal,
    },
  );
  return result.data.asset;
}

export async function restoreAsset(
  workspaceId: string,
  assetId: string,
  signal?: AbortSignal,
): Promise<AssetItem> {
  await ensureCsrfCookie(signal);
  const result = await apiRequest<ApiSuccess<{ asset: AssetItem }>>(
    `/workspaces/${encodeURIComponent(workspaceId)}/assets/${encodeURIComponent(assetId)}/restore`,
    {
      method: "POST",
      signal,
    },
  );
  return result.data.asset;
}

export async function bulkAssetsAction(
  workspaceId: string,
  payload: BulkAssetsPayload,
  signal?: AbortSignal,
): Promise<BulkAssetsResult> {
  await ensureCsrfCookie(signal);
  const result = await apiRequest<ApiSuccess<BulkAssetsResult>>(
    `/workspaces/${encodeURIComponent(workspaceId)}/assets/bulk`,
    {
      method: "POST",
      body: payload,
      signal,
    },
  );
  return result.data;
}

export async function deleteAsset(
  workspaceId: string,
  assetId: string,
  force = false,
  signal?: AbortSignal,
): Promise<AssetDeleteResult> {
  await ensureCsrfCookie(signal);
  const query = force ? "?force=true" : "";
  const result = await apiRequest<ApiSuccess<AssetDeleteResult>>(
    `/workspaces/${encodeURIComponent(workspaceId)}/assets/${encodeURIComponent(assetId)}${query}`,
    {
      method: "DELETE",
      signal,
    },
  );
  return result.data;
}

export async function listMediaFolders(
  workspaceId: string,
  signal?: AbortSignal,
): Promise<MediaFolderItem[]> {
  const result = await apiRequest<ApiSuccess<MediaFolderItem[]>>(
    `/workspaces/${encodeURIComponent(workspaceId)}/media-folders`,
    { signal },
  );
  return result.data;
}

export async function createMediaFolder(
  workspaceId: string,
  payload: { name: string; parent_id?: string | null },
  signal?: AbortSignal,
): Promise<MediaFolderItem> {
  await ensureCsrfCookie(signal);
  const result = await apiRequest<ApiSuccess<MediaFolderItem>>(
    `/workspaces/${encodeURIComponent(workspaceId)}/media-folders`,
    {
      method: "POST",
      body: payload,
      signal,
    },
  );
  return result.data;
}

export async function updateMediaFolder(
  workspaceId: string,
  folderId: string,
  payload: { name?: string; parent_id?: string | null },
  signal?: AbortSignal,
): Promise<MediaFolderItem> {
  await ensureCsrfCookie(signal);
  const result = await apiRequest<ApiSuccess<MediaFolderItem>>(
    `/workspaces/${encodeURIComponent(workspaceId)}/media-folders/${encodeURIComponent(folderId)}`,
    {
      method: "PATCH",
      body: payload,
      signal,
    },
  );
  return result.data;
}

export async function deleteMediaFolder(
  workspaceId: string,
  folderId: string,
  signal?: AbortSignal,
): Promise<void> {
  await ensureCsrfCookie(signal);
  await apiRequest<void>(
    `/workspaces/${encodeURIComponent(workspaceId)}/media-folders/${encodeURIComponent(folderId)}`,
    {
      method: "DELETE",
      signal,
    },
  );
}

export async function listContentAssets(
  workspaceId: string,
  contentId: string,
  signal?: AbortSignal,
): Promise<AssetItem[]> {
  const result = await apiRequest<ApiSuccess<AssetItem[]>>(
    `/workspaces/${encodeURIComponent(workspaceId)}/contents/${encodeURIComponent(contentId)}/assets`,
    { signal },
  );
  return result.data;
}

export async function attachAssetToContent(
  workspaceId: string,
  contentId: string,
  assetId: string,
  signal?: AbortSignal,
): Promise<AttachAssetResult> {
  await ensureCsrfCookie(signal);
  const result = await apiRequest<ApiSuccess<AttachAssetResult>>(
    `/workspaces/${encodeURIComponent(workspaceId)}/contents/${encodeURIComponent(contentId)}/assets/${encodeURIComponent(assetId)}`,
    {
      method: "POST",
      signal,
    },
  );
  return result.data;
}

export async function detachAssetFromContent(
  workspaceId: string,
  contentId: string,
  assetId: string,
  signal?: AbortSignal,
): Promise<void> {
  await ensureCsrfCookie(signal);
  await apiRequest<void>(
    `/workspaces/${encodeURIComponent(workspaceId)}/contents/${encodeURIComponent(contentId)}/assets/${encodeURIComponent(assetId)}`,
    {
      method: "DELETE",
      signal,
    },
  );
}

// --- Manual Analytics API (Phase 4) ---

export async function listPublicationMetrics(
  workspaceId: string,
  publicationId: string,
  signal?: AbortSignal,
): Promise<MetricSnapshot[]> {
  const result = await apiRequest<ApiSuccess<MetricSnapshot[]>>(
    `/workspaces/${encodeURIComponent(workspaceId)}/publications/${encodeURIComponent(publicationId)}/metrics`,
    { signal },
  );
  return result.data;
}

export async function recordPublicationMetric(
  workspaceId: string,
  publicationId: string,
  payload: RecordMetricSnapshotPayload,
  signal?: AbortSignal,
): Promise<MetricSnapshot> {
  await ensureCsrfCookie(signal);
  const result = await apiRequest<ApiSuccess<MetricSnapshot>>(
    `/workspaces/${encodeURIComponent(workspaceId)}/publications/${encodeURIComponent(publicationId)}/metrics`,
    {
      method: "POST",
      body: payload,
      signal,
    },
  );
  return result.data;
}

export async function updatePublicationMetric(
  workspaceId: string,
  publicationId: string,
  snapshotId: string,
  payload: UpdateMetricSnapshotPayload,
  signal?: AbortSignal,
): Promise<MetricSnapshot> {
  await ensureCsrfCookie(signal);
  const result = await apiRequest<ApiSuccess<MetricSnapshot>>(
    `/workspaces/${encodeURIComponent(workspaceId)}/publications/${encodeURIComponent(publicationId)}/metrics/${encodeURIComponent(snapshotId)}`,
    {
      method: "PATCH",
      body: payload,
      signal,
    },
  );
  return result.data;
}

export interface GetAnalyticsParams {
  platform?: Platform | "";
  date_scope?: AnalyticsDateScope;
  from?: string;
  to?: string;
}

export async function getWorkspaceAnalytics(
  workspaceId: string,
  params: GetAnalyticsParams = {},
  signal?: AbortSignal,
): Promise<AnalyticsData> {
  const query = buildQuery({
    platform: params.platform,
    date_scope: params.date_scope,
    from: params.from,
    to: params.to,
  });

  const result = await apiRequest<ApiSuccess<AnalyticsData>>(
    `/workspaces/${encodeURIComponent(workspaceId)}/analytics${query}`,
    { signal },
  );
  return result.data;
}

export interface ListAnalyticsHistoryParams {
  platform?: Platform | "";
  publication_id?: string;
  from?: string;
  to?: string;
  page?: number;
  per_page?: number;
}

export async function listAnalyticsHistory(
  workspaceId: string,
  params: ListAnalyticsHistoryParams = {},
  signal?: AbortSignal,
): Promise<ApiListResponse<AnalyticsHistoryItem>> {
  const query = buildQuery({
    platform: params.platform,
    publication_id: params.publication_id,
    from: params.from,
    to: params.to,
    page: params.page,
    per_page: params.per_page,
  });

  return apiRequest<ApiListResponse<AnalyticsHistoryItem>>(
    `/workspaces/${encodeURIComponent(workspaceId)}/analytics/history${query}`,
    { signal },
  );
}
