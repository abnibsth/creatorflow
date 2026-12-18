package actions

import (
	"context"
	"fmt"
	"net/http"
	"strings"
	"uuid"

	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/model"

	"app/models"
	"app/support/api"
)

func loadMediaFolderItem(ctx context.Context, workspaceID, folderID uuid.UUID) (models.MediaFolderListItem, error) {
	assetCountSub := db.Table("assets").
		SelectRaw("count(*)").
		WhereColumn("assets.workspace_id", "=", "media_folders.workspace_id").
		WhereColumn("assets.folder_id", "=", "media_folders.id").
		WhereNull("assets.deleted_at").
		WhereNull("assets.trashed_at")

	childCountSub := db.Table("media_folders as children").
		SelectRaw("count(*)").
		WhereColumn("children.workspace_id", "=", "media_folders.workspace_id").
		WhereColumn("children.parent_id", "=", "media_folders.id")

	return db.Table("media_folders").
		WhereEq("media_folders.workspace_id", workspaceID).
		WhereEq("media_folders.id", folderID).
		Select("media_folders.*").
		SelectSub(assetCountSub, "asset_count").
		SelectSub(childCountSub, "child_folder_count").
		First[models.MediaFolderListItem](ctx)
}

func ListMediaFolders(ctx context.Context, workspaceID uuid.UUID) ([]models.MediaFolderListItem, error) {
	assetCountSub := db.Table("assets").
		SelectRaw("count(*)").
		WhereColumn("assets.workspace_id", "=", "media_folders.workspace_id").
		WhereColumn("assets.folder_id", "=", "media_folders.id").
		WhereNull("assets.deleted_at").
		WhereNull("assets.trashed_at")

	childCountSub := db.Table("media_folders as children").
		SelectRaw("count(*)").
		WhereColumn("children.workspace_id", "=", "media_folders.workspace_id").
		WhereColumn("children.parent_id", "=", "media_folders.id")

	items, err := db.Table("media_folders").
		WhereEq("media_folders.workspace_id", workspaceID).
		Select("media_folders.*").
		SelectSub(assetCountSub, "asset_count").
		SelectSub(childCountSub, "child_folder_count").
		OrderByRaw("lower(media_folders.name) asc").
		OrderBy("media_folders.id").
		Get[models.MediaFolderListItem](ctx)
	if err != nil {
		return nil, fmt.Errorf("listing media folders: %w", err)
	}
	if items == nil {
		items = []models.MediaFolderListItem{}
	}

	return items, nil
}

func folderSiblingExists(
	ctx context.Context,
	workspaceID uuid.UUID,
	parentID *uuid.UUID,
	name string,
	excludeID *uuid.UUID,
) (bool, error) {
	q := db.Table("media_folders").
		WhereEq("workspace_id", workspaceID).
		WhereRaw("lower(name) = lower(?)", name)

	if parentID == nil {
		q = q.WhereNull("parent_id")
	} else {
		q = q.WhereEq("parent_id", *parentID)
	}

	if excludeID != nil {
		q = q.WhereNe("id", *excludeID)
	}

	return q.Exists(ctx)
}

func CreateMediaFolder(
	ctx context.Context,
	workspaceID uuid.UUID,
	actorID uuid.UUID,
	rawName string,
	parentID *uuid.UUID,
) (models.MediaFolderListItem, error) {
	name := strings.TrimSpace(rawName)
	if name == "" {
		return models.MediaFolderListItem{}, &api.Error{
			Status:  http.StatusUnprocessableEntity,
			Code:    "VALIDATION_ERROR",
			Message: "Nama folder wajib diisi.",
			Fields: map[string][]string{
				"name": {"Masukkan nama folder."},
			},
		}
	}
	if len([]rune(name)) > 120 {
		name = string([]rune(name)[:120])
	}

	var created models.MediaFolderListItem

	err := db.Transaction(ctx, func(ctx context.Context) error {
		if parentID != nil {
			if _, err := model.Query[models.MediaFolder]().
				WhereEq("workspace_id", workspaceID).
				WhereEq("id", *parentID).
				First(ctx); err != nil {
				return err
			}
		}

		exists, err := folderSiblingExists(ctx, workspaceID, parentID, name, nil)
		if err != nil {
			return fmt.Errorf("checking sibling folder name: %w", err)
		}
		if exists {
			return api.NewError(
				http.StatusConflict,
				"FOLDER_EXISTS",
				fmt.Sprintf("Folder bernama \"%s\" sudah ada di lokasi ini.", name),
			)
		}

		folder := models.MediaFolder{
			WorkspaceID: workspaceID,
			ParentID:    parentID,
			Name:        name,
			CreatedBy:   actorID,
		}
		if err := model.Create(ctx, &folder); err != nil {
			return fmt.Errorf("creating media folder: %w", err)
		}

		if err := RecordActivity(
			ctx,
			workspaceID,
			nil,
			actorID,
			"media_folder.created",
			fmt.Sprintf("Folder media \"%s\" dibuat.", folder.Name),
			map[string]any{"folder_id": folder.ID.String()},
		); err != nil {
			return err
		}

		created = models.MediaFolderListItem{
			MediaFolder:      folder,
			AssetCount:       0,
			ChildFolderCount: 0,
		}
		return nil
	})
	if err != nil {
		return models.MediaFolderListItem{}, err
	}

	return created, nil
}

