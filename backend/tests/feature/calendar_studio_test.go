package feature_test

import (
	"fmt"
	"net/http"
	"net/url"
	"testing"
	"time"

	"go.laravel.com/laraveltest"
	"go.laravel.com/model"
	"go.laravel.com/webtest"

	"app/actions"
	"app/models"
	"app/tests"
)

func TestCalendarStudioBatchMultiPlatformDuplicateGuardOverdueThumbnailsAndNotes(t *testing.T) {
	client := tests.New(t, laraveltest.FakeDisk())
	baseNow := time.Date(2026, 12, 20, 8, 0, 0, 0, time.UTC)
	client.TravelTo(baseNow)

	owner, workspace, err := actions.RegisterAccount(client.Context(), actions.RegisterAccountInput{
		Name:     "Ayu Jadwal",
		Email:    "ayu.calendar@example.com",
		Password: "PasswordAyu123!",
	})
	if err != nil {
		t.Fatalf("creating owner failed: %v", err)
	}

	outsider, _, err := actions.RegisterAccount(client.Context(), actions.RegisterAccountInput{
		Name:     "Reno Luar",
		Email:    "reno.calendar@example.com",
		Password: "PasswordReno123!",
	})
	if err != nil {
		t.Fatalf("creating outsider failed: %v", err)
	}

	viewer, _, err := actions.RegisterAccount(client.Context(), actions.RegisterAccountInput{
		Name:     "Tari Viewer",
		Email:    "tari.calendar@example.com",
		Password: "PasswordTari123!",
	})
	if err != nil {
		t.Fatalf("creating viewer failed: %v", err)
	}
	viewerMembership := models.WorkspaceMember{
		WorkspaceID: workspace.ID,
		UserID:      viewer.ID,
		Role:        models.RoleViewer,
	}
	if err := model.Create(client.Context(), &viewerMembership); err != nil {
		t.Fatalf("creating viewer membership failed: %v", err)
	}

	browser := client.NewBrowser().ActingAs(&owner)
	wsBase := fmt.Sprintf("/api/v1/workspaces/%s", workspace.ID)
	contentsBase := wsBase + "/contents"

	type idEnvelope struct {
		Data struct {
			ID string `json:"id"`
		} `json:"data"`
	}

	// Create content, add script scenes with real duration, attach real PNG thumbnail, move to ready.
	contentID := browser.PostJSON(contentsBase, map[string]any{
		"title":     "3 Trik Pencahayaan Studio Rumahan",
		"format":    "education",
		"platforms": []string{"tiktok", "youtube_shorts", "instagram_reels"},
	}).AssertCreated().JSON[idEnvelope]().Data.ID

	contentURL := fmt.Sprintf("%s/%s", contentsBase, contentID)

	browser.PutJSON(contentURL+"/script", map[string]any{
		"hook":    "Lampu meja biasa bisa terlihat seperti studio.",
		"body":    "Atur sudut 45 derajat.",
		"cta":     "Simpan untuk rekaman berikutnya.",
		"version": 0,
		"scenes": []map[string]any{
			{"narration": "Hook", "visual": "Close-up", "duration_seconds": 12},
			{"narration": "Demo", "visual": "Side angle", "duration_seconds": 33},
		},
	}).AssertOK()

	type uploadEnvelope struct {
		Data struct {
			Asset struct {
				ID string `json:"id"`
			} `json:"asset"`
		} `json:"data"`
	}
	assetID := browser.WithHeader("Accept", "application/json").
		Upload(
			wsBase+"/assets",
			url.Values{"content_id": {contentID}},
			webtest.File{
				Field:   "file",
				Name:    "thumb.png",
				Content: testTinyPNG,
			},
		).
		AssertCreated().
		JSON[uploadEnvelope]().Data.Asset.ID

	// Draft content cannot be batch-scheduled (422 CONTENT_NOT_READY).
	browser.PostJSON(contentURL+"/publications/batch", map[string]any{
		"items": []map[string]any{
			{
				"platform":     "tiktok",
				"scheduled_at": baseNow.Add(24 * time.Hour).Format(time.RFC3339),
			},
		},
	}).
		AssertStatus(http.StatusUnprocessableEntity).
		AssertJSONPath("error.code", "CONTENT_NOT_READY")

	// Move content to ready; verify real script_duration_seconds (45) and thumbnail_asset_id.
	browser.PostJSON(contentURL+"/transition", map[string]any{"stage": "scripting", "version": 1}).AssertOK()
	browser.PostJSON(contentURL+"/transition", map[string]any{"stage": "production", "version": 2}).AssertOK()
	browser.PostJSON(contentURL+"/transition", map[string]any{"stage": "review", "version": 3}).AssertOK()
	browser.PostJSON(contentURL+"/transition", map[string]any{"stage": "ready", "version": 4}).AssertOK()

	browser.GetJSON(contentURL).
		AssertOK().
		AssertJSONPath("data.script_duration_seconds", 45).
		AssertJSONPath("data.thumbnail_asset_id", assetID)

	// Atomic multi-platform batch schedule with platform-specific times, date overrides, and notes.
	tiktokAt := baseNow.Add(26 * time.Hour)  // 2026-12-21T10:00:00Z
	shortsAt := baseNow.Add(52 * time.Hour)  // 2026-12-22T12:00:00Z

	type batchEnvelope struct {
		Data struct {
			Publications []struct {
				ID       string `json:"id"`
				Platform string `json:"platform"`
			} `json:"publications"`
		} `json:"data"`
	}

	batchRes := browser.PostJSON(contentURL+"/publications/batch", map[string]any{
		"items": []map[string]any{
			{
				"platform":     "tiktok",
				"caption":      "Caption TikTok",
				"notes":        "Pin komentar link alat setelah tayang",
				"scheduled_at": tiktokAt.Format(time.RFC3339),
			},
			{
				"platform":     "youtube_shorts",
				"caption":      "Caption Shorts",
				"notes":        "Tambahkan hashtag #shorts",
				"scheduled_at": shortsAt.Format(time.RFC3339),
			},
		},
	}).
		AssertCreated().
		AssertJSONCount("data.publications", 2).
		AssertJSONPath("data.publications.0.notes", "Pin komentar link alat setelah tayang")

	tiktokPubID := batchRes.JSON[batchEnvelope]().Data.Publications[0].ID

	// Duplicate active schedule for the same content + platform is rejected with 409 DUPLICATE_SCHEDULE.
	browser.PostJSON(contentURL+"/publications", map[string]any{
		"platform":     "tiktok",
		"scheduled_at": baseNow.Add(72 * time.Hour).Format(time.RFC3339),
	}).
		AssertStatus(http.StatusConflict).
		AssertJSONPath("error.code", "DUPLICATE_SCHEDULE")

	// Move clock past TikTok schedule (still before Shorts) -> status=overdue returns TikTok with thumbnail & notes.
	client.TravelTo(baseNow.Add(30 * time.Hour))

	calendarURL := wsBase + "/calendar?from=2026-12-20&to=2026-12-31"
	browser.GetJSON(calendarURL+"&status=overdue").
		AssertOK().
		AssertJSONCount("data.items", 1).
		AssertJSONPath("data.items.0.id", tiktokPubID).
		AssertJSONPath("data.items.0.status", "scheduled").
		AssertJSONPath("data.items.0.is_overdue", true).
		AssertJSONPath("data.items.0.thumbnail_asset_id", assetID).
		AssertJSONPath("data.items.0.notes", "Pin komentar link alat setelah tayang")

	// Reschedule overdue TikTok via /schedule with updated notes.
	rescheduledAt := baseNow.Add(80 * time.Hour)
	browser.PostJSON(fmt.Sprintf("%s/publications/%s/schedule", wsBase, tiktokPubID), map[string]any{
		"scheduled_at": rescheduledAt.Format(time.RFC3339),
		"notes":        "Geser ke jam prime time",
		"version":      1,
	}).
		AssertOK().
		AssertJSONPath("data.publication.is_overdue", false).
		AssertJSONPath("data.publication.notes", "Geser ke jam prime time").
		AssertJSONPath("data.publication.version", 2)

	// Cancel TikTok, then scheduling TikTok again succeeds cleanly (canceled does not block).
	browser.PostJSON(fmt.Sprintf("%s/publications/%s/cancel", wsBase, tiktokPubID), map[string]any{
		"version": 2,
	}).AssertOK()

	browser.PostJSON(contentURL+"/publications", map[string]any{
		"platform":     "tiktok",
		"scheduled_at": baseNow.Add(96 * time.Hour).Format(time.RFC3339),
	}).AssertCreated()

	// Viewer forbidden (403) and Outsider isolated (404) on batch schedule.
	client.NewBrowser().ActingAs(&viewer).
		PostJSON(contentURL+"/publications/batch", map[string]any{
			"items": []map[string]any{
				{
					"platform":     "instagram_reels",
					"scheduled_at": baseNow.Add(100 * time.Hour).Format(time.RFC3339),
				},
			},
		}).AssertStatus(http.StatusForbidden)

	client.NewBrowser().ActingAs(&outsider).
		PostJSON(contentURL+"/publications/batch", map[string]any{
			"items": []map[string]any{
				{
					"platform":     "instagram_reels",
					"scheduled_at": baseNow.Add(100 * time.Hour).Format(time.RFC3339),
				},
			},
		}).AssertStatus(http.StatusNotFound)
}
