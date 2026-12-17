package feature_test

import (
	"bytes"
	"encoding/base64"
	"fmt"
	"net/http"
	"testing"
	"time"

	"go.laravel.com/laraveltest"
	"go.laravel.com/model"
	"go.laravel.com/webtest"

	"app/actions"
	"app/models"
	"app/tests"
)

// Minimal valid 1x1 transparent PNG (67 bytes).
var testTinyPNG = func() []byte {
	raw, err := base64.StdEncoding.DecodeString(
		"iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
	)
	if err != nil {
		panic(err)
	}
	return raw
}()

func TestPrivateMediaUploadDownloadQuotaAttachDeleteAndIsolation(t *testing.T) {
	// Configure small deterministic limits for fast oversize and quota tests.
	client := tests.New(
		t,
		laraveltest.FakeDisk(),
		laraveltest.Env(map[string]string{
			"MEDIA_MAX_FILE_BYTES":        "512",
			"MEDIA_WORKSPACE_QUOTA_BYTES": "600",
		}),
	)

	ownerA, workspaceA, err := actions.RegisterAccount(client.Context(), actions.RegisterAccountInput{
		Name:     "Rina Media",
		Email:    "rina.media@example.com",
		Password: "PasswordRina123!",
	})
	if err != nil {
		t.Fatalf("creating owner A failed: %v", err)
	}

	userB, _, err := actions.RegisterAccount(client.Context(), actions.RegisterAccountInput{
		Name:     "Tomi Lain",
		Email:    "tomi.lain@example.com",
		Password: "PasswordTomi123!",
	})
	if err != nil {
		t.Fatalf("creating user B failed: %v", err)
	}

	browserA := client.NewBrowser().ActingAs(&ownerA).WithHeader("Accept", "application/json")
	assetsURL := fmt.Sprintf("/api/v1/workspaces/%s/assets", workspaceA.ID)

	// Reject dangerous/active content even with spoofed .png filename.
	browserA.Upload(assetsURL, nil, webtest.File{
		Field:   "file",
		Name:    "spoofed.png",
		Content: []byte(`<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>`),
	}).
		AssertStatus(http.StatusUnprocessableEntity).
		AssertJSONPath("error.code", "INVALID_FILE_TYPE")

	browserA.Upload(assetsURL, nil, webtest.File{
		Field:   "file",
		Name:    "evil.jpg",
		Content: []byte(`<!doctype html><html><body><script>alert(1)</script></body></html>`),
	}).
		AssertStatus(http.StatusUnprocessableEntity).
		AssertJSONPath("error.code", "INVALID_FILE_TYPE")

	// Reject single file larger than configured MEDIA_MAX_FILE_BYTES (512 bytes).
	oversizePNG := append(bytes.Clone(testTinyPNG), bytes.Repeat([]byte{0}, 600)...)
	browserA.Upload(assetsURL, nil, webtest.File{
		Field:   "file",
		Name:    "terlalu-besar.png",
		Content: oversizePNG,
	}).
		AssertStatus(http.StatusRequestEntityTooLarge).
		AssertJSONPath("error.code", "PAYLOAD_TOO_LARGE")

	// Upload a valid PNG (400 bytes padded safely inside limit and quota).
	validPNG := append(bytes.Clone(testTinyPNG), bytes.Repeat([]byte{0}, 333)...)
	uploadRes := browserA.Upload(assetsURL, nil, webtest.File{
		Field:   "file",
		Name:    "thumbnail-episode-1.png",
		Content: validPNG,
	}).
		AssertCreated().
		AssertJSONPath("data.asset.filename", "thumbnail-episode-1.png").
		AssertJSONPath("data.asset.mime", "image/png").
		AssertJSONPath("data.asset.kind", "image").
		AssertJSONPath("data.asset.bytes", len(validPNG)).
		AssertJSONPath("data.storage.used_bytes", len(validPNG)).
		AssertJSONMissingPath("data.asset.object_key")

	type assetEnvelope struct {
		Data struct {
			Asset struct {
				ID string `json:"id"`
			} `json:"asset"`
		} `json:"data"`
	}
	assetID := uploadRes.JSON[assetEnvelope]().Data.Asset.ID

	// Second 400-byte upload exceeds workspace quota (400 + 400 > 600).
	browserA.Upload(assetsURL, nil, webtest.File{
		Field:   "file",
		Name:    "melebihi-kuota.png",
		Content: validPNG,
	}).
		AssertStatus(http.StatusRequestEntityTooLarge).
		AssertJSONPath("error.code", "QUOTA_EXCEEDED")

	// Authorized preview and download stream exact bytes with nosniff + private cache headers.
	fileRes := browserA.Get(fmt.Sprintf("%s/%s/file", assetsURL, assetID)).
		AssertOK().
		AssertHeader("X-Content-Type-Options", "nosniff").
		AssertHeader("Cache-Control", "private, no-store")
	if !bytes.Equal([]byte(fileRes.Body), validPNG) {
		t.Fatalf("downloaded file body did not match uploaded bytes (got %d bytes, want %d)", len(fileRes.Body), len(validPNG))
	}

	// Overview reflects real storage usage.
	browserA.GetJSON(fmt.Sprintf("/api/v1/workspaces/%s/overview", workspaceA.ID)).
		AssertOK().
		AssertJSONPath("data.storage.used_bytes", len(validPNG)).
		AssertJSONPath("data.storage.quota_bytes", 600)

	// Cross-tenant User B cannot list, download, upload, or delete in Workspace A (404).
	browserB := client.NewBrowser().ActingAs(&userB).WithHeader("Accept", "application/json")
	browserB.GetJSON(assetsURL).AssertStatus(http.StatusNotFound)
	browserB.Get(fmt.Sprintf("%s/%s/file", assetsURL, assetID)).AssertStatus(http.StatusNotFound)
	browserB.DeleteJSON(fmt.Sprintf("%s/%s", assetsURL, assetID)).AssertStatus(http.StatusNotFound)

	// Viewer role in Workspace A can list & download, but gets 403 on upload/delete.
	viewer := models.WorkspaceMember{
		WorkspaceID: workspaceA.ID,
		UserID:      userB.ID,
		Role:        models.RoleViewer,
	}
	if err := model.Create(client.Context(), &viewer); err != nil {
		t.Fatalf("adding viewer membership failed: %v", err)
	}
	browserB.GetJSON(assetsURL).AssertOK().AssertJSONCount("data", 1)
	browserB.Get(fmt.Sprintf("%s/%s/file", assetsURL, assetID)).AssertOK()
	browserB.Upload(assetsURL, nil, webtest.File{
		Field:   "file",
		Name:    "viewer.png",
		Content: testTinyPNG,
	}).AssertStatus(http.StatusForbidden)
	browserB.DeleteJSON(fmt.Sprintf("%s/%s", assetsURL, assetID)).AssertStatus(http.StatusForbidden)

	// Attach asset to content; delete without force=true must fail with 409 ASSET_ATTACHED.
	contentRes := browserA.PostJSON(fmt.Sprintf("/api/v1/workspaces/%s/contents", workspaceA.ID), map[string]any{
		"title": "Episode 1",
	}).AssertCreated()

	type idEnvelope struct {
		Data struct {
			ID string `json:"id"`
		} `json:"data"`
	}
	contentID := contentRes.JSON[idEnvelope]().Data.ID

	attachURL := fmt.Sprintf("/api/v1/workspaces/%s/contents/%s/assets/%s", workspaceA.ID, contentID, assetID)
	browserA.PostJSON(attachURL, nil).AssertCreated().AssertJSONPath("data.already_attached", false)
	browserA.PostJSON(attachURL, nil).AssertOK().AssertJSONPath("data.already_attached", true)

	browserA.GetJSON(fmt.Sprintf("/api/v1/workspaces/%s/contents/%s/assets", workspaceA.ID, contentID)).
		AssertOK().
		AssertJSONCount("data", 1)

	browserA.DeleteJSON(fmt.Sprintf("%s/%s", assetsURL, assetID)).
		AssertStatus(http.StatusConflict).
		AssertJSONPath("error.code", "ASSET_ATTACHED")

	// Force delete detaches asset, releases quota, and blocks future downloads (404).
	browserA.DeleteJSON(fmt.Sprintf("%s/%s?force=true", assetsURL, assetID)).
		AssertOK().
		AssertJSONPath("data.deleted", true).
		AssertJSONPath("data.storage.used_bytes", 0)

	browserA.Get(fmt.Sprintf("%s/%s/file", assetsURL, assetID)).AssertStatus(http.StatusNotFound)
	browserA.GetJSON(fmt.Sprintf("/api/v1/workspaces/%s/contents/%s/assets", workspaceA.ID, contentID)).
		AssertOK().
		AssertJSONCount("data", 0)
}

