package actions

import (
	"context"
	"crypto/rand"
	"fmt"
	"image"
	_ "image/gif"
	_ "image/jpeg"
	_ "image/png"
	"net/http"
	"strings"
	"time"
	"uuid"

	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/model"
	"go.laravel.com/storage"
	"go.laravel.com/web"

	"app/models"
	"app/support/api"
)

type UploadAssetOptions struct {
	ContentID       *uuid.UUID
	FolderID        *uuid.UUID
	Width           *int
	Height          *int
	DurationSeconds *int
}

type UpdateAssetInput struct {
	Filename      *string
	IsFavorite    *bool
	FolderPresent bool
	FolderID      *uuid.UUID
}

type BulkAssetsResult struct {
	Affected   int
	ObjectKeys []string
	UsedBytes  int64
}

func WorkspaceStorageUsage(ctx context.Context, workspaceID uuid.UUID) (int64, error) {
	used, err := db.Table("assets").
		WhereEq("workspace_id", workspaceID).
		WhereNull("deleted_at").
		Sum[int64](ctx, "bytes")
	if err != nil {
		return 0, fmt.Errorf("calculating workspace storage usage: %w", err)
	}
	if used < 0 {
		return 0, nil
	}

	return used, nil
}

func LoadAssetItem(ctx context.Context, workspaceID, assetID uuid.UUID) (models.AssetListItem, error) {
	attachedSub := db.Table("content_assets").
		SelectRaw("count(*)").
		WhereColumn("content_assets.workspace_id", "=", "assets.workspace_id").
		WhereColumn("content_assets.asset_id", "=", "assets.id")

	item, err := db.Table("assets").
		WhereEq("assets.workspace_id", workspaceID).
		WhereEq("assets.id", assetID).
		WhereNull("assets.deleted_at").
		Select("assets.*").
		SelectSub(attachedSub, "attached_count").
		First[models.AssetListItem](ctx)
	if err != nil {
		return models.AssetListItem{}, err
	}

	item.Kind = models.AssetKindFromMIME(item.Mime)
	return item, nil
}

func countAssetReferences(ctx context.Context, workspaceID uuid.UUID, assetIDs []uuid.UUID) (int, int, error) {
	if len(assetIDs) == 0 {
		return 0, 0, nil
	}

	attachedCount, err := db.Table("content_assets").
		WhereEq("workspace_id", workspaceID).
		WhereIn("asset_id", assetIDs).
		Count(ctx)
	if err != nil {
		return 0, 0, fmt.Errorf("counting asset attachments: %w", err)
	}

	sceneCount, err := db.Table("script_scenes as ss").
		Join("scripts as s", "s.id", "=", "ss.script_id").
		WhereEq("s.workspace_id", workspaceID).
		WhereIn("ss.asset_id", assetIDs).
		Count(ctx)
	if err != nil {
		return 0, 0, fmt.Errorf("counting storyboard scene asset references: %w", err)
	}

	return attachedCount, sceneCount, nil
}

func clearStoryboardSceneAssetRefs(ctx context.Context, workspaceID uuid.UUID, assetIDs []uuid.UUID, now time.Time) error {
	if len(assetIDs) == 0 {
		return nil
	}

	scriptIDs := db.Table("scripts").
		Select("id").
		WhereEq("workspace_id", workspaceID)

	if _, err := db.Table("script_scenes").
		WhereIn("script_id", scriptIDs).
		WhereIn("asset_id", assetIDs).
		Update(ctx, db.Values{
			"asset_id":   nil,
			"updated_at": now,
		}); err != nil {
		return fmt.Errorf("clearing storyboard asset references: %w", err)
	}

	return nil
}

func decodeUploadedImageDimensions(upload *web.Upload) (*int, *int) {
	file, err := upload.Open()
	if err != nil {
		return nil, nil
	}
	defer file.Close()

	cfg, _, err := image.DecodeConfig(file)
	if err != nil || cfg.Width <= 0 || cfg.Height <= 0 {
		return nil, nil
	}

	w, h := cfg.Width, cfg.Height
	return &w, &h
}

func sanitizePositiveInt(v *int, minVal, maxVal int) *int {
	if v == nil {
		return nil
	}
	if *v < minVal || *v > maxVal {
		return nil
	}
	copied := *v
	return &copied
}

