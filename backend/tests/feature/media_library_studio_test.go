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

func TestMediaLibraryFoldersFavoritesTrashBulkUsagesAndAuthorization(t *testing.T) {
	client := tests.New(t, laraveltest.FakeDisk())

	owner, workspace, err := actions.RegisterAccount(client.Context(), actions.RegisterAccountInput{
		Name:     "Nadia Media",
		Email:    "nadia.media@example.com",
		Password: "PasswordNadia123!",
	})
	if err != nil {
		t.Fatalf("creating owner failed: %v", err)
	}

	outsider, _, err := actions.RegisterAccount(client.Context(), actions.RegisterAccountInput{
		Name:     "Budi Luar",
		Email:    "budi.medialuar@example.com",
		Password: "PasswordBudi123!",
	})
	if err != nil {
		t.Fatalf("creating outsider failed: %v", err)
	}

	viewer, _, err := actions.RegisterAccount(client.Context(), actions.RegisterAccountInput{
		Name:     "Dina Viewer",
		Email:    "dina.mediaviewer@example.com",
		Password: "PasswordDina123!",
	})
	if err != nil {
		t.Fatalf("creating viewer failed: %v", err)
	}
	viewerMember := models.WorkspaceMember{
		WorkspaceID: workspace.ID,
		UserID:      viewer.ID,
		Role:        models.RoleViewer,
	}
	if err := model.Create(client.Context(), &viewerMember); err != nil {
		t.Fatalf("creating viewer membership failed: %v", err)
	}

	ownerBrowser := client.NewBrowser().ActingAs(&owner).WithHeader("Accept", "application/json")
	viewerBrowser := client.NewBrowser().ActingAs(&viewer).WithHeader("Accept", "application/json")
	outsiderBrowser := client.NewBrowser().ActingAs(&outsider).WithHeader("Accept", "application/json")

	wsBase := fmt.Sprintf("/api/v1/workspaces/%s", workspace.ID)
	foldersURL := wsBase + "/media-folders"
	assetsURL := wsBase + "/assets"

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

	// 1. Create root folder & child folder, guard duplicates and cycles.
	rootFolderID := ownerBrowser.PostJSON(foldersURL, map[string]any{
		"name": "Thumbnail YouTube",
	}).
		AssertCreated().
		AssertJSONPath("data.name", "Thumbnail YouTube").
		JSON[idEnvelope]().Data.ID

	ownerBrowser.PostJSON(foldersURL, map[string]any{
		"name": "thumbnail youtube",
	}).
		AssertStatus(http.StatusConflict).
		AssertJSONPath("error.code", "FOLDER_EXISTS")

	childFolderID := ownerBrowser.PostJSON(foldersURL, map[string]any{
		"name":      "Episode 01",
		"parent_id": rootFolderID,
	}).
		AssertCreated().
		AssertJSONPath("data.parent_id", rootFolderID).
		JSON[idEnvelope]().Data.ID

	// Prevent moving parent into its own descendant.
	ownerBrowser.PatchJSON(fmt.Sprintf("%s/%s", foldersURL, rootFolderID), map[string]any{
		"parent_id": childFolderID,
	}).
		AssertStatus(http.StatusUnprocessableEntity).
		AssertJSONPath("error.code", "INVALID_FOLDER_PARENT")

	// Rename child folder.
	ownerBrowser.PatchJSON(fmt.Sprintf("%s/%s", foldersURL, childFolderID), map[string]any{
		"name": "Episode 01 Final",
	}).
		AssertOK().
		AssertJSONPath("data.name", "Episode 01 Final")

	// 2. Upload PNG into child folder (verify server-side 1x1 dimensions) and another in root.
	folderForm := url.Values{}
	folderForm.Set("folder_id", childFolderID)

	assetInFolderID := ownerBrowser.Upload(assetsURL, folderForm, webtest.File{
		Field:   "file",
		Name:    "beta-thumb.png",
		Content: testTinyPNG,
	}).
		AssertCreated().
		AssertJSONPath("data.asset.folder_id", childFolderID).
		AssertJSONPath("data.asset.width", 1).
		AssertJSONPath("data.asset.height", 1).
		JSON[uploadEnvelope]().Data.Asset.ID

	largerPNG := append(append([]byte(nil), testTinyPNG...), make([]byte, 200)...)
	assetInRootID := ownerBrowser.Upload(assetsURL, nil, webtest.File{
		Field:   "file",
		Name:    "alpha-cover.png",
		Content: largerPNG,
	}).
		AssertCreated().
		AssertJSONPath("data.asset.folder_id", nil).
		JSON[uploadEnvelope]().Data.Asset.ID

	// Verify folder filtering & sorting.
	ownerBrowser.GetJSON(assetsURL+"?folder_id=root").
		AssertOK().
		AssertJSONCount("data", 1).
		AssertJSONPath("data.0.id", assetInRootID)

	ownerBrowser.GetJSON(assetsURL+"?folder_id="+childFolderID).
		AssertOK().
		AssertJSONCount("data", 1).
		AssertJSONPath("data.0.id", assetInFolderID)

	ownerBrowser.GetJSON(assetsURL+"?sort=name_asc").
		AssertOK().
		AssertJSONCount("data", 2).
		AssertJSONPath("data.0.id", assetInRootID).
		AssertJSONPath("data.1.id", assetInFolderID)

	ownerBrowser.GetJSON(assetsURL+"?sort=size_desc").
		AssertOK().
		AssertJSONCount("data", 2).
		AssertJSONPath("data.0.id", assetInRootID)

	// 3. Rename, favorite, and filter favorites.
	ownerBrowser.PatchJSON(fmt.Sprintf("%s/%s", assetsURL, assetInFolderID), map[string]any{
		"filename":    "zeta-thumbnail.png",
		"is_favorite": true,
	}).
		AssertOK().
		AssertJSONPath("data.asset.filename", "zeta-thumbnail.png").
		AssertJSONPath("data.asset.is_favorite", true)

	ownerBrowser.GetJSON(assetsURL+"?favorite=true").
		AssertOK().
		AssertJSONCount("data", 1).
		AssertJSONPath("data.0.id", assetInFolderID)

	// 4. Safe folder deletion reparents assets up to parent folder (zero data loss).
	ownerBrowser.DeleteJSON(fmt.Sprintf("%s/%s", foldersURL, childFolderID)).
		AssertStatus(http.StatusNoContent)

	ownerBrowser.GetJSON(fmt.Sprintf("%s/%s", assetsURL, assetInFolderID)).
		AssertOK().
		AssertJSONPath("data.asset.folder_id", rootFolderID)

	// 5. Attach asset to production content + storyboard scene, verify usages and trash guard.
	contentID := ownerBrowser.PostJSON(wsBase+"/contents", map[string]any{
		"title": "Video Edukasi Warna",
	}).AssertCreated().JSON[idEnvelope]().Data.ID

	ownerBrowser.PostJSON(fmt.Sprintf("%s/contents/%s/assets/%s", wsBase, contentID, assetInFolderID), nil).
		AssertCreated()

	ownerBrowser.PutJSON(fmt.Sprintf("%s/contents/%s/script", wsBase, contentID), map[string]any{
		"hook":    "Hook warna.",
		"body":    "Narasi warna.",
		"cta":     "Simpan video.",
		"version": 0,
		"scenes": []map[string]any{
			{
				"title":            "Opening",
				"narration":        "Hook",
				"visual":           "Thumbnail",
				"duration_seconds": 10,
				"asset_id":         assetInFolderID,
			},
		},
	}).AssertOK()

	ownerBrowser.GetJSON(fmt.Sprintf("%s/%s", assetsURL, assetInFolderID)).
		AssertOK().
		AssertJSONCount("data.usages", 2)

	// Trashing attached asset without force=true returns 409 ASSET_ATTACHED.
	ownerBrowser.PostJSON(fmt.Sprintf("%s/%s/trash", assetsURL, assetInFolderID), nil).
		AssertStatus(http.StatusConflict).
		AssertJSONPath("error.code", "ASSET_ATTACHED")

	// Trashing with force=true moves to trash and hides from active list while keeping file accessible.
	ownerBrowser.PostJSON(fmt.Sprintf("%s/%s/trash?force=true", assetsURL, assetInFolderID), nil).
		AssertOK()

	ownerBrowser.GetJSON(assetsURL+"?scope=active").
		AssertOK().
		AssertJSONCount("data", 1).
		AssertJSONPath("data.0.id", assetInRootID)

	ownerBrowser.GetJSON(assetsURL+"?scope=trash").
		AssertOK().
		AssertJSONCount("data", 1).
		AssertJSONPath("data.0.id", assetInFolderID)

	ownerBrowser.Get(fmt.Sprintf("%s/%s/file", assetsURL, assetInFolderID)).
		AssertOK()

	// Restore brings asset back to active library.
	ownerBrowser.PostJSON(fmt.Sprintf("%s/%s/restore", assetsURL, assetInFolderID), nil).
		AssertOK().
		AssertJSONPath("data.asset.trashed_at", nil)

	ownerBrowser.GetJSON(assetsURL+"?scope=active").
		AssertOK().
		AssertJSONCount("data", 2)

	// 6. RBAC & tenant isolation checks.
	viewerBrowser.GetJSON(foldersURL).AssertOK()
	viewerBrowser.GetJSON(fmt.Sprintf("%s/%s", assetsURL, assetInFolderID)).AssertOK()
	viewerBrowser.PostJSON(foldersURL, map[string]any{"name": "Blocked"}).AssertStatus(http.StatusForbidden)
	viewerBrowser.PatchJSON(fmt.Sprintf("%s/%s", assetsURL, assetInRootID), map[string]any{"is_favorite": true}).AssertStatus(http.StatusForbidden)
	viewerBrowser.PostJSON(assetsURL+"/bulk", map[string]any{
		"action":    "trash",
		"asset_ids": []string{assetInRootID},
	}).AssertStatus(http.StatusForbidden)

	outsiderBrowser.GetJSON(foldersURL).AssertStatus(http.StatusNotFound)
	outsiderBrowser.GetJSON(fmt.Sprintf("%s/%s", assetsURL, assetInFolderID)).AssertStatus(http.StatusNotFound)
	outsiderBrowser.PostJSON(assetsURL+"/bulk", map[string]any{
		"action":    "trash",
		"asset_ids": []string{assetInRootID},
	}).AssertStatus(http.StatusNotFound)

	// 7. Bulk move, bulk trash, bulk restore, and bulk permanent delete.
	ownerBrowser.PostJSON(assetsURL+"/bulk", map[string]any{
		"action":    "move",
		"asset_ids": []string{assetInRootID},
		"folder_id": rootFolderID,
	}).AssertOK().AssertJSONPath("data.affected", 1)

	ownerBrowser.GetJSON(assetsURL+"?folder_id="+rootFolderID).
		AssertOK().
		AssertJSONCount("data", 2)

	ownerBrowser.PostJSON(assetsURL+"/bulk", map[string]any{
		"action":    "delete",
		"asset_ids": []string{assetInFolderID, assetInRootID},
		"force":     true,
	}).
		AssertOK().
		AssertJSONPath("data.affected", 2).
		AssertJSONPath("data.storage.used_bytes", 0)

	ownerBrowser.GetJSON(assetsURL+"?scope=all").
		AssertOK().
		AssertJSONCount("data", 0)
}
