package feature_test

import (
	"fmt"
	"net/http"
	"testing"

	"go.laravel.com/db"
	"go.laravel.com/model"

	"app/actions"
	"app/models"
	"app/tests"
)

func TestIdeasCRUDFiltersArchiveRestoreAndIdempotentConvert(t *testing.T) {
	client := tests.New(t)

	user, workspace, err := actions.RegisterAccount(client.Context(), actions.RegisterAccountInput{
		Name:     "Alya Kreator",
		Email:    "alya@example.com",
		Password: "PasswordAlya123!",
	})
	if err != nil {
		t.Fatalf("creating user fixture failed: %v", err)
	}

	browser := client.ActingAs(&user)
	baseIdeas := fmt.Sprintf("/api/v1/workspaces/%s/ideas", workspace.ID)

	// Reject dangerous URL schemes.
	browser.PostJSON(baseIdeas, map[string]any{
		"title":         "Ide Berbahaya",
		"reference_url": "javascript:alert(1)",
	}).
		AssertStatus(http.StatusUnprocessableEntity).
		AssertJSONPath("error.code", "VALIDATION_ERROR").
		AssertJSONPathWhere("error.fields.reference_url", func(msgs []string) bool { return len(msgs) > 0 })

	// Create first idea with duplicate-cased tags; tags normalize to lowercase unique values.
	createRes := browser.PostJSON(baseIdeas, map[string]any{
		"title":         "Kenapa Otak Suka Menunda",
		"description":   "Penjelasan animasi stickman 45 detik soal prokrastinasi.",
		"format":        "stickman_animation",
		"tags":          []string{"Stickman", "Edukasi", "stickman"},
		"reference_url": "https://example.com/referensi-otak",
		"notes":         "Gunakan hook visual jam dinding.",
	}).
		AssertCreated().
		AssertHeader("Cache-Control", "no-store").
		AssertJSONPath("data.title", "Kenapa Otak Suka Menunda").
		AssertJSONPath("data.format", "stickman_animation").
		AssertJSONPath("data.version", 1).
		AssertJSONCount("data.tags", 2)

	type idEnvelope struct {
		Data struct {
			ID      string `json:"id"`
			Version int    `json:"version"`
		} `json:"data"`
	}
	ideaOne := createRes.JSON[idEnvelope]()

	// Create a second idea to test search, tag, and pagination filters.
	browser.PostJSON(baseIdeas, map[string]any{
		"title":  "3 Kesalahan Edit Audio",
		"format": "education",
		"tags":   []string{"audio"},
	}).AssertCreated()

	browser.GetJSON(baseIdeas+"?q=prokrastinasi").
		AssertOK().
		AssertJSONCount("data", 1).
		AssertJSONPath("data.0.id", ideaOne.Data.ID).
		AssertJSONPath("meta.total", 1)

	browser.GetJSON(baseIdeas+"?tag=STICKMAN").
		AssertOK().
		AssertJSONCount("data", 1).
		AssertJSONPath("data.0.id", ideaOne.Data.ID)

	browser.GetJSON(baseIdeas+"?page=1&per_page=1").
		AssertOK().
		AssertJSONCount("data", 1).
		AssertJSONPath("meta.page", 1).
		AssertJSONPath("meta.per_page", 1).
		AssertJSONPath("meta.total", 2)

	// Update with valid version increments version; stale version returns 409.
	browser.PatchJSON(fmt.Sprintf("%s/%s", baseIdeas, ideaOne.Data.ID), map[string]any{
		"title":   "Kenapa Otak Suka Menunda Pekerjaan",
		"version": 1,
	}).
		AssertOK().
		AssertJSONPath("data.title", "Kenapa Otak Suka Menunda Pekerjaan").
		AssertJSONPath("data.version", 2)

	browser.PatchJSON(fmt.Sprintf("%s/%s", baseIdeas, ideaOne.Data.ID), map[string]any{
		"title":   "Versi Basi",
		"version": 1,
	}).
		AssertStatus(http.StatusConflict).
		AssertJSONPath("error.code", "VERSION_CONFLICT")

	// Archive idea: hidden from active list, visible in archived list, cannot convert while archived.
	browser.DeleteJSON(fmt.Sprintf("%s/%s", baseIdeas, ideaOne.Data.ID)).
		AssertOK().
		AssertJSONPathWhere("data.archived_at", func(v string) bool { return v != "" })

	browser.GetJSON(baseIdeas+"?status=archived").
		AssertOK().
		AssertJSONCount("data", 1).
		AssertJSONPath("data.0.id", ideaOne.Data.ID)

	browser.PostJSON(fmt.Sprintf("%s/%s/convert", baseIdeas, ideaOne.Data.ID), nil).
		AssertStatus(http.StatusConflict).
		AssertJSONPath("error.code", "IDEA_ARCHIVED")

	// Restore idea, then convert idempotently twice.
	browser.PostJSON(fmt.Sprintf("%s/%s/restore", baseIdeas, ideaOne.Data.ID), nil).
		AssertOK().
		AssertJSONPath("data.archived_at", nil)

	firstConvert := browser.PostJSON(fmt.Sprintf("%s/%s/convert", baseIdeas, ideaOne.Data.ID), nil).
		AssertCreated().
		AssertJSONPath("data.already_converted", false).
		AssertJSONPath("data.content.stage", "draft").
		AssertJSONPath("data.content.idea_id", ideaOne.Data.ID).
		AssertJSONPath("data.content.title", "Kenapa Otak Suka Menunda Pekerjaan")

	type convertEnvelope struct {
		Data struct {
			AlreadyConverted bool `json:"already_converted"`
			Content          struct {
				ID string `json:"id"`
			} `json:"content"`
		} `json:"data"`
	}
	converted := firstConvert.JSON[convertEnvelope]()

	browser.PostJSON(fmt.Sprintf("%s/%s/convert", baseIdeas, ideaOne.Data.ID), nil).
		AssertOK().
		AssertJSONPath("data.already_converted", true).
		AssertJSONPath("data.content.id", converted.Data.Content.ID)

	client.AssertDatabaseCount("contents", 1)

	browser.GetJSON(baseIdeas+"?status=converted").
		AssertOK().
		AssertJSONCount("data", 1).
		AssertJSONPath("data.0.converted_content_id", converted.Data.Content.ID)

	browser.GetJSON(baseIdeas+"?status=unconverted").
		AssertOK().
		AssertJSONCount("data", 1)
}

