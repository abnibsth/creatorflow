package assets

import (
	"net/http"
	"strings"
	"uuid"

	"go.laravel.com/db"
	"go.laravel.com/model"
	"go.laravel.com/storage"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/actions"
	"app/models"
	"app/services"
	"app/support/api"
	workspacectx "app/workspaces"
)

type listQuery struct {
	Q       string `json:"q"`
	Kind    string `json:"kind"`
	Page    int    `json:"page"`
	PerPage int    `json:"per_page"`
}

type StoreRequest struct {
	File      *web.Upload `json:"file"`
	ContentID *string     `json:"content_id"`
}

func (f *StoreRequest) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.File, rule.Required),
		rule.Field(&f.ContentID, rule.UUID),
	)
}

type storageMeta struct {
	UsedBytes    int64 `json:"used_bytes"`
	QuotaBytes   int64 `json:"quota_bytes"`
	MaxFileBytes int64 `json:"max_file_bytes"`
}

type storePayload struct {
	Asset   models.AssetListItem `json:"asset"`
	Storage storageMeta          `json:"storage"`
}

type deletePayload struct {
	Deleted bool        `json:"deleted"`
	Storage storageMeta `json:"storage"`
}

func Index(r *web.Request) *web.Response {
	var params listQuery
	if err := r.QueryInto(&params); err != nil {
		return web.Fail(err)
	}

	access, _ := workspacectx.FromContext(r)
	page, perPage := api.NormalizePagination(params.Page, params.PerPage)

	q := strings.TrimSpace(params.Q)
	if len(q) > 120 {
		q = q[:120]
	}
	kind := strings.ToLower(strings.TrimSpace(params.Kind))

	base := db.Table("assets").
		WhereEq("assets.workspace_id", access.Workspace.ID).
		WhereNull("assets.deleted_at")

	switch kind {
	case "", "all":
	case "image":
		base = base.WhereLike("assets.mime", "image/%", false)
	case "audio":
		base = base.WhereLike("assets.mime", "audio/%", false)
	case "video":
		base = base.WhereLike("assets.mime", "video/%", false)
	default:
		return web.Invalid("kind", "Filter tipe media harus image, audio, video, atau all.")
	}

	if q != "" {
		base = base.WhereLike("assets.filename", "%"+q+"%", false)
	}

	total, err := base.Count(r)
	if err != nil {
		return web.Fail(err)
	}

	attachedSub := db.Table("content_assets").
		SelectRaw("count(*)").
		WhereColumn("content_assets.workspace_id", "=", "assets.workspace_id").
		WhereColumn("content_assets.asset_id", "=", "assets.id")

	items, err := base.
		Select("assets.*").
		SelectSub(attachedSub, "attached_count").
		OrderByDesc("assets.created_at").
		OrderByDesc("assets.id").
		ForPage(page, perPage).
		Get[models.AssetListItem](r)
	if err != nil {
		return web.Fail(err)
	}

	for i := range items {
		items[i].Kind = models.AssetKindFromMIME(items[i].Mime)
	}

	return api.List(items, api.Meta{
		Page:    page,
		PerPage: perPage,
		Total:   total,
	}).WithHeader("Cache-Control", "no-store")
}

func Store(r *web.Request) *web.Response {
	form, err := r.Validate[StoreRequest]()
	if err != nil {
		return web.Fail(err)
	}

	var contentID *uuid.UUID
	if form.ContentID != nil && strings.TrimSpace(*form.ContentID) != "" {
		var parsed uuid.UUID
		if err := parsed.UnmarshalText([]byte(strings.TrimSpace(*form.ContentID))); err != nil {
			return web.Invalid("content_id", "ID konten tidak valid.")
		}
		contentID = &parsed
	}

	access, _ := workspacectx.FromContext(r)
	user := models.CurrentUser(r)
	svc := services.From(r)

	item, usedBytes, err := actions.UploadAsset(
		r,
		access.Workspace.ID,
		user.ID,
		form.File,
		contentID,
		svc.MediaMaxFileBytes,
		svc.MediaWorkspaceQuotaBytes,
	)
	if err != nil {
		return web.Fail(err)
	}

	return api.Created(storePayload{
		Asset: item,
		Storage: storageMeta{
			UsedBytes:    usedBytes,
			QuotaBytes:   svc.MediaWorkspaceQuotaBytes,
			MaxFileBytes: svc.MediaMaxFileBytes,
		},
	}).WithHeader("Cache-Control", "no-store")
}

func File(r *web.Request) *web.Response {
	assetID, ok := api.ParsePathUUID(r, "asset")
	if !ok {
		return web.Abort(http.StatusNotFound)
	}

	access, _ := workspacectx.FromContext(r)

	asset, err := model.Query[models.Asset]().
		WhereEq("workspace_id", access.Workspace.ID).
		WhereEq("id", assetID).
		WhereNull("deleted_at").
		First(r)
	if err != nil {
		return web.Fail(err)
	}

	disk := storage.From(r)
	exists, err := disk.Exists(r, asset.ObjectKey)
	if err != nil {
		return web.Fail(err)
	}
	if !exists {
		return web.Abort(http.StatusNotFound)
	}

	download := r.URL.Query().Get("download")
	var res *web.Response
	if download == "1" || strings.EqualFold(download, "true") {
		res = web.DiskDownload(disk, asset.ObjectKey, asset.Filename)
	} else {
		res = web.DiskFile(disk, asset.ObjectKey)
	}

	return res.
		WithHeader("Content-Type", asset.Mime).
		WithHeader("X-Content-Type-Options", "nosniff").
		WithHeader("Cache-Control", "private, no-store")
}

func Destroy(r *web.Request) *web.Response {
	assetID, ok := api.ParsePathUUID(r, "asset")
	if !ok {
		return web.Abort(http.StatusNotFound)
	}

	forceParam := strings.ToLower(strings.TrimSpace(r.URL.Query().Get("force")))
	force := forceParam == "1" || forceParam == "true"

	access, _ := workspacectx.FromContext(r)
	user := models.CurrentUser(r)
	svc := services.From(r)

	objectKey, usedBytes, err := actions.DeleteAsset(
		r,
		access.Workspace.ID,
		assetID,
		user.ID,
		force,
	)
	if err != nil {
		return web.Fail(err)
	}

	// Best-effort immediate physical cleanup after commit; quota is already freed.
	if objectKey != "" {
		_ = storage.Delete(r, objectKey)
	}

	return api.OK(deletePayload{
		Deleted: true,
		Storage: storageMeta{
			UsedBytes:    usedBytes,
			QuotaBytes:   svc.MediaWorkspaceQuotaBytes,
			MaxFileBytes: svc.MediaMaxFileBytes,
		},
	}).WithHeader("Cache-Control", "no-store")
}
