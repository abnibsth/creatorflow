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

func RecordActivity(
	ctx context.Context,
	workspaceID uuid.UUID,
	contentID *uuid.UUID,
	actorID uuid.UUID,
	action string,
	summary string,
	metadata map[string]any,
) error {
	if metadata == nil {
		metadata = map[string]any{}
	}

	event := models.ActivityEvent{
		WorkspaceID: workspaceID,
		ContentID:   contentID,
		ActorID:     actorID,
		Action:      action,
		Summary:     summary,
		Metadata:    db.NewJSON(metadata),
		CreatedAt:   date.Now(ctx).UTC(),
	}

	if err := model.Create(ctx, &event); err != nil {
		return fmt.Errorf("recording activity event %s: %w", action, err)
	}

	return nil
}

// ConvertIdeaToContent converts an active idea into a single production content
// atomically and idempotently within the workspace...
func ConvertIdeaToContent(
	ctx context.Context,
	workspaceID uuid.UUID,
	ideaID uuid.UUID,
	actorID uuid.UUID,
) (models.Content, bool, error) {
	var (
		content          models.Content
		alreadyConverted bool
	)

	err := db.Transaction(ctx, func(ctx context.Context) error {
		idea, err := model.Query[models.Idea]().
			WhereEq("workspace_id", workspaceID).
			WhereEq("id", ideaID).
			First(ctx)
		if err != nil {
			return err
		}

		existing, err := model.Query[models.Content]().
			WhereEq("workspace_id", workspaceID).
			WhereEq("idea_id", idea.ID).
			First(ctx)
		if err == nil {
			content = existing
			alreadyConverted = true
			return nil
		}
		if !db.IsNotFound(err) {
			return fmt.Errorf("checking existing converted content: %w", err)
		}

		if idea.ArchivedAt != nil {
			return api.NewError(
				http.StatusConflict,
				"IDEA_ARCHIVED",
				"Ide yang diarsipkan harus dipulihkan terlebih dahulu sebelum dikonversi.",
			)
		}

		ideaRef := idea.ID
		transferredPlatforms := models.NormalizePlatforms([]string{string(idea.Platform)})
		category := idea.Category
		if category == "" {
			category = models.CategoryGeneral
		}
		priority := idea.Priority
		if priority == "" {
			priority = models.PriorityMedium
		}
		nextPos, err := NextContentPosition(ctx, workspaceID, models.StageDraft)
		if err != nil {
			return err
		}

		content = models.Content{
			WorkspaceID:        workspaceID,
			IdeaID:             &ideaRef,
			Title:              idea.Title,
			Category:           category,
			Format:             idea.Format,
			Stage:              models.StageDraft,
			Priority:           priority,
			Position:           nextPos,
			Tags:               db.NewJSON(models.NormalizeTags(idea.Tags.V)),
			Platforms:          db.NewJSON(transferredPlatforms),
			Notes:              combineIdeaNotesForContent(idea.Description, idea.Notes, idea.Platform, idea.EstimatedDuration),
			SourceReferenceURL: idea.ReferenceURL,
			Version:            1,
		}

		if err := model.Create(ctx, &content); err != nil {
			if db.IsUniqueViolation(err) {
				existing, lookupErr := model.Query[models.Content]().
					WhereEq("workspace_id", workspaceID).
					WhereEq("idea_id", idea.ID).
					First(ctx)
				if lookupErr == nil {
					content = existing
					alreadyConverted = true
					return nil
				}
			}

			return fmt.Errorf("creating content from idea: %w", err)
		}

		if idea.Hook != nil {
			if trimmedHook := strings.TrimSpace(*idea.Hook); trimmedHook != "" {
				initialScript := models.Script{
					WorkspaceID: workspaceID,
					ContentID:   content.ID,
					Hook:        trimmedHook,
					Body:        "",
					CTA:         "",
					Version:     1,
				}
				if err := model.Create(ctx, &initialScript); err != nil {
					return fmt.Errorf("seeding initial script hook from idea: %w", err)
				}
			}
		}

		contentID := content.ID
		return RecordActivity(
			ctx,
			workspaceID,
			&contentID,
			actorID,
			"idea.converted",
			fmt.Sprintf("Ide \"%s\" dikonversi menjadi konten produksi.", content.Title),
			map[string]any{
				"idea_id": idea.ID.String(),
				"stage":   string(content.Stage),
			},
		)
	})
	if err != nil {
		return models.Content{}, false, err
	}

	return content, alreadyConverted, nil
}