func TestContentBoardLifecycleOptimisticLockingChecklistsAndOverview(t *testing.T) {
	client := tests.New(t)

	user, workspace, err := actions.RegisterAccount(client.Context(), actions.RegisterAccountInput{
		Name:     "Dimas Studio",
		Email:    "dimas@example.com",
		Password: "PasswordDimas123!",
	})
	if err != nil {
		t.Fatalf("creating user fixture failed: %v", err)
	}

	browser := client.ActingAs(&user)
	baseContents := fmt.Sprintf("/api/v1/workspaces/%s/contents", workspace.ID)

	// Create content directly; always starts at draft version 1.
	createRes := browser.PostJSON(baseContents, map[string]any{
		"title":     "Animasi Stickman: Cara Fokus 25 Menit",
		"format":    "stickman_animation",
		"platforms": []string{"tiktok", "youtube_shorts"},
		"tags":      []string{"fokus", "produktivitas"},
		"due_at":    "2026-12-24T10:00:00Z",
	}).
		AssertCreated().
		AssertJSONPath("data.stage", "draft").
		AssertJSONPath("data.version", 1)

	type contentEnvelope struct {
		Data struct {
			ID      string `json:"id"`
			Version int    `json:"version"`
		} `json:"data"`
	}
	content := createRes.JSON[contentEnvelope]()
	contentURL := fmt.Sprintf("%s/%s", baseContents, content.Data.ID)

	// Forward skip (draft -> ready) must be rejected with 422 INVALID_TRANSITION.
	browser.PostJSON(contentURL+"/transition", map[string]any{
		"stage":   "ready",
		"version": 1,
	}).
		AssertStatus(http.StatusUnprocessableEntity).
		AssertJSONPath("error.code", "INVALID_TRANSITION")

	// Adjacent forward transitions succeed one stage at a time.
	browser.PostJSON(contentURL+"/transition", map[string]any{"stage": "scripting", "version": 1}).
		AssertOK().AssertJSONPath("data.stage", "scripting").AssertJSONPath("data.version", 2)
	browser.PostJSON(contentURL+"/transition", map[string]any{"stage": "production", "version": 2}).
		AssertOK().AssertJSONPath("data.stage", "production").AssertJSONPath("data.version", 3)
	browser.PostJSON(contentURL+"/transition", map[string]any{"stage": "review", "version": 3}).
		AssertOK().AssertJSONPath("data.stage", "review").AssertJSONPath("data.version", 4)
	browser.PostJSON(contentURL+"/transition", map[string]any{"stage": "ready", "version": 4}).
		AssertOK().AssertJSONPath("data.stage", "ready").AssertJSONPath("data.version", 5)

	// Direct transition to completed is forbidden (derived from publication records).
	browser.PostJSON(contentURL+"/transition", map[string]any{
		"stage":   "completed",
		"version": 5,
	}).
		AssertStatus(http.StatusUnprocessableEntity).
		AssertJSONPath("error.code", "INVALID_TRANSITION")

	// Stale version fails with 409 VERSION_CONFLICT.
	browser.PostJSON(contentURL+"/transition", map[string]any{
		"stage":   "scripting",
		"version": 3,
	}).
		AssertStatus(http.StatusConflict).
		AssertJSONPath("error.code", "VERSION_CONFLICT")

	// Backward transition to any earlier stage succeeds.
	browser.PostJSON(contentURL+"/transition", map[string]any{
		"stage":   "scripting",
		"version": 5,
	}).
		AssertOK().
		AssertJSONPath("data.stage", "scripting").
		AssertJSONPath("data.version", 6)

	// Archive preserves stage and blocks transitions; restore recovers the preserved stage.
	browser.DeleteJSON(contentURL).
		AssertOK().
		AssertJSONPath("data.stage", "scripting").
		AssertJSONPath("data.version", 7)

	browser.PostJSON(contentURL+"/transition", map[string]any{
		"stage":   "production",
		"version": 7,
	}).
		AssertStatus(http.StatusConflict).
		AssertJSONPath("error.code", "CONTENT_ARCHIVED")

	browser.PostJSON(contentURL+"/restore", nil).
		AssertOK().
		AssertJSONPath("data.stage", "scripting").
		AssertJSONPath("data.archived_at", nil).
		AssertJSONPath("data.version", 8)

	// Reopen rejects non-completed content, then succeeds when content is completed.
	browser.PostJSON(contentURL+"/reopen", map[string]any{"version": 8}).
		AssertStatus(http.StatusUnprocessableEntity).
		AssertJSONPath("error.code", "INVALID_TRANSITION")

	if _, err := db.Table("contents").
		WhereEq("id", content.Data.ID).
		Update(client.Context(), db.Values{"stage": "completed"}); err != nil {
		t.Fatalf("marking content completed for reopen test failed: %v", err)
	}

	browser.PostJSON(contentURL+"/reopen", map[string]any{"version": 8}).
		AssertOK().
		AssertJSONPath("data.stage", "ready").
		AssertJSONPath("data.version", 9)

	// Checklist CRUD updates checklist_total and checklist_done on content responses.
	firstItemRes := browser.PostJSON(contentURL+"/checklist", map[string]any{
		"title": "Rekam voiceover intro",
	}).AssertCreated().AssertJSONPath("data.position", 1)
	secondItemRes := browser.PostJSON(contentURL+"/checklist", map[string]any{
		"title": "Render animasi 1080x1920",
	}).AssertCreated().AssertJSONPath("data.position", 2)

	type itemEnvelope struct {
		Data struct {
			ID string `json:"id"`
		} `json:"data"`
	}
	firstItem := firstItemRes.JSON[itemEnvelope]()
	secondItem := secondItemRes.JSON[itemEnvelope]()

	browser.PatchJSON(fmt.Sprintf("%s/checklist/%s", contentURL, firstItem.Data.ID), map[string]any{
		"completed": true,
	}).AssertOK().AssertJSONPathWhere("data.completed_at", func(v string) bool { return v != "" })

	browser.GetJSON(contentURL).
		AssertOK().
		AssertJSONPath("data.checklist_total", 2).
		AssertJSONPath("data.checklist_done", 1)

	browser.DeleteJSON(fmt.Sprintf("%s/checklist/%s", contentURL, secondItem.Data.ID)).
		AssertStatus(http.StatusNoContent)

	browser.GetJSON(contentURL+"/checklist").
		AssertOK().
		AssertJSONCount("data", 1)

	// Activity log includes recorded mutations with actor name.
	browser.GetJSON(contentURL+"/activity").
		AssertOK().
		AssertJSONPathWhere("data", func(events []map[string]any) bool { return len(events) >= 4 }).
		AssertJSONPath("data.0.actor_name", "Dimas Studio")

	// Workspace overview reflects persisted counts and real activity.
	browser.GetJSON(fmt.Sprintf("/api/v1/workspaces/%s/overview", workspace.ID)).
		AssertOK().
		AssertJSONPath("data.counts.ideas_unconverted", 0).
		AssertJSONPath("data.counts.active_production", 1).
		AssertJSONPath("data.is_empty", false).
		AssertJSONPathWhere("data.recent_activity", func(items []map[string]any) bool { return len(items) > 0 })
}

