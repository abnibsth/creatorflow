package feature_test

import (
	"fmt"
	"net/http"
	"testing"
	"time"

	"go.laravel.com/laraveltest"
	"go.laravel.com/webtest"

	"app/actions"
	"app/tests"
)

func TestOverviewDashboardDerivesPipelineOnboardingAndRecentContents(t *testing.T) {
	client := tests.New(t, laraveltest.FakeDisk())
	now := time.Date(2026, 12, 22, 9, 0, 0, 0, time.UTC)
	client.TravelTo(now)

	user, workspace, err := actions.RegisterAccount(client.Context(), actions.RegisterAccountInput{
		Name:     "Sari Kreator",
		Email:    "sari.overview@example.com",
		Password: "PasswordSari123!",
	})
	if err != nil {
		t.Fatalf("creating user failed: %v", err)
	}

	otherUser, _, err := actions.RegisterAccount(client.Context(), actions.RegisterAccountInput{
		Name:     "Tamu Lain",
		Email:    "tamu.overview@example.com",
		Password: "PasswordTamu123!",
	})
	if err != nil {
		t.Fatalf("creating second user failed: %v", err)
	}

	browser := client.NewBrowser().ActingAs(&user)
	wsBase := fmt.Sprintf("/api/v1/workspaces/%s", workspace.ID)

	// 1. Fresh empty workspace returns zeroes across KPI, pipeline, onboarding, and recent lists.
	browser.GetJSON(wsBase+"/overview").
		AssertOK().
		AssertJSONPath("data.is_empty", true).
		AssertJSONPath("data.counts.total_ideas", 0).
		AssertJSONPath("data.counts.ideas_unconverted", 0).
		AssertJSONPath("data.counts.active_production", 0).
		AssertJSONPath("data.counts.scheduled", 0).
		AssertJSONPath("data.counts.published", 0).
		AssertJSONPath("data.counts.scripts_count", 0).
		AssertJSONPath("data.pipeline.total", 0).
		AssertJSONPath("data.onboarding.has_idea", false).
		AssertJSONPath("data.onboarding.has_script", false).
		AssertJSONPath("data.onboarding.has_content", false).
		AssertJSONPath("data.onboarding.has_scheduled", false).
		AssertJSONPath("data.onboarding.has_published", false).
		AssertJSONPath("data.onboarding.completed_steps", 0).
		AssertJSONPath("data.onboarding.total_steps", 5).
		AssertJSONPath("data.storage.assets_count", 0).
		AssertJSONCount("data.recent_contents", 0)

	// 2. Create two ideas: convert one, leave one unconverted.
	type idEnvelope struct {
		Data struct {
			ID string `json:"id"`
		} `json:"data"`
	}
	idea1ID := browser.PostJSON(wsBase+"/ideas", map[string]any{
		"title":  "Hook 3 Detik untuk Video Edukasi",
		"format": "education",
	}).AssertCreated().JSON[idEnvelope]().Data.ID

	browser.PostJSON(wsBase+"/ideas", map[string]any{
		"title":  "Storytelling Stickman Produktivitas",
		"format": "stickman_animation",
	}).AssertCreated()

	type convertEnvelope struct {
		Data struct {
			Content struct {
				ID string `json:"id"`
			} `json:"content"`
		} `json:"data"`
	}
	content1ID := browser.PostJSON(fmt.Sprintf("%s/ideas/%s/convert", wsBase, idea1ID), nil).
		AssertCreated().
		JSON[convertEnvelope]().Data.Content.ID

	// Create a second direct content item kept in scripting stage.
	content2ID := browser.PostJSON(wsBase+"/contents", map[string]any{
		"title":     "Breakdown Editing CapCut Cepat",
		"format":    "short_video",
		"platforms": []string{"tiktok", "youtube_shorts"},
	}).AssertCreated().JSON[idEnvelope]().Data.ID

	browser.PostJSON(fmt.Sprintf("%s/contents/%s/transition", wsBase, content2ID), map[string]any{
		"stage":   "scripting",
		"version": 1,
	}).AssertOK()

	// Save a script on content1 and advance content1 to ready.
	content1URL := fmt.Sprintf("%s/contents/%s", wsBase, content1ID)
	browser.PutJSON(content1URL+"/script", map[string]any{
		"hook":    "Jangan buka videomu dengan kalimat perkenalan panjang.",
		"body":    "Langsung tunjukkan hasil atau konflik utama pada 3 detik pertama.",
		"cta":     "Simpan video ini untuk skrip berikutnya.",
		"version": 0,
		"scenes":  []map[string]any{},
	}).AssertOK()

	browser.PostJSON(content1URL+"/transition", map[string]any{"stage": "scripting", "version": 1}).AssertOK()
	browser.PostJSON(content1URL+"/transition", map[string]any{"stage": "production", "version": 2}).AssertOK()
	browser.PostJSON(content1URL+"/transition", map[string]any{"stage": "review", "version": 3}).AssertOK()
	browser.PostJSON(content1URL+"/transition", map[string]any{"stage": "ready", "version": 4}).AssertOK()

	// Schedule one TikTok publication and upload one private image asset.
	type pubEnvelope struct {
		Data struct {
			Publication struct {
				ID string `json:"id"`
			} `json:"publication"`
		} `json:"data"`
	}
	pubID := browser.PostJSON(content1URL+"/publications", map[string]any{
		"platform":     "tiktok",
		"caption":      "Tips hook video pendek",
		"scheduled_at": now.Add(4 * time.Hour).Format(time.RFC3339),
	}).AssertCreated().JSON[pubEnvelope]().Data.Publication.ID

	browser.WithHeader("Accept", "application/json").
		Upload(
			wsBase+"/assets",
			nil,
			webtest.File{
				Field:   "file",
				Name:    "cover.png",
				Content: testTinyPNG,
			},
		).
		AssertCreated()

	// Verify 4/5 onboarding completed, real counts, pipeline stages, recent contents, and asset count.
	browser.GetJSON(wsBase+"/overview").
		AssertOK().
		AssertJSONPath("data.is_empty", false).
		AssertJSONPath("data.counts.total_ideas", 2).
		AssertJSONPath("data.counts.ideas_unconverted", 1).
		AssertJSONPath("data.counts.active_production", 2).
		AssertJSONPath("data.counts.scheduled", 1).
		AssertJSONPath("data.counts.published", 0).
		AssertJSONPath("data.counts.scripts_count", 1).
		AssertJSONPath("data.pipeline.scripting", 1).
		AssertJSONPath("data.pipeline.ready", 1).
		AssertJSONPath("data.pipeline.completed", 0).
		AssertJSONPath("data.pipeline.total", 2).
		AssertJSONPath("data.onboarding.has_idea", true).
		AssertJSONPath("data.onboarding.has_script", true).
		AssertJSONPath("data.onboarding.has_content", true).
		AssertJSONPath("data.onboarding.has_scheduled", true).
		AssertJSONPath("data.onboarding.has_published", false).
		AssertJSONPath("data.onboarding.completed_steps", 4).
		AssertJSONPath("data.storage.assets_count", 1).
		AssertJSONCount("data.recent_contents", 2).
		AssertJSONCount("data.upcoming_publications", 1)

	// 3. Manually confirm published content -> onboarding reaches 5/5 and pipeline reflects completed.
	browser.PostJSON(fmt.Sprintf("%s/publications/%s/publish", wsBase, pubID), map[string]any{
		"published_url": "https://www.tiktok.com/@sari/video/9001",
		"published_at":  now.Add(-15 * time.Minute).Format(time.RFC3339),
		"version":       1,
	}).AssertOK()

	browser.GetJSON(wsBase+"/overview").
		AssertOK().
		AssertJSONPath("data.counts.scheduled", 0).
		AssertJSONPath("data.counts.published", 1).
		AssertJSONPath("data.pipeline.completed", 1).
		AssertJSONPath("data.onboarding.has_scheduled", true).
		AssertJSONPath("data.onboarding.has_published", true).
		AssertJSONPath("data.onboarding.completed_steps", 5)

	// 4. Another user remains strictly isolated (404).
	client.NewBrowser().ActingAs(&otherUser).
		GetJSON(wsBase + "/overview").
		AssertStatus(http.StatusNotFound)
}
