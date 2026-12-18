export interface ApiMeta {
  page: number;
  per_page: number;
  total: number;
}

export interface ApiSuccess<T> {
  data: T;
}

export interface ApiListResponse<T> {
  data: T[];
  meta: ApiMeta;
}

export interface ApiErrorBody {
  code: string;
  message: string;
  fields?: Record<string, string[]>;
  request_id: string;
}

export interface ApiErrorEnvelope {
  error: ApiErrorBody;
}

export interface HealthLiveData {
  status: "ok";
  service: string;
  timestamp: string;
}

export interface HealthReadyData {
  status: "ready";
  service: string;
  checks: {
    database: string;
  };
  timestamp: string;
}

export interface CsrfHandshakeData {
  csrf_ready: boolean;
}

export type WorkspaceRole = "owner" | "editor" | "viewer";

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  email_verified_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface WorkspaceSummary {
  id: string;
  name: string;
  timezone: string;
  owner_id: string;
  role: WorkspaceRole;
  created_at: string;
  updated_at: string;
}

export interface MeData {
  user: UserProfile;
  workspaces: WorkspaceSummary[];
}

export interface RegisterPayload {
  name: string;
  email: string;
  password: string;
  password_confirmation: string;
  workspace_name?: string;
}

export interface RegisterResponseData {
  user: UserProfile;
  workspace: WorkspaceSummary;
}

export interface LoginPayload {
  email: string;
  password: string;
  remember?: boolean;
}

export interface OverviewCounts {
  total_ideas?: number;
  ideas_unconverted: number;
  active_production: number;
  scheduled: number;
  published: number;
  scripts_count?: number;
}

export interface StorageUsage {
  used_bytes: number;
  quota_bytes: number;
  max_file_bytes?: number;
  assets_count?: number;
}

export interface PipelineSummary {
  draft: number;
  scripting: number;
  production: number;
  review: number;
  ready: number;
  completed: number;
  total: number;
}

export interface OnboardingProgress {
  has_idea: boolean;
  has_script: boolean;
  has_content: boolean;
  has_scheduled: boolean;
  has_published: boolean;
  completed_steps: number;
  total_steps: number;
}

export interface UpcomingPublicationItem {
  id: string;
  content_id: string;
  title: string;
  platform: Platform;
  status: PublicationStatus;
  scheduled_at: string;
  is_overdue: boolean;
}

export interface ActivityEntryItem {
  id: string;
  content_id: string | null;
  actor_name: string;
  action: string;
  summary: string;
  created_at: string;
}

export interface WorkspaceOverviewData {
  workspace: WorkspaceSummary;
  counts: OverviewCounts;
  pipeline?: PipelineSummary;
  onboarding?: OnboardingProgress;
  storage: StorageUsage;
  upcoming_publications: UpcomingPublicationItem[];
  recent_contents?: ContentItem[];
  recent_activity: ActivityEntryItem[];
  is_empty: boolean;
}

export type ContentFormat =
  | "short_video"
  | "stickman_animation"
  | "education"
  | "storytelling"
  | "other";

export type Platform = "tiktok" | "youtube_shorts" | "instagram_reels";

export type IdeaPlatform = Platform | "youtube";

export type IdeaPriority = "low" | "medium" | "high";

export type IdeaCategory =
  | "umum"
  | "edukasi"
  | "produktivitas"
  | "storytelling"
  | "animasi"
  | "teknologi"
  | "bisnis"
  | "kreativitas"
  | "gaya_hidup";

export type IdeaSortOption =
  | "updated_desc"
  | "created_desc"
  | "priority_desc"
  | "title_asc";

export type IdeaDurationBucket = "short" | "medium" | "long";

export type ContentStage =
  | "draft"
  | "scripting"
  | "production"
  | "review"
  | "ready"
  | "completed";

export type IdeaStatusFilter =
  | "active"
  | "unconverted"
  | "converted"
  | "archived"
  | "all";

export type ContentArchivedFilter = "false" | "true" | "all";

export type ContentDeadlineFilter = "" | "overdue" | "today" | "upcoming" | "none";

export type ContentSortOption =
  | "board"
  | "updated_desc"
  | "due_asc"
  | "priority_desc"
  | "title_asc";

export interface IdeaItem {
  id: string;
  workspace_id: string;
  title: string;
  hook?: string | null;
  description: string | null;
  category?: IdeaCategory;
  format: ContentFormat;
  platform?: IdeaPlatform;
  priority?: IdeaPriority;
  estimated_duration?: string | null;
  source_key?: string | null;
  tags: string[];
  reference_url: string | null;
  notes: string | null;
  archived_at: string | null;
  version: number;
  created_at: string;
  updated_at: string;
  converted_content_id: string | null;
}

