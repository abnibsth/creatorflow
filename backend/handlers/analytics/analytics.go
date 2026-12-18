package analytics

import (
	"slices"
	"strings"
	"time"
	"uuid"

	"go.laravel.com/web"

	"app/actions"
	"app/models"
	"app/support/api"
	workspacectx "app/workspaces"
)

type listQuery struct {
	Platform  string `json:"platform"`
	DateScope string `json:"date_scope"`
	From      string `json:"from"`
	To        string `json:"to"`
}

type historyQuery struct {
	Platform      string `json:"platform"`
	PublicationID string `json:"publication_id"`
	From          string `json:"from"`
	To            string `json:"to"`
	Page          int    `json:"page"`
	PerPage       int    `json:"per_page"`
}

func Index(r *web.Request) *web.Response {
	var params listQuery
	if err := r.QueryInto(&params); err != nil {
		return web.Fail(err)
	}

	access, _ := workspacectx.FromContext(r)
	loc, err := time.LoadLocation(access.Workspace.Timezone)
	if err != nil {
		loc = time.UTC
	}

	platform := strings.ToLower(strings.TrimSpace(params.Platform))
	if platform != "" && !slices.Contains(models.ValidPlatforms, platform) {
		return web.Invalid("platform", "Filter platform tidak valid.")
	}

	dateScopeRaw := strings.ToLower(strings.TrimSpace(params.DateScope))
	dateScope := models.DateScopePublishedAt
	switch dateScopeRaw {
	case "", "published_at":
		dateScope = models.DateScopePublishedAt
	case "observed_at":
		dateScope = models.DateScopeObservedAt
	default:
		return web.Invalid("date_scope", "Cakupan tanggal harus published_at atau observed_at.")
	}

	fromRaw := strings.TrimSpace(params.From)
	toRaw := strings.TrimSpace(params.To)

	fromUTC, toUTC, errResp := parseDateBounds(fromRaw, toRaw, loc)
	if errResp != nil {
		return errResp
	}

	payload, err := actions.BuildAnalyticsReport(r, actions.AnalyticsReportInput{
		WorkspaceID: access.Workspace.ID,
		Timezone:    access.Workspace.Timezone,
		Platform:    platform,
		DateScope:   dateScope,
		FromRaw:     fromRaw,
		ToRaw:       toRaw,
		FromUTC:     fromUTC,
		ToUTC:       toUTC,
	})
	if err != nil {
		return web.Fail(err)
	}

	return api.OK(payload).WithHeader("Cache-Control", "no-store")
}

func History(r *web.Request) *web.Response {
	var params historyQuery
	if err := r.QueryInto(&params); err != nil {
		return web.Fail(err)
	}

	access, _ := workspacectx.FromContext(r)
	loc, err := time.LoadLocation(access.Workspace.Timezone)
	if err != nil {
		loc = time.UTC
	}

	platform := strings.ToLower(strings.TrimSpace(params.Platform))
	if platform != "" && !slices.Contains(models.ValidPlatforms, platform) {
		return web.Invalid("platform", "Filter platform tidak valid.")
	}

	var pubID *uuid.UUID
	if raw := strings.TrimSpace(params.PublicationID); raw != "" {
		var parsed uuid.UUID
		if err := parsed.UnmarshalText([]byte(raw)); err != nil {
			return web.Invalid("publication_id", "ID publikasi tidak valid.")
		}
		pubID = &parsed
	}

	fromUTC, toUTC, errResp := parseDateBounds(strings.TrimSpace(params.From), strings.TrimSpace(params.To), loc)
	if errResp != nil {
		return errResp
	}

	page, perPage := api.NormalizePagination(params.Page, params.PerPage)

	items, total, err := actions.ListAnalyticsHistory(r, actions.ListAnalyticsHistoryInput{
		WorkspaceID:   access.Workspace.ID,
		Platform:      platform,
		PublicationID: pubID,
		FromUTC:       fromUTC,
		ToUTC:         toUTC,
		Page:          page,
		PerPage:       perPage,
	})
	if err != nil {
		return web.Fail(err)
	}

	return api.List(items, api.Meta{
		Page:    page,
		PerPage: perPage,
		Total:   total,
	}).WithHeader("Cache-Control", "no-store")
}

func parseDateBounds(fromRaw, toRaw string, loc *time.Location) (*time.Time, *time.Time, *web.Response) {
	var fromUTC, toUTC *time.Time
	if fromRaw != "" {
		parsed, ok := parseBound(fromRaw, loc, false)
		if !ok {
			return nil, nil, web.Invalid("from", "Format tanggal from tidak valid (gunakan YYYY-MM-DD atau RFC 3339).")
		}
		t := parsed.UTC()
		fromUTC = &t
	}
	if toRaw != "" {
		parsed, ok := parseBound(toRaw, loc, true)
		if !ok {
			return nil, nil, web.Invalid("to", "Format tanggal to tidak valid (gunakan YYYY-MM-DD atau RFC 3339).")
		}
		t := parsed.UTC()
		toUTC = &t
	}
	if fromUTC != nil && toUTC != nil && !toUTC.After(*fromUTC) {
		return nil, nil, web.Invalid("to", "Tanggal akhir harus lebih besar daripada tanggal awal.")
	}
	return fromUTC, toUTC, nil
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
