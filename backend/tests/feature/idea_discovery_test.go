package feature_test

import (
	"fmt"
	"net/http"
	"testing"

	"go.laravel.com/model"

	"app/actions"
	"app/models"
	"app/tests"
)

func TestIdeaDiscoveryRecommendationsFiltersSortingPermanentDeleteAndHookTransfer(t *testing.T) {
	client := tests.New(t)

	owner, workspace, err := actions.RegisterAccount(client.Context(), actions.RegisterAccountInput{
		Name:     "Nadia Kreator",
		Email:    "nadia.ideas@example.com",
		Password: "PasswordNadia123!",
	})
	if err != nil {
		t.Fatalf("creating owner failed: %v", err)
	}

	outsider, _, err := actions.RegisterAccount(client.Context(), actions.RegisterAccountInput{
		Name:     "Budi Luar",
		Email:    "budi.ideas@example.com",
		Password: "PasswordBudi123!",
	})
	if err != nil {
		t.Fatalf("creating outsider failed: %v", err)
	}

	viewer, _, err := actions.RegisterAccount(client.Context(), actions.RegisterAccountInput{
		Name:     "Rani Viewer",
		Email:    "rani.viewer@example.com",
		Password: "PasswordRani123!",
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
	ideasBase := wsBase + "/ideas"

	// 1. Recommendations return honest curated evergreen items (max 3 by default).
	recRes := browser.GetJSON(ideasBase+"/recommendations?category=edukasi").
		AssertOK().
		AssertHeader("Cache-Control", "no-store").
		AssertJSONPath("data.source", "curated_evergreen").
		AssertJSONPath("data.ai_enabled", false).
		AssertJSONCount("data.items", 3)

	type recEnvelope struct {
		Data struct {
			Items []struct {
				Key               string   `json:"key"`
				Title             string   `json:"title"`
				Category          string   `json:"category"`
				Hook              string   `json:"hook"`
				Description       string   `json:"description"`
				Platform          string   `json:"platform"`
				Format            string   `json:"format"`
				EstimatedDuration string   `json:"estimated_duration"`
				Tags              []string `json:"tags"`
			} `json:"items"`
		} `json:"data"`
	}
	firstRec := recRes.JSON[recEnvelope]().Data.Items[0]

	// 2. Save recommended idea into workspace and reject duplicate save (409 DUPLICATE_IDEA).
	savedRes := browser.PostJSON(ideasBase, map[string]any{
		"title":              firstRec.Title,
		"hook":               firstRec.Hook,
		"description":        firstRec.Description,
		"category":           firstRec.Category,
		"format":             firstRec.Format,
		"platform":           firstRec.Platform,
		"priority":           "high",
		"estimated_duration": firstRec.EstimatedDuration,
		"source_key":         firstRec.Key,
		"tags":               firstRec.Tags,
		"reference_url":      "https://example.com/ref-edukasi",
	}).
		AssertCreated().
		AssertJSONPath("data.category", firstRec.Category).
		AssertJSONPath("data.platform", firstRec.Platform).
		AssertJSONPath("data.priority", "high").
		AssertJSONPath("data.hook", firstRec.Hook).
		AssertJSONPath("data.source_key", firstRec.Key)

	type idEnvelope struct {
		Data struct {
			ID string `json:"id"`
		} `json:"data"`
	}
	savedIdeaID := savedRes.JSON[idEnvelope]().Data.ID

	browser.PostJSON(ideasBase, map[string]any{
		"title":      firstRec.Title,
		"source_key": firstRec.Key,
	}).
		AssertStatus(http.StatusConflict).
		AssertJSONPath("error.code", "DUPLICATE_IDEA")

	// Saved recommendation is automatically excluded from subsequent recommendation calls.
	afterSaveRecs := browser.GetJSON(ideasBase + "/recommendations?category=edukasi&limit=9").
		AssertOK().
		JSON[recEnvelope]()
	for _, item := range afterSaveRecs.Data.Items {
		if item.Key == firstRec.Key {
			t.Fatalf("expected saved recommendation %q to be excluded from future recommendations", firstRec.Key)
		}
	}

	// 3. Create a second YouTube idea with low priority, test filters & sorting.
	secondIdeaID := browser.PostJSON(ideasBase, map[string]any{
		"title":              "Alur Riset Video Panjang YouTube",
		"hook":               "Riset yang rapi menghemat separuh waktu produksi.",
		"category":           "produktivitas",
		"platform":           "youtube",
		"priority":           "low",
		"estimated_duration": "6-8 menit",
	}).AssertCreated().JSON[idEnvelope]().Data.ID

	browser.GetJSON(ideasBase+"?platform=youtube&priority=low").
		AssertOK().
		AssertJSONCount("data", 1).
		AssertJSONPath("data.0.id", secondIdeaID)

	browser.GetJSON(ideasBase+"?sort=priority_desc").
		AssertOK().
		AssertJSONCount("data", 2).
		AssertJSONPath("data.0.id", savedIdeaID).
		AssertJSONPath("data.1.id", secondIdeaID)

	// Search matches hook text too.
	browser.GetJSON(ideasBase+"?q=separuh+waktu").
		AssertOK().
		AssertJSONCount("data", 1).
		AssertJSONPath("data.0.id", secondIdeaID)

	// 4. Converting idea transfers title, hook -> initial script, platform, tags, reference_url, and notes.
	type convertEnvelope struct {
		Data struct {
			Content struct {
				ID string `json:"id"`
			} `json:"content"`
		} `json:"data"`
	}
	convertedContentID := browser.PostJSON(fmt.Sprintf("%s/%s/convert", ideasBase, savedIdeaID), nil).
		AssertCreated().
		AssertJSONPath("data.content.title", firstRec.Title).
		AssertJSONPath("data.content.source_reference_url", "https://example.com/ref-edukasi").
		JSON[convertEnvelope]().Data.Content.ID

	browser.GetJSON(fmt.Sprintf("%s/contents/%s/script", wsBase, convertedContentID)).
		AssertOK().
		AssertJSONPath("data.hook", firstRec.Hook).
		AssertJSONPath("data.version", 1)

	// Converted idea cannot be permanently deleted (409 IDEA_CONVERTED); unconverted idea can.
	browser.DeleteJSON(fmt.Sprintf("%s/%s?permanent=true", ideasBase, savedIdeaID)).
		AssertStatus(http.StatusConflict).
		AssertJSONPath("error.code", "IDEA_CONVERTED")

	browser.DeleteJSON(fmt.Sprintf("%s/%s?permanent=true", ideasBase, secondIdeaID)).
		AssertStatus(http.StatusNoContent)

	browser.GetJSON(fmt.Sprintf("%s/%s", ideasBase, secondIdeaID)).
		AssertStatus(http.StatusNotFound)

	// 5. Authorization & cross-tenant isolation:
	// Viewer can read recommendations, forbidden from creating/deleting.
	viewerBrowser := client.NewBrowser().ActingAs(&viewer)
	viewerBrowser.GetJSON(ideasBase + "/recommendations").AssertOK()
	viewerBrowser.PostJSON(ideasBase, map[string]any{"title": "Ditolak Viewer"}).
		AssertStatus(http.StatusForbidden)
	viewerBrowser.DeleteJSON(fmt.Sprintf("%s/%s?permanent=true", ideasBase, savedIdeaID)).
		AssertStatus(http.StatusForbidden)

	// Outsider gets 404 on recommendations and ideas.
	outsiderBrowser := client.NewBrowser().ActingAs(&outsider)
	outsiderBrowser.GetJSON(ideasBase + "/recommendations").AssertStatus(http.StatusNotFound)
	outsiderBrowser.GetJSON(ideasBase).AssertStatus(http.StatusNotFound)
}