export interface CreateIdeaPayload {
  title: string;
  hook?: string | null;
  description?: string | null;
  category?: IdeaCategory;
  format?: ContentFormat;
  platform?: IdeaPlatform;
  priority?: IdeaPriority;
  estimated_duration?: string | null;
  source_key?: string | null;
  tags?: string[];
  reference_url?: string | null;
  notes?: string | null;
}

export interface UpdateIdeaPayload {
  title?: string;
  hook?: string | null;
  description?: string | null;
  category?: IdeaCategory;
  format?: ContentFormat;
  platform?: IdeaPlatform;
  priority?: IdeaPriority;
  estimated_duration?: string | null;
  tags?: string[];
  reference_url?: string | null;
  notes?: string | null;
  version: number;
}

export interface IdeaRecommendationItem {
  key: string;
  title: string;
  category: IdeaCategory;
  category_label: string;
  hook: string;
  description: string;
  platform: IdeaPlatform;
  format: ContentFormat;
  estimated_duration: string;
  duration_bucket: IdeaDurationBucket;
  audience: string;
  tags: string[];
  source_type: string;
}

export interface RecommendationCategoryOption {
  value: IdeaCategory;
  label: string;
}

export interface IdeaRecommendationsData {
  source: string;
  source_label: string;
  ai_enabled: boolean;
  categories: RecommendationCategoryOption[];
  items: IdeaRecommendationItem[];
  total_available: number;
}

export interface ContentItem {
  id: string;
  workspace_id: string;
  idea_id: string | null;
  title: string;
  category?: IdeaCategory;
  format: ContentFormat;
  stage: ContentStage;
  priority?: IdeaPriority;
  position?: number;
  tags: string[];
  platforms: Platform[];
  notes: string | null;
  source_reference_url: string | null;
  due_at: string | null;
  archived_at: string | null;
  version: number;
  created_at: string;
  updated_at: string;
  checklist_total: number;
  checklist_done: number;
  assets_count?: number;
  thumbnail_asset_id?: string | null;
  script_duration_seconds?: number;
}

export interface ConvertIdeaResult {
  content: ContentItem;
  already_converted: boolean;
}

export interface CreateContentPayload {
  title: string;
  category?: IdeaCategory;
  format?: ContentFormat;
  priority?: IdeaPriority;
  tags?: string[];
  platforms?: Platform[];
  notes?: string | null;
  source_reference_url?: string | null;
  due_at?: string | null;
  checklist_items?: string[];
}

export interface UpdateContentPayload {
  title?: string;
  category?: IdeaCategory;
  format?: ContentFormat;
  priority?: IdeaPriority;
  tags?: string[];
  platforms?: Platform[];
  notes?: string | null;
  source_reference_url?: string | null;
  due_at?: string | null;
  version: number;
}

