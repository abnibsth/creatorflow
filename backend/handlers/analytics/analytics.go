package analytics

import (
	"slices"
	"strings"
	"time"
	"uuid"

	"go.laravel.com/db"
	"go.laravel.com/web"

	"app/models"
	"app/support/api"
	workspacectx "app/workspaces"
)

type listQuery struct {
	Platform string `json:"platform"`
	From     string `json:"from"`
	To       string `json:"to"`
}

type publishedRow struct {
	PublicationID uuid.UUID            `json:"publication_id"`
	ContentID     uuid.UUID            `json:"content_id"`
	ContentTitle  string               `json:"content_title"`
	ContentFormat models.ContentFormat `json:"content_format"`
	Platform      models.Platform      `json:"platform"`
	PublishedAt   *time.Time           `json:"published_at"`
	PublishedURL  *string              `json:"published_url"`
}

type snapshotCountRow struct {
	PublicationID uuid.UUID `json:"publication_id"`
	SnapshotCount int       `json:"snapshot_count"`
}

type reportedCounts struct {
	Views            int `json:"views"`
	Likes            int `json:"likes"`
	Comments         int `json:"comments"`
	Shares           int `json:"shares"`
	WatchTimeSeconds int `json:"watch_time_seconds"`
}

type analyticsSummary struct {
	PublicationsCount       int            `json:"publications_count"`
	PublicationsWithMetrics int            `json:"publications_with_metrics"`
	ViewsTotal              *int64         `json:"views_total"`
	LikesTotal              *int64         `json:"likes_total"`
	CommentsTotal           *int64         `json:"comments_total"`
	SharesTotal             *int64         `json:"shares_total"`
	WatchTimeSecondsTotal   *int64         `json:"watch_time_seconds_total"`
	ReportedCounts          reportedCounts `json:"reported_counts"`
}

type platformSummary struct {
	Platform                models.Platform `json:"platform"`
	PublicationsCount       int             `json:"publications_count"`
	PublicationsWithMetrics int             `json:"publications_with_metrics"`
	ViewsTotal              *int64          `json:"views_total"`
	LikesTotal              *int64          `json:"likes_total"`
	CommentsTotal           *int64          `json:"comments_total"`
	SharesTotal             *int64          `json:"shares_total"`
}

type publicationAnalyticsItem struct {
	PublicationID  uuid.UUID              `json:"publication_id"`
	ContentID      uuid.UUID              `json:"content_id"`
	ContentTitle   string                 `json:"content_title"`
	ContentFormat  models.ContentFormat   `json:"content_format"`
	Platform       models.Platform        `json:"platform"`
	PublishedAt    *time.Time             `json:"published_at"`
	PublishedURL   *string                `json:"published_url"`
	SnapshotCount  int                    `json:"snapshot_count"`
	LatestSnapshot *models.MetricSnapshot `json:"latest_snapshot"`
}

type analyticsPayload struct {
	Timezone     string                     `json:"timezone"`
	SourceNote   string                     `json:"source_note"`
	Summary      analyticsSummary           `json:"summary"`
	ByPlatform   []platformSummary          `json:"by_platform"`
	Publications []publicationAnalyticsItem `json:"publications"`
}

