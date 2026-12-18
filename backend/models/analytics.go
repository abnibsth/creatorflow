package models

import (
	"time"
	"uuid"
)

type MetricSource string

const (
	MetricSourceManual MetricSource = "manual"
)

type MetricSnapshot struct {
	ID               uuid.UUID    `json:"id"`
	WorkspaceID      uuid.UUID    `json:"workspace_id"`
	PublicationID    uuid.UUID    `json:"publication_id"`
	Source           MetricSource `json:"source"`
	ObservedAt       time.Time    `json:"observed_at"`
	Views            *int64       `json:"views"`
	Likes            *int64       `json:"likes"`
	Comments         *int64       `json:"comments"`
	Shares           *int64       `json:"shares"`
	WatchTimeSeconds *int64       `json:"watch_time_seconds"`
	Notes            *string      `json:"notes"`
	CreatedBy        uuid.UUID    `json:"created_by"`
	CreatedAt        time.Time    `json:"created_at"`
	UpdatedAt        time.Time    `json:"updated_at"`
}

type AnalyticsDateScope string

const (
	DateScopePublishedAt AnalyticsDateScope = "published_at"
	DateScopeObservedAt  AnalyticsDateScope = "observed_at"
)

type AnalyticsReportedCounts struct {
	Views            int `json:"views"`
	Likes            int `json:"likes"`
	Comments         int `json:"comments"`
	Shares           int `json:"shares"`
	WatchTimeSeconds int `json:"watch_time_seconds"`
}

type AnalyticsMetricDelta struct {
	CurrentSum         *int64   `json:"current_sum"`
	PreviousSum        *int64   `json:"previous_sum"`
	Delta              *int64   `json:"delta"`
	PercentChange      *float64 `json:"percent_change"`
	ComparableCount    int      `json:"comparable_count"`
	TotalReportedCount int      `json:"total_reported_count"`
	ComparisonLabel    string   `json:"comparison_label"`
}

type AnalyticsDeltas struct {
	Views            AnalyticsMetricDelta `json:"views"`
	Likes            AnalyticsMetricDelta `json:"likes"`
	Comments         AnalyticsMetricDelta `json:"comments"`
	Shares           AnalyticsMetricDelta `json:"shares"`
	WatchTimeSeconds AnalyticsMetricDelta `json:"watch_time_seconds"`
}

type AnalyticsSummary struct {
	PublicationsCount       int                     `json:"publications_count"`
	PublicationsWithMetrics int                     `json:"publications_with_metrics"`
	TotalPublishedWorkspace int                     `json:"total_published_workspace"`
	TotalSnapshotsInScope   int                     `json:"total_snapshots_in_scope"`
	ViewsTotal              *int64                  `json:"views_total"`
	LikesTotal              *int64                  `json:"likes_total"`
	CommentsTotal           *int64                  `json:"comments_total"`
	SharesTotal             *int64                  `json:"shares_total"`
	WatchTimeSecondsTotal   *int64                  `json:"watch_time_seconds_total"`
	ReportedCounts          AnalyticsReportedCounts `json:"reported_counts"`
	Deltas                  AnalyticsDeltas         `json:"deltas"`
}

type PlatformAnalyticsSummary struct {
	Platform                Platform `json:"platform"`
	PublicationsCount       int      `json:"publications_count"`
	PublicationsWithMetrics int      `json:"publications_with_metrics"`
	ViewsTotal              *int64   `json:"views_total"`
	LikesTotal              *int64   `json:"likes_total"`
	CommentsTotal           *int64   `json:"comments_total"`
	SharesTotal             *int64   `json:"shares_total"`
	WatchTimeSecondsTotal   *int64   `json:"watch_time_seconds_total"`
	WatchTimeReportedCount  int      `json:"watch_time_reported_count"`
}

type AnalyticsSeriesPoint struct {
	Date                      string `json:"date"`
	ObservedPublicationsCount int    `json:"observed_publications_count"`
	ViewsTotal                *int64 `json:"views_total"`
	LikesTotal                *int64 `json:"likes_total"`
	CommentsTotal             *int64 `json:"comments_total"`
	SharesTotal               *int64 `json:"shares_total"`
	WatchTimeSecondsTotal     *int64 `json:"watch_time_seconds_total"`
	CoveredViews              int    `json:"covered_views"`
	CoveredLikes              int    `json:"covered_likes"`
	CoveredComments           int    `json:"covered_comments"`
	CoveredShares             int    `json:"covered_shares"`
	CoveredWatchTime          int    `json:"covered_watch_time"`
	DatasetChanged            bool   `json:"dataset_changed"`
}

type PublicationAnalyticsItem struct {
	PublicationID    uuid.UUID       `json:"publication_id"`
	ContentID        uuid.UUID       `json:"content_id"`
	ContentTitle     string          `json:"content_title"`
	ContentFormat    ContentFormat   `json:"content_format"`
	Platform         Platform        `json:"platform"`
	PublishedAt      *time.Time      `json:"published_at"`
	PublishedURL     *string         `json:"published_url"`
	ThumbnailAssetID *uuid.UUID      `json:"thumbnail_asset_id"`
	SnapshotCount    int             `json:"snapshot_count"`
	LatestSnapshot   *MetricSnapshot `json:"latest_snapshot"`
	PreviousSnapshot *MetricSnapshot `json:"previous_snapshot"`
}

type PublishedOptionItem struct {
	PublicationID uuid.UUID  `json:"publication_id"`
	ContentID     uuid.UUID  `json:"content_id"`
	ContentTitle  string     `json:"content_title"`
	Platform      Platform   `json:"platform"`
	PublishedAt   *time.Time `json:"published_at"`
}

type AnalyticsHistoryItem struct {
	ID               uuid.UUID     `json:"id"`
	PublicationID    uuid.UUID     `json:"publication_id"`
	ContentID        uuid.UUID     `json:"content_id"`
	ContentTitle     string        `json:"content_title"`
	ContentFormat    ContentFormat `json:"content_format"`
	Platform         Platform      `json:"platform"`
	ThumbnailAssetID *uuid.UUID    `json:"thumbnail_asset_id"`
	Source           MetricSource  `json:"source"`
	ObservedAt       time.Time     `json:"observed_at"`
	Views            *int64        `json:"views"`
	Likes            *int64        `json:"likes"`
	Comments         *int64        `json:"comments"`
	Shares           *int64        `json:"shares"`
	WatchTimeSeconds *int64        `json:"watch_time_seconds"`
	Notes            *string       `json:"notes"`
	DeltaViews       *int64        `json:"delta_views"`
	DeltaLikes       *int64        `json:"delta_likes"`
	CreatedAt        time.Time     `json:"created_at"`
	UpdatedAt        time.Time     `json:"updated_at"`
}

type AnalyticsPayload struct {
	Timezone         string                     `json:"timezone"`
	DateScope        AnalyticsDateScope         `json:"date_scope"`
	From             string                     `json:"from"`
	To               string                     `json:"to"`
	Platform         string                     `json:"platform"`
	SourceNote       string                     `json:"source_note"`
	SeriesTruncated  bool                       `json:"series_truncated"`
	Summary          AnalyticsSummary           `json:"summary"`
	ByPlatform       []PlatformAnalyticsSummary `json:"by_platform"`
	Series           []AnalyticsSeriesPoint     `json:"series"`
	Publications     []PublicationAnalyticsItem `json:"publications"`
	PublishedOptions []PublishedOptionItem      `json:"published_options"`
}