func UploadAsset(
	ctx context.Context,
	workspaceID uuid.UUID,
	actorID uuid.UUID,
	upload *web.Upload,
	opts UploadAssetOptions,
	maxFileBytes int64,
	quotaBytes int64,
) (models.AssetListItem, int64, error) {
	if upload == nil {
		return models.AssetListItem{}, 0, &api.Error{
			Status:  http.StatusUnprocessableEntity,
			Code:    "VALIDATION_ERROR",
			Message: "File media wajib dipilih.",
			Fields: map[string][]string{
				"file": {"Pilih file gambar, audio, atau video untuk diunggah."},
			},
		}
	}

	if upload.Size <= 0 {
		return models.AssetListItem{}, 0, &api.Error{
			Status:  http.StatusUnprocessableEntity,
			Code:    "EMPTY_FILE",
			Message: "File yang diunggah kosong.",
			Fields: map[string][]string{
				"file": {"File tidak boleh berukuran 0 byte."},
			},
		}
	}

	if upload.Size > maxFileBytes {
		limitLabel := fmt.Sprintf("%d byte", maxFileBytes)
		if maxFileBytes >= 1<<20 {
			limitLabel = fmt.Sprintf("%d MiB", maxFileBytes/(1<<20))
		}
		return models.AssetListItem{}, 0, api.NewError(
			http.StatusRequestEntityTooLarge,
			"PAYLOAD_TOO_LARGE",
			fmt.Sprintf("Ukuran file melebihi batas maksimal %s per file.", limitLabel),
		)
	}

	sniffedMIME, _, _ := strings.Cut(strings.ToLower(strings.TrimSpace(upload.ContentType())), ";")
	safeExt, allowed := models.AllowedAssetMIMEs[sniffedMIME]
	if !allowed {
		return models.AssetListItem{}, 0, &api.Error{
			Status:  http.StatusUnprocessableEntity,
			Code:    "INVALID_FILE_TYPE",
			Message: "Tipe file tidak diizinkan. Unggah gambar (JPG/PNG/WebP/GIF), audio (MP3/WAV/M4A/AAC/OGG/FLAC), atau video (MP4/WebM/MOV).",
			Fields: map[string][]string{
				"file": {"Format file tidak didukung atau mengandung konten aktif yang diblokir."},
			},
		}
	}

	kind := models.AssetKindFromMIME(sniffedMIME)
	width := sanitizePositiveInt(opts.Width, 1, 20000)
	height := sanitizePositiveInt(opts.Height, 1, 20000)
	durationSeconds := sanitizePositiveInt(opts.DurationSeconds, 0, 86400)

	if kind == models.AssetKindImage {
		if decodedW, decodedH := decodeUploadedImageDimensions(upload); decodedW != nil && decodedH != nil {
			width = decodedW
			height = decodedH
		}
		durationSeconds = nil
	} else if kind == models.AssetKindAudio {
		width = nil
		height = nil
	}

	safeFilename := models.SanitizeFilename(upload.Name, safeExt)
	dir := "workspaces/" + workspaceID.String()
	randomName := rand.Text() + "." + safeExt

	var (
		createdItem models.AssetListItem
		newUsed     int64
		storedKey   string
	)

	err := db.Transaction(ctx, func(ctx context.Context) error {
		if opts.FolderID != nil {
			if _, err := model.Query[models.MediaFolder]().
				WhereEq("workspace_id", workspaceID).
				WhereEq("id", *opts.FolderID).
				First(ctx); err != nil {
				return err
			}
		}

		if opts.ContentID != nil {
			if _, err := model.Query[models.Content]().
				WhereEq("workspace_id", workspaceID).
				WhereEq("id", *opts.ContentID).
				First(ctx); err != nil {
				return err
			}
		}

		// Serialize quota checks per workspace to prevent concurrent uploads exceeding limit.
		if _, err := db.Table("workspaces").
			WhereEq("id", workspaceID).
			LockForUpdate().
			Value[uuid.UUID](ctx, "id"); err != nil {
			return fmt.Errorf("locking workspace for storage quota: %w", err)
		}

		usedBytes, err := WorkspaceStorageUsage(ctx, workspaceID)
		if err != nil {
			return err
		}

		if usedBytes+upload.Size > quotaBytes {
			return api.NewError(
				http.StatusRequestEntityTooLarge,
				"QUOTA_EXCEEDED",
				"Kuota penyimpanan workspace tidak mencukupi. Hapus aset lama terlebih dahulu sebelum mengunggah file baru.",
			)
		}

		objectKey, err := upload.StoreAs(ctx, storage.From(ctx), dir, randomName)
		if err != nil {
			return fmt.Errorf("storing private media file: %w", err)
		}
		storedKey = objectKey

		asset := models.Asset{
			WorkspaceID:     workspaceID,
			FolderID:        opts.FolderID,
			ObjectKey:       objectKey,
			Filename:        safeFilename,
			Mime:            sniffedMIME,
			Bytes:           upload.Size,
			IsFavorite:      false,
			Width:           width,
			Height:          height,
			DurationSeconds: durationSeconds,
			CreatedBy:       actorID,
		}
		if err := model.Create(ctx, &asset); err != nil {
			return fmt.Errorf("creating asset record: %w", err)
		}

		attachedCount := 0
		if opts.ContentID != nil {
			link := models.ContentAsset{
				WorkspaceID: workspaceID,
				ContentID:   *opts.ContentID,
				AssetID:     asset.ID,
			}
			if err := model.Create(ctx, &link); err != nil {
				return fmt.Errorf("attaching uploaded asset to content: %w", err)
			}
			attachedCount = 1
		}

		if err := RecordActivity(
			ctx,
			workspaceID,
			opts.ContentID,
			actorID,
			"asset.uploaded",
			fmt.Sprintf("Aset media \"%s\" diunggah.", asset.Filename),
			map[string]any{
				"asset_id": asset.ID.String(),
				"mime":     asset.Mime,
				"bytes":    asset.Bytes,
			},
		); err != nil {
			return err
		}

		createdItem = models.AssetListItem{
			Asset:         asset,
			AttachedCount: attachedCount,
			Kind:          kind,
		}
		newUsed = usedBytes + asset.Bytes
		return nil
	})
	if err != nil {
		if storedKey != "" {
			_ = storage.Delete(ctx, storedKey)
		}
		return models.AssetListItem{}, 0, err
	}

	return createdItem, newUsed, nil
}

