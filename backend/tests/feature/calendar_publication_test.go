package feature_test

import (
	"fmt"
	"net/http"
	"testing"
	"time"

	"go.laravel.com/model"

	"app/actions"
	"app/models"
	"app/tests"
)

func TestScheduleTwoPlatformsRescheduleOneAndOverdueIndicator(t *testing.T) {
	client := tests.New(t)
	baseNow := time.Date(2026, 12, 20, 8, 0, 0, 0, time.UTC)
	client.TravelTo(baseNow)

	user, workspace, err := actions.RegisterAccount(client.Context(), actions.RegisterAccountInput{
		Name:     "Fajar Jadwal",
		Email:    "fajar@example.com",
		Password: "PasswordFajar123!",
	})
	if err != nil {
		t.Fatalf("creating user fixture failed: %v", err)
	}

	browser := client.ActingAs(&user)
	contentsURL := fmt.Sprintf("/api/v1/workspaces/%s/contents", workspace.ID)

	createRes := browser.PostJSON(contentsURL, map[string]any{
		"title":     "Stickman: 3 Rahasia Belajar Cepat",
		"format":    "stickman_animation",
		"platforms": []string{"tiktok", "youtube_shorts"},
	}).AssertCreated()

	type idEnvelope struct {
		Data struct {
			ID string `json:"id"`
		} `json:"data"`
	}
	contentID := createRes.JSON[idEnvelope]().Data.ID
	contentPubsURL := fmt.Sprintf("%s/%s/publications", contentsURL, contentID)

	// Scheduling a draft content is rejected with 422 CONTENT_NOT_READY.
	browser.PostJSON(contentPubsURL, map[string]any{
		"platform":     "tiktok",
		"caption":      "Belum siap",
		"scheduled_at": baseNow.Add(24 * time.Hour).Format(time.RFC3339),
	}).
		AssertStatus(http.StatusUnprocessableEntity).
		AssertJSONPath("error.code", "CONTENT_NOT_READY")

	// Move content to ready stage.
	contentURL := fmt.Sprintf("%s/%s", contentsURL, contentID)
	browser.PostJSON(contentURL+"/transition", map[string]any{"stage": "scripting", "version": 1}).AssertOK()
	browser.PostJSON(contentURL+"/transition", map[string]any{"stage": "production", "version": 2}).AssertOK()
	browser.PostJSON(contentURL+"/transition", map[string]any{"stage": "review", "version": 3}).AssertOK()
	browser.PostJSON(contentURL+"/transition", map[string]any{"stage": "ready", "version": 4}).AssertOK()

	// Past timestamp rejected for scheduling.
	browser.PostJSON(contentPubsURL, map[string]any{
		"platform":     "tiktok",
		"caption":      "Jadwal masa lalu",
		"scheduled_at": baseNow.Add(-2 * time.Hour).Format(time.RFC3339),
	}).
		AssertStatus(http.StatusUnprocessableEntity).
		AssertJSONPath("error.code", "VALIDATION_ERROR").
		AssertJSONPathWhere("error.fields.scheduled_at", func(msgs []string) bool { return len(msgs) > 0 })

	// Schedule two platforms separately on the same ready content.
	tiktokTime := baseNow.Add(26 * time.Hour) // 2026-12-21T10:00:00Z
	shortsTime := baseNow.Add(52 * time.Hour) // 2026-12-22T12:00:00Z

	type pubEnvelope struct {
		Data struct {
			ContentStage string `json:"content_stage"`
			Publication  struct {
				ID          string `json:"id"`
				Version     int    `json:"version"`
				ScheduledAt string `json:"scheduled_at"`
			} `json:"publication"`
		} `json:"data"`
	}

	tiktokRes := browser.PostJSON(contentPubsURL, map[string]any{
		"platform":     "tiktok",
		"caption":      "Caption khusus TikTok #edukasi",
		"scheduled_at": tiktokTime.Format(time.RFC3339),
	}).
		AssertCreated().
		AssertJSONPath("data.publication.status", "scheduled").
		AssertJSONPath("data.publication.is_overdue", false).
		AssertJSONPath("data.content_stage", "ready")
	tiktokPub := tiktokRes.JSON[pubEnvelope]().Data.Publication

	shortsRes := browser.PostJSON(contentPubsURL, map[string]any{
		"platform":     "youtube_shorts",
		"caption":      "Caption khusus Shorts",
		"scheduled_at": shortsTime.Format(time.RFC3339),
	}).
		AssertCreated().
		AssertJSONPath("data.publication.status", "scheduled").
		AssertJSONPath("data.publication.is_overdue", false)
	shortsPub := shortsRes.JSON[pubEnvelope]().Data.Publication

	// Reschedule TikTok only; verify Shorts stays unchanged.
	newTiktokTime := baseNow.Add(79 * time.Hour) // 2026-12-23T15:00:00Z
	tiktokURL := fmt.Sprintf("/api/v1/workspaces/%s/publications/%s", workspace.ID, tiktokPub.ID)

	browser.PostJSON(tiktokURL+"/schedule", map[string]any{
		"scheduled_at": newTiktokTime.Format(time.RFC3339),
		"version":      1,
	}).
		AssertOK().
		AssertJSONPath("data.publication.version", 2).
		AssertJSONPath("data.publication.scheduled_at", newTiktokTime.Format(time.RFC3339))

	// Stale version fails with 409 VERSION_CONFLICT.
	browser.PatchJSON(tiktokURL, map[string]any{
		"caption": "Versi basi",
		"version": 1,
	}).
		AssertStatus(http.StatusConflict).
		AssertJSONPath("error.code", "VERSION_CONFLICT")

	browser.GetJSON(contentPubsURL).
		AssertOK().
		AssertJSONCount("data", 2).
		AssertJSONPath("data.1.id", shortsPub.ID).
		AssertJSONPath("data.1.version", 1).
		AssertJSONPath("data.1.scheduled_at", shortsTime.Format(time.RFC3339))

	// Move clock past Shorts schedule (2026-12-22T13:00:00Z) but before TikTok (2026-12-23T15:00:00Z).
	client.TravelTo(baseNow.Add(53 * time.Hour))

	calendarBase := fmt.Sprintf("/api/v1/workspaces/%s/calendar", workspace.ID)

	// Past schedule remains status=scheduled with is_overdue=true; never auto-published.
	browser.GetJSON(calendarBase+"?from=2026-12-20&to=2026-12-31").
		AssertOK().
		AssertJSONPath("data.timezone", "Asia/Jakarta").
		AssertJSONCount("data.items", 2).
		AssertJSONPath("data.items.0.id", shortsPub.ID).
		AssertJSONPath("data.items.0.status", "scheduled").
		AssertJSONPath("data.items.0.is_overdue", true).
		AssertJSONPath("data.items.1.id", tiktokPub.ID).
		AssertJSONPath("data.items.1.status", "scheduled").
		AssertJSONPath("data.items.1.is_overdue", false)

	// Platform filter narrows calendar results accurately.
	browser.GetJSON(calendarBase+"?from=2026-12-20&to=2026-12-31&platform=tiktok").
		AssertOK().
		AssertJSONCount("data.items", 1).
		AssertJSONPath("data.items.0.id", tiktokPub.ID)

	// Calendar bounds guard rejects >93 days and inverted ranges.
	browser.GetJSON(calendarBase+"?from=2026-01-01&to=2026-12-31").
		AssertStatus(http.StatusUnprocessableEntity).
		AssertJSONPath("error.code", "VALIDATION_ERROR")
	browser.GetJSON(calendarBase + "?from=2026-12-25&to=2026-12-20").
		AssertStatus(http.StatusUnprocessableEntity)

	// Overview reflects real scheduled count and overdue flag.
	browser.GetJSON(fmt.Sprintf("/api/v1/workspaces/%s/overview", workspace.ID)).
		AssertOK().
		AssertJSONPath("data.counts.scheduled", 2).
		AssertJSONPath("data.counts.published", 0).
		AssertJSONCount("data.upcoming_publications", 2).
		AssertJSONPath("data.upcoming_publications.0.is_overdue", true)
}

