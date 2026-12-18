package actions

import (
	"context"
	"fmt"
	"math"
	"sort"
	"time"
	"uuid"

	"go.laravel.com/db"

	"app/models"
)

const (
	maxAnalyticsPublications = 200
	maxAnalyticsSnapshots    = 5000
)

type AnalyticsReportInput struct {
	WorkspaceID uuid.UUID
	Timezone    string
	Platform    string
	DateScope   models.AnalyticsDateScope
	FromRaw     string
	ToRaw       string
	FromUTC     *time.Time
	ToUTC       *time.Time
}

type publishedScanRow struct {
	PublicationID    uuid.UUID            `json:"publication_id"`
	ContentID        uuid.UUID            `json:"content_id"`
	ContentTitle     string               `json:"content_title"`
	ContentFormat    models.ContentFormat `json:"content_format"`
	Platform         models.Platform      `json:"platform"`
	PublishedAt      *time.Time           `json:"published_at"`
	PublishedURL     *string              `json:"published_url"`
	ThumbnailAssetID *uuid.UUID           `json:"thumbnail_asset_id"`
}

type historyScanRow struct {
	ID               uuid.UUID            `json:"id"`
	PublicationID    uuid.UUID            `json:"publication_id"`
	ContentID        uuid.UUID            `json:"content_id"`
	ContentTitle     string               `json:"content_title"`
	ContentFormat    models.ContentFormat `json:"content_format"`
	Platform         models.Platform      `json:"platform"`
	ThumbnailAssetID *uuid.UUID           `json:"thumbnail_asset_id"`
	Source           models.MetricSource  `json:"source"`
	ObservedAt       time.Time            `json:"observed_at"`
	Views            *int64               `json:"views"`
	Likes            *int64               `json:"likes"`
	Comments         *int64               `json:"comments"`
	Shares           *int64               `json:"shares"`
	WatchTimeSeconds *int64               `json:"watch_time_seconds"`
	Notes            *string              `json:"notes"`
	CreatedAt        time.Time            `json:"created_at"`
	UpdatedAt        time.Time            `json:"updated_at"`
}

func thumbnailAssetSubquery() *db.Query {
	return db.Table("content_assets").
		Join("assets", "assets.id", "=", "content_assets.asset_id").
		Select("assets.id").
		WhereColumn("content_assets.workspace_id", "=", "p.workspace_id").
		WhereColumn("content_assets.content_id", "=", "p.content_id").
		WhereColumn("assets.workspace_id", "=", "p.workspace_id").
		WhereNull("assets.deleted_at").
		WhereNull("assets.trashed_at").
		WhereLike("assets.mime", "image/%", false).
		OrderByDesc("content_assets.created_at").
		OrderByDesc("assets.id").
		Limit(1)
}