func UpdateAsset(
	ctx context.Context,
	workspaceID uuid.UUID,
	assetID uuid.UUID,
	actorID uuid.UUID,
	input UpdateAssetInput,
) (models.AssetListItem, error) {
	var updated models.AssetListItem

	err := db.Transaction(ctx, func(ctx context.Context) error {
		asset, err := model.Query[models.Asset]().
			WhereEq("workspace_id", workspaceID).
			WhereEq("id", assetID).
			WhereNull("deleted_at").
			First(ctx)
		if err != nil {
			return err
		}

		changes := db.Values{}
		renamed := false
		moved := false
		newFilename := asset.Filename

		if input.Filename != nil {
			raw := strings.TrimSpace(*input.Filename)
			if raw == "" {
				return &api.Error{
					Status:  http.StatusUnprocessableEntity,
					Code:    "VALIDATION_ERROR",
					Message: "Nama file tidak boleh kosong.",
					Fields: map[string][]string{
						"filename": {"Masukkan nama file yang valid."},
					},
				}
			}
			safeExt := models.AllowedAssetMIMEs[asset.Mime]
			sanitized := models.SanitizeFilename(raw, safeExt)
			if sanitized != asset.Filename {
				changes["filename"] = sanitized
				newFilename = sanitized
				renamed = true
			}
		}

		if input.IsFavorite != nil && *input.IsFavorite != asset.IsFavorite {
			changes["is_favorite"] = *input.IsFavorite
		}

		if input.FolderPresent {
			if input.FolderID != nil {
				if _, err := model.Query[models.MediaFolder]().
					WhereEq("workspace_id", workspaceID).
					WhereEq("id", *input.FolderID).
					First(ctx); err != nil {
					return err
				}
				if asset.FolderID == nil || *asset.FolderID != *input.FolderID {
					changes["folder_id"] = *input.FolderID
					moved = true
				}
			} else if asset.FolderID != nil {
				changes["folder_id"] = nil
				moved = true
			}
		}

		if len(changes) > 0 {
			changes["updated_at"] = date.Now(ctx).UTC()
			if _, err := db.Table("assets").
				WhereEq("workspace_id", workspaceID).
				WhereEq("id", asset.ID).
				WhereNull("deleted_at").
				Update(ctx, changes); err != nil {
				return fmt.Errorf("updating asset: %w", err)
			}

			if renamed || moved {
				summary := fmt.Sprintf("Aset media \"%s\" diperbarui.", newFilename)
				if renamed && !moved {
					summary = fmt.Sprintf("Nama aset media diubah menjadi \"%s\".", newFilename)
				} else if moved && !renamed {
					summary = fmt.Sprintf("Aset media \"%s\" dipindahkan.", newFilename)
				}
				if err := RecordActivity(
					ctx,
					workspaceID,
					nil,
					actorID,
					"asset.updated",
					summary,
					map[string]any{"asset_id": asset.ID.String()},
				); err != nil {
					return err
				}
			}
		}

		loaded, err := LoadAssetItem(ctx, workspaceID, asset.ID)
		if err != nil {
			return err
		}
		updated = loaded
		return nil
	})
	if err != nil {
		return models.AssetListItem{}, err
	}

	return updated, nil
}