func TestManualAnalyticsNullVsZeroNoDoubleCountingAndTenantIsolation(t *testing.T) {
	client := tests.New(t)
	now := time.Date(2026, 12, 20, 12, 0, 0, 0, time.UTC)
	client.TravelTo(now)

	owner, workspace, err := actions.RegisterAccount(client.Context(), actions.RegisterAccountInput{
		Name:     "Bima Analitik",
		Email:    "bima.analitik@example.com",
		Password: "PasswordBima123!",
	})
	if err != nil {
		t.Fatalf("creating owner failed: %v", err)
	}

	stranger, _, err := actions.RegisterAccount(client.Context(), actions.RegisterAccountInput{
		Name:     "User Asing",
		Email:    "asing.analitik@example.com",
		Password: "PasswordAsing123!",
	})
	if err != nil {
		t.Fatalf("creating stranger failed: %v", err)
	}

	browser := client.NewBrowser().ActingAs(&owner)
	contentsURL := fmt.Sprintf("/api/v1/workspaces/%s/contents", workspace.ID)

	type idEnvelope struct {
		Data struct {
			ID string `json:"id"`
		} `json:"data"`
	}
	contentID := browser.PostJSON(contentsURL, map[string]any{
		"title":  "Animasi Stickman: Cara Bangun Kebiasaan",
		"format": "stickman_animation",
	}).AssertCreated().JSON[idEnvelope]().Data.ID

	contentURL := fmt.Sprintf("%s/%s", contentsURL, contentID)
	browser.PostJSON(contentURL+"/transition", map[string]any{"stage": "scripting", "version": 1}).AssertOK()
	browser.PostJSON(contentURL+"/transition", map[string]any{"stage": "production", "version": 2}).AssertOK()
	browser.PostJSON(contentURL+"/transition", map[string]any{"stage": "review", "version": 3}).AssertOK()
	browser.PostJSON(contentURL+"/transition", map[string]any{"stage": "ready", "version": 4}).AssertOK()

	type pubEnvelope struct {
		Data struct {
			Publication struct {
				ID string `json:"id"`
			} `json:"publication"`
		} `json:"data"`
	}

	tiktokID := browser.PostJSON(contentURL+"/publications", map[string]any{
		"platform": "tiktok",
	}).AssertCreated().JSON[pubEnvelope]().Data.Publication.ID

	shortsID := browser.PostJSON(contentURL+"/publications", map[string]any{
		"platform": "youtube_shorts",
	}).AssertCreated().JSON[pubEnvelope]().Data.Publication.ID

	reelsDraftID := browser.PostJSON(contentURL+"/publications", map[string]any{
		"platform": "instagram_reels",
	}).AssertCreated().JSON[pubEnvelope]().Data.Publication.ID

	pubBase := fmt.Sprintf("/api/v1/workspaces/%s/publications", workspace.ID)

	// Publish TikTok and YouTube Shorts; keep Reels as draft.
	browser.PostJSON(fmt.Sprintf("%s/%s/publish", pubBase, tiktokID), map[string]any{
		"published_url": "https://www.tiktok.com/@bima/video/101",
		"published_at":  now.Add(-5 * time.Hour).Format(time.RFC3339),
		"version":       1,
	}).AssertOK()

	browser.PostJSON(fmt.Sprintf("%s/%s/publish", pubBase, shortsID), map[string]any{
		"published_url": "https://youtube.com/shorts/xyz101",
		"published_at":  now.Add(-4 * time.Hour).Format(time.RFC3339),
		"version":       1,
	}).AssertOK()

	// Reject metrics on unpublished draft publication.
	browser.PostJSON(fmt.Sprintf("%s/%s/metrics", pubBase, reelsDraftID), map[string]any{
		"observed_at": now.Add(-1 * time.Hour).Format(time.RFC3339),
		"views":       100,
	}).AssertStatus(http.StatusUnprocessableEntity).AssertJSONPath("error.code", "PUBLICATION_NOT_PUBLISHED")

	tiktokMetricsURL := fmt.Sprintf("%s/%s/metrics", pubBase, tiktokID)
	shortsMetricsURL := fmt.Sprintf("%s/%s/metrics", pubBase, shortsID)

	// Reject future observed_at, negative numbers, and all-null metrics.
	browser.PostJSON(tiktokMetricsURL, map[string]any{
		"observed_at": now.Add(1 * time.Hour).Format(time.RFC3339),
		"views":       100,
	}).AssertStatus(http.StatusUnprocessableEntity)

	browser.PostJSON(tiktokMetricsURL, map[string]any{
		"observed_at": now.Add(-2 * time.Hour).Format(time.RFC3339),
		"views":       -5,
	}).AssertStatus(http.StatusUnprocessableEntity)

	browser.PostJSON(tiktokMetricsURL, map[string]any{
		"observed_at": now.Add(-2 * time.Hour).Format(time.RFC3339),
	}).AssertStatus(http.StatusUnprocessableEntity)

	// Snapshot 1 on TikTok (-2h): views=1000, likes=50, comments=0, shares=null.
	t1 := now.Add(-2 * time.Hour).Format(time.RFC3339)
	browser.PostJSON(tiktokMetricsURL, map[string]any{
		"observed_at": t1,
		"views":       1000,
		"likes":       50,
		"comments":    0,
		"shares":      nil,
	}).
		AssertCreated().
		AssertJSONPath("data.source", "manual").
		AssertJSONPath("data.comments", 0).
		AssertJSONPath("data.shares", nil)

	// Duplicate (publication, source, observed_at) returns 409 DUPLICATE_SNAPSHOT.
	browser.PostJSON(tiktokMetricsURL, map[string]any{
		"observed_at": t1,
		"views":       1200,
	}).AssertStatus(http.StatusConflict).AssertJSONPath("error.code", "DUPLICATE_SNAPSHOT")

	// Snapshot 2 on TikTok (-1h): cumulative update views=2500, likes=120, comments=0, shares=null.
	t2 := now.Add(-1 * time.Hour).Format(time.RFC3339)
	browser.PostJSON(tiktokMetricsURL, map[string]any{
		"observed_at": t2,
		"views":       2500,
		"likes":       120,
		"comments":    0,
		"shares":      nil,
	}).AssertCreated()

	// Snapshot 1 on Shorts (-30m): views=500, likes=null, comments=null, shares=null.
	browser.PostJSON(shortsMetricsURL, map[string]any{
		"observed_at": now.Add(-30 * time.Minute).Format(time.RFC3339),
		"views":       500,
	}).AssertCreated()

	// History endpoint returns newest first.
	browser.GetJSON(tiktokMetricsURL).
		AssertOK().
		AssertJSONCount("data", 2).
		AssertJSONPath("data.0.views", 2500).
		AssertJSONPath("data.1.views", 1000)

	// Analytics aggregates ONLY latest snapshot per publication (2500 + 500 = 3000, NOT 4000).
	// Comments total is measured 0 (not null); Shares total is null (not 0).
	analyticsURL := fmt.Sprintf("/api/v1/workspaces/%s/analytics", workspace.ID)
	browser.GetJSON(analyticsURL).
		AssertOK().
		AssertJSONPath("data.summary.publications_count", 2).
		AssertJSONPath("data.summary.publications_with_metrics", 2).
		AssertJSONPath("data.summary.views_total", 3000).
		AssertJSONPath("data.summary.likes_total", 120).
		AssertJSONPath("data.summary.comments_total", 0).
		AssertJSONPath("data.summary.shares_total", nil).
		AssertJSONPath("data.summary.reported_counts.comments", 1).
		AssertJSONPath("data.summary.reported_counts.shares", 0)

	// Platform filter narrows summary accurately.
	browser.GetJSON(analyticsURL+"?platform=youtube_shorts").
		AssertOK().
		AssertJSONPath("data.summary.publications_count", 1).
		AssertJSONPath("data.summary.views_total", 500).
		AssertJSONPath("data.summary.likes_total", nil)

	// Cross-tenant isolation (404) and viewer read-only enforcement (403 on POST).
	browserStranger := client.NewBrowser().ActingAs(&stranger)
	browserStranger.GetJSON(analyticsURL).AssertStatus(http.StatusNotFound)
	browserStranger.GetJSON(tiktokMetricsURL).AssertStatus(http.StatusNotFound)
	browserStranger.PostJSON(tiktokMetricsURL, map[string]any{
		"observed_at": now.Add(-10 * time.Minute).Format(time.RFC3339),
		"views":       999,
	}).AssertStatus(http.StatusNotFound)

	viewer := models.WorkspaceMember{
		WorkspaceID: workspace.ID,
		UserID:      stranger.ID,
		Role:        models.RoleViewer,
	}
	if err := model.Create(client.Context(), &viewer); err != nil {
		t.Fatalf("creating viewer membership failed: %v", err)
	}
	browserStranger.GetJSON(analyticsURL).AssertOK()
	browserStranger.GetJSON(tiktokMetricsURL).AssertOK()
	browserStranger.PostJSON(tiktokMetricsURL, map[string]any{
		"observed_at": now.Add(-10 * time.Minute).Format(time.RFC3339),
		"views":       999,
	}).AssertStatus(http.StatusForbidden).AssertJSONPath("error.code", "FORBIDDEN")
}
