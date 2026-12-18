package assets

import (
	"net/http"
	"strconv"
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
	Q        string `json:"q"`
	Kind     string `json:"kind"`
	FolderID string `json:"folder_id"`
	Scope    string `json:"scope"`
	Favorite string `json:"favorite"`
	Sort     string `json:"sort"`
	Page     int    `json:"page"`
	PerPage  int    `json:"per_page"`
}

type StoreRequest struct {
	File            *web.Upload `json:"file"`
	ContentID       *string     `json:"content_id"`
	FolderID        *string     `json:"folder_id"`
	Width           *string     `json:"width"`
	Height          *string     `json:"height"`
	DurationSeconds *string     `json:"duration_seconds"`
}

func (f *StoreRequest) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.File, rule.Required),
		rule.Field(&f.ContentID, rule.UUID),
		rule.Field(&f.FolderID, rule.UUID),
	)
}

type UpdateRequest struct {
	Filename   validation.Sometimes[string]  `json:"filename"`
	IsFavorite validation.Sometimes[bool]    `json:"is_favorite"`
	FolderID   validation.Sometimes[*string] `json:"folder_id"`
}

func (f *UpdateRequest) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.Filename, rule.Min(1), rule.Max(200)),
	)
}

type BulkRequest struct {
	Action   string   `json:"action"`
	AssetIDs []string `json:"asset_ids"`
	FolderID *string  `json:"folder_id"`
	Force    bool     `json:"force"`
}

func (f *BulkRequest) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.Action, rule.Bail, rule.Required, rule.In("move", "trash", "restore", "delete")),
		rule.Field(&f.AssetIDs, rule.Bail, rule.Required, rule.Min(1), rule.Max(100), rule.Each(rule.Required, rule.UUID)),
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

type detailPayload struct {
	Asset   models.AssetListItem       `json:"asset"`
	Folder  *models.MediaFolder        `json:"folder"`
	Usages  []models.AssetUsageContent `json:"usages"`
	Storage storageMeta                `json:"storage"`
}

type mutatePayload struct {
	Asset models.AssetListItem `json:"asset"`
}

type bulkPayload struct {
	Affected int         `json:"affected"`
	Storage  storageMeta `json:"storage"`
}

type deletePayload struct {
	Deleted bool        `json:"deleted"`
	Storage storageMeta `json:"storage"`
}