func NextContentPosition(
	ctx context.Context,
	workspaceID uuid.UUID,
	stage models.ContentStage,
) (int, error) {
	maxPos, err := db.Table("contents").
		WhereEq("workspace_id", workspaceID).
		WhereEq("stage", string(stage)).
		WhereNull("archived_at").
		Max[*int64](ctx, "position")
	if err != nil {
		return 0, fmt.Errorf("calculating next content position: %w", err)
	}
	if maxPos == nil {
		return 0, nil
	}
	return int(*maxPos) + 1, nil
}

type contentPositionRow struct {
	ID       uuid.UUID `json:"id"`
	Position int       `json:"position"`
}

func resequenceStageContents(
	ctx context.Context,
	workspaceID uuid.UUID,
	stage models.ContentStage,
	movedID uuid.UUID,
	targetPos *int,
) (int, error) {
	siblings, err := db.Table("contents").
		WhereEq("workspace_id", workspaceID).
		WhereEq("stage", string(stage)).
		WhereNull("archived_at").
		WhereNe("id", movedID).
		Select("id", "position").
		OrderBy("position").
		OrderByDesc("updated_at").
		OrderByDesc("id").
		Get[contentPositionRow](ctx)
	if err != nil {
		return 0, fmt.Errorf("loading stage sibling order: %w", err)
	}

	insertIdx := len(siblings)
	if targetPos != nil {
		insertIdx = *targetPos
		if insertIdx < 0 {
			insertIdx = 0
		}
		if insertIdx > len(siblings) {
			insertIdx = len(siblings)
		}
	}

	for idx, row := range siblings {
		desired := idx
		if idx >= insertIdx {
			desired = idx + 1
		}
		if row.Position == desired {
			continue
		}
		if _, err := db.Table("contents").
			WhereEq("id", row.ID).
			WhereEq("workspace_id", workspaceID).
			Update(ctx, db.Values{"position": desired}); err != nil {
			return 0, fmt.Errorf("updating sibling content position: %w", err)
		}
	}

	return insertIdx, nil
}

func TransitionContentStage(
	ctx context.Context,
	workspaceID uuid.UUID,
	contentID uuid.UUID,
	actorID uuid.UUID,
	targetStage models.ContentStage,
	expectedVersion int,
) (models.Content, error) {
	return TransitionContentStageAt(ctx, workspaceID, contentID, actorID, targetStage, nil, expectedVersion)
}

func TransitionContentStageAt(
	ctx context.Context,
	workspaceID uuid.UUID,
	contentID uuid.UUID,
	actorID uuid.UUID,
	targetStage models.ContentStage,
	targetPosition *int,
	expectedVersion int,
) (models.Content, error) {
	var updated models.Content

	err := db.Transaction(ctx, func(ctx context.Context) error {
		content, err := model.Query[models.Content]().
			WhereEq("workspace_id", workspaceID).
			WhereEq("id", contentID).
			First(ctx)
		if err != nil {
			return err
		}

		if content.ArchivedAt != nil {
			return api.NewError(
				http.StatusConflict,
				"CONTENT_ARCHIVED",
				"Konten yang diarsipkan harus dipulihkan sebelum mengubah status produksi.",
			)
		}

		if content.Version != expectedVersion {
			return api.NewError(
				http.StatusConflict,
				"VERSION_CONFLICT",
				"Konten sudah diubah di sesi lain. Muat ulang data terbaru lalu coba lagi.",
			)
		}

		if !models.CanTransitionStage(content.Stage, targetStage) {
			return api.NewError(
				http.StatusUnprocessableEntity,
				"INVALID_TRANSITION",
				fmt.Sprintf("Transisi status dari %s ke %s tidak diizinkan.", content.Stage, targetStage),
			)
		}

		newPos, err := resequenceStageContents(ctx, workspaceID, targetStage, content.ID, targetPosition)
		if err != nil {
			return err
		}

		now := date.Now(ctx).UTC()
		res, err := db.Exec(
			ctx,
			"update contents set stage = ?, position = ?, version = version + 1, updated_at = ? where id = ? and workspace_id = ? and version = ?",
			targetStage,
			newPos,
			now,
			content.ID,
			workspaceID,
			expectedVersion,
		)
		if err != nil {
			return fmt.Errorf("updating content stage: %w", err)
		}

		affected, err := res.RowsAffected()
		if err != nil {
			return fmt.Errorf("reading affected rows: %w", err)
		}
		if affected == 0 {
			return api.NewError(
				http.StatusConflict,
				"VERSION_CONFLICT",
				"Konten sudah diubah secara bersamaan. Muat ulang lalu coba lagi.",
			)
		}

		fromStage := content.Stage
		content.Stage = targetStage
		content.Position = newPos
		content.Version = expectedVersion + 1
		content.UpdatedAt = now
		updated = content

		cid := content.ID
		return RecordActivity(
			ctx,
			workspaceID,
			&cid,
			actorID,
			"content.stage_changed",
			fmt.Sprintf("Status konten diubah dari %s ke %s.", fromStage, targetStage),
			map[string]any{
				"from_stage": string(fromStage),
				"to_stage":   string(targetStage),
			},
		)
	})
	if err != nil {
		return models.Content{}, err
	}

	return updated, nil
}

