package feature_test

import (
	"fmt"
	"net/http"
	"net/url"
	"testing"
	"time"

	"go.laravel.com/laraveltest"
	"go.laravel.com/webtest"

	"app/tests"
)

// TestFullMVPLifecycleEndToEnd exercises the entire CreatorFlow MVP flow across
// AC-01 through AC-10 in a single realistic creator journey, plus complete
// cross-tenant isolation against a second registered user.
func TestFullMVPLifecycleEndToEnd(t *testing.T) {
	client := tests.New(t, laraveltest.FakeDisk())
	startNow := time.Date(2026, 12, 20, 8, 0, 0, 0, time.UTC)
	client.TravelTo(startNow)

	type registerEnvelope struct {
		Data struct {
			Workspace struct {
				ID string `json:"id"`
			} `json:"workspace"`
		} `json:"data"`
	}

	// 1. Register Creator A (AC-01) and verify baseline security headers.
	browserA := client.NewBrowser()
	regRes := browserA.PostJSON("/api/v1/auth/register", map[string]any{
		"name":                  "Rama Kreator",
		"email":                 "rama.e2e@example.com",
		"password":              "PasswordRama123!",
		"password_confirmation": "PasswordRama123!",
		"workspace_name":        "Studio Rama",
	}).
		AssertCreated().
		AssertHeader("X-Content-Type-Options", "nosniff").
		AssertHeader("X-Frame-Options", "DENY").
		AssertHeader("Referrer-Policy", "strict-origin-when-cross-origin").
		AssertHeader("Cross-Origin-Resource-Policy", "same-origin")

	workspaceA := regRes.JSON[registerEnvelope]().Data.Workspace.ID
	wsBase := fmt.Sprintf("/api/v1/workspaces/%s", workspaceA)

	// 2. Update workspace timezone (AC-01).
	browserA.PatchJSON(wsBase, map[string]any{
		"timezone": "Asia/Makassar",
	}).AssertOK().AssertJSONPath("data.timezone", "Asia/Makassar")

	// 3. Create idea and convert idempotently into production content (AC-03).
	type idEnvelope struct {
		Data struct {
			ID string `json:"id"`
		} `json:"data"`
	}
	ideaID := browserA.PostJSON(wsBase+"/ideas", map[string]any{
		"title":         "Animasi Stickman: Cara Mulai Konsisten 7 Hari",
		"description":   "Konsep video 45 detik untuk kreator pemula.",
		"format":        "stickman_animation",
		"tags":          []string{"Stickman", "Konsistensi"},
		"reference_url": "https://example.com/ide-konsisten",
	}).AssertCreated().JSON[idEnvelope]().Data.ID

	type convertEnvelope struct {
		Data struct {
			Content struct {
				ID string `json:"id"`
			} `json:"content"`
		} `json:"data"`
	}
	contentID := browserA.PostJSON(fmt.Sprintf("%s/ideas/%s/convert", wsBase, ideaID), nil).
		AssertCreated().
		AssertJSONPath("data.already_converted", false).
		JSON[convertEnvelope]().Data.Content.ID

	browserA.PostJSON(fmt.Sprintf("%s/ideas/%s/convert", wsBase, ideaID), nil).
		AssertOK().
		AssertJSONPath("data.already_converted", true).
		AssertJSONPath("data.content.id", contentID)

	contentURL := fmt.Sprintf("%s/contents/%s", wsBase, contentID)

	// 4. Add & complete checklist item + save script with scenes (AC-04, AC-05).
	checklistID := browserA.PostJSON(contentURL+"/checklist", map[string]any{
		"title": "Rekam voiceover final",
	}).AssertCreated().JSON[idEnvelope]().Data.ID

	browserA.PatchJSON(fmt.Sprintf("%s/checklist/%s", contentURL, checklistID), map[string]any{
		"completed": true,
	}).AssertOK()

	browserA.PutJSON(contentURL+"/script", map[string]any{
		"hook":    "Kenapa target 30 hari sering gagal di hari ke-3?",
		"body":    "Mulai dari target terkecil 7 hari agar otak tidak kewalahan.",
		"cta":     "Simpan video ini untuk pengingat hari ini.",
		"version": 0,
		"scenes": []map[string]any{
			{"narration": "Ini hari pertama penuh semangat.", "visual": "Stickman tersenyum di meja", "duration_seconds": 5},
			{"narration": "Hari ketiga mulai lelah.", "visual": "Stickman menatap kalender", "duration_seconds": 7},
		},
	}).AssertOK().AssertJSONPath("data.version", 1).AssertJSONCount("data.scenes", 2)

	// 5. Advance content through adjacent stages to ready (AC-04).
	browserA.PostJSON(contentURL+"/transition", map[string]any{"stage": "scripting", "version": 1}).AssertOK()
	browserA.PostJSON(contentURL+"/transition", map[string]any{"stage": "production", "version": 2}).AssertOK()
	browserA.PostJSON(contentURL+"/transition", map[string]any{"stage": "review", "version": 3}).AssertOK()
	browserA.PostJSON(contentURL+"/transition", map[string]any{"stage": "ready", "version": 4}).AssertOK()

	// 6. Upload private PNG asset attached directly to content and verify download (AC-08).
	type uploadEnvelope struct {
		Data struct {
			Asset struct {
				ID string `json:"id"`
			} `json:"asset"`
		} `json:"data"`
	}
	assetID := browserA.WithHeader("Accept", "application/json").
		Upload(
			wsBase+"/assets",
			url.Values{"content_id": {contentID}},
			webtest.File{
				Field:   "file",
				Name:    "thumb-konsisten.png",
				Content: testTinyPNG,
			},
		).
		AssertCreated().
		AssertJSONPath("data.asset.attached_count", 1).
		JSON[uploadEnvelope]().Data.Asset.ID

	browserA.Get(fmt.Sprintf("%s/assets/%s/file", wsBase, assetID)).
		AssertOK().
		AssertHeader("X-Content-Type-Options", "nosniff")

	// 7. Schedule 2 platforms separately, reschedule 1, and verify overdue after time travel (AC-06).
	type pubEnvelope struct {
		Data struct {
			Publication struct {
				ID string `json:"id"`
			} `json:"publication"`
		} `json:"data"`
	}
	tiktokTime := startNow.Add(24 * time.Hour)
	shortsTime := startNow.Add(36 * time.Hour)

	tiktokPubID := browserA.PostJSON(contentURL+"/publications", map[string]any{
		"platform":     "tiktok",
		"caption":      "Caption TikTok #konsisten",
		"scheduled_at": tiktokTime.Format(time.RFC3339),
	}).AssertCreated().JSON[pubEnvelope]().Data.Publication.ID

	shortsPubID := browserA.PostJSON(contentURL+"/publications", map[string]any{
		"platform":     "youtube_shorts",
		"caption":      "Caption Shorts",
		"scheduled_at": shortsTime.Format(time.RFC3339),
	}).AssertCreated().JSON[pubEnvelope]().Data.Publication.ID

	// Reschedule TikTok later; Shorts stays at +36h.
	browserA.PostJSON(fmt.Sprintf("%s/publications/%s/schedule", wsBase, tiktokPubID), map[string]any{
		"scheduled_at": startNow.Add(60 * time.Hour).Format(time.RFC3339),
		"version":      1,
	}).AssertOK().AssertJSONPath("data.publication.version", 2)

	// Advance clock to +40h: Shorts is overdue (still scheduled), TikTok is still upcoming.
	// Traveling +40h also legitimately expires the 120-minute session cookie, so re-login as Creator A.
	tOverdue := startNow.Add(40 * time.Hour)
	client.TravelTo(tOverdue)

	browserA.GetJSON("/api/v1/me").AssertStatus(http.StatusUnauthorized)
	browserA.PostJSON("/api/v1/auth/login", map[string]any{
		"email":    "rama.e2e@example.com",
		"password": "PasswordRama123!",
	}).AssertOK()

	browserA.GetJSON(wsBase+"/calendar?from=2026-12-20&to=2026-12-31").
		AssertOK().
		AssertJSONCount("data.items", 2).
		AssertJSONPath("data.items.0.id", shortsPubID).
		AssertJSONPath("data.items.0.is_overdue", true).
		AssertJSONPath("data.items.1.id", tiktokPubID).
		AssertJSONPath("data.items.1.is_overdue", false)

	// 8. Manual publish both platforms; completion derived only once ALL active pubs are published (AC-07).
	browserA.PostJSON(fmt.Sprintf("%s/publications/%s/publish", wsBase, shortsPubID), map[string]any{
		"published_url": "https://youtube.com/shorts/rama-01",
		"published_at":  tOverdue.Add(-1 * time.Hour).Format(time.RFC3339),
		"version":       1,
	}).AssertOK().AssertJSONPath("data.content_stage", "ready")

	browserA.PostJSON(fmt.Sprintf("%s/publications/%s/publish", wsBase, tiktokPubID), map[string]any{
		"published_url": "https://www.tiktok.com/@rama/video/1001",
		"published_at":  tOverdue.Add(-30 * time.Minute).Format(time.RFC3339),
		"version":       2,
	}).AssertOK().AssertJSONPath("data.content_stage", "completed")

	// 9. Record manual analytics snapshots (2 cumulative on TikTok + 1 on Shorts) and verify no double count & null vs 0 (AC-09).
	browserA.PostJSON(fmt.Sprintf("%s/publications/%s/metrics", wsBase, tiktokPubID), map[string]any{
		"observed_at": tOverdue.Add(-20 * time.Minute).Format(time.RFC3339),
		"views":       600,
		"likes":       40,
		"comments":    0,
		"shares":      nil,
	}).AssertCreated()

	browserA.PostJSON(fmt.Sprintf("%s/publications/%s/metrics", wsBase, tiktokPubID), map[string]any{
		"observed_at": tOverdue.Add(-5 * time.Minute).Format(time.RFC3339),
		"views":       1800,
		"likes":       110,
		"comments":    0,
		"shares":      nil,
	}).AssertCreated()

	browserA.PostJSON(fmt.Sprintf("%s/publications/%s/metrics", wsBase, shortsPubID), map[string]any{
		"observed_at": tOverdue.Add(-5 * time.Minute).Format(time.RFC3339),
		"views":       400,
	}).AssertCreated()

	browserA.GetJSON(wsBase+"/analytics").
		AssertOK().
		AssertJSONPath("data.summary.publications_count", 2).
		AssertJSONPath("data.summary.views_total", 2200).
		AssertJSONPath("data.summary.likes_total", 110).
		AssertJSONPath("data.summary.comments_total", 0).
		AssertJSONPath("data.summary.shares_total", nil)

	// 10. Overview matches real persisted state (AC-10).
	browserA.GetJSON(wsBase+"/overview").
		AssertOK().
		AssertJSONPath("data.counts.ideas_unconverted", 0).
		AssertJSONPath("data.counts.active_production", 0).
		AssertJSONPath("data.counts.scheduled", 0).
		AssertJSONPath("data.counts.published", 2).
		AssertJSONPath("data.storage.used_bytes", len(testTinyPNG)).
		AssertJSONPath("data.is_empty", false)

	// 11. Second registered user gets 404 across EVERY single resource of Workspace A (AC-02).
	browserB := client.NewBrowser()
	browserB.PostJSON("/api/v1/auth/register", map[string]any{
		"name":                  "Dina Lain",
		"email":                 "dina.e2e@example.com",
		"password":              "PasswordDina123!",
		"password_confirmation": "PasswordDina123!",
	}).AssertCreated()

	crossTenantGets := []string{
		wsBase,
		wsBase + "/overview",
		wsBase + "/ideas",
		fmt.Sprintf("%s/ideas/%s", wsBase, ideaID),
		wsBase + "/contents",
		contentURL,
		contentURL + "/script",
		contentURL + "/checklist",
		contentURL + "/activity",
		contentURL + "/publications",
		contentURL + "/assets",
		wsBase + "/calendar",
		wsBase + "/assets",
		fmt.Sprintf("%s/assets/%s/file", wsBase, assetID),
		fmt.Sprintf("%s/publications/%s/metrics", wsBase, tiktokPubID),
		wsBase + "/analytics",
	}
	for _, path := range crossTenantGets {
		browserB.GetJSON(path).AssertStatus(http.StatusNotFound)
	}

	// 12. Cross-site mutation without matching CSRF token is blocked with 403 CSRF_TOKEN_MISMATCH
	// and defensive security headers still apply to API error envelopes.
	browserA.WithHeader("Sec-Fetch-Site", "cross-site").
		PostJSON(wsBase+"/ideas", map[string]any{"title": "Harus ditolak CSRF"}).
		AssertStatus(http.StatusForbidden).
		AssertJSONPath("error.code", "CSRF_TOKEN_MISMATCH").
		AssertHeader("X-Content-Type-Options", "nosniff").
		AssertHeader("X-Frame-Options", "DENY")

	// 13. Logout revokes session cleanly (AC-01).
	browserA.PostJSON("/api/v1/auth/logout", nil).AssertStatus(http.StatusNoContent)
	browserA.GetJSON("/api/v1/me").AssertStatus(http.StatusUnauthorized)
}