func TrashAsset(
	ctx context.Context,
	workspaceID uuid.UUID,
	assetID uuid.UUID,
	actorID uuid.UUID,
	force bool,
) (models.AssetListItem, error) {
	var updated models.AssetListItem

	err := db.Transaction(ctx, func(ctx context.Context) error {
		asset, err := model.Query[models.Asset]().
			WhereEq("workspace_id", workspaceID).
			WhereEq("id", assetID).
			WhereNull("deleted_at").
			First(ctx)
		if err != nil {
			return err
		}

		if asset.TrashedAt != nil {
			loaded, err := LoadAssetItem(ctx, workspaceID, asset.ID)
			if err != nil {
				return err
			}
			updated = loaded
			return nil
		}

		attachedCount, sceneCount, err := countAssetReferences(ctx, workspaceID, []uuid.UUID{asset.ID})
		if err != nil {
			return err
		}
		totalRefs := attachedCount + sceneCount
		if totalRefs > 0 && !force {
			return api.NewError(
				http.StatusConflict,
				"ASSET_ATTACHED",
				fmt.Sprintf("Aset ini masih digunakan pada %d referensi konten. Konfirmasi untuk memindahkannya ke sampah.", totalRefs),
			)
		}

		now := date.Now(ctx).UTC()
		if _, err := db.Table("assets").
			WhereEq("workspace_id", workspaceID).
			WhereEq("id", asset.ID).
			WhereNull("deleted_at").
			Update(ctx, db.Values{
				"trashed_at": now,
				"updated_at": now,
			}); err != nil {
			return fmt.Errorf("moving asset to trash: %w", err)
		}

		if err := RecordActivity(
			ctx,
			workspaceID,
			nil,
			actorID,
			"asset.trashed",
			fmt.Sprintf("Aset media \"%s\" dipindahkan ke sampah.", asset.Filename),
			map[string]any{"asset_id": asset.ID.String()},
		); err != nil {
			return err
		}

		loaded, err := LoadAssetItem(ctx, workspaceID, asset.ID)
		if err != nil {
			return err
		}
		updated = loaded
		return nil
	})
	if err != nil {
		return models.AssetListItem{}, err
	}

	return updated, nil
}

