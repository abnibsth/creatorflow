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

func TestProductionStudioOrderingFiltersThumbnailsChecklistTemplatesAndAuth(t *testing.T) {
	client := tests.New(t, laraveltest.FakeDisk())
	now := time.Date(2026, 12, 20, 9, 0, 0, 0, time.UTC)
	client.TravelTo(now)

	owner, workspace, err := actions.RegisterAccount(client.Context(), actions.RegisterAccountInput{
		Name:     "Raka Sutradara",
		Email:    "raka.studio@example.com",
		Password: "PasswordRaka123!",
	})
	if err != nil {
		t.Fatalf("creating owner failed: %v", err)
	}

	outsider, _, err := actions.RegisterAccount(client.Context(), actions.RegisterAccountInput{
		Name:     "Dina Luar",
		Email:    "dina.studio@example.com",
		Password: "PasswordDina123!",
	})
	if err != nil {
		t.Fatalf("creating outsider failed: %v", err)
	}

	viewer, _, err := actions.RegisterAccount(client.Context(), actions.RegisterAccountInput{
		Name:     "Bima Viewer",
		Email:    "bima.studio@example.com",
		Password: "PasswordBima123!",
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

	// 1. Create two contents with priority, category, deadlines, and initial checklist items.
	c1ID := browser.PostJSON(contentsBase, map[string]any{
		"title":           "Video Pertama — Riset Hook",
		"category":        "edukasi",
		"format":          "education",
		"priority":        "low",
		"platforms":       []string{"tiktok"},
		"due_at":          now.Add(-24 * time.Hour).Format(time.RFC3339),
		"checklist_items": []string{"Riset topik", "Tulis hook dan narasi"},
	}).
		AssertCreated().
		AssertJSONPath("data.category", "edukasi").
		AssertJSONPath("data.priority", "low").
		AssertJSONPath("data.position", 0).
		AssertJSONPath("data.checklist_total", 2).
		AssertJSONPath("data.assets_count", 0).
		AssertJSONPath("data.thumbnail_asset_id", nil).
		JSON[idEnvelope]().Data.ID

	c2ID := browser.PostJSON(contentsBase, map[string]any{
		"title":     "Video Kedua — Animasi Prioritas",
		"category":  "animasi",
		"format":    "stickman_animation",
		"priority":  "high",
		"platforms": []string{"youtube_shorts"},
		"due_at":    now.Add(48 * time.Hour).Format(time.RFC3339),
	}).
		AssertCreated().
		AssertJSONPath("data.position", 1).
		AssertJSONPath("data.priority", "high").
		JSON[idEnvelope]().Data.ID

	// 2. Within-column reorder persists order and enforces optimistic version lock.
	browser.PostJSON(fmt.Sprintf("%s/%s/reorder", contentsBase, c2ID), map[string]any{
		"position": 0,
		"version":  1,
	}).
		AssertOK().
		AssertJSONPath("data.position", 0).
		AssertJSONPath("data.version", 2)

	browser.PostJSON(fmt.Sprintf("%s/%s/reorder", contentsBase, c2ID), map[string]any{
		"position": 1,
		"version":  1,
	}).
		AssertStatus(http.StatusConflict).
		AssertJSONPath("error.code", "VERSION_CONFLICT")

	browser.GetJSON(contentsBase+"?sort=board").
		AssertOK().
		AssertJSONCount("data", 2).
		AssertJSONPath("data.0.id", c2ID).
		AssertJSONPath("data.1.id", c1ID)

	// 3. Filters: priority, category, deadline (overdue / upcoming), and priority sorting.
	browser.GetJSON(contentsBase+"?priority=high&category=animasi").
		AssertOK().
		AssertJSONCount("data", 1).
		AssertJSONPath("data.0.id", c2ID)

	browser.GetJSON(contentsBase+"?deadline=overdue").
		AssertOK().
		AssertJSONCount("data", 1).
		AssertJSONPath("data.0.id", c1ID)

	browser.GetJSON(contentsBase+"?deadline=upcoming").
		AssertOK().
		AssertJSONCount("data", 1).
		AssertJSONPath("data.0.id", c2ID)

	browser.GetJSON(contentsBase+"?sort=priority_desc").
		AssertOK().
		AssertJSONPath("data.0.id", c2ID).
		AssertJSONPath("data.1.id", c1ID)

	// 4. Transition with explicit position works for adjacent stage, rejects skip & completed.
	browser.PostJSON(fmt.Sprintf("%s/%s/transition", contentsBase, c1ID), map[string]any{
		"stage":    "scripting",
		"position": 0,
		"version":  1,
	}).
		AssertOK().
		AssertJSONPath("data.stage", "scripting").
		AssertJSONPath("data.position", 0).
		AssertJSONPath("data.version", 2)

	browser.PostJSON(fmt.Sprintf("%s/%s/transition", contentsBase, c2ID), map[string]any{
		"stage":   "completed",
		"version": 2,
	}).
		AssertStatus(http.StatusUnprocessableEntity).
		AssertJSONPath("error.code", "INVALID_TRANSITION")

	// 5. Real image attachment populates thumbnail_asset_id & assets_count.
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
			url.Values{"content_id": {c1ID}},
			webtest.File{
				Field:   "file",
				Name:    "thumb.png",
				Content: testTinyPNG,
			},
		).
		AssertCreated().
		JSON[uploadEnvelope]().Data.Asset.ID

	browser.GetJSON(fmt.Sprintf("%s/%s", contentsBase, c1ID)).
		AssertOK().
		AssertJSONPath("data.assets_count", 1).
		AssertJSONPath("data.thumbnail_asset_id", assetID)

	// 6. Checklist batch template skips duplicates and checklist reorder persists order.
	type checklistListEnvelope struct {
		Data []struct {
			ID       string `json:"id"`
			Title    string `json:"title"`
			Position int    `json:"position"`
		} `json:"data"`
	}
	batchItems := browser.PostJSON(fmt.Sprintf("%s/%s/checklist/batch", contentsBase, c1ID), map[string]any{
		"titles": []string{"Riset topik", "Rekam voice-over", "Edit video dan efek suara"},
	}).
		AssertCreated().
		AssertJSONCount("data", 4).
		JSON[checklistListEnvelope]().Data

	reorderedIDs := []string{
		batchItems[3].ID,
		batchItems[2].ID,
		batchItems[1].ID,
		batchItems[0].ID,
	}
	browser.PostJSON(fmt.Sprintf("%s/%s/checklist/reorder", contentsBase, c1ID), map[string]any{
		"item_ids": reorderedIDs,
	}).
		AssertOK().
		AssertJSONPath("data.0.id", batchItems[3].ID).
		AssertJSONPath("data.0.position", 1).
		AssertJSONPath("data.3.id", batchItems[0].ID).
		AssertJSONPath("data.3.position", 4)

	// 7. Idea conversion carries over category and priority into production content.
	ideaID := browser.PostJSON(wsBase+"/ideas", map[string]any{
		"title":    "Ide Prioritas Tinggi",
		"hook":     "Mulai dari masalah nyata penonton.",
		"category": "teknologi",
		"priority": "high",
		"platform": "instagram_reels",
	}).AssertCreated().JSON[idEnvelope]().Data.ID

	browser.PostJSON(fmt.Sprintf("%s/ideas/%s/convert", wsBase, ideaID), nil).
		AssertCreated().
		AssertJSONPath("data.content.category", "teknologi").
		AssertJSONPath("data.content.priority", "high")

	// 8. Viewer forbidden (403) and Outsider isolated (404) on new endpoints.
	viewerBrowser := client.NewBrowser().ActingAs(&viewer)
	viewerBrowser.PostJSON(fmt.Sprintf("%s/%s/reorder", contentsBase, c2ID), map[string]any{
		"position": 0,
		"version":  2,
	}).AssertStatus(http.StatusForbidden)
	viewerBrowser.PostJSON(fmt.Sprintf("%s/%s/checklist/batch", contentsBase, c1ID), map[string]any{
		"titles": []string{"Ditolak"},
	}).AssertStatus(http.StatusForbidden)

	outsiderBrowser := client.NewBrowser().ActingAs(&outsider)
	outsiderBrowser.PostJSON(fmt.Sprintf("%s/%s/reorder", contentsBase, c2ID), map[string]any{
		"position": 0,
		"version":  2,
	}).AssertStatus(http.StatusNotFound)
}