func UpdateMediaFolder(
	ctx context.Context,
	workspaceID uuid.UUID,
	folderID uuid.UUID,
	actorID uuid.UUID,
	rawName *string,
	parentPresent bool,
	parentID *uuid.UUID,
) (models.MediaFolderListItem, error) {
	var updated models.MediaFolderListItem

	err := db.Transaction(ctx, func(ctx context.Context) error {
		folder, err := model.Query[models.MediaFolder]().
			WhereEq("workspace_id", workspaceID).
			WhereEq("id", folderID).
			First(ctx)
		if err != nil {
			return err
		}

		nextName := folder.Name
		if rawName != nil {
			trimmed := strings.TrimSpace(*rawName)
			if trimmed == "" {
				return &api.Error{
					Status:  http.StatusUnprocessableEntity,
					Code:    "VALIDATION_ERROR",
					Message: "Nama folder tidak boleh kosong.",
					Fields: map[string][]string{
						"name": {"Masukkan nama folder yang valid."},
					},
				}
			}
			if len([]rune(trimmed)) > 120 {
				trimmed = string([]rune(trimmed)[:120])
			}
			nextName = trimmed
		}

		nextParent := folder.ParentID
		if parentPresent {
			if parentID != nil {
				if *parentID == folder.ID {
					return api.NewError(
						http.StatusUnprocessableEntity,
						"INVALID_FOLDER_PARENT",
						"Folder tidak dapat dipindahkan ke dalam dirinya sendiri.",
					)
				}

				// Verify target parent belongs to workspace and does not form a cycle.
				cursor := parentID
				for depth := 0; cursor != nil; depth++ {
					if depth > 32 {
						return api.NewError(
							http.StatusUnprocessableEntity,
							"INVALID_FOLDER_PARENT",
							"Struktur folder terlalu dalam atau membentuk siklus.",
						)
					}
					if *cursor == folder.ID {
						return api.NewError(
							http.StatusUnprocessableEntity,
							"INVALID_FOLDER_PARENT",
							"Folder tidak dapat dipindahkan ke dalam subfolder miliknya sendiri.",
						)
					}
					ancestor, err := model.Query[models.MediaFolder]().
						WhereEq("workspace_id", workspaceID).
						WhereEq("id", *cursor).
						First(ctx)
					if err != nil {
						return err
					}
					cursor = ancestor.ParentID
				}
			}
			nextParent = parentID
		}

		exists, err := folderSiblingExists(ctx, workspaceID, nextParent, nextName, &folder.ID)
		if err != nil {
			return fmt.Errorf("checking sibling folder conflict: %w", err)
		}
		if exists {
			return api.NewError(
				http.StatusConflict,
				"FOLDER_EXISTS",
				fmt.Sprintf("Folder bernama \"%s\" sudah ada di lokasi tujuan.", nextName),
			)
		}

		now := date.Now(ctx).UTC()
		values := db.Values{
			"name":       nextName,
			"updated_at": now,
		}
		if parentPresent {
			if nextParent == nil {
				values["parent_id"] = nil
			} else {
				values["parent_id"] = *nextParent
			}
		}

		if _, err := db.Table("media_folders").
			WhereEq("workspace_id", workspaceID).
			WhereEq("id", folder.ID).
			Update(ctx, values); err != nil {
			return fmt.Errorf("updating media folder: %w", err)
		}

		if err := RecordActivity(
			ctx,
			workspaceID,
			nil,
			actorID,
			"media_folder.updated",
			fmt.Sprintf("Folder media diubah menjadi \"%s\".", nextName),
			map[string]any{"folder_id": folder.ID.String()},
		); err != nil {
			return err
		}

		loaded, err := loadMediaFolderItem(ctx, workspaceID, folder.ID)
		if err != nil {
			return err
		}
		updated = loaded
		return nil
	})
	if err != nil {
		return models.MediaFolderListItem{}, err
	}

	return updated, nil
}

// DeleteMediaFolder removes a folder safely without destroying any media assets
// or child folders: both child folders and contained assets are moved up to the
// deleted folder's parent (or workspace root).
func DeleteMediaFolder(
	ctx context.Context,
	workspaceID uuid.UUID,
	folderID uuid.UUID,
	actorID uuid.UUID,
) error {
	return db.Transaction(ctx, func(ctx context.Context) error {
		folder, err := model.Query[models.MediaFolder]().
			WhereEq("workspace_id", workspaceID).
			WhereEq("id", folderID).
			First(ctx)
		if err != nil {
			return err
		}

		now := date.Now(ctx).UTC()
		var fallbackParent any = nil
		if folder.ParentID != nil {
			fallbackParent = *folder.ParentID
		}

		if _, err := db.Table("assets").
			WhereEq("workspace_id", workspaceID).
			WhereEq("folder_id", folder.ID).
			Update(ctx, db.Values{
				"folder_id":  fallbackParent,
				"updated_at": now,
			}); err != nil {
			return fmt.Errorf("reparenting folder assets before folder delete: %w", err)
		}

		if _, err := db.Table("media_folders").
			WhereEq("workspace_id", workspaceID).
			WhereEq("parent_id", folder.ID).
			Update(ctx, db.Values{
				"parent_id":  fallbackParent,
				"updated_at": now,
			}); err != nil {
			return fmt.Errorf("reparenting child folders before folder delete: %w", err)
		}

		if _, err := db.Table("media_folders").
			WhereEq("workspace_id", workspaceID).
			WhereEq("id", folder.ID).
			Delete(ctx); err != nil {
			return fmt.Errorf("deleting media folder: %w", err)
		}

		return RecordActivity(
			ctx,
			workspaceID,
			nil,
			actorID,
			"media_folder.deleted",
			fmt.Sprintf("Folder media \"%s\" dihapus.", folder.Name),
			map[string]any{"folder_id": folder.ID.String()},
		)
	})
}