func BuildAnalyticsReport(ctx context.Context, input AnalyticsReportInput) (models.AnalyticsPayload, error) {
	loc, err := time.LoadLocation(input.Timezone)
	if err != nil {
		loc = time.UTC
	}

	totalPublishedWorkspace, err := db.Table("publications").
		WhereEq("workspace_id", input.WorkspaceID).
		WhereEq("status", string(models.PubStatusPublished)).
		Count(ctx)
	if err != nil {
		return models.AnalyticsPayload{}, fmt.Errorf("counting workspace published items: %w", err)
	}

	optionRows, err := db.Table("publications as p").
		JoinOn("contents as c", func(q *db.Query) *db.Query {
			return q.WhereColumn("c.id", "=", "p.content_id").
				WhereColumn("c.workspace_id", "=", "p.workspace_id")
		}).
		WhereEq("p.workspace_id", input.WorkspaceID).
		WhereEq("p.status", string(models.PubStatusPublished)).
		Select(
			"p.id as publication_id",
			"p.content_id",
			"c.title as content_title",
			"p.platform",
			"p.published_at",
		).
		OrderByDesc("p.published_at").
		OrderByDesc("p.id").
		Limit(maxAnalyticsPublications).
		Get[models.PublishedOptionItem](ctx)
	if err != nil {
		return models.AnalyticsPayload{}, fmt.Errorf("loading published options: %w", err)
	}
	if optionRows == nil {
		optionRows = []models.PublishedOptionItem{}
	}

	pubQuery := db.Table("publications as p").
		JoinOn("contents as c", func(q *db.Query) *db.Query {
			return q.WhereColumn("c.id", "=", "p.content_id").
				WhereColumn("c.workspace_id", "=", "p.workspace_id")
		}).
		WhereEq("p.workspace_id", input.WorkspaceID).
		WhereEq("p.status", string(models.PubStatusPublished))

	if input.Platform != "" {
		pubQuery = pubQuery.WhereEq("p.platform", input.Platform)
	}

	if input.DateScope == models.DateScopePublishedAt {
		if input.FromUTC != nil {
			pubQuery = pubQuery.WhereGe("p.published_at", *input.FromUTC)
		}
		if input.ToUTC != nil {
			pubQuery = pubQuery.WhereLt("p.published_at", *input.ToUTC)
		}
	}

	pubs, err := pubQuery.
		Select(
			"p.id as publication_id",
			"p.content_id",
			"c.title as content_title",
			"c.format as content_format",
			"p.platform",
			"p.published_at",
			"p.published_url",
		).
		SelectSub(thumbnailAssetSubquery(), "thumbnail_asset_id").
		OrderByDesc("p.published_at").
		OrderByDesc("p.id").
		Limit(maxAnalyticsPublications).
		Get[publishedScanRow](ctx)
	if err != nil {
		return models.AnalyticsPayload{}, fmt.Errorf("loading published analytics rows: %w", err)
	}

	allSnapshots := []models.MetricSnapshot{}
	seriesTruncated := false

	if len(pubs) > 0 {
		pubIDs := make([]uuid.UUID, 0, len(pubs))
		for _, p := range pubs {
			pubIDs = append(pubIDs, p.PublicationID)
		}

		snapQuery := db.Table("metric_snapshots").
			WhereEq("workspace_id", input.WorkspaceID).
			WhereIn("publication_id", pubIDs)

		if input.DateScope == models.DateScopeObservedAt && input.ToUTC != nil {
			snapQuery = snapQuery.WhereLt("observed_at", *input.ToUTC)
		}

		rows, err := snapQuery.
			OrderBy("observed_at").
			OrderBy("created_at").
			OrderBy("id").
			Limit(maxAnalyticsSnapshots + 1).
			Get[models.MetricSnapshot](ctx)
		if err != nil {
			return models.AnalyticsPayload{}, fmt.Errorf("loading analytics snapshots: %w", err)
		}
		if len(rows) > maxAnalyticsSnapshots {
			seriesTruncated = true
			rows = rows[len(rows)-maxAnalyticsSnapshots:]
		}
		allSnapshots = rows
	}

	// Partition snapshots into in-scope vs pre-period baseline per publication.
	inScopeByPub := make(map[uuid.UUID][]models.MetricSnapshot, len(pubs))
	baselineByPub := make(map[uuid.UUID][]models.MetricSnapshot, len(pubs))
	inScopeFlat := make([]models.MetricSnapshot, 0, len(allSnapshots))

	for _, snap := range allSnapshots {
		if input.DateScope == models.DateScopeObservedAt && input.FromUTC != nil && snap.ObservedAt.Before(*input.FromUTC) {
			baselineByPub[snap.PublicationID] = append(baselineByPub[snap.PublicationID], snap)
			continue
		}
		inScopeByPub[snap.PublicationID] = append(inScopeByPub[snap.PublicationID], snap)
		inScopeFlat = append(inScopeFlat, snap)
	}

	// When filtering strictly by observed_at, keep publications that actually have snapshots in range.
	scopedPubs := pubs
	if input.DateScope == models.DateScopeObservedAt && (input.FromUTC != nil || input.ToUTC != nil) {
		filtered := make([]publishedScanRow, 0, len(pubs))
		for _, p := range pubs {
			if len(inScopeByPub[p.PublicationID]) > 0 {
				filtered = append(filtered, p)
			}
		}
		scopedPubs = filtered
	}

	platformBuckets := map[models.Platform]*models.PlatformAnalyticsSummary{
		models.PlatformTikTok:         {Platform: models.PlatformTikTok},
		models.PlatformYouTubeShorts:  {Platform: models.PlatformYouTubeShorts},
		models.PlatformInstagramReels: {Platform: models.PlatformInstagramReels},
	}

	comparisonLabel := "vs snapshot sebelumnya"
	if input.DateScope == models.DateScopeObservedAt && input.FromUTC != nil {
		comparisonLabel = "vs sebelum periode"
	}

	summary := models.AnalyticsSummary{
		PublicationsCount:       len(scopedPubs),
		TotalPublishedWorkspace: totalPublishedWorkspace,
		TotalSnapshotsInScope:   len(inScopeFlat),
		Deltas: models.AnalyticsDeltas{
			Views:            models.AnalyticsMetricDelta{ComparisonLabel: comparisonLabel},
			Likes:            models.AnalyticsMetricDelta{ComparisonLabel: comparisonLabel},
			Comments:         models.AnalyticsMetricDelta{ComparisonLabel: comparisonLabel},
			Shares:           models.AnalyticsMetricDelta{ComparisonLabel: comparisonLabel},
			WatchTimeSeconds: models.AnalyticsMetricDelta{ComparisonLabel: comparisonLabel},
		},
	}

	items := make([]models.PublicationAnalyticsItem, 0, len(scopedPubs))

	for _, p := range scopedPubs {
		bucket := platformBuckets[p.Platform]
		if bucket != nil {
			bucket.PublicationsCount++
		}

		snaps := inScopeByPub[p.PublicationID]
		baselines := baselineByPub[p.PublicationID]

		var latestPtr *models.MetricSnapshot
		var prevPtr *models.MetricSnapshot

		if len(snaps) > 0 {
			latest := snaps[len(snaps)-1]
			latestPtr = &latest
			summary.PublicationsWithMetrics++
			if bucket != nil {
				bucket.PublicationsWithMetrics++
			}

			if len(snaps) >= 2 {
				prev := snaps[len(snaps)-2]
				prevPtr = &prev
			} else if len(baselines) > 0 {
				prev := baselines[len(baselines)-1]
				prevPtr = &prev
			}

			// Aggregate latest non-null values (never summing cumulative snapshots of the same publication).
			if latest.Views != nil {
				addNullableInt64(&summary.ViewsTotal, *latest.Views)
				summary.ReportedCounts.Views++
				if bucket != nil {
					addNullableInt64(&bucket.ViewsTotal, *latest.Views)
				}
			}
			if latest.Likes != nil {
				addNullableInt64(&summary.LikesTotal, *latest.Likes)
				summary.ReportedCounts.Likes++
				if bucket != nil {
					addNullableInt64(&bucket.LikesTotal, *latest.Likes)
				}
			}
			if latest.Comments != nil {
				addNullableInt64(&summary.CommentsTotal, *latest.Comments)
				summary.ReportedCounts.Comments++
				if bucket != nil {
					addNullableInt64(&bucket.CommentsTotal, *latest.Comments)
				}
			}
			if latest.Shares != nil {
				addNullableInt64(&summary.SharesTotal, *latest.Shares)
				summary.ReportedCounts.Shares++
				if bucket != nil {
					addNullableInt64(&bucket.SharesTotal, *latest.Shares)
				}
			}
			if latest.WatchTimeSeconds != nil {
				addNullableInt64(&summary.WatchTimeSecondsTotal, *latest.WatchTimeSeconds)
				summary.ReportedCounts.WatchTimeSeconds++
				if bucket != nil {
					addNullableInt64(&bucket.WatchTimeSecondsTotal, *latest.WatchTimeSeconds)
					bucket.WatchTimeReportedCount++
				}
			}

			// Compute strictly comparable delta pairs per metric (same publication has both current & prior non-null value).
			accumulateComparableDelta(&summary.Deltas.Views, snaps, baselines, input.DateScope == models.DateScopeObservedAt && input.FromUTC != nil, func(s models.MetricSnapshot) *int64 { return s.Views })
			accumulateComparableDelta(&summary.Deltas.Likes, snaps, baselines, input.DateScope == models.DateScopeObservedAt && input.FromUTC != nil, func(s models.MetricSnapshot) *int64 { return s.Likes })
			accumulateComparableDelta(&summary.Deltas.Comments, snaps, baselines, input.DateScope == models.DateScopeObservedAt && input.FromUTC != nil, func(s models.MetricSnapshot) *int64 { return s.Comments })
			accumulateComparableDelta(&summary.Deltas.Shares, snaps, baselines, input.DateScope == models.DateScopeObservedAt && input.FromUTC != nil, func(s models.MetricSnapshot) *int64 { return s.Shares })
			accumulateComparableDelta(&summary.Deltas.WatchTimeSeconds, snaps, baselines, input.DateScope == models.DateScopeObservedAt && input.FromUTC != nil, func(s models.MetricSnapshot) *int64 { return s.WatchTimeSeconds })
		}

		items = append(items, models.PublicationAnalyticsItem{
			PublicationID:    p.PublicationID,
			ContentID:        p.ContentID,
			ContentTitle:     p.ContentTitle,
			ContentFormat:    p.ContentFormat,
			Platform:         p.Platform,
			PublishedAt:      p.PublishedAt,
			PublishedURL:     p.PublishedURL,
			ThumbnailAssetID: p.ThumbnailAssetID,
			SnapshotCount:    len(snaps),
			LatestSnapshot:   latestPtr,
			PreviousSnapshot: prevPtr,
		})
	}

	finalizeDelta(&summary.Deltas.Views, summary.ReportedCounts.Views)
	finalizeDelta(&summary.Deltas.Likes, summary.ReportedCounts.Likes)
	finalizeDelta(&summary.Deltas.Comments, summary.ReportedCounts.Comments)
	finalizeDelta(&summary.Deltas.Shares, summary.ReportedCounts.Shares)
	finalizeDelta(&summary.Deltas.WatchTimeSeconds, summary.ReportedCounts.WatchTimeSeconds)

	series := buildCumulativeSeries(inScopeFlat, loc)

	byPlatform := []models.PlatformAnalyticsSummary{
		*platformBuckets[models.PlatformTikTok],
		*platformBuckets[models.PlatformYouTubeShorts],
		*platformBuckets[models.PlatformInstagramReels],
	}

	return models.AnalyticsPayload{
		Timezone:         input.Timezone,
		DateScope:        input.DateScope,
		From:             input.FromRaw,
		To:               input.ToRaw,
		Platform:         input.Platform,
		SourceNote:       "Total lintas platform adalah penjumlahan sederhana dari snapshot metrik manual terbaru tiap publikasi, bukan audiens unik. Tanda strip (—) berarti belum ada data, berbeda dari angka 0.",
		SeriesTruncated:  seriesTruncated,
		Summary:          summary,
		ByPlatform:       byPlatform,
		Series:           series,
		Publications:     items,
		PublishedOptions: optionRows,
	}, nil
}