func TestScriptEditorSaveReloadAndOptimisticLocking(t *testing.T) {
	client := tests.New(t)

	user, workspace, err := actions.RegisterAccount(client.Context(), actions.RegisterAccountInput{
		Name:     "Sinta Penulis",
		Email:    "sinta@example.com",
		Password: "PasswordSinta123!",
	})
	if err != nil {
		t.Fatalf("creating user fixture failed: %v", err)
	}

	browser := client.ActingAs(&user)
	createRes := browser.PostJSON(fmt.Sprintf("/api/v1/workspaces/%s/contents", workspace.ID), map[string]any{
		"title":  "Episode 1: Mitos Multitasking",
		"format": "storytelling",
	}).AssertCreated()

	type idEnvelope struct {
		Data struct {
			ID string `json:"id"`
		} `json:"data"`
	}
	contentID := createRes.JSON[idEnvelope]().Data.ID
	scriptURL := fmt.Sprintf("/api/v1/workspaces/%s/contents/%s/script", workspace.ID, contentID)

	// Unsaved content returns version 0 empty script.
	browser.GetJSON(scriptURL).
		AssertOK().
		AssertJSONPath("data.id", nil).
		AssertJSONPath("data.version", 0).
		AssertJSONCount("data.scenes", 0)

	// Reject negative scene duration.
	browser.PutJSON(scriptURL, map[string]any{
		"hook":    "Tes",
		"body":    "Isi",
		"cta":     "Follow",
		"version": 0,
		"scenes": []map[string]any{
			{"narration": "Scene 1", "visual": "Stickman", "duration_seconds": -5},
		},
	}).
		AssertStatus(http.StatusUnprocessableEntity).
		AssertJSONPath("error.code", "VALIDATION_ERROR")

	// Save initial script with 2 scenes.
	browser.PutJSON(scriptURL, map[string]any{
		"hook":    "Pernah merasa sibuk seharian tapi kerjaan tidak selesai?",
		"body":    "Otak manusia tidak benar-benar multitasking, melainkan berpindah fokus.",
		"cta":     "Simpan video ini supaya ingat saat mau kerja.",
		"version": 0,
		"scenes": []map[string]any{
			{"narration": "Ini Budi sedang buka 5 tab sekaligus.", "visual": "Stickman di depan laptop penuh notifikasi", "duration_seconds": 6},
			{"narration": "Setiap pindah tugas butuh biaya fokus.", "visual": "Ikon baterai otak berkurang", "duration_seconds": 8},
		},
	}).
		AssertOK().
		AssertJSONPath("data.version", 1).
		AssertJSONCount("data.scenes", 2).
		AssertJSONPath("data.scenes.0.position", 1).
		AssertJSONPath("data.scenes.1.position", 2)

	// Reload verifies full persistence.
	browser.GetJSON(scriptURL).
		AssertOK().
		AssertJSONPath("data.version", 1).
		AssertJSONPath("data.hook", "Pernah merasa sibuk seharian tapi kerjaan tidak selesai?").
		AssertJSONPath("data.scenes.1.duration_seconds", 8)

	// Update with version 1 increments to version 2.
	browser.PutJSON(scriptURL, map[string]any{
		"hook":    "Kenapa multitasking bikin cepat lelah?",
		"body":    "Fokus satu tugas selama 25 menit jauh lebih efektif.",
		"cta":     "Tulis target satu tugasmu hari ini di komentar.",
		"version": 1,
		"scenes": []map[string]any{
			{"narration": "Mulai dengan satu tab saja.", "visual": "Layar bersih satu jendela", "duration_seconds": 5},
		},
	}).
		AssertOK().
		AssertJSONPath("data.version", 2).
		AssertJSONCount("data.scenes", 1)

	// Stale save with version 1 fails with 409 and preserves version 2 data.
	browser.PutJSON(scriptURL, map[string]any{
		"hook":    "Timpa versi basi",
		"body":    "Tidak boleh masuk",
		"cta":     "Tidak boleh masuk",
		"version": 1,
		"scenes":  []map[string]any{},
	}).
		AssertStatus(http.StatusConflict).
		AssertJSONPath("error.code", "VERSION_CONFLICT")

	browser.GetJSON(scriptURL).
		AssertOK().
		AssertJSONPath("data.version", 2).
		AssertJSONPath("data.hook", "Kenapa multitasking bikin cepat lelah?")
}