func parseOptionalIntPtr(raw *string) *int {
	if raw == nil {
		return nil
	}
	trimmed := strings.TrimSpace(*raw)
	if trimmed == "" {
		return nil
	}
	parsed, err := strconv.Atoi(trimmed)
	if err != nil {
		return nil
	}
	return &parsed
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
	scope := strings.ToLower(strings.TrimSpace(params.Scope))
	folderParam := strings.TrimSpace(params.FolderID)
	favoriteParam := strings.ToLower(strings.TrimSpace(params.Favorite))
	sortParam := strings.ToLower(strings.TrimSpace(params.Sort))

	base := db.Table("assets").
		WhereEq("assets.workspace_id", access.Workspace.ID).
		WhereNull("assets.deleted_at")

	switch scope {
	case "", "active":
		base = base.WhereNull("assets.trashed_at")
	case "trash":
		base = base.WhereNotNull("assets.trashed_at")
	case "all":
	default:
		return web.Invalid("scope", "Filter scope media harus active, trash, atau all.")
	}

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

	if favoriteParam == "true" || favoriteParam == "1" {
		base = base.WhereEq("assets.is_favorite", true)
	}

	if folderParam != "" {
		if strings.EqualFold(folderParam, "root") {
			base = base.WhereNull("assets.folder_id")
		} else {
			var parsedFolder uuid.UUID
			if err := parsedFolder.UnmarshalText([]byte(folderParam)); err != nil {
				return web.Invalid("folder_id", "ID folder tidak valid.")
			}
			base = base.WhereEq("assets.folder_id", parsedFolder)
		}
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

	ordered := base.
		Select("assets.*").
		SelectSub(attachedSub, "attached_count")

	switch sortParam {
	case "", "latest":
		if scope == "trash" {
			ordered = ordered.OrderByDesc("assets.trashed_at").OrderByDesc("assets.id")
		} else {
			ordered = ordered.OrderByDesc("assets.created_at").OrderByDesc("assets.id")
		}
	case "oldest":
		ordered = ordered.OrderBy("assets.created_at").OrderBy("assets.id")
	case "name_asc":
		ordered = ordered.OrderByRaw("lower(assets.filename) asc").OrderBy("assets.id")
	case "size_desc":
		ordered = ordered.OrderByDesc("assets.bytes").OrderByDesc("assets.id")
	default:
		return web.Invalid("sort", "Opsi urutan media harus latest, oldest, name_asc, atau size_desc.")
	}

	items, err := ordered.
		ForPage(page, perPage).
		Get[models.AssetListItem](r)
	if err != nil {
		return web.Fail(err)
	}
	if items == nil {
		items = []models.AssetListItem{}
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

func Show(r *web.Request) *web.Response {
	assetID, ok := api.ParsePathUUID(r, "asset")
	if !ok {
		return web.Abort(http.StatusNotFound)
	}

	access, _ := workspacectx.FromContext(r)
	svc := services.From(r)

	item, err := actions.LoadAssetItem(r, access.Workspace.ID, assetID)
	if err != nil {
		return web.Fail(err)
	}

	var folder *models.MediaFolder
	if item.FolderID != nil {
		loadedFolder, err := model.Query[models.MediaFolder]().
			WhereEq("workspace_id", access.Workspace.ID).
			WhereEq("id", *item.FolderID).
			First(r)
		if err == nil {
			folder = &loadedFolder
		}
	}

	usages, err := actions.ListAssetUsages(r, access.Workspace.ID, item.ID)
	if err != nil {
		return web.Fail(err)
	}
	if usages == nil {
		usages = []models.AssetUsageContent{}
	}

	usedBytes, err := actions.WorkspaceStorageUsage(r, access.Workspace.ID)
	if err != nil {
		return web.Fail(err)
	}

	return api.OK(detailPayload{
		Asset:  item,
		Folder: folder,
		Usages: usages,
		Storage: storageMeta{
			UsedBytes:    usedBytes,
			QuotaBytes:   svc.MediaWorkspaceQuotaBytes,
			MaxFileBytes: svc.MediaMaxFileBytes,
		},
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

	var folderID *uuid.UUID
	if form.FolderID != nil && strings.TrimSpace(*form.FolderID) != "" {
		var parsed uuid.UUID
		if err := parsed.UnmarshalText([]byte(strings.TrimSpace(*form.FolderID))); err != nil {
			return web.Invalid("folder_id", "ID folder tidak valid.")
		}
		folderID = &parsed
	}

	access, _ := workspacectx.FromContext(r)
	user := models.CurrentUser(r)
	svc := services.From(r)

	item, usedBytes, err := actions.UploadAsset(
		r,
		access.Workspace.ID,
		user.ID,
		form.File,
		actions.UploadAssetOptions{
			ContentID:       contentID,
			FolderID:        folderID,
			Width:           parseOptionalIntPtr(form.Width),
			Height:          parseOptionalIntPtr(form.Height),
			DurationSeconds: parseOptionalIntPtr(form.DurationSeconds),
		},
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

func Update(r *web.Request) *web.Response {
	assetID, ok := api.ParsePathUUID(r, "asset")
	if !ok {
		return web.Abort(http.StatusNotFound)
	}

	form, err := r.Validate[UpdateRequest]()
	if err != nil {
		return web.Fail(err)
	}

	input := actions.UpdateAssetInput{}
	if form.Filename.Present {
		val := form.Filename.Value
		input.Filename = &val
	}
	if form.IsFavorite.Present {
		val := form.IsFavorite.Value
		input.IsFavorite = &val
	}
	if form.FolderID.Present {
		input.FolderPresent = true
		if form.FolderID.Value != nil && strings.TrimSpace(*form.FolderID.Value) != "" {
			var parsed uuid.UUID
			if err := parsed.UnmarshalText([]byte(strings.TrimSpace(*form.FolderID.Value))); err != nil {
				return web.Invalid("folder_id", "ID folder tujuan tidak valid.")
			}
			input.FolderID = &parsed
		}
	}

	access, _ := workspacectx.FromContext(r)
	user := models.CurrentUser(r)

	item, err := actions.UpdateAsset(r, access.Workspace.ID, assetID, user.ID, input)
	if err != nil {
		return web.Fail(err)
	}

	return api.OK(mutatePayload{Asset: item}).WithHeader("Cache-Control", "no-store")
}

func Trash(r *web.Request) *web.Response {
	assetID, ok := api.ParsePathUUID(r, "asset")
	if !ok {
		return web.Abort(http.StatusNotFound)
	}

	forceParam := strings.ToLower(strings.TrimSpace(r.URL.Query().Get("force")))
	force := forceParam == "1" || forceParam == "true"

	access, _ := workspacectx.FromContext(r)
	user := models.CurrentUser(r)

	item, err := actions.TrashAsset(r, access.Workspace.ID, assetID, user.ID, force)
	if err != nil {
		return web.Fail(err)
	}

	return api.OK(mutatePayload{Asset: item}).WithHeader("Cache-Control", "no-store")
}

func Restore(r *web.Request) *web.Response {
	assetID, ok := api.ParsePathUUID(r, "asset")
	if !ok {
		return web.Abort(http.StatusNotFound)
	}

	access, _ := workspacectx.FromContext(r)
	user := models.CurrentUser(r)

	item, err := actions.RestoreAsset(r, access.Workspace.ID, assetID, user.ID)
	if err != nil {
		return web.Fail(err)
	}

	return api.OK(mutatePayload{Asset: item}).WithHeader("Cache-Control", "no-store")
}

func Bulk(r *web.Request) *web.Response {
	form, err := r.Validate[BulkRequest]()
	if err != nil {
		return web.Fail(err)
	}

	ids := make([]uuid.UUID, 0, len(form.AssetIDs))
	for _, raw := range form.AssetIDs {
		var parsed uuid.UUID
		if err := parsed.UnmarshalText([]byte(strings.TrimSpace(raw))); err != nil {
			return web.Invalid("asset_ids", "Terdapat ID aset yang tidak valid.")
		}
		ids = append(ids, parsed)
	}

	var folderID *uuid.UUID
	if form.FolderID != nil && strings.TrimSpace(*form.FolderID) != "" {
		var parsed uuid.UUID
		if err := parsed.UnmarshalText([]byte(strings.TrimSpace(*form.FolderID))); err != nil {
			return web.Invalid("folder_id", "ID folder tujuan tidak valid.")
		}
		folderID = &parsed
	}

	access, _ := workspacectx.FromContext(r)
	user := models.CurrentUser(r)
	svc := services.From(r)

	res, err := actions.BulkAssetsAction(
		r,
		access.Workspace.ID,
		user.ID,
		form.Action,
		ids,
		folderID,
		form.Force,
	)
	if err != nil {
		return web.Fail(err)
	}

	for _, key := range res.ObjectKeys {
		if key != "" {
			_ = storage.Delete(r, key)
		}
	}

	return api.OK(bulkPayload{
		Affected: res.Affected,
		Storage: storageMeta{
			UsedBytes:    res.UsedBytes,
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