func addNullableInt64(acc **int64, val int64) {
	if *acc == nil {
		v := val
		*acc = &v
		return
	}
	**acc += val
}

func accumulateComparableDelta(
	bucket *models.AnalyticsMetricDelta,
	snaps []models.MetricSnapshot,
	baselines []models.MetricSnapshot,
	useBaselineOnly bool,
	getter func(models.MetricSnapshot) *int64,
) {
	var current *int64
	for i := len(snaps) - 1; i >= 0; i-- {
		if val := getter(snaps[i]); val != nil {
			current = val
			break
		}
	}
	if current == nil {
		return
	}

	var previous *int64
	if useBaselineOnly {
		// Compare latest value inside range against latest non-null observation before range start.
		for i := len(baselines) - 1; i >= 0; i-- {
			if val := getter(baselines[i]); val != nil {
				previous = val
				break
			}
		}
	} else {
		// Compare latest non-null observation against immediately preceding non-null observation.
		foundCurrent := false
		for i := len(snaps) - 1; i >= 0; i-- {
			val := getter(snaps[i])
			if val == nil {
				continue
			}
			if !foundCurrent {
				foundCurrent = true
				continue
			}
			previous = val
			break
		}
	}

	if previous == nil {
		return
	}

	bucket.ComparableCount++
	addNullableInt64(&bucket.CurrentSum, *current)
	addNullableInt64(&bucket.PreviousSum, *previous)
}