func ReorderContent(
	ctx context.Context,
	workspaceID uuid.UUID,
	contentID uuid.UUID,
	actorID uuid.UUID,
	targetPosition int,
	expectedVersion int,
) (models.Content, error) {
	var updated models.Content

	err := db.Transaction(ctx, func(ctx context.Context) error {
		content, err := model.Query[models.Content]().
			WhereEq("workspace_id", workspaceID).
			WhereEq("id", contentID).
			First(ctx)
		if err != nil {
			return err
		}

		if content.ArchivedAt != nil {
			return api.NewError(
				http.StatusConflict,
				"CONTENT_ARCHIVED",
				"Konten yang diarsipkan harus dipulihkan sebelum mengubah urutan.",
			)
		}

		if content.Version != expectedVersion {
			return api.NewError(
				http.StatusConflict,
				"VERSION_CONFLICT",
				"Konten sudah diubah di sesi lain. Muat ulang data terbaru lalu coba lagi.",
			)
		}

		pos := targetPosition
		newPos, err := resequenceStageContents(ctx, workspaceID, content.Stage, content.ID, &pos)
		if err != nil {
			return err
		}

		now := date.Now(ctx).UTC()
		res, err := db.Exec(
			ctx,
			"update contents set position = ?, version = version + 1, updated_at = ? where id = ? and workspace_id = ? and version = ?",
			newPos,
			now,
			content.ID,
			workspaceID,
			expectedVersion,
		)
		if err != nil {
			return fmt.Errorf("reordering content: %w", err)
		}

		affected, err := res.RowsAffected()
		if err != nil {
			return fmt.Errorf("reading affected rows: %w", err)
		}
		if affected == 0 {
			return api.NewError(
				http.StatusConflict,
				"VERSION_CONFLICT",
				"Konten sudah diubah secara bersamaan. Muat ulang lalu coba lagi.",
			)
		}

		content.Position = newPos
		content.Version = expectedVersion + 1
		content.UpdatedAt = now
		updated = content
		return nil
	})
	if err != nil {
		return models.Content{}, err
	}

	_ = actorID
	return updated, nil
}

