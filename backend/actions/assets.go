package actions

import (
	"context"
	"crypto/rand"
	"fmt"
	"net/http"
	"strings"
	"uuid"

	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/model"
	"go.laravel.com/storage"
	"go.laravel.com/web"

	"app/models"
	"app/support/api"
)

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

func UploadAsset(
	ctx context.Context,
	workspaceID uuid.UUID,
	actorID uuid.UUID,
	upload *web.Upload,
	optionalContentID *uuid.UUID,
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

	safeFilename := models.SanitizeFilename(upload.Name, safeExt)
	dir := "workspaces/" + workspaceID.String()
	randomName := rand.Text() + "." + safeExt

	var (
		createdItem models.AssetListItem
		newUsed     int64
		storedKey   string
	)

	err := db.Transaction(ctx, func(ctx context.Context) error {
		if optionalContentID != nil {
			if _, err := model.Query[models.Content]().
				WhereEq("workspace_id", workspaceID).
				WhereEq("id", *optionalContentID).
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
			WorkspaceID: workspaceID,
			ObjectKey:   objectKey,
			Filename:    safeFilename,
			Mime:        sniffedMIME,
			Bytes:       upload.Size,
			CreatedBy:   actorID,
		}
		if err := model.Create(ctx, &asset); err != nil {
			return fmt.Errorf("creating asset record: %w", err)
		}

		attachedCount := 0
		if optionalContentID != nil {
			link := models.ContentAsset{
				WorkspaceID: workspaceID,
				ContentID:   *optionalContentID,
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
			optionalContentID,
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
			Kind:          models.AssetKindFromMIME(asset.Mime),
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

		attachedCount, err := db.Table("content_assets").
			WhereEq("workspace_id", workspaceID).
			WhereEq("asset_id", asset.ID).
			Count(ctx)
		if err != nil {
			return fmt.Errorf("counting asset attachments: %w", err)
		}

		if attachedCount > 0 && !force {
			return api.NewError(
				http.StatusConflict,
				"ASSET_ATTACHED",
				fmt.Sprintf("Aset ini masih terpasang pada %d konten. Konfirmasi penghapusan untuk melepaskan aset dari konten sekaligus menghapusnya.", attachedCount),
			)
		}

		if attachedCount > 0 {
			if _, err := db.Table("content_assets").
				WhereEq("workspace_id", workspaceID).
				WhereEq("asset_id", asset.ID).
				Delete(ctx); err != nil {
				return fmt.Errorf("detaching asset before delete: %w", err)
			}
		}

		now := date.Now(ctx).UTC()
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
			fmt.Sprintf("Aset media \"%s\" dihapus.", asset.Filename),
			map[string]any{
				"asset_id":       asset.ID.String(),
				"detached_count": attachedCount,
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