func TestManualPublicationCompletionDerivationReopenAndCorrectionAudit(t *testing.T) {
	client := tests.New(t)
	now := time.Date(2026, 12, 20, 10, 0, 0, 0, time.UTC)
	client.TravelTo(now)

	user, workspace, err := actions.RegisterAccount(client.Context(), actions.RegisterAccountInput{
		Name:     "Nadia Publikasi",
		Email:    "nadia.pub@example.com",
		Password: "PasswordNadia123!",
	})
	if err != nil {
		t.Fatalf("creating user fixture failed: %v", err)
	}

	browser := client.ActingAs(&user)
	contentsURL := fmt.Sprintf("/api/v1/workspaces/%s/contents", workspace.ID)

	createRes := browser.PostJSON(contentsURL, map[string]any{
		"title":  "Storytelling: Kenapa Konsistensi Menang",
		"format": "storytelling",
	}).AssertCreated()

	type idEnvelope struct {
		Data struct {
			ID string `json:"id"`
		} `json:"data"`
	}
	contentID := createRes.JSON[idEnvelope]().Data.ID
	contentURL := fmt.Sprintf("%s/%s", contentsURL, contentID)

	// Transition content to ready.
	browser.PostJSON(contentURL+"/transition", map[string]any{"stage": "scripting", "version": 1}).AssertOK()
	browser.PostJSON(contentURL+"/transition", map[string]any{"stage": "production", "version": 2}).AssertOK()
	browser.PostJSON(contentURL+"/transition", map[string]any{"stage": "review", "version": 3}).AssertOK()
	browser.PostJSON(contentURL+"/transition", map[string]any{"stage": "ready", "version": 4}).AssertOK()

	contentPubsURL := contentURL + "/publications"

	type pubEnvelope struct {
		Data struct {
			Publication struct {
				ID string `json:"id"`
			} `json:"publication"`
		} `json:"data"`
	}

	// Create one scheduled TikTok publication and one unscheduled draft Shorts publication.
	tiktokID := browser.PostJSON(contentPubsURL, map[string]any{
		"platform":     "tiktok",
		"caption":      "Caption TikTok",
		"scheduled_at": now.Add(24 * time.Hour).Format(time.RFC3339),
	}).AssertCreated().JSON[pubEnvelope]().Data.Publication.ID

	shortsID := browser.PostJSON(contentPubsURL, map[string]any{
		"platform": "youtube_shorts",
		"caption":  "Caption Shorts tanpa jadwal awal",
	}).AssertCreated().AssertJSONPath("data.publication.status", "draft").JSON[pubEnvelope]().Data.Publication.ID

	shortsPubURL := fmt.Sprintf("/api/v1/workspaces/%s/publications/%s", workspace.ID, shortsID)
	tiktokPubURL := fmt.Sprintf("/api/v1/workspaces/%s/publications/%s", workspace.ID, tiktokID)

	// Reject future published_at and unsafe URL scheme.
	browser.PostJSON(shortsPubURL+"/publish", map[string]any{
		"published_url": "https://youtube.com/shorts/abc",
		"published_at":  now.Add(1 * time.Hour).Format(time.RFC3339),
		"version":       1,
	}).AssertStatus(http.StatusUnprocessableEntity).AssertJSONPath("error.code", "VALIDATION_ERROR")

	browser.PostJSON(shortsPubURL+"/publish", map[string]any{
		"published_url": "javascript:alert(1)",
		"published_at":  now.Add(-30 * time.Minute).Format(time.RFC3339),
		"version":       1,
	}).AssertStatus(http.StatusUnprocessableEntity).AssertJSONPath("error.code", "VALIDATION_ERROR")

	// Manual publish Shorts (without prior schedule): content stays ready because TikTok is still scheduled.
	browser.PostJSON(shortsPubURL+"/publish", map[string]any{
		"published_url": "https://youtube.com/shorts/abc123",
		"published_at":  now.Add(-30 * time.Minute).Format(time.RFC3339),
		"version":       1,
	}).
		AssertOK().
		AssertJSONPath("data.publication.status", "published").
		AssertJSONPath("data.publication.published_url", "https://youtube.com/shorts/abc123").
		AssertJSONPath("data.content_stage", "ready")

	// Manual publish TikTok: all non-canceled publications are now published -> content derives completed!
	browser.PostJSON(tiktokPubURL+"/publish", map[string]any{
		"published_url": "https://www.tiktok.com/@nadia/video/998877",
		"published_at":  now.Add(-15 * time.Minute).Format(time.RFC3339),
		"version":       1,
	}).
		AssertOK().
		AssertJSONPath("data.publication.status", "published").
		AssertJSONPath("data.publication.version", 2).
		AssertJSONPath("data.content_stage", "completed")

	browser.GetJSON(contentURL).AssertOK().AssertJSONPath("data.stage", "completed")

	// Published row is immutable to normal PATCH and cannot be canceled.
	browser.PatchJSON(tiktokPubURL, map[string]any{
		"caption": "Coba edit langsung",
		"version": 2,
	}).AssertStatus(http.StatusConflict).AssertJSONPath("error.code", "PUBLICATION_PUBLISHED")

	browser.PostJSON(tiktokPubURL+"/cancel", map[string]any{
		"version": 2,
	}).AssertStatus(http.StatusConflict).AssertJSONPath("error.code", "PUBLICATION_PUBLISHED")

	// Explicit audited metadata correction succeeds and logs activity.
	browser.PostJSON(tiktokPubURL+"/correct", map[string]any{
		"published_url": "https://www.tiktok.com/@nadia/video/998877-fixed",
		"reason":        "Typo pada link video saat pencatatan awal",
		"version":       2,
	}).
		AssertOK().
		AssertJSONPath("data.publication.published_url", "https://www.tiktok.com/@nadia/video/998877-fixed").
		AssertJSONPath("data.publication.version", 3)

	// Adding a new Instagram Reels publication reopens content from completed to ready.
	reelsID := browser.PostJSON(contentPubsURL, map[string]any{
		"platform":     "instagram_reels",
		"caption":      "Cross-post ke Reels",
		"scheduled_at": now.Add(48 * time.Hour).Format(time.RFC3339),
	}).
		AssertCreated().
		AssertJSONPath("data.content_stage", "ready").
		JSON[pubEnvelope]().Data.Publication.ID

	// Canceling the new Reels publication derives completed back automatically.
	reelsPubURL := fmt.Sprintf("/api/v1/workspaces/%s/publications/%s", workspace.ID, reelsID)
	browser.PostJSON(reelsPubURL+"/cancel", map[string]any{
		"version": 1,
	}).
		AssertOK().
		AssertJSONPath("data.publication.status", "canceled").
		AssertJSONPath("data.content_stage", "completed")

	// Overview counts show 2 published, 0 scheduled.
	browser.GetJSON(fmt.Sprintf("/api/v1/workspaces/%s/overview", workspace.ID)).
		AssertOK().
		AssertJSONPath("data.counts.scheduled", 0).
		AssertJSONPath("data.counts.published", 2)

	// Activity timeline contains correction audit event.
	browser.GetJSON(contentURL + "/activity").
		AssertOK().
		AssertJSONFragment(map[string]any{"action": "publication.corrected"})
}