func RestoreAsset(
	ctx context.Context,
	workspaceID uuid.UUID,
	assetID uuid.UUID,
	actorID uuid.UUID,
) (models.AssetListItem, error) {
	var updated models.AssetListItem

	err := db.Transaction(ctx, func(ctx context.Context) error {
		asset, err := model.Query[models.Asset]().
			WhereEq("workspace_id", workspaceID).
			WhereEq("id", assetID).
			WhereNull("deleted_at").
			First(ctx)
		if err != nil {
			return err
		}

		if asset.TrashedAt != nil {
			now := date.Now(ctx).UTC()
			if _, err := db.Table("assets").
				WhereEq("workspace_id", workspaceID).
				WhereEq("id", asset.ID).
				WhereNull("deleted_at").
				Update(ctx, db.Values{
					"trashed_at": nil,
					"updated_at": now,
				}); err != nil {
				return fmt.Errorf("restoring asset from trash: %w", err)
			}

			if err := RecordActivity(
				ctx,
				workspaceID,
				nil,
				actorID,
				"asset.restored",
				fmt.Sprintf("Aset media \"%s\" dipulihkan dari sampah.", asset.Filename),
				map[string]any{"asset_id": asset.ID.String()},
			); err != nil {
				return err
			}
		}

		loaded, err := LoadAssetItem(ctx, workspaceID, asset.ID)
		if err != nil {
			return err
		}
		updated = loaded
		return nil
	})
	if err != nil {
		return models.AssetListItem{}, err
	}

	return updated, nil
}

func DeleteAsset(
	ctx context.Context,
	workspaceID uuid.UUID,
	assetID uuid.UUID,
	actorID uuid.UUID,
	force bool,
) (string, int64, error) {
	var (
		objectKey string
		newUsed   int64
	)

	err := db.Transaction(ctx, func(ctx context.Context) error {
		asset, err := model.Query[models.Asset]().
			WhereEq("workspace_id", workspaceID).
			WhereEq("id", assetID).
			WhereNull("deleted_at").
			First(ctx)
		if err != nil {
			return err
		}

		attachedCount, sceneCount, err := countAssetReferences(ctx, workspaceID, []uuid.UUID{asset.ID})
		if err != nil {
			return err
		}
		totalRefs := attachedCount + sceneCount

		if totalRefs > 0 && !force {
			return api.NewError(
				http.StatusConflict,
				"ASSET_ATTACHED",
				fmt.Sprintf("Aset ini masih terpasang pada %d konten. Konfirmasi penghapusan untuk melepaskan aset dari konten sekaligus menghapusnya.", totalRefs),
			)
		}

		now := date.Now(ctx).UTC()

		if attachedCount > 0 {
			if _, err := db.Table("content_assets").
				WhereEq("workspace_id", workspaceID).
				WhereEq("asset_id", asset.ID).
				Delete(ctx); err != nil {
				return fmt.Errorf("detaching asset before delete: %w", err)
			}
		}

		if sceneCount > 0 {
			if err := clearStoryboardSceneAssetRefs(ctx, workspaceID, []uuid.UUID{asset.ID}, now); err != nil {
				return err
			}
		}

		if _, err := db.Table("assets").
			WhereEq("workspace_id", workspaceID).
			WhereEq("id", asset.ID).
			WhereNull("deleted_at").
			Update(ctx, db.Values{
				"deleted_at": now,
				"updated_at": now,
			}); err != nil {
			return fmt.Errorf("soft-deleting asset: %w", err)
		}

		if err := RecordActivity(
			ctx,
			workspaceID,
			nil,
			actorID,
			"asset.deleted",
			fmt.Sprintf("Aset media \"%s\" dihapus permanen.", asset.Filename),
			map[string]any{
				"asset_id":       asset.ID.String(),
				"detached_count": totalRefs,
			},
		); err != nil {
			return err
		}

		used, err := WorkspaceStorageUsage(ctx, workspaceID)
		if err != nil {
			return err
		}

		objectKey = asset.ObjectKey
		newUsed = used
		return nil
	})
	if err != nil {
		return "", 0, err
	}

	return objectKey, newUsed, nil
}

