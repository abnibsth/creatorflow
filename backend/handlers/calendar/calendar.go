package calendar

import (
	"slices"
	"strings"
	"time"

	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/web"

	"app/models"
	"app/support/api"
	workspacectx "app/workspaces"
)

const (
	maxCalendarRangeDays = 93
	maxCalendarItems     = 500
)

type listQuery struct {
	From     string `json:"from"`
	To       string `json:"to"`
	Platform string `json:"platform"`
	Status   string `json:"status"`
}

type calendarPayload struct {
	From     string                          `json:"from"`
	To       string                          `json:"to"`
	Timezone string                          `json:"timezone"`
	Items    []models.CalendarPublicationRow `json:"items"`
}

func Index(r *web.Request) *web.Response {
	var params listQuery
	if err := r.QueryInto(&params); err != nil {
		return web.Fail(err)
	}

	access, _ := workspacectx.FromContext(r)
	now := date.Now(r).UTC()

	loc, err := time.LoadLocation(access.Workspace.Timezone)
	if err != nil {
		loc = time.UTC
	}

	fromUTC, toUTC, fieldErr, fieldMsg := resolveCalendarRange(params.From, params.To, now, loc)
	if fieldErr != "" {
		return web.Invalid(fieldErr, fieldMsg)
	}

	platform := strings.ToLower(strings.TrimSpace(params.Platform))
	if platform != "" && !slices.Contains(models.ValidPlatforms, platform) {
		return web.Invalid("platform", "Platform filter tidak valid.")
	}

	status := strings.ToLower(strings.TrimSpace(params.Status))

	base := db.Table("publications as p").
		JoinOn("contents as c", func(q *db.Query) *db.Query {
			return q.WhereColumn("c.id", "=", "p.content_id").
				WhereColumn("c.workspace_id", "=", "p.workspace_id")
		}).
		WhereEq("p.workspace_id", access.Workspace.ID)

	switch status {
	case "", "active":
		base = base.WhereIn("p.status", []string{
			string(models.PubStatusScheduled),
			string(models.PubStatusPublished),
		})
	case "scheduled":
		base = base.WhereEq("p.status", string(models.PubStatusScheduled))
	case "overdue":
		base = base.WhereEq("p.status", string(models.PubStatusScheduled)).
			WhereLt("p.scheduled_at", now)
	case "published":
		base = base.WhereEq("p.status", string(models.PubStatusPublished))
	case "canceled":
		base = base.WhereEq("p.status", string(models.PubStatusCanceled))
	case "all":
		base = base.WhereNe("p.status", string(models.PubStatusDraft))
	default:
		return web.Invalid("status", "Status filter kalender tidak valid.")
	}

	if platform != "" {
		base = base.WhereEq("p.platform", platform)
	}

	base = base.WhereGroup(func(qb *db.Query) *db.Query {
		return qb.WhereGroup(func(s *db.Query) *db.Query {
			return s.WhereEq("p.status", string(models.PubStatusPublished)).
				WhereGe("p.published_at", fromUTC).
				WhereLt("p.published_at", toUTC)
		}).OrWhereGroup(func(s *db.Query) *db.Query {
			return s.WhereNe("p.status", string(models.PubStatusPublished)).
				WhereGe("p.scheduled_at", fromUTC).
				WhereLt("p.scheduled_at", toUTC)
		})
	})

	thumbnailAssetSub := db.Table("content_assets").
		Join("assets", "assets.id", "=", "content_assets.asset_id").
		Select("assets.id").
		WhereColumn("content_assets.workspace_id", "=", "p.workspace_id").
		WhereColumn("content_assets.content_id", "=", "p.content_id").
		WhereColumn("assets.workspace_id", "=", "p.workspace_id").
		WhereNull("assets.deleted_at").
		WhereLike("assets.mime", "image/%", false).
		OrderByDesc("content_assets.created_at").
		OrderByDesc("assets.id").
		Limit(1)

	rows, err := base.
		Select(
			"p.id",
			"p.workspace_id",
			"p.content_id",
			"c.title as content_title",
			"c.format as content_format",
			"c.stage as content_stage",
			"c.archived_at as content_archived_at",
			"p.platform",
			"p.caption",
			"p.notes",
			"p.status",
			"p.scheduled_at",
			"p.published_at",
			"p.published_url",
			"p.version",
			"p.created_at",
			"p.updated_at",
		).
		SelectSub(thumbnailAssetSub, "thumbnail_asset_id").
		OrderByRaw("coalesce(p.published_at, p.scheduled_at) asc").
		OrderBy("p.id").
		Limit(maxCalendarItems).
		Get[models.CalendarPublicationRow](r)
	if err != nil {
		return web.Fail(err)
	}

	for i := range rows {
		rows[i].IsOverdue = rows[i].Status == models.PubStatusScheduled &&
			rows[i].ScheduledAt != nil &&
			rows[i].ScheduledAt.UTC().Before(now)
	}

	return api.OK(calendarPayload{
		From:     fromUTC.Format(time.RFC3339),
		To:       toUTC.Format(time.RFC3339),
		Timezone: access.Workspace.Timezone,
		Items:    rows,
	}).WithHeader("Cache-Control", "no-store")
}

func resolveCalendarRange(
	fromRaw, toRaw string,
	nowUTC time.Time,
	loc *time.Location,
) (time.Time, time.Time, string, string) {
	fromStr := strings.TrimSpace(fromRaw)
	toStr := strings.TrimSpace(toRaw)

	if fromStr == "" && toStr == "" {
		localNow := nowUTC.In(loc)
		startLocal := time.Date(localNow.Year(), localNow.Month(), 1, 0, 0, 0, 0, loc)
		endLocal := startLocal.AddDate(0, 1, 0)
		return startLocal.UTC(), endLocal.UTC(), "", ""
	}

	if fromStr == "" || toStr == "" {
		return time.Time{}, time.Time{}, "from", "Parameter from dan to harus diisi bersama."
	}

	fromTime, ok := parseRangeBound(fromStr, loc, false)
	if !ok {
		return time.Time{}, time.Time{}, "from", "Format tanggal from tidak valid (gunakan YYYY-MM-DD atau RFC 3339)."
	}

	toTime, ok := parseRangeBound(toStr, loc, true)
	if !ok {
		return time.Time{}, time.Time{}, "to", "Format tanggal to tidak valid (gunakan YYYY-MM-DD atau RFC 3339)."
	}

	if !toTime.After(fromTime) {
		return time.Time{}, time.Time{}, "to", "Tanggal akhir harus lebih besar daripada tanggal awal."
	}

	if toTime.Sub(fromTime) > maxCalendarRangeDays*24*time.Hour {
		return time.Time{}, time.Time{}, "to", "Rentang kalender maksimal 93 hari per permintaan."
	}

	return fromTime.UTC(), toTime.UTC(), "", ""
}

func parseRangeBound(raw string, loc *time.Location, endOfDay bool) (time.Time, bool) {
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