func finalizeDelta(bucket *models.AnalyticsMetricDelta, totalReported int) {
	bucket.TotalReportedCount = totalReported
	if bucket.ComparableCount == 0 || bucket.CurrentSum == nil || bucket.PreviousSum == nil {
		return
	}
	diff := *bucket.CurrentSum - *bucket.PreviousSum
	bucket.Delta = &diff
	if *bucket.PreviousSum > 0 {
		pct := (float64(diff) / float64(*bucket.PreviousSum)) * 100
		rounded := math.Round(pct*10) / 10
		bucket.PercentChange = &rounded
	}
}

// buildCumulativeSeries builds a sparse observation timeline grouped by local
// calendar date in workspace timezone. Only dates that contain at least one
// actual manual snapshot are emitted (no fabricated daily points). For each
// emitted date, each publication contributes ONLY its latest cumulative value
// observed on or before that date, preventing cumulative double counting and
// flagging DatasetChanged whenever the set of covered publications changes.
func buildCumulativeSeries(snapshots []models.MetricSnapshot, loc *time.Location) []models.AnalyticsSeriesPoint {
	if len(snapshots) == 0 {
		return []models.AnalyticsSeriesPoint{}
	}

	byDate := make(map[string][]models.MetricSnapshot)
	dateKeys := make([]string, 0)

	for _, snap := range snapshots {
		key := snap.ObservedAt.In(loc).Format(time.DateOnly)
		if _, exists := byDate[key]; !exists {
			dateKeys = append(dateKeys, key)
		}
		byDate[key] = append(byDate[key], snap)
	}
	sort.Strings(dateKeys)

	latestPerPub := make(map[uuid.UUID]models.MetricSnapshot)
	prevCoveredSig := ""
	points := make([]models.AnalyticsSeriesPoint, 0, len(dateKeys))

	for idx, key := range dateKeys {
		daySnaps := byDate[key]
		observedToday := make(map[uuid.UUID]struct{}, len(daySnaps))
		for _, snap := range daySnaps {
			latestPerPub[snap.PublicationID] = snap
			observedToday[snap.PublicationID] = struct{}{}
		}

		// Stable signature of active publication IDs in cumulative dataset.
		activeIDs := make([]string, 0, len(latestPerPub))
		for pid := range latestPerPub {
			activeIDs = append(activeIDs, pid.String())
		}
		sort.Strings(activeIDs)
		sig := ""
		for _, id := range activeIDs {
			sig += id + ","
		}

		datasetChanged := idx > 0 && sig != prevCoveredSig
		prevCoveredSig = sig

		pt := models.AnalyticsSeriesPoint{
			Date:                      key,
			ObservedPublicationsCount: len(observedToday),
			DatasetChanged:            datasetChanged,
		}

		for _, latest := range latestPerPub {
			if latest.Views != nil {
				addNullableInt64(&pt.ViewsTotal, *latest.Views)
				pt.CoveredViews++
			}
			if latest.Likes != nil {
				addNullableInt64(&pt.LikesTotal, *latest.Likes)
				pt.CoveredLikes++
			}
			if latest.Comments != nil {
				addNullableInt64(&pt.CommentsTotal, *latest.Comments)
				pt.CoveredComments++
			}
			if latest.Shares != nil {
				addNullableInt64(&pt.SharesTotal, *latest.Shares)
				pt.CoveredShares++
			}
			if latest.WatchTimeSeconds != nil {
				addNullableInt64(&pt.WatchTimeSecondsTotal, *latest.WatchTimeSeconds)
				pt.CoveredWatchTime++
			}
		}

		points = append(points, pt)
	}

	return points
}