func BulkAssetsAction(
	ctx context.Context,
	workspaceID uuid.UUID,
	actorID uuid.UUID,
	action string,
	assetIDs []uuid.UUID,
	folderID *uuid.UUID,
	force bool,
) (BulkAssetsResult, error) {
	seen := make(map[uuid.UUID]struct{}, len(assetIDs))
	uniqueIDs := make([]uuid.UUID, 0, len(assetIDs))
	for _, id := range assetIDs {
		if _, ok := seen[id]; !ok {
			seen[id] = struct{}{}
			uniqueIDs = append(uniqueIDs, id)
		}
	}

	if len(uniqueIDs) == 0 {
		used, err := WorkspaceStorageUsage(ctx, workspaceID)
		return BulkAssetsResult{UsedBytes: used}, err
	}

	var result BulkAssetsResult

	err := db.Transaction(ctx, func(ctx context.Context) error {
		targets, err := model.Query[models.Asset]().
			WhereEq("workspace_id", workspaceID).
			WhereNull("deleted_at").
			WhereIn("id", uniqueIDs).
			Get(ctx)
		if err != nil {
			return fmt.Errorf("loading bulk target assets: %w", err)
		}

		if len(targets) == 0 {
			used, err := WorkspaceStorageUsage(ctx, workspaceID)
			if err != nil {
				return err
			}
			result.UsedBytes = used
			return nil
		}

		validIDs := make([]uuid.UUID, 0, len(targets))
		for _, t := range targets {
			validIDs = append(validIDs, t.ID)
		}

		now := date.Now(ctx).UTC()

		switch action {
		case "move":
			var targetFolder any = nil
			if folderID != nil {
				if _, err := model.Query[models.MediaFolder]().
					WhereEq("workspace_id", workspaceID).
					WhereEq("id", *folderID).
					First(ctx); err != nil {
					return err
				}
				targetFolder = *folderID
			}

			affected, err := db.Table("assets").
				WhereEq("workspace_id", workspaceID).
				WhereNull("deleted_at").
				WhereIn("id", validIDs).
				Update(ctx, db.Values{
					"folder_id":  targetFolder,
					"updated_at": now,
				})
			if err != nil {
				return fmt.Errorf("bulk moving assets: %w", err)
			}
			result.Affected = int(affected)

			if err := RecordActivity(
				ctx,
				workspaceID,
				nil,
				actorID,
				"asset.bulk_moved",
				fmt.Sprintf("%d aset media dipindahkan.", result.Affected),
				map[string]any{"count": result.Affected},
			); err != nil {
				return err
			}

		case "trash":
			attachedCount, sceneCount, err := countAssetReferences(ctx, workspaceID, validIDs)
			if err != nil {
				return err
			}
			totalRefs := attachedCount + sceneCount
			if totalRefs > 0 && !force {
				return api.NewError(
					http.StatusConflict,
					"ASSET_ATTACHED",
					fmt.Sprintf("Sebagian aset yang dipilih masih digunakan pada %d referensi konten. Konfirmasi untuk memindahkannya ke sampah.", totalRefs),
				)
			}

			affected, err := db.Table("assets").
				WhereEq("workspace_id", workspaceID).
				WhereNull("deleted_at").
				WhereNull("trashed_at").
				WhereIn("id", validIDs).
				Update(ctx, db.Values{
					"trashed_at": now,
					"updated_at": now,
				})
			if err != nil {
				return fmt.Errorf("bulk trashing assets: %w", err)
			}
			result.Affected = int(affected)

			if result.Affected > 0 {
				if err := RecordActivity(
					ctx,
					workspaceID,
					nil,
					actorID,
					"asset.bulk_trashed",
					fmt.Sprintf("%d aset media dipindahkan ke sampah.", result.Affected),
					map[string]any{"count": result.Affected},
				); err != nil {
					return err
				}
			}

		case "restore":
			affected, err := db.Table("assets").
				WhereEq("workspace_id", workspaceID).
				WhereNull("deleted_at").
				WhereNotNull("trashed_at").
				WhereIn("id", validIDs).
				Update(ctx, db.Values{
					"trashed_at": nil,
					"updated_at": now,
				})
			if err != nil {
				return fmt.Errorf("bulk restoring assets: %w", err)
			}
			result.Affected = int(affected)

			if result.Affected > 0 {
				if err := RecordActivity(
					ctx,
					workspaceID,
					nil,
					actorID,
					"asset.bulk_restored",
					fmt.Sprintf("%d aset media dipulihkan dari sampah.", result.Affected),
					map[string]any{"count": result.Affected},
				); err != nil {
					return err
				}
			}

		case "delete":
			attachedCount, sceneCount, err := countAssetReferences(ctx, workspaceID, validIDs)
			if err != nil {
				return err
			}
			totalRefs := attachedCount + sceneCount
			if totalRefs > 0 && !force {
				return api.NewError(
					http.StatusConflict,
					"ASSET_ATTACHED",
					fmt.Sprintf("Sebagian aset yang dipilih masih digunakan pada %d referensi konten. Konfirmasi untuk melepaskan dan menghapus permanen.", totalRefs),
				)
			}

			if attachedCount > 0 {
				if _, err := db.Table("content_assets").
					WhereEq("workspace_id", workspaceID).
					WhereIn("asset_id", validIDs).
					Delete(ctx); err != nil {
					return fmt.Errorf("bulk detaching assets before delete: %w", err)
				}
			}
			if sceneCount > 0 {
				if err := clearStoryboardSceneAssetRefs(ctx, workspaceID, validIDs, now); err != nil {
					return err
				}
			}

			affected, err := db.Table("assets").
				WhereEq("workspace_id", workspaceID).
				WhereNull("deleted_at").
				WhereIn("id", validIDs).
				Update(ctx, db.Values{
					"deleted_at": now,
					"updated_at": now,
				})
			if err != nil {
				return fmt.Errorf("bulk soft-deleting assets: %w", err)
			}
			result.Affected = int(affected)

			keys := make([]string, 0, len(targets))
			for _, t := range targets {
				if t.ObjectKey != "" {
					keys = append(keys, t.ObjectKey)
				}
			}
			result.ObjectKeys = keys

			if result.Affected > 0 {
				if err := RecordActivity(
					ctx,
					workspaceID,
					nil,
					actorID,
					"asset.bulk_deleted",
					fmt.Sprintf("%d aset media dihapus permanen.", result.Affected),
					map[string]any{"count": result.Affected, "detached_count": totalRefs},
				); err != nil {
					return err
				}
			}

		default:
			return api.NewError(
				http.StatusUnprocessableEntity,
				"VALIDATION_ERROR",
				"Aksi massal media tidak valid.",
			)
		}

		used, err := WorkspaceStorageUsage(ctx, workspaceID)
		if err != nil {
			return err
		}
		result.UsedBytes = used
		return nil
	})
	if err != nil {
		return BulkAssetsResult{}, err
	}

	return result, nil
}