func Index(r *web.Request) *web.Response {
	var params listQuery
	if err := r.QueryInto(&params); err != nil {
		return web.Fail(err)
	}

	access, _ := workspacectx.FromContext(r)
	workspaceID := access.Workspace.ID

	loc, err := time.LoadLocation(access.Workspace.Timezone)
	if err != nil {
		loc = time.UTC
	}

	platform := strings.ToLower(strings.TrimSpace(params.Platform))
	if platform != "" && !slices.Contains(models.ValidPlatforms, platform) {
		return web.Invalid("platform", "Filter platform tidak valid.")
	}

	var fromUTC, toUTC *time.Time
	if s := strings.TrimSpace(params.From); s != "" {
		parsed, ok := parseBound(s, loc, false)
		if !ok {
			return web.Invalid("from", "Format tanggal from tidak valid (gunakan YYYY-MM-DD atau RFC 3339).")
		}
		t := parsed.UTC()
		fromUTC = &t
	}
	if s := strings.TrimSpace(params.To); s != "" {
		parsed, ok := parseBound(s, loc, true)
		if !ok {
			return web.Invalid("to", "Format tanggal to tidak valid (gunakan YYYY-MM-DD atau RFC 3339).")
		}
		t := parsed.UTC()
		toUTC = &t
	}
	if fromUTC != nil && toUTC != nil && !toUTC.After(*fromUTC) {
		return web.Invalid("to", "Tanggal akhir harus lebih besar daripada tanggal awal.")
	}

	pubQuery := db.Table("publications as p").
		JoinOn("contents as c", func(q *db.Query) *db.Query {
			return q.WhereColumn("c.id", "=", "p.content_id").
				WhereColumn("c.workspace_id", "=", "p.workspace_id")
		}).
		WhereEq("p.workspace_id", workspaceID).
		WhereEq("p.status", string(models.PubStatusPublished))

	if platform != "" {
		pubQuery = pubQuery.WhereEq("p.platform", platform)
	}
	if fromUTC != nil {
		pubQuery = pubQuery.WhereGe("p.published_at", *fromUTC)
	}
	if toUTC != nil {
		pubQuery = pubQuery.WhereLt("p.published_at", *toUTC)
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
		OrderByDesc("p.published_at").
		OrderByDesc("p.id").
		Limit(200).
		Get[publishedRow](r)
	if err != nil {
		return web.Fail(err)
	}

	latestByPub := make(map[uuid.UUID]models.MetricSnapshot, len(pubs))
	countByPub := make(map[uuid.UUID]int, len(pubs))

	if len(pubs) > 0 {
		pubIDs := make([]uuid.UUID, 0, len(pubs))
		for _, p := range pubs {
			pubIDs = append(pubIDs, p.PublicationID)
		}

		latestRows, err := db.Table("metric_snapshots").
			WhereEq("workspace_id", workspaceID).
			WhereIn("publication_id", pubIDs).
			OrderByDesc("observed_at").
			OrderByDesc("created_at").
			OrderByDesc("id").
			Limit(1).
			LimitPer("publication_id").
			Get[models.MetricSnapshot](r)
		if err != nil {
			return web.Fail(err)
		}
		for _, snap := range latestRows {
			latestByPub[snap.PublicationID] = snap
		}

		countRows, err := db.Table("metric_snapshots").
			WhereEq("workspace_id", workspaceID).
			WhereIn("publication_id", pubIDs).
			Select("publication_id").
			SelectRaw("count(*) as snapshot_count").
			GroupBy("publication_id").
			Get[snapshotCountRow](r)
		if err != nil {
			return web.Fail(err)
		}
		for _, c := range countRows {
			countByPub[c.PublicationID] = c.SnapshotCount
		}
	}

	summary := analyticsSummary{
		PublicationsCount: len(pubs),
	}

	platformBuckets := map[models.Platform]*platformSummary{
		models.PlatformTikTok:         {Platform: models.PlatformTikTok},
		models.PlatformYouTubeShorts:  {Platform: models.PlatformYouTubeShorts},
		models.PlatformInstagramReels: {Platform: models.PlatformInstagramReels},
	}

	items := make([]publicationAnalyticsItem, 0, len(pubs))
	for _, p := range pubs {
		bucket := platformBuckets[p.Platform]
		if bucket != nil {
			bucket.PublicationsCount++
		}

		var latestPtr *models.MetricSnapshot
		if snap, ok := latestByPub[p.PublicationID]; ok {
			copySnap := snap
			latestPtr = &copySnap
			summary.PublicationsWithMetrics++
			if bucket != nil {
				bucket.PublicationsWithMetrics++
			}

			if snap.Views != nil {
				addNullable(&summary.ViewsTotal, *snap.Views)
				summary.ReportedCounts.Views++
				if bucket != nil {
					addNullable(&bucket.ViewsTotal, *snap.Views)
				}
			}
			if snap.Likes != nil {
				addNullable(&summary.LikesTotal, *snap.Likes)
				summary.ReportedCounts.Likes++
				if bucket != nil {
					addNullable(&bucket.LikesTotal, *snap.Likes)
				}
			}
			if snap.Comments != nil {
				addNullable(&summary.CommentsTotal, *snap.Comments)
				summary.ReportedCounts.Comments++
				if bucket != nil {
					addNullable(&bucket.CommentsTotal, *snap.Comments)
				}
			}
			if snap.Shares != nil {
				addNullable(&summary.SharesTotal, *snap.Shares)
				summary.ReportedCounts.Shares++
				if bucket != nil {
					addNullable(&bucket.SharesTotal, *snap.Shares)
				}
			}
			if snap.WatchTimeSeconds != nil {
				addNullable(&summary.WatchTimeSecondsTotal, *snap.WatchTimeSeconds)
				summary.ReportedCounts.WatchTimeSeconds++
			}
		}

		items = append(items, publicationAnalyticsItem{
			PublicationID:  p.PublicationID,
			ContentID:      p.ContentID,
			ContentTitle:   p.ContentTitle,
			ContentFormat:  p.ContentFormat,
			Platform:       p.Platform,
			PublishedAt:    p.PublishedAt,
			PublishedURL:   p.PublishedURL,
			SnapshotCount:  countByPub[p.PublicationID],
			LatestSnapshot: latestPtr,
		})
	}

	byPlatform := []platformSummary{
		*platformBuckets[models.PlatformTikTok],
		*platformBuckets[models.PlatformYouTubeShorts],
		*platformBuckets[models.PlatformInstagramReels],
	}

	return api.OK(analyticsPayload{
		Timezone:     access.Workspace.Timezone,
		SourceNote:   "Total lintas platform adalah penjumlahan sederhana dari snapshot metrik manual terbaru tiap publikasi, bukan audiens unik. Tanda strip (—) berarti belum ada data, berbeda dari angka 0.",
		Summary:      summary,
		ByPlatform:   byPlatform,
		Publications: items,
	}).WithHeader("Cache-Control", "no-store")
}

func addNullable(acc **int64, val int64) {
	if *acc == nil {
		v := val
		*acc = &v
		return
	}
	**acc += val
}

func parseBound(raw string, loc *time.Location, endOfDay bool) (time.Time, bool) {
	if t, err := time.Parse(time.RFC3339Nano, raw); err == nil {
		return t, true
	}
	if t, err := time.Parse(time.RFC3339, raw); err == nil {
		return t, true
	}
	if d, err := time.ParseInLocation(time.DateOnly, raw, loc); err == nil {
		if endOfDay {
			return d.AddDate(0, 0, 1), true
		}
		return d, true
	}
	return time.Time{}, false
}