type ListAnalyticsHistoryInput struct {
	WorkspaceID   uuid.UUID
	Platform      string
	PublicationID *uuid.UUID
	FromUTC       *time.Time
	ToUTC         *time.Time
	Page          int
	PerPage       int
}

func ListAnalyticsHistory(ctx context.Context, input ListAnalyticsHistoryInput) ([]models.AnalyticsHistoryItem, int, error) {
	base := db.Table("metric_snapshots as ms").
		JoinOn("publications as p", func(q *db.Query) *db.Query {
			return q.WhereColumn("p.id", "=", "ms.publication_id").
				WhereColumn("p.workspace_id", "=", "ms.workspace_id")
		}).
		JoinOn("contents as c", func(q *db.Query) *db.Query {
			return q.WhereColumn("c.id", "=", "p.content_id").
				WhereColumn("c.workspace_id", "=", "p.workspace_id")
		}).
		WhereEq("ms.workspace_id", input.WorkspaceID)

	if input.Platform != "" {
		base = base.WhereEq("p.platform", input.Platform)
	}
	if input.PublicationID != nil {
		base = base.WhereEq("ms.publication_id", *input.PublicationID)
	}
	if input.FromUTC != nil {
		base = base.WhereGe("ms.observed_at", *input.FromUTC)
	}
	if input.ToUTC != nil {
		base = base.WhereLt("ms.observed_at", *input.ToUTC)
	}

	total, err := base.Count(ctx)
	if err != nil {
		return nil, 0, fmt.Errorf("counting analytics history: %w", err)
	}

	rows, err := base.
		Select(
			"ms.id",
			"ms.publication_id",
			"p.content_id",
			"c.title as content_title",
			"c.format as content_format",
			"p.platform",
			"ms.source",
			"ms.observed_at",
			"ms.views",
			"ms.likes",
			"ms.comments",
			"ms.shares",
			"ms.watch_time_seconds",
			"ms.notes",
			"ms.created_at",
			"ms.updated_at",
		).
		SelectSub(thumbnailAssetSubquery(), "thumbnail_asset_id").
		OrderByDesc("ms.observed_at").
		OrderByDesc("ms.created_at").
		OrderByDesc("ms.id").
		ForPage(input.Page, input.PerPage).
		Get[historyScanRow](ctx)
	if err != nil {
		return nil, 0, fmt.Errorf("loading analytics history rows: %w", err)
	}

	// Compute real delta vs immediately preceding snapshot per publication (views & likes).
	prevBySnapshotID := make(map[uuid.UUID]struct {
		views *int64
		likes *int64
	})

	if len(rows) > 0 {
		pubIDSet := make(map[uuid.UUID]struct{}, len(rows))
		pubIDs := make([]uuid.UUID, 0, len(rows))
		for _, r := range rows {
			if _, ok := pubIDSet[r.PublicationID]; !ok {
				pubIDSet[r.PublicationID] = struct{}{}
				pubIDs = append(pubIDs, r.PublicationID)
			}
		}

		type timelineDeltaRow struct {
			ID            uuid.UUID `json:"id"`
			PublicationID uuid.UUID `json:"publication_id"`
			Views         *int64    `json:"views"`
			Likes         *int64    `json:"likes"`
		}

		timeline, err := db.Table("metric_snapshots").
			WhereEq("workspace_id", input.WorkspaceID).
			WhereIn("publication_id", pubIDs).
			Select("id", "publication_id", "views", "likes").
			OrderBy("observed_at").
			OrderBy("created_at").
			OrderBy("id").
			Limit(maxAnalyticsSnapshots).
			Get[timelineDeltaRow](ctx)
		if err == nil {
			lastViews := make(map[uuid.UUID]*int64)
			lastLikes := make(map[uuid.UUID]*int64)
			for _, snap := range timeline {
				var dv, dl *int64
				if snap.Views != nil && lastViews[snap.PublicationID] != nil {
					diff := *snap.Views - *lastViews[snap.PublicationID]
					dv = &diff
				}
				if snap.Likes != nil && lastLikes[snap.PublicationID] != nil {
					diff := *snap.Likes - *lastLikes[snap.PublicationID]
					dl = &diff
				}
				prevBySnapshotID[snap.ID] = struct {
					views *int64
					likes *int64
				}{views: dv, likes: dl}

				if snap.Views != nil {
					v := *snap.Views
					lastViews[snap.PublicationID] = &v
				}
				if snap.Likes != nil {
					l := *snap.Likes
					lastLikes[snap.PublicationID] = &l
				}
			}
		}
	}

	items := make([]models.AnalyticsHistoryItem, 0, len(rows))
	for _, r := range rows {
		deltas := prevBySnapshotID[r.ID]
		items = append(items, models.AnalyticsHistoryItem{
			ID:               r.ID,
			PublicationID:    r.PublicationID,
			ContentID:        r.ContentID,
			ContentTitle:     r.ContentTitle,
			ContentFormat:    r.ContentFormat,
			Platform:         r.Platform,
			ThumbnailAssetID: r.ThumbnailAssetID,
			Source:           r.Source,
			ObservedAt:       r.ObservedAt,
			Views:            r.Views,
			Likes:            r.Likes,
			Comments:         r.Comments,
			Shares:           r.Shares,
			WatchTimeSeconds: r.WatchTimeSeconds,
			Notes:            r.Notes,
			DeltaViews:       deltas.views,
			DeltaLikes:       deltas.likes,
			CreatedAt:        r.CreatedAt,
			UpdatedAt:        r.UpdatedAt,
		})
	}

	return items, total, nil
}
