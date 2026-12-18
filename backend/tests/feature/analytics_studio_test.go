package feature_test

import (
	"fmt"
	"net/http"
	"testing"
	"time"

	"go.laravel.com/laraveltest"
	"go.laravel.com/model"

	"app/actions"
	"app/models"
	"app/tests"
)

func TestAnalyticsStudioTimelineDeltasObservedScopeCorrectionsAndHistory(t *testing.T) {
	client := tests.New(t, laraveltest.FakeDisk())
	now := time.Date(2026, 12, 20, 12, 0, 0, 0, time.UTC)
	client.TravelTo(now)

	owner, workspace, err := actions.RegisterAccount(client.Context(), actions.RegisterAccountInput{
		Name:     "Sari Analitik",
		Email:    "sari.analyticsstudio@example.com",
		Password: "PasswordSari123!",
	})
	if err != nil {
		t.Fatalf("creating owner failed: %v", err)
	}

	stranger, _, err := actions.RegisterAccount(client.Context(), actions.RegisterAccountInput{
		Name:     "Dito Luar",
		Email:    "dito.analyticsstudio@example.com",
		Password: "PasswordDito123!",
	})
	if err != nil {
		t.Fatalf("creating stranger failed: %v", err)
	}

	viewer, _, err := actions.RegisterAccount(client.Context(), actions.RegisterAccountInput{
		Name:     "Lina Viewer",
		Email:    "lina.analyticsstudio@example.com",
		Password: "PasswordLina123!",
	})
	if err != nil {
		t.Fatalf("creating viewer failed: %v", err)
	}
	if err := model.Create(client.Context(), &models.WorkspaceMember{
		WorkspaceID: workspace.ID,
		UserID:      viewer.ID,
		Role:        models.RoleViewer,
	}); err != nil {
		t.Fatalf("creating viewer membership failed: %v", err)
	}

	ownerBrowser := client.NewBrowser().ActingAs(&owner).WithHeader("Accept", "application/json")
	viewerBrowser := client.NewBrowser().ActingAs(&viewer).WithHeader("Accept", "application/json")
	strangerBrowser := client.NewBrowser().ActingAs(&stranger).WithHeader("Accept", "application/json")

	wsBase := fmt.Sprintf("/api/v1/workspaces/%s", workspace.ID)
	analyticsURL := wsBase + "/analytics"
	historyURL := wsBase + "/analytics/history"

	// 1. Empty workspace returns empty series, zero counts, and null metric totals.
	ownerBrowser.GetJSON(analyticsURL).
		AssertOK().
		AssertJSONPath("data.summary.publications_count", 0).
		AssertJSONPath("data.summary.total_published_workspace", 0).
		AssertJSONPath("data.summary.views_total", nil).
		AssertJSONCount("data.series", 0).
		AssertJSONCount("data.published_options", 0)

	// Create content and transition to ready.
	type idEnvelope struct {
		Data struct {
			ID string `json:"id"`
		} `json:"data"`
	}
	contentID := ownerBrowser.PostJSON(wsBase+"/contents", map[string]any{
		"title":  "Tips Hook 3 Detik",
		"format": "education",
	}).AssertCreated().JSON[idEnvelope]().Data.ID

	cURL := fmt.Sprintf("%s/contents/%s", wsBase, contentID)
	ownerBrowser.PostJSON(cURL+"/transition", map[string]any{"stage": "scripting", "version": 1}).AssertOK()
	ownerBrowser.PostJSON(cURL+"/transition", map[string]any{"stage": "production", "version": 2}).AssertOK()
	ownerBrowser.PostJSON(cURL+"/transition", map[string]any{"stage": "review", "version": 3}).AssertOK()
	ownerBrowser.PostJSON(cURL+"/transition", map[string]any{"stage": "ready", "version": 4}).AssertOK()

	type pubEnvelope struct {
		Data struct {
			Publication struct {
				ID string `json:"id"`
			} `json:"publication"`
		} `json:"data"`
	}
	tiktokID := ownerBrowser.PostJSON(cURL+"/publications", map[string]any{"platform": "tiktok"}).
		AssertCreated().JSON[pubEnvelope]().Data.Publication.ID
	shortsID := ownerBrowser.PostJSON(cURL+"/publications", map[string]any{"platform": "youtube_shorts"}).
		AssertCreated().JSON[pubEnvelope]().Data.Publication.ID

	pubBase := wsBase + "/publications"
	ownerBrowser.PostJSON(fmt.Sprintf("%s/%s/publish", pubBase, tiktokID), map[string]any{
		"published_url": "https://www.tiktok.com/@sari/video/1",
		"published_at":  "2026-12-01T10:00:00Z",
		"version":       1,
	}).AssertOK()
	ownerBrowser.PostJSON(fmt.Sprintf("%s/%s/publish", pubBase, shortsID), map[string]any{
		"published_url": "https://youtube.com/shorts/abc1",
		"published_at":  "2026-12-05T10:00:00Z",
		"version":       1,
	}).AssertOK()

	// Record sparse historical snapshots across different dates.
	// Day 1 (Dec 02): TikTok views=1000, likes=50, watch=3600
	snap1ID := ownerBrowser.PostJSON(fmt.Sprintf("%s/%s/metrics", pubBase, tiktokID), map[string]any{
		"observed_at":        "2026-12-02T10:00:00Z",
		"views":              1000,
		"likes":              50,
		"comments":           0,
		"shares":             nil,
		"watch_time_seconds": 3600,
	}).AssertCreated().JSON[idEnvelope]().Data.ID

	// Day 2 (Dec 06): Shorts enters dataset -> views=500, likes=null
	ownerBrowser.PostJSON(fmt.Sprintf("%s/%s/metrics", pubBase, shortsID), map[string]any{
		"observed_at": "2026-12-06T10:00:00Z",
		"views":       500,
	}).AssertCreated()

	// Day 3 (Dec 10): TikTok updated -> views=2000, likes=120, watch=7200
	ownerBrowser.PostJSON(fmt.Sprintf("%s/%s/metrics", pubBase, tiktokID), map[string]any{
		"observed_at":        "2026-12-10T10:00:00Z",
		"views":              2000,
		"likes":              120,
		"comments":           5,
		"shares":             nil,
		"watch_time_seconds": 7200,
	}).AssertCreated()

	// Verify cumulative timeline (no double counting, dataset_changed flagged on Dec 06).
	ownerBrowser.GetJSON(analyticsURL).
		AssertOK().
		AssertJSONPath("data.summary.views_total", 2500).
		AssertJSONPath("data.summary.likes_total", 120).
		AssertJSONPath("data.summary.shares_total", nil).
		AssertJSONPath("data.summary.watch_time_seconds_total", 7200).
		AssertJSONPath("data.summary.deltas.views.comparable_count", 1).
		AssertJSONPath("data.summary.deltas.views.delta", 1000).
		AssertJSONPath("data.summary.deltas.views.percent_change", 100).
		AssertJSONCount("data.series", 3).
		AssertJSONPath("data.series.0.date", "2026-12-02").
		AssertJSONPath("data.series.0.views_total", 1000).
		AssertJSONPath("data.series.0.dataset_changed", false).
		AssertJSONPath("data.series.1.date", "2026-12-06").
		AssertJSONPath("data.series.1.views_total", 1500).
		AssertJSONPath("data.series.1.covered_views", 2).
		AssertJSONPath("data.series.1.dataset_changed", true).
		AssertJSONPath("data.series.2.date", "2026-12-10").
		AssertJSONPath("data.series.2.views_total", 2500).
		AssertJSONPath("data.series.2.dataset_changed", false)

	// Verify observed_at scope filters snapshots and compares against pre-period baseline.
	ownerBrowser.GetJSON(analyticsURL+"?date_scope=observed_at&from=2026-12-08&to=2026-12-15").
		AssertOK().
		AssertJSONPath("data.date_scope", "observed_at").
		AssertJSONPath("data.summary.publications_count", 1).
		AssertJSONPath("data.summary.views_total", 2000).
		AssertJSONPath("data.summary.deltas.views.comparable_count", 1).
		AssertJSONPath("data.summary.deltas.views.previous_sum", 1000).
		AssertJSONPath("data.summary.deltas.views.delta", 1000).
		AssertJSONCount("data.published_options", 2)

	// Verify published_at scope filtering returns empty for non-matching range while keeping published_options.
	ownerBrowser.GetJSON(analyticsURL+"?date_scope=published_at&from=2026-12-15&to=2026-12-20").
		AssertOK().
		AssertJSONPath("data.summary.publications_count", 0).
		AssertJSONPath("data.summary.total_published_workspace", 2).
		AssertJSONCount("data.published_options", 2)

	// Verify history endpoint & delta calculation.
	ownerBrowser.GetJSON(historyURL).
		AssertOK().
		AssertJSONCount("data", 3).
		AssertJSONPath("data.0.publication_id", tiktokID).
		AssertJSONPath("data.0.views", 2000).
		AssertJSONPath("data.0.delta_views", 1000)

	// Verify correction PATCH works and preserves audit safety.
	ownerBrowser.PatchJSON(fmt.Sprintf("%s/%s/metrics/%s", pubBase, tiktokID, snap1ID), map[string]any{
		"views": 1100,
		"notes": "Koreksi typo input awal",
	}).
		AssertOK().
		AssertJSONPath("data.views", 1100).
		AssertJSONPath("data.notes", "Koreksi typo input awal")

	// Reject clearing all metrics on PATCH.
	ownerBrowser.PatchJSON(fmt.Sprintf("%s/%s/metrics/%s", pubBase, tiktokID, snap1ID), map[string]any{
		"views":              nil,
		"likes":              nil,
		"comments":           nil,
		"shares":             nil,
		"watch_time_seconds": nil,
	}).AssertStatus(http.StatusUnprocessableEntity)

	// Verify authorization: Viewer 403 on PATCH, Outsider 404 on history & PATCH.
	viewerBrowser.GetJSON(historyURL).AssertOK()
	viewerBrowser.PatchJSON(fmt.Sprintf("%s/%s/metrics/%s", pubBase, tiktokID, snap1ID), map[string]any{
		"views": 999,
	}).AssertStatus(http.StatusForbidden)

	strangerBrowser.GetJSON(historyURL).AssertStatus(http.StatusNotFound)
	strangerBrowser.PatchJSON(fmt.Sprintf("%s/%s/metrics/%s", pubBase, tiktokID, snap1ID), map[string]any{
		"views": 999,
	}).AssertStatus(http.StatusNotFound)
}