func TestProductionTenantIsolationAndViewerRoleAuthorization(t *testing.T) {
	client := tests.New(t)

	ownerA, workspaceA, err := actions.RegisterAccount(client.Context(), actions.RegisterAccountInput{
		Name:     "Owner A",
		Email:    "owner.a@example.com",
		Password: "PasswordOwnerA1!",
	})
	if err != nil {
		t.Fatalf("creating owner A failed: %v", err)
	}

	userB, _, err := actions.RegisterAccount(client.Context(), actions.RegisterAccountInput{
		Name:     "User B",
		Email:    "user.b@example.com",
		Password: "PasswordUserB1!",
	})
	if err != nil {
		t.Fatalf("creating user B failed: %v", err)
	}

	browserA := client.NewBrowser().ActingAs(&ownerA)
	ideaRes := browserA.PostJSON(fmt.Sprintf("/api/v1/workspaces/%s/ideas", workspaceA.ID), map[string]any{
		"title": "Ide Rahasia A",
	}).AssertCreated()

	type idEnvelope struct {
		Data struct {
			ID string `json:"id"`
		} `json:"data"`
	}
	ideaID := ideaRes.JSON[idEnvelope]().Data.ID

	contentRes := browserA.PostJSON(fmt.Sprintf("/api/v1/workspaces/%s/contents", workspaceA.ID), map[string]any{
		"title": "Konten Rahasia A",
	}).AssertCreated()
	contentID := contentRes.JSON[idEnvelope]().Data.ID

	// Cross-tenant access by non-member User B returns 404.
	browserB := client.NewBrowser().ActingAs(&userB)
	browserB.GetJSON(fmt.Sprintf("/api/v1/workspaces/%s/ideas", workspaceA.ID)).AssertStatus(http.StatusNotFound)
	browserB.GetJSON(fmt.Sprintf("/api/v1/workspaces/%s/ideas/%s", workspaceA.ID, ideaID)).AssertStatus(http.StatusNotFound)
	browserB.GetJSON(fmt.Sprintf("/api/v1/workspaces/%s/contents/%s", workspaceA.ID, contentID)).AssertStatus(http.StatusNotFound)
	browserB.GetJSON(fmt.Sprintf("/api/v1/workspaces/%s/contents/%s/script", workspaceA.ID, contentID)).AssertStatus(http.StatusNotFound)
	browserB.PutJSON(fmt.Sprintf("/api/v1/workspaces/%s/contents/%s/script", workspaceA.ID, contentID), map[string]any{
		"hook": "hack", "body": "", "cta": "", "version": 0, "scenes": []any{},
	}).AssertStatus(http.StatusNotFound)

	// Add User B as viewer in Workspace A: read endpoints succeed, mutations return 403.
	viewerMembership := models.WorkspaceMember{
		WorkspaceID: workspaceA.ID,
		UserID:      userB.ID,
		Role:        models.RoleViewer,
	}
	if err := model.Create(client.Context(), &viewerMembership); err != nil {
		t.Fatalf("adding viewer membership failed: %v", err)
	}

	browserB.GetJSON(fmt.Sprintf("/api/v1/workspaces/%s/ideas", workspaceA.ID)).AssertOK()
	browserB.GetJSON(fmt.Sprintf("/api/v1/workspaces/%s/contents/%s", workspaceA.ID, contentID)).AssertOK()
	browserB.GetJSON(fmt.Sprintf("/api/v1/workspaces/%s/contents/%s/script", workspaceA.ID, contentID)).AssertOK()
	browserB.GetJSON(fmt.Sprintf("/api/v1/workspaces/%s/contents/%s/checklist", workspaceA.ID, contentID)).AssertOK()
	browserB.GetJSON(fmt.Sprintf("/api/v1/workspaces/%s/contents/%s/activity", workspaceA.ID, contentID)).AssertOK()

	browserB.PostJSON(fmt.Sprintf("/api/v1/workspaces/%s/ideas", workspaceA.ID), map[string]any{
		"title": "Viewer Mencoba Tambah",
	}).AssertStatus(http.StatusForbidden).AssertJSONPath("error.code", "FORBIDDEN")

	browserB.PostJSON(fmt.Sprintf("/api/v1/workspaces/%s/ideas/%s/convert", workspaceA.ID, ideaID), nil).
		AssertStatus(http.StatusForbidden)

	browserB.PostJSON(fmt.Sprintf("/api/v1/workspaces/%s/contents/%s/transition", workspaceA.ID, contentID), map[string]any{
		"stage":   "scripting",
		"version": 1,
	}).AssertStatus(http.StatusForbidden)

	browserB.PutJSON(fmt.Sprintf("/api/v1/workspaces/%s/contents/%s/script", workspaceA.ID, contentID), map[string]any{
		"hook": "viewer edit", "body": "", "cta": "", "version": 0, "scenes": []any{},
	}).AssertStatus(http.StatusForbidden)

	browserB.PostJSON(fmt.Sprintf("/api/v1/workspaces/%s/contents/%s/checklist", workspaceA.ID, contentID), map[string]any{
		"title": "Viewer checklist",
	}).AssertStatus(http.StatusForbidden)
}