export interface ChecklistItem {
  id: string;
  workspace_id: string;
  content_id: string;
  title: string;
  position: number;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export type ScriptStatus = "empty" | "drafting" | "in_production" | "ready";

export type ScriptSortOption =
  | "updated_desc"
  | "created_desc"
  | "title_asc"
  | "duration_desc";

export interface ScriptListItem {
  content_id: string;
  workspace_id: string;
  idea_id: string | null;
  title: string;
  format: ContentFormat;
  category: IdeaCategory;
  stage: ContentStage;
  platforms: Platform[];
  content_version: number;
  content_created_at: string;
  content_updated_at: string;
  script_id: string | null;
  script_version: number;
  script_updated_at: string | null;
  last_modified_at: string;
  has_script: boolean;
  script_status: ScriptStatus;
  hook_preview: string;
  word_count: number;
  scene_count: number;
  storyboard_duration_seconds: number;
}

export interface ScriptScene {
  id: string;
  script_id: string;
  position: number;
  title?: string;
  narration: string;
  visual: string;
  sfx_notes?: string;
  duration_seconds: number | null;
  asset_id?: string | null;
  created_at: string;
  updated_at: string;
}

export interface ScriptSceneInput {
  title?: string;
  narration: string;
  visual: string;
  sfx_notes?: string;
  duration_seconds: number | null;
  asset_id?: string | null;
}

export interface ScriptDetail {
  id: string | null;
  content_id: string;
  hook: string;
  body: string;
  cta: string;
  version: number;
  updated_at: string | null;
  scenes: ScriptScene[];
}

export interface SaveScriptPayload {
  hook: string;
  body: string;
  cta: string;
  version: number;
  scenes: ScriptSceneInput[];
}

export interface ContentActivityEvent {
  id: string;
  content_id: string | null;
  actor_id: string;
  actor_name: string;
  action: string;
  summary: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

export type PublicationStatus = "draft" | "scheduled" | "published" | "canceled";

export type CalendarStatusFilter =
  | "active"
  | "scheduled"
  | "overdue"
  | "published"
  | "canceled"
  | "all";

export interface PublicationItem {
  id: string;
  workspace_id: string;
  content_id: string;
  platform: Platform;
  caption: string;
  notes?: string | null;
  status: PublicationStatus;
  scheduled_at: string | null;
  published_at: string | null;
  published_url: string | null;
  version: number;
  created_at: string;
  updated_at: string;
  is_overdue: boolean;
}

export interface PublicationMutationResult {
  publication: PublicationItem;
  content_stage: ContentStage;
}

export interface BatchPublicationMutationResult {
  publications: PublicationItem[];
  content_stage: ContentStage;
}

export interface CreatePublicationPayload {
  platform: Platform;
  caption?: string;
  notes?: string | null;
  scheduled_at?: string | null;
}

export interface BatchScheduleItemPayload {
  platform: Platform;
  caption?: string;
  notes?: string | null;
  scheduled_at: string;
}

export interface BatchSchedulePublicationsPayload {
  items: BatchScheduleItemPayload[];
}

export interface UpdatePublicationPayload {
  caption?: string;
  notes?: string | null;
  scheduled_at?: string | null;
  version: number;
}

export interface SchedulePublicationPayload {
  scheduled_at: string;
  caption?: string;
  notes?: string | null;
  version: number;
}

export interface PublishPublicationPayload {
  published_url: string;
  published_at: string;
  caption?: string;
  version: number;
}

export interface CorrectPublicationPayload {
  published_url?: string;
  published_at?: string;
  caption?: string;
  reason: string;
  version: number;
}

export interface CalendarPublicationItem extends PublicationItem {
  content_title: string;
  content_format: ContentFormat;
  content_stage: ContentStage;
  content_archived_at: string | null;
  thumbnail_asset_id?: string | null;
}

export interface CalendarData {
  from: string;
  to: string;
  timezone: string;
  items: CalendarPublicationItem[];
}

export type AssetKind = "image" | "audio" | "video" | "";

export type AssetScope = "active" | "trash" | "all";

export type AssetSortOption = "latest" | "oldest" | "name_asc" | "size_desc";

export interface MediaFolderItem {
  id: string;
  workspace_id: string;
  parent_id: string | null;
  name: string;
  created_by: string;
  created_at: string;
  updated_at: string;
  asset_count: number;
  child_folder_count: number;
}

export interface AssetItem {
  id: string;
  workspace_id: string;
  folder_id?: string | null;
  filename: string;
  mime: string;
  bytes: number;
  is_favorite?: boolean;
  width?: number | null;
  height?: number | null;
  duration_seconds?: number | null;
  created_by: string;
  trashed_at?: string | null;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
  attached_count: number;
  kind: AssetKind;
}

export interface AssetUsageContent {
  content_id: string;
  title: string;
  stage: ContentStage;
  format: ContentFormat;
  usage_type: "attachment" | "storyboard" | string;
  attached_at: string;
}

export interface AssetStorageSnapshot {
  used_bytes: number;
  quota_bytes: number;
  max_file_bytes: number;
}

export interface AssetDetailData {
  asset: AssetItem;
  folder: {
    id: string;
    name: string;
    parent_id: string | null;
  } | null;
  usages: AssetUsageContent[];
  storage: AssetStorageSnapshot;
}

export interface AssetUploadResult {
  asset: AssetItem;
  storage: AssetStorageSnapshot;
}

export interface AssetDeleteResult {
  deleted: boolean;
  storage: AssetStorageSnapshot;
}

export interface UpdateAssetPayload {
  filename?: string;
  is_favorite?: boolean;
  folder_id?: string | null;
}

export interface BulkAssetsPayload {
  action: "move" | "trash" | "restore" | "delete";
  asset_ids: string[];
  folder_id?: string | null;
  force?: boolean;
}

export interface BulkAssetsResult {
  affected: number;
  storage: AssetStorageSnapshot;
}

export interface AttachAssetResult {
  asset: AssetItem;
  already_attached: boolean;
}

export interface MetricSnapshot {
  id: string;
  workspace_id: string;
  publication_id: string;
  source: "manual";
  observed_at: string;
  views: number | null;
  likes: number | null;
  comments: number | null;
  shares: number | null;
  watch_time_seconds: number | null;
  notes: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface RecordMetricSnapshotPayload {
  observed_at: string;
  views: number | null;
  likes: number | null;
  comments: number | null;
  shares: number | null;
  watch_time_seconds: number | null;
  notes?: string | null;
}

export type AnalyticsDateScope = "published_at" | "observed_at";

export interface UpdateMetricSnapshotPayload {
  views?: number | null;
  likes?: number | null;
  comments?: number | null;
  shares?: number | null;
  watch_time_seconds?: number | null;
  notes?: string | null;
}

export interface AnalyticsReportedCounts {
  views: number;
  likes: number;
  comments: number;
  shares: number;
  watch_time_seconds: number;
}

export interface AnalyticsMetricDelta {
  current_sum: number | null;
  previous_sum: number | null;
  delta: number | null;
  percent_change: number | null;
  comparable_count: number;
  total_reported_count: number;
  comparison_label: string;
}

export interface AnalyticsDeltas {
  views: AnalyticsMetricDelta;
  likes: AnalyticsMetricDelta;
  comments: AnalyticsMetricDelta;
  shares: AnalyticsMetricDelta;
  watch_time_seconds: AnalyticsMetricDelta;
}

export interface AnalyticsSummary {
  publications_count: number;
  publications_with_metrics: number;
  total_published_workspace?: number;
  total_snapshots_in_scope?: number;
  views_total: number | null;
  likes_total: number | null;
  comments_total: number | null;
  shares_total: number | null;
  watch_time_seconds_total: number | null;
  reported_counts: AnalyticsReportedCounts;
  deltas?: AnalyticsDeltas;
}

export interface PlatformAnalyticsSummary {
  platform: Platform;
  publications_count: number;
  publications_with_metrics: number;
  views_total: number | null;
  likes_total: number | null;
  comments_total: number | null;
  shares_total: number | null;
  watch_time_seconds_total?: number | null;
  watch_time_reported_count?: number;
}

export interface AnalyticsSeriesPoint {
  date: string;
  observed_publications_count: number;
  views_total: number | null;
  likes_total: number | null;
  comments_total: number | null;
  shares_total: number | null;
  watch_time_seconds_total: number | null;
  covered_views: number;
  covered_likes: number;
  covered_comments: number;
  covered_shares: number;
  covered_watch_time: number;
  dataset_changed: boolean;
}

export interface PublicationAnalyticsItem {
  publication_id: string;
  content_id: string;
  content_title: string;
  content_format: ContentFormat;
  platform: Platform;
  published_at: string | null;
  published_url: string | null;
  thumbnail_asset_id?: string | null;
  snapshot_count: number;
  latest_snapshot: MetricSnapshot | null;
  previous_snapshot?: MetricSnapshot | null;
}

export interface PublishedOptionItem {
  publication_id: string;
  content_id: string;
  content_title: string;
  platform: Platform;
  published_at: string | null;
}

export interface AnalyticsHistoryItem {
  id: string;
  publication_id: string;
  content_id: string;
  content_title: string;
  content_format: ContentFormat;
  platform: Platform;
  thumbnail_asset_id?: string | null;
  source: "manual";
  observed_at: string;
  views: number | null;
  likes: number | null;
  comments: number | null;
  shares: number | null;
  watch_time_seconds: number | null;
  notes: string | null;
  delta_views: number | null;
  delta_likes: number | null;
  created_at: string;
  updated_at: string;
}

export interface AnalyticsData {
  timezone: string;
  date_scope?: AnalyticsDateScope;
  from?: string;
  to?: string;
  platform?: string;
  source_note: string;
  series_truncated?: boolean;
  summary: AnalyticsSummary;
  by_platform: PlatformAnalyticsSummary[];
  series?: AnalyticsSeriesPoint[];
  publications: PublicationAnalyticsItem[];
  published_options?: PublishedOptionItem[];
}

export class ApiClientError extends Error {
  readonly status: number;
  readonly code: string;
  readonly fields?: Record<string, string[]>;
  readonly requestId?: string;

  constructor(params: {
    status: number;
    code: string;
    message: string;
    fields?: Record<string, string[]>;
    requestId?: string;
  }) {
    super(params.message);
    this.name = "ApiClientError";
    this.status = params.status;
    this.code = params.code;
    this.fields = params.fields;
    this.requestId = params.requestId;
  }
}

export function isApiErrorEnvelope(value: unknown): value is ApiErrorEnvelope {
  if (typeof value !== "object" || value === null || !("error" in value)) {
    return false;
  }

  const candidate = (value as { error: unknown }).error;
  if (typeof candidate !== "object" || candidate === null) {
    return false;
  }

  const err = candidate as Record<string, unknown>;
  return typeof err.code === "string" && typeof err.message === "string";
}
