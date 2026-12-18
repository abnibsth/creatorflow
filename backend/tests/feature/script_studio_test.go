package feature_test

import (
	"fmt"
	"net/http"
	"net/url"
	"testing"

	"go.laravel.com/laraveltest"
	"go.laravel.com/model"
	"go.laravel.com/webtest"

	"app/actions"
	"app/models"
	"app/tests"
)

func TestScriptStudioListStoryboardMetadataAssetsVersionConflictAndIsolation(t *testing.T) {
	client := tests.New(t, laraveltest.FakeDisk())

	ownerA, workspaceA, err := actions.RegisterAccount(client.Context(), actions.RegisterAccountInput{
		Name:     "Sinta Naskah",
		Email:    "sinta.scripts@example.com",
		Password: "PasswordSinta123!",
	})
	if err != nil {
		t.Fatalf("creating owner A failed: %v", err)
	}

	ownerB, workspaceB, err := actions.RegisterAccount(client.Context(), actions.RegisterAccountInput{
		Name:     "Dito Luar",
		Email:    "dito.scripts@example.com",
		Password: "PasswordDito123!",
	})
	if err != nil {
		t.Fatalf("creating owner B failed: %v", err)
	}

	viewer, _, err := actions.RegisterAccount(client.Context(), actions.RegisterAccountInput{
		Name:     "Nadia Viewer",
		Email:    "nadia.scripts.viewer@example.com",
		Password: "PasswordNadia123!",
	})
	if err != nil {
		t.Fatalf("creating viewer failed: %v", err)
	}
	viewerMember := models.WorkspaceMember{
		WorkspaceID: workspaceA.ID,
		UserID:      viewer.ID,
		Role:        models.RoleViewer,
	}
	if err := model.Create(client.Context(), &viewerMember); err != nil {
		t.Fatalf("creating viewer membership failed: %v", err)
	}

	browserA := client.NewBrowser().ActingAs(&ownerA)
	browserB := client.NewBrowser().ActingAs(&ownerB)
	wsA := fmt.Sprintf("/api/v1/workspaces/%s", workspaceA.ID)
	wsB := fmt.Sprintf("/api/v1/workspaces/%s", workspaceB.ID)

	// 1. Empty workspace returns empty script list cleanly.
	browserA.GetJSON(wsA+"/scripts").
		AssertOK().
		AssertJSONCount("data", 0).
		AssertJSONPath("meta.total", 0)

	type idEnvelope struct {
		Data struct {
			ID string `json:"id"`
		} `json:"data"`
	}
	type uploadEnvelope struct {
		Data struct {
			Asset struct {
				ID string `json:"id"`
			} `json:"asset"`
		} `json:"data"`
	}

	// Upload one real asset in workspace A and one in workspace B for tenant asset check.
	assetAID := browserA.WithHeader("Accept", "application/json").
		Upload(wsA+"/assets", url.Values{}, webtest.File{
			Field:   "file",
			Name:    "scene-a.png",
			Content: testTinyPNG,
		}).AssertCreated().JSON[uploadEnvelope]().Data.Asset.ID

	assetBID := browserB.WithHeader("Accept", "application/json").
		Upload(wsB+"/assets", url.Values{}, webtest.File{
			Field:   "file",
			Name:    "scene-b.png",
			Content: testTinyPNG,
		}).AssertCreated().JSON[uploadEnvelope]().Data.Asset.ID

	// 2. Create content from scratch (empty script) and another via Idea conversion (keeps idea_id & hook).
	cBlankID := browserA.PostJSON(wsA+"/contents", map[string]any{
		"title":     "Konten Kosong Belum Ditulis",
		"format":    "short_video",
		"platforms": []string{"instagram_reels"},
	}).AssertCreated().JSON[idEnvelope]().Data.ID

	ideaID := browserA.PostJSON(wsA+"/ideas", map[string]any{
		"title":    "Animasi Stickman: Kenapa Otak Suka Menunda",
		"hook":     "Tiga detik pertama menentukan penonton lanjut atau scroll.",
		"format":   "stickman_animation",
		"platform": "tiktok",
	}).AssertCreated().JSON[idEnvelope]().Data.ID

	type convertEnvelope struct {
		Data struct {
			Content struct {
				ID string `json:"id"`
			} `json:"content"`
		} `json:"data"`
	}
	cFromIdeaID := browserA.PostJSON(fmt.Sprintf("%s/ideas/%s/convert", wsA, ideaID), nil).
		AssertCreated().
		JSON[convertEnvelope]().Data.Content.ID

	// 3. Reject cross-workspace asset_id on scene save (422 VALIDATION_ERROR).
	browserA.PutJSON(fmt.Sprintf("%s/contents/%s/script", wsA, cFromIdeaID), map[string]any{
		"hook":    "Hook baru",
		"body":    "Narasi utama enam kata di sini.",
		"cta":     "Simpan video ini.",
		"version": 1, // convert seeded script v1 from idea hook
		"scenes": []map[string]any{
			{
				"title":            "Scene 1",
				"narration":        "Narasi adegan satu",
				"visual":           "Stickman duduk di meja",
				"sfx_notes":        "Whoosh ringan",
				"duration_seconds": 8,
				"asset_id":         assetBID,
			},
		},
	}).
		AssertStatus(http.StatusUnprocessableEntity).
		AssertJSONPath("error.code", "VALIDATION_ERROR")

	// 4. Save valid script + enriched storyboard scenes (title, sfx_notes, asset_id, duration_seconds).
	browserA.PutJSON(fmt.Sprintf("%s/contents/%s/script", wsA, cFromIdeaID), map[string]any{
		"hook":    "Tiga detik pertama menentukan penonton lanjut.",
		"body":    "Otak manusia menghindari tugas yang terasa terlalu besar.",
		"cta":     "Simpan untuk pengingat hari ini.",
		"version": 1,
		"scenes": []map[string]any{
			{
				"title":            "Hook Visual",
				"narration":        "Pernah buka layar lalu bingung mulai?",
				"visual":           "Stickman menatap layar kosong",
				"sfx_notes":        "Pop + tick jam pelan",
				"duration_seconds": 7,
				"asset_id":         assetAID,
			},
			{
				"title":            "Solusi 5 Menit",
				"narration":        "Pecah jadi satu langkah lima menit saja.",
				"visual":           "Stickman mencoret daftar tugas",
				"sfx_notes":        "Chime positif",
				"duration_seconds": 18,
			},
		},
	}).
		AssertOK().
		AssertJSONPath("data.version", 2).
		AssertJSONCount("data.scenes", 2).
		AssertJSONPath("data.scenes.0.title", "Hook Visual").
		AssertJSONPath("data.scenes.0.sfx_notes", "Pop + tick jam pelan").
		AssertJSONPath("data.scenes.0.asset_id", assetAID).
		AssertJSONPath("data.scenes.1.title", "Solusi 5 Menit").
		AssertJSONPath("data.scenes.1.asset_id", nil)

	// 5. Stale version returns 409 VERSION_CONFLICT without overwriting saved script.
	browserA.PutJSON(fmt.Sprintf("%s/contents/%s/script", wsA, cFromIdeaID), map[string]any{
		"hook":    "Stale overwrite",
		"body":    "Harus ditolak",
		"cta":     "",
		"version": 1,
		"scenes":  []map[string]any{},
	}).
		AssertStatus(http.StatusConflict).
		AssertJSONPath("error.code", "VERSION_CONFLICT")

	// 6. Verify GET /scripts returns real word counts, storyboard duration (25s), statuses, filters, and search.
	browserA.GetJSON(wsA+"/scripts?status=empty").
		AssertOK().
		AssertJSONCount("data", 1).
		AssertJSONPath("data.0.content_id", cBlankID).
		AssertJSONPath("data.0.script_status", "empty").
		AssertJSONPath("data.0.word_count", 0)

	browserA.GetJSON(wsA+"/scripts?status=drafting&platform=tiktok").
		AssertOK().
		AssertJSONCount("data", 1).
		AssertJSONPath("data.0.content_id", cFromIdeaID).
		AssertJSONPath("data.0.idea_id", ideaID).
		AssertJSONPath("data.0.script_status", "drafting").
		AssertJSONPath("data.0.word_count", 19).
		AssertJSONPath("data.0.scene_count", 2).
		AssertJSONPath("data.0.storyboard_duration_seconds", 25)

	// Search matches inside script body text, not just title.
	browserA.GetJSON(wsA+"/scripts?q=menghindari").
		AssertOK().
		AssertJSONCount("data", 1).
		AssertJSONPath("data.0.content_id", cFromIdeaID)

	// 7. Transition draft -> scripting -> production updates script_status to in_production.
	browserA.PostJSON(fmt.Sprintf("%s/contents/%s/transition", wsA, cFromIdeaID), map[string]any{
		"stage":   "scripting",
		"version": 1,
	}).AssertOK()
	browserA.PostJSON(fmt.Sprintf("%s/contents/%s/transition", wsA, cFromIdeaID), map[string]any{
		"stage":   "production",
		"version": 2,
	}).AssertOK()

	browserA.GetJSON(wsA+"/scripts?status=in_production").
		AssertOK().
		AssertJSONCount("data", 1).
		AssertJSONPath("data.0.content_id", cFromIdeaID).
		AssertJSONPath("data.0.stage", "production")

	// 8. Authorization: Viewer can read GET /scripts (200) but cannot mutate script (403); Outsider gets 404.
	viewerBrowser := client.NewBrowser().ActingAs(&viewer)
	viewerBrowser.GetJSON(wsA + "/scripts").AssertOK().AssertJSONCount("data", 2)
	viewerBrowser.PutJSON(fmt.Sprintf("%s/contents/%s/script", wsA, cFromIdeaID), map[string]any{
		"hook":    "Viewer tidak boleh edit",
		"body":    "",
		"cta":     "",
		"version": 2,
		"scenes":  []map[string]any{},
	}).AssertStatus(http.StatusForbidden)

	browserB.GetJSON(wsA + "/scripts").AssertStatus(http.StatusNotFound)
	browserB.GetJSON(fmt.Sprintf("%s/contents/%s/script", wsA, cFromIdeaID)).AssertStatus(http.StatusNotFound)
}