func ReopenContent(
	ctx context.Context,
	workspaceID uuid.UUID,
	contentID uuid.UUID,
	actorID uuid.UUID,
	expectedVersion int,
) (models.Content, error) {
	var updated models.Content

	err := db.Transaction(ctx, func(ctx context.Context) error {
		content, err := model.Query[models.Content]().
			WhereEq("workspace_id", workspaceID).
			WhereEq("id", contentID).
			First(ctx)
		if err != nil {
			return err
		}

		if content.ArchivedAt != nil {
			return api.NewError(
				http.StatusConflict,
				"CONTENT_ARCHIVED",
				"Pulihkan konten dari arsip terlebih dahulu.",
			)
		}

		if content.Stage != models.StageCompleted {
			return api.NewError(
				http.StatusUnprocessableEntity,
				"INVALID_TRANSITION",
				"Hanya konten berstatus completed yang dapat dibuka kembali.",
			)
		}

		if content.Version != expectedVersion {
			return api.NewError(
				http.StatusConflict,
				"VERSION_CONFLICT",
				"Konten sudah diubah di sesi lain. Muat ulang data terbaru lalu coba lagi.",
			)
		}

		now := date.Now(ctx).UTC()
		res, err := db.Exec(
			ctx,
			"update contents set stage = ?, version = version + 1, updated_at = ? where id = ? and workspace_id = ? and version = ?",
			models.StageReady,
			now,
			content.ID,
			workspaceID,
			expectedVersion,
		)
		if err != nil {
			return fmt.Errorf("reopening content: %w", err)
		}

		affected, err := res.RowsAffected()
		if err != nil {
			return fmt.Errorf("reading affected rows: %w", err)
		}
		if affected == 0 {
			return api.NewError(
				http.StatusConflict,
				"VERSION_CONFLICT",
				"Konten sudah diubah secara bersamaan. Muat ulang lalu coba lagi.",
			)
		}

		content.Stage = models.StageReady
		content.Version = expectedVersion + 1
		content.UpdatedAt = now
		updated = content

		cid := content.ID
		return RecordActivity(
			ctx,
			workspaceID,
			&cid,
			actorID,
			"content.reopened",
			"Konten dibuka kembali dari completed ke ready tanpa mengubah riwayat publikasi.",
			map[string]any{
				"from_stage": string(models.StageCompleted),
				"to_stage":   string(models.StageReady),
			},
		)
	})
	if err != nil {
		return models.Content{}, err
	}

	return updated, nil
}

type ScriptSceneInput struct {
	Title           string
	Narration       string
	Visual          string
	SFXNotes        string
	DurationSeconds *int
	AssetID         *uuid.UUID
}

type SaveScriptInput struct {
	Hook    string
	Body    string
	CTA     string
	Version int
	Scenes  []ScriptSceneInput
}

