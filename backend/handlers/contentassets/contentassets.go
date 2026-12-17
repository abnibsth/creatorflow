package contentassets

import (
	"net/http"

	"go.laravel.com/db"
	"go.laravel.com/model"
	"go.laravel.com/web"

	"app/actions"
	"app/models"
	"app/support/api"
	workspacectx "app/workspaces"
)

type attachPayload struct {
	Asset           models.AssetListItem `json:"asset"`
	AlreadyAttached bool                 `json:"already_attached"`
}

func Index(r *web.Request) *web.Response {
	contentID, ok := api.ParsePathUUID(r, "content")
	if !ok {
		return web.Abort(http.StatusNotFound)
	}

	access, _ := workspacectx.FromContext(r)

	if _, err := model.Query[models.Content]().
		WhereEq("workspace_id", access.Workspace.ID).
		WhereEq("id", contentID).
		First(r); err != nil {
		return web.Fail(err)
	}

	attachedSub := db.Table("content_assets").
		SelectRaw("count(*)").
		WhereColumn("content_assets.workspace_id", "=", "a.workspace_id").
		WhereColumn("content_assets.asset_id", "=", "a.id")

	items, err := db.Table("content_assets as ca").
		JoinOn("assets as a", func(q *db.Query) *db.Query {
			return q.WhereColumn("a.id", "=", "ca.asset_id").
				WhereColumn("a.workspace_id", "=", "ca.workspace_id")
		}).
		WhereEq("ca.workspace_id", access.Workspace.ID).
		WhereEq("ca.content_id", contentID).
		WhereNull("a.deleted_at").
		Select("a.*").
		SelectSub(attachedSub, "attached_count").
		OrderByDesc("ca.created_at").
		OrderByDesc("a.id").
		Get[models.AssetListItem](r)
	if err != nil {
		return web.Fail(err)
	}

	for i := range items {
		items[i].Kind = models.AssetKindFromMIME(items[i].Mime)
	}

	return api.OK(items).WithHeader("Cache-Control", "no-store")
}

func Store(r *web.Request) *web.Response {
	contentID, ok := api.ParsePathUUID(r, "content")
	if !ok {
		return web.Abort(http.StatusNotFound)
	}
	assetID, ok := api.ParsePathUUID(r, "asset")
	if !ok {
		return web.Abort(http.StatusNotFound)
	}

	access, _ := workspacectx.FromContext(r)
	user := models.CurrentUser(r)

	item, alreadyAttached, err := actions.AttachAssetToContent(
		r,
		access.Workspace.ID,
		contentID,
		assetID,
		user.ID,
	)
	if err != nil {
		return web.Fail(err)
	}

	payload := attachPayload{
		Asset:           item,
		AlreadyAttached: alreadyAttached,
	}

	if alreadyAttached {
		return api.OK(payload).WithHeader("Cache-Control", "no-store")
	}

	return api.Created(payload).WithHeader("Cache-Control", "no-store")
}

func Destroy(r *web.Request) *web.Response {
	contentID, ok := api.ParsePathUUID(r, "content")
	if !ok {
		return web.Abort(http.StatusNotFound)
	}
	assetID, ok := api.ParsePathUUID(r, "asset")
	if !ok {
		return web.Abort(http.StatusNotFound)
	}

	access, _ := workspacectx.FromContext(r)
	user := models.CurrentUser(r)

	if err := actions.DetachAssetFromContent(
		r,
		access.Workspace.ID,
		contentID,
		assetID,
		user.ID,
	); err != nil {
		return web.Fail(err)
	}

	return web.NoContent().WithHeader("Cache-Control", "no-store")
}