type assetUsageScanRow struct {
	ContentID  uuid.UUID            `json:"content_id"`
	Title      string               `json:"title"`
	Stage      models.ContentStage  `json:"stage"`
	Format     models.ContentFormat `json:"format"`
	AttachedAt time.Time            `json:"attached_at"`
}

func ListAssetUsages(ctx context.Context, workspaceID, assetID uuid.UUID) ([]models.AssetUsageContent, error) {
	attachRows, err := db.Table("content_assets as ca").
		JoinOn("contents as c", func(q *db.Query) *db.Query {
			return q.WhereColumn("c.id", "=", "ca.content_id").
				WhereColumn("c.workspace_id", "=", "ca.workspace_id")
		}).
		WhereEq("ca.workspace_id", workspaceID).
		WhereEq("ca.asset_id", assetID).
		Select(
			"c.id as content_id",
			"c.title as title",
			"c.stage as stage",
			"c.format as format",
			"ca.created_at as attached_at",
		).
		OrderByDesc("ca.created_at").
		Get[assetUsageScanRow](ctx)
	if err != nil {
		return nil, fmt.Errorf("loading asset attachment usages: %w", err)
	}

	sceneRows, err := db.Table("script_scenes as ss").
		Join("scripts as s", "s.id", "=", "ss.script_id").
		JoinOn("contents as c", func(q *db.Query) *db.Query {
			return q.WhereColumn("c.id", "=", "s.content_id").
				WhereColumn("c.workspace_id", "=", "s.workspace_id")
		}).
		WhereEq("s.workspace_id", workspaceID).
		WhereEq("ss.asset_id", assetID).
		Select(
			"c.id as content_id",
			"c.title as title",
			"c.stage as stage",
			"c.format as format",
			"ss.updated_at as attached_at",
		).
		OrderByDesc("ss.updated_at").
		Get[assetUsageScanRow](ctx)
	if err != nil {
		return nil, fmt.Errorf("loading asset storyboard usages: %w", err)
	}

	usages := make([]models.AssetUsageContent, 0, len(attachRows)+len(sceneRows))
	for _, row := range attachRows {
		usages = append(usages, models.AssetUsageContent{
			ContentID:  row.ContentID,
			Title:      row.Title,
			Stage:      row.Stage,
			Format:     row.Format,
			UsageType:  "attachment",
			AttachedAt: row.AttachedAt,
		})
	}

	seenStoryboard := make(map[uuid.UUID]struct{}, len(sceneRows))
	for _, row := range sceneRows {
		if _, dup := seenStoryboard[row.ContentID]; dup {
			continue
		}
		seenStoryboard[row.ContentID] = struct{}{}
		usages = append(usages, models.AssetUsageContent{
			ContentID:  row.ContentID,
			Title:      row.Title,
			Stage:      row.Stage,
			Format:     row.Format,
			UsageType:  "storyboard",
			AttachedAt: row.AttachedAt,
		})
	}

	return usages, nil
}