func SaveScript(
	ctx context.Context,
	workspaceID uuid.UUID,
	contentID uuid.UUID,
	actorID uuid.UUID,
	input SaveScriptInput,
) (models.ScriptDetail, error) {
	var detail models.ScriptDetail

	err := db.Transaction(ctx, func(ctx context.Context) error {
		_, err := model.Query[models.Content]().
			WhereEq("workspace_id", workspaceID).
			WhereEq("id", contentID).
			First(ctx)
		if err != nil {
			return err
		}

		now := date.Now(ctx).UTC()
		var script models.Script

		existing, err := model.Query[models.Script]().
			WhereEq("workspace_id", workspaceID).
			WhereEq("content_id", contentID).
			First(ctx)

		switch {
		case db.IsNotFound(err):
			if input.Version != 0 {
				return api.NewError(
					http.StatusConflict,
					"VERSION_CONFLICT",
					"Versi naskah tidak sesuai. Muat ulang halaman lalu simpan kembali.",
				)
			}

			script = models.Script{
				WorkspaceID: workspaceID,
				ContentID:   contentID,
				Hook:        input.Hook,
				Body:        input.Body,
				CTA:         input.CTA,
				Version:     1,
			}
			if err := model.Create(ctx, &script); err != nil {
				if db.IsUniqueViolation(err) {
					return api.NewError(
						http.StatusConflict,
						"VERSION_CONFLICT",
						"Naskah baru saja disimpan di sesi lain. Muat ulang lalu coba lagi.",
					)
				}

				return fmt.Errorf("creating script: %w", err)
			}

		case err != nil:
			return fmt.Errorf("loading script: %w", err)

		default:
			if existing.Version != input.Version {
				return api.NewError(
					http.StatusConflict,
					"VERSION_CONFLICT",
					"Naskah sudah diperbarui di sesi lain. Muat ulang sebelum menimpa perubahan.",
				)
			}

			res, err := db.Exec(
				ctx,
				"update scripts set hook = ?, body = ?, cta = ?, version = version + 1, updated_at = ? where id = ? and workspace_id = ? and version = ?",
				input.Hook,
				input.Body,
				input.CTA,
				now,
				existing.ID,
				workspaceID,
				input.Version,
			)
			if err != nil {
				return fmt.Errorf("updating script: %w", err)
			}
			affected, err := res.RowsAffected()
			if err != nil {
				return fmt.Errorf("reading script rows affected: %w", err)
			}
			if affected == 0 {
				return api.NewError(
					http.StatusConflict,
					"VERSION_CONFLICT",
					"Naskah diperbarui bersamaan. Muat ulang lalu coba lagi.",
				)
			}

			script = existing
			script.Hook = input.Hook
			script.Body = input.Body
			script.CTA = input.CTA
			script.Version = input.Version + 1
			script.UpdatedAt = now
		}

		// Validate that every scene asset_id belongs to this workspace and is not deleted.
		assetSet := make(map[uuid.UUID]struct{})
		var uniqueAssetIDs []uuid.UUID
		for _, sceneInput := range input.Scenes {
			if sceneInput.AssetID != nil {
				if _, seen := assetSet[*sceneInput.AssetID]; !seen {
					assetSet[*sceneInput.AssetID] = struct{}{}
					uniqueAssetIDs = append(uniqueAssetIDs, *sceneInput.AssetID)
				}
			}
		}
		if len(uniqueAssetIDs) > 0 {
			foundIDs, err := db.Table("assets").
				WhereEq("workspace_id", workspaceID).
				WhereNull("deleted_at").
				WhereIn("id", uniqueAssetIDs).
				Pluck[uuid.UUID](ctx, "id")
			if err != nil {
				return fmt.Errorf("validating scene assets: %w", err)
			}
			validSet := make(map[uuid.UUID]struct{}, len(foundIDs))
			for _, id := range foundIDs {
				validSet[id] = struct{}{}
			}
			for idx, sceneInput := range input.Scenes {
				if sceneInput.AssetID != nil {
					if _, ok := validSet[*sceneInput.AssetID]; !ok {
						return &api.Error{
							Status:  http.StatusUnprocessableEntity,
							Code:    "VALIDATION_ERROR",
							Message: "Aset media pada salah satu scene tidak ditemukan di workspace ini.",
							Fields: map[string][]string{
								fmt.Sprintf("scenes.%d.asset_id", idx): {"Aset media tidak ditemukan atau sudah dihapus."},
							},
						}
					}
				}
			}
		}

		if _, err := db.Exec(ctx, "delete from script_scenes where script_id = ?", script.ID); err != nil {
			return fmt.Errorf("clearing script scenes: %w", err)
		}

		scenes := make([]models.ScriptScene, 0, len(input.Scenes))
		for idx, sceneInput := range input.Scenes {
			scene := models.ScriptScene{
				ScriptID:        script.ID,
				Position:        idx + 1,
				Title:           strings.TrimSpace(sceneInput.Title),
				Narration:       sceneInput.Narration,
				Visual:          sceneInput.Visual,
				SFXNotes:        strings.TrimSpace(sceneInput.SFXNotes),
				DurationSeconds: sceneInput.DurationSeconds,
				AssetID:         sceneInput.AssetID,
			}
			if err := model.Create(ctx, &scene); err != nil {
				return fmt.Errorf("creating script scene %d: %w", idx+1, err)
			}
			scenes = append(scenes, scene)
		}

		cid := contentID
		if err := RecordActivity(
			ctx,
			workspaceID,
			&cid,
			actorID,
			"script.saved",
			fmt.Sprintf("Naskah disimpan (versi %d, %d scene).", script.Version, len(scenes)),
			map[string]any{
				"script_version": script.Version,
				"scene_count":    len(scenes),
			},
		); err != nil {
			return err
		}

		scriptID := script.ID
		updatedAt := script.UpdatedAt
		detail = models.ScriptDetail{
			ID:        &scriptID,
			ContentID: contentID,
			Hook:      script.Hook,
			Body:      script.Body,
			CTA:       script.CTA,
			Version:   script.Version,
			UpdatedAt: &updatedAt,
			Scenes:    scenes,
		}

		return nil
	})
	if err != nil {
		return models.ScriptDetail{}, err
	}

	return detail, nil
}