func TestPublicationAndCalendarTenantIsolationAndViewerRole(t *testing.T) {
	client := tests.New(t)
	now := time.Date(2026, 12, 20, 9, 0, 0, 0, time.UTC)
	client.TravelTo(now)

	ownerA, workspaceA, err := actions.RegisterAccount(client.Context(), actions.RegisterAccountInput{
		Name:     "Owner Kalender A",
		Email:    "owner.cal.a@example.com",
		Password: "PasswordCalA1!",
	})
	if err != nil {
		t.Fatalf("creating owner A failed: %v", err)
	}

	userB, _, err := actions.RegisterAccount(client.Context(), actions.RegisterAccountInput{
		Name:     "User Kalender B",
		Email:    "user.cal.b@example.com",
		Password: "PasswordCalB1!",
	})
	if err != nil {
		t.Fatalf("creating user B failed: %v", err)
	}

	browserA := client.NewBrowser().ActingAs(&ownerA)
	contentsURL := fmt.Sprintf("/api/v1/workspaces/%s/contents", workspaceA.ID)

	type idEnvelope struct {
		Data struct {
			ID string `json:"id"`
		} `json:"data"`
	}
	contentID := browserA.PostJSON(contentsURL, map[string]any{
		"title": "Konten Privat A",
	}).AssertCreated().JSON[idEnvelope]().Data.ID

	type pubEnvelope struct {
		Data struct {
			Publication struct {
				ID string `json:"id"`
			} `json:"publication"`
		} `json:"data"`
	}
	pubID := browserA.PostJSON(fmt.Sprintf("%s/%s/publications", contentsURL, contentID), map[string]any{
		"platform": "tiktok",
		"caption":  "Rahasia",
	}).AssertCreated().JSON[pubEnvelope]().Data.Publication.ID

	// Non-member User B gets 404 across all publication and calendar endpoints.
	browserB := client.NewBrowser().ActingAs(&userB)
	browserB.GetJSON(fmt.Sprintf("/api/v1/workspaces/%s/calendar", workspaceA.ID)).AssertStatus(http.StatusNotFound)
	browserB.GetJSON(fmt.Sprintf("%s/%s/publications", contentsURL, contentID)).AssertStatus(http.StatusNotFound)
	browserB.PatchJSON(fmt.Sprintf("/api/v1/workspaces/%s/publications/%s", workspaceA.ID, pubID), map[string]any{
		"caption": "Ubah lintas tenant",
		"version": 1,
	}).AssertStatus(http.StatusNotFound)

	// Viewer User B in Workspace A can read but gets 403 on all publication mutations.
	viewer := models.WorkspaceMember{
		WorkspaceID: workspaceA.ID,
		UserID:      userB.ID,
		Role:        models.RoleViewer,
	}
	if err := model.Create(client.Context(), &viewer); err != nil {
		t.Fatalf("creating viewer membership failed: %v", err)
	}

	browserB.GetJSON(fmt.Sprintf("/api/v1/workspaces/%s/calendar", workspaceA.ID)).AssertOK()
	browserB.GetJSON(fmt.Sprintf("%s/%s/publications", contentsURL, contentID)).AssertOK()

	browserB.PostJSON(fmt.Sprintf("%s/%s/publications", contentsURL, contentID), map[string]any{
		"platform": "youtube_shorts",
	}).AssertStatus(http.StatusForbidden).AssertJSONPath("error.code", "FORBIDDEN")

	pubURL := fmt.Sprintf("/api/v1/workspaces/%s/publications/%s", workspaceA.ID, pubID)
	browserB.PatchJSON(pubURL, map[string]any{"caption": "Viewer edit", "version": 1}).AssertStatus(http.StatusForbidden)
	browserB.PostJSON(pubURL+"/schedule", map[string]any{
		"scheduled_at": now.Add(24 * time.Hour).Format(time.RFC3339),
		"version":      1,
	}).AssertStatus(http.StatusForbidden)
	browserB.PostJSON(pubURL+"/publish", map[string]any{
		"published_url": "https://tiktok.com/@a/video/1",
		"published_at":  now.Add(-5 * time.Minute).Format(time.RFC3339),
		"version":       1,
	}).AssertStatus(http.StatusForbidden)
	browserB.PostJSON(pubURL+"/cancel", map[string]any{"version": 1}).AssertStatus(http.StatusForbidden)
	browserB.PostJSON(pubURL+"/correct", map[string]any{
		"reason":  "Viewer koreksi",
		"version": 1,
	}).AssertStatus(http.StatusForbidden)
}