func AttachAssetToContent(
	ctx context.Context,
	workspaceID uuid.UUID,
	contentID uuid.UUID,
	assetID uuid.UUID,
	actorID uuid.UUID,
) (models.AssetListItem, bool, error) {
	var (
		item            models.AssetListItem
		alreadyAttached bool
	)

	err := db.Transaction(ctx, func(ctx context.Context) error {
		if _, err := model.Query[models.Content]().
			WhereEq("workspace_id", workspaceID).
			WhereEq("id", contentID).
			First(ctx); err != nil {
			return err
		}

		asset, err := model.Query[models.Asset]().
			WhereEq("workspace_id", workspaceID).
			WhereEq("id", assetID).
			WhereNull("deleted_at").
			WhereNull("trashed_at").
			First(ctx)
		if err != nil {
			return err
		}

		exists, err := db.Table("content_assets").
			WhereEq("workspace_id", workspaceID).
			WhereEq("content_id", contentID).
			WhereEq("asset_id", assetID).
			Exists(ctx)
		if err != nil {
			return fmt.Errorf("checking asset attachment: %w", err)
		}

		if exists {
			alreadyAttached = true
		} else {
			link := models.ContentAsset{
				WorkspaceID: workspaceID,
				ContentID:   contentID,
				AssetID:     assetID,
			}
			if err := model.Create(ctx, &link); err != nil {
				if db.IsUniqueViolation(err) {
					alreadyAttached = true
				} else {
					return fmt.Errorf("attaching asset to content: %w", err)
				}
			}
		}

		if !alreadyAttached {
			cid := contentID
			if err := RecordActivity(
				ctx,
				workspaceID,
				&cid,
				actorID,
				"asset.attached",
				fmt.Sprintf("Aset media \"%s\" dilampirkan ke konten.", asset.Filename),
				map[string]any{"asset_id": asset.ID.String()},
			); err != nil {
				return err
			}
		}

		loaded, err := LoadAssetItem(ctx, workspaceID, asset.ID)
		if err != nil {
			return err
		}
		item = loaded
		return nil
	})
	if err != nil {
		return models.AssetListItem{}, false, err
	}

	return item, alreadyAttached, nil
}

func DetachAssetFromContent(
	ctx context.Context,
	workspaceID uuid.UUID,
	contentID uuid.UUID,
	assetID uuid.UUID,
	actorID uuid.UUID,
) error {
	return db.Transaction(ctx, func(ctx context.Context) error {
		if _, err := model.Query[models.Content]().
			WhereEq("workspace_id", workspaceID).
			WhereEq("id", contentID).
			First(ctx); err != nil {
			return err
		}

		affected, err := db.Table("content_assets").
			WhereEq("workspace_id", workspaceID).
			WhereEq("content_id", contentID).
			WhereEq("asset_id", assetID).
			Delete(ctx)
		if err != nil {
			return fmt.Errorf("detaching asset from content: %w", err)
		}
		if affected == 0 {
			return api.NewError(
				http.StatusNotFound,
				"NOT_FOUND",
				"Lampiran aset pada konten tidak ditemukan.",
			)
		}

		cid := contentID
		return RecordActivity(
			ctx,
			workspaceID,
			&cid,
			actorID,
			"asset.detached",
			"Lampiran aset media dilepaskan dari konten.",
			map[string]any{"asset_id": assetID.String()},
		)
	})
}