func LoadIdeaItem(ctx context.Context, workspaceID, ideaID uuid.UUID) (models.IdeaListItem, error) {
	convertedSub := db.Table("contents").
		Select("contents.id").
		WhereColumn("contents.workspace_id", "=", "ideas.workspace_id").
		WhereColumn("contents.idea_id", "=", "ideas.id").
		Limit(1)

	return db.Table("ideas").
		WhereEq("ideas.workspace_id", workspaceID).
		WhereEq("ideas.id", ideaID).
		Select("ideas.*").
		SelectSub(convertedSub, "converted_content_id").
		First[models.IdeaListItem](ctx)
}

func SelectContentListColumns(base *db.Query) *db.Query {
	checklistTotalSub := db.Table("checklist_items").
		SelectRaw("count(*)").
		WhereColumn("checklist_items.workspace_id", "=", "contents.workspace_id").
		WhereColumn("checklist_items.content_id", "=", "contents.id")

	checklistDoneSub := db.Table("checklist_items").
		SelectRaw("count(*)").
		WhereColumn("checklist_items.workspace_id", "=", "contents.workspace_id").
		WhereColumn("checklist_items.content_id", "=", "contents.id").
		WhereNotNull("checklist_items.completed_at")

	assetsCountSub := db.Table("content_assets").
		Join("assets", "assets.id", "=", "content_assets.asset_id").
		SelectRaw("count(*)").
		WhereColumn("content_assets.workspace_id", "=", "contents.workspace_id").
		WhereColumn("content_assets.content_id", "=", "contents.id").
		WhereColumn("assets.workspace_id", "=", "contents.workspace_id").
		WhereNull("assets.deleted_at")

	thumbnailAssetSub := db.Table("content_assets").
		Join("assets", "assets.id", "=", "content_assets.asset_id").
		Select("assets.id").
		WhereColumn("content_assets.workspace_id", "=", "contents.workspace_id").
		WhereColumn("content_assets.content_id", "=", "contents.id").
		WhereColumn("assets.workspace_id", "=", "contents.workspace_id").
		WhereNull("assets.deleted_at").
		WhereLike("assets.mime", "image/%", false).
		OrderByDesc("content_assets.created_at").
		OrderByDesc("assets.id").
		Limit(1)

	scriptDurationSub := db.Table("script_scenes").
		Join("scripts", "scripts.id", "=", "script_scenes.script_id").
		SelectRaw("coalesce(sum(script_scenes.duration_seconds), 0)").
		WhereColumn("scripts.workspace_id", "=", "contents.workspace_id").
		WhereColumn("scripts.content_id", "=", "contents.id").
		WhereNotNull("script_scenes.duration_seconds")

	return base.
		Select("contents.*").
		SelectSub(checklistTotalSub, "checklist_total").
		SelectSub(checklistDoneSub, "checklist_done").
		SelectSub(assetsCountSub, "assets_count").
		SelectSub(thumbnailAssetSub, "thumbnail_asset_id").
		SelectSub(scriptDurationSub, "script_duration_seconds")
}

func LoadContentItem(ctx context.Context, workspaceID, contentID uuid.UUID) (models.ContentListItem, error) {
	base := db.Table("contents").
		WhereEq("contents.workspace_id", workspaceID).
		WhereEq("contents.id", contentID)

	return SelectContentListColumns(base).First[models.ContentListItem](ctx)
}

func combineIdeaNotesForContent(
	description, notes *string,
	platform models.Platform,
	estimatedDuration *string,
) *string {
	var parts []string
	if description != nil {
		if trimmed := strings.TrimSpace(*description); trimmed != "" {
			parts = append(parts, trimmed)
		}
	}
	if notes != nil {
		if trimmed := strings.TrimSpace(*notes); trimmed != "" {
			parts = append(parts, trimmed)
		}
	}

	var metaNotes []string
	if platform == models.PlatformYouTube {
		metaNotes = append(metaNotes, "Target platform: YouTube")
	}
	if estimatedDuration != nil {
		if trimmed := strings.TrimSpace(*estimatedDuration); trimmed != "" {
			metaNotes = append(metaNotes, "Estimasi durasi: "+trimmed)
		}
	}
	if len(metaNotes) > 0 {
		parts = append(parts, strings.Join(metaNotes, " · "))
	}

	if len(parts) == 0 {
		return nil
	}

	joined := strings.Join(parts, "\n\n")
	return &joined
}
