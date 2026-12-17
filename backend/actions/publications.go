package actions

import (
	"context"
	"fmt"
	"net/http"
	"strings"
	"time"
	"uuid"

	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/model"

	"app/models"
	"app/support/api"
)

type CreatePublicationInput struct {
	Platform    models.Platform
	Caption     string
	Notes       *string
	ScheduledAt *time.Time
}

type UpdatePublicationInput struct {
	Caption         *string
	HasCaption      bool
	Notes           *string
	HasNotes        bool
	ScheduledAt     *time.Time
	HasScheduledAt  bool
	ExpectedVersion int
}

type SchedulePublicationInput struct {
	ScheduledAt     time.Time
	Caption         *string
	HasCaption      bool
	Notes           *string
	HasNotes        bool
	ExpectedVersion int
}

type PublishPublicationInput struct {
	PublishedURL    string
	PublishedAt     time.Time
	Caption         *string
	HasCaption      bool
	ExpectedVersion int
}

type CorrectPublicationInput struct {
	PublishedURL    *string
	HasPublishedURL bool
	PublishedAt     *time.Time
	HasPublishedAt  bool
	Caption         *string
	HasCaption      bool
	Reason          string
	ExpectedVersion int
}

// SyncContentCompletion derives content.stage between ready and completed based
// on non-canceled publications: completed requires at least one published row
// and zero unpublished active rows. Must be called inside a transaction.
func SyncContentCompletion(
	ctx context.Context,
	workspaceID uuid.UUID,
	contentID uuid.UUID,
	actorID uuid.UUID,
) (models.ContentStage, error) {
	content, err := model.Query[models.Content]().
		WhereEq("workspace_id", workspaceID).
		WhereEq("id", contentID).
		First(ctx)
	if err != nil {
		return "", err
	}
	if content.ArchivedAt != nil {
		return content.Stage, nil
	}

	totalActive, err := db.Table("publications").
		WhereEq("workspace_id", workspaceID).
		WhereEq("content_id", contentID).
		WhereNe("status", string(models.PubStatusCanceled)).
		Count(ctx)
	if err != nil {
		return "", fmt.Errorf("counting active publications: %w", err)
	}

	publishedCount, err := db.Table("publications").
		WhereEq("workspace_id", workspaceID).
		WhereEq("content_id", contentID).
		WhereEq("status", string(models.PubStatusPublished)).
		Count(ctx)
	if err != nil {
		return "", fmt.Errorf("counting published publications: %w", err)
	}

	now := date.Now(ctx).UTC()
	allPublished := publishedCount > 0 && publishedCount == totalActive

	switch {
	case allPublished && content.Stage == models.StageReady:
		if _, err := db.Table("contents").
			WhereEq("id", content.ID).
			WhereEq("workspace_id", workspaceID).
			Update(ctx, db.Values{
				"stage":      models.StageCompleted,
				"version":    db.Raw("version + ?", 1),
				"updated_at": now,
			}); err != nil {
			return "", fmt.Errorf("marking content completed: %w", err)
		}

		cid := content.ID
		if err := RecordActivity(
			ctx,
			workspaceID,
			&cid,
			actorID,
			"content.completed",
			"Seluruh publikasi aktif telah terbit; status konten otomatis menjadi selesai.",
			map[string]any{
				"from_stage":      string(models.StageReady),
				"to_stage":        string(models.StageCompleted),
				"published_count": publishedCount,
			},
		); err != nil {
			return "", err
		}

		return models.StageCompleted, nil

	case !allPublished && content.Stage == models.StageCompleted:
		if _, err := db.Table("contents").
			WhereEq("id", content.ID).
			WhereEq("workspace_id", workspaceID).
			Update(ctx, db.Values{
				"stage":      models.StageReady,
				"version":    db.Raw("version + ?", 1),
				"updated_at": now,
			}); err != nil {
			return "", fmt.Errorf("reopening content to ready: %w", err)
		}

		cid := content.ID
		if err := RecordActivity(
			ctx,
			workspaceID,
			&cid,
			actorID,
			"content.reopened",
			"Tahap konten dibuka kembali ke siap karena ada publikasi aktif yang belum terbit.",
			map[string]any{
				"from_stage": string(models.StageCompleted),
				"to_stage":   string(models.StageReady),
			},
		); err != nil {
			return "", err
		}

		return models.StageReady, nil
	}

	return content.Stage, nil
}

func CreatePublication(
	ctx context.Context,
	workspaceID uuid.UUID,
	contentID uuid.UUID,
	actorID uuid.UUID,
	input CreatePublicationInput,
) (models.PublicationView, models.ContentStage, error) {
	var (
		created      models.PublicationView
		contentStage models.ContentStage
	)

	err := db.Transaction(ctx, func(ctx context.Context) error {
		content, err := db.Table("contents").
			WhereEq("workspace_id", workspaceID).
			WhereEq("id", contentID).
			LockForUpdate().
			First[models.Content](ctx)
		if err != nil {
			return err
		}

		if content.ArchivedAt != nil {
			return api.NewError(
				http.StatusConflict,
				"CONTENT_ARCHIVED",
				"Pulihkan konten dari arsip terlebih dahulu sebelum membuat publikasi.",
			)
		}

		now := date.Now(ctx).UTC()
		status := models.PubStatusDraft
		var scheduledAt *time.Time

		if input.ScheduledAt != nil {
			if content.Stage != models.StageReady && content.Stage != models.StageCompleted {
				return api.NewError(
					http.StatusUnprocessableEntity,
					"CONTENT_NOT_READY",
					"Konten harus berada di tahap Siap sebelum dapat dijadwalkan untuk publikasi.",
				)
			}

			ts := input.ScheduledAt.UTC()
			if !ts.After(now) {
				return &api.Error{
					Status:  http.StatusUnprocessableEntity,
					Code:    "VALIDATION_ERROR",
					Message: "Data yang dikirim tidak valid.",
					Fields: map[string][]string{
						"scheduled_at": {"Waktu jadwal publikasi harus berada di masa mendatang."},
					},
				}
			}

			dupCount, err := db.Table("publications").
				WhereEq("workspace_id", workspaceID).
				WhereEq("content_id", contentID).
				WhereEq("platform", string(input.Platform)).
				WhereEq("status", string(models.PubStatusScheduled)).
				Count(ctx)
			if err != nil {
				return fmt.Errorf("checking duplicate scheduled publication: %w", err)
			}
			if dupCount > 0 {
				return api.NewError(
					http.StatusConflict,
					"DUPLICATE_SCHEDULE",
					fmt.Sprintf("Konten ini sudah memiliki jadwal aktif untuk %s. Ubah jadwal yang ada atau batalkan terlebih dahulu.", platformLabelID(input.Platform)),
				)
			}

			status = models.PubStatusScheduled
			scheduledAt = &ts
		}

		pub := models.Publication{
			WorkspaceID: workspaceID,
			ContentID:   contentID,
			Platform:    input.Platform,
			Caption:     input.Caption,
			Notes:       trimOptionalPublicationNotes(input.Notes),
			Status:      status,
			ScheduledAt: scheduledAt,
			Version:     1,
		}
		if err := model.Create(ctx, &pub); err != nil {
			return fmt.Errorf("creating publication: %w", err)
		}

		actionName := "publication.created"
		summary := fmt.Sprintf("Draf publikasi untuk %s ditambahkan.", platformLabelID(pub.Platform))
		meta := map[string]any{
			"publication_id": pub.ID.String(),
			"platform":       string(pub.Platform),
			"status":         string(pub.Status),
		}
		if scheduledAt != nil {
			actionName = "publication.scheduled"
			summary = fmt.Sprintf("Publikasi %s dijadwalkan.", platformLabelID(pub.Platform))
			meta["scheduled_at"] = scheduledAt.Format(time.RFC3339)
		}

		cid := contentID
		if err := RecordActivity(ctx, workspaceID, &cid, actorID, actionName, summary, meta); err != nil {
			return err
		}

		stage, err := SyncContentCompletion(ctx, workspaceID, contentID, actorID)
		if err != nil {
			return err
		}

		contentStage = stage
		created = models.NewPublicationView(pub, now)
		return nil
	})
	if err != nil {
		return models.PublicationView{}, "", err
	}

	return created, contentStage, nil
}

func UpdatePublication(
	ctx context.Context,
	workspaceID uuid.UUID,
	publicationID uuid.UUID,
	actorID uuid.UUID,
	input UpdatePublicationInput,
) (models.PublicationView, models.ContentStage, error) {
	var (
		updated      models.PublicationView
		contentStage models.ContentStage
	)

	err := db.Transaction(ctx, func(ctx context.Context) error {
		pub, err := model.Query[models.Publication]().
			WhereEq("workspace_id", workspaceID).
			WhereEq("id", publicationID).
			First(ctx)
		if err != nil {
			return err
		}

		if pub.Status == models.PubStatusPublished {
			return api.NewError(
				http.StatusConflict,
				"PUBLICATION_PUBLISHED",
				"Publikasi yang sudah terbit bersifat permanen. Gunakan koreksi metadata teraudit untuk mengubah catatan.",
			)
		}
		if pub.Status == models.PubStatusCanceled {
			return api.NewError(
				http.StatusConflict,
				"PUBLICATION_CANCELED",
				"Publikasi yang sudah dibatalkan tidak dapat diubah.",
			)
		}
		if pub.Version != input.ExpectedVersion {
			return api.NewError(
				http.StatusConflict,
				"VERSION_CONFLICT",
				"Publikasi sudah diubah di sesi lain. Muat ulang data terbaru lalu coba lagi.",
			)
		}

		content, err := db.Table("contents").
			WhereEq("workspace_id", workspaceID).
			WhereEq("id", pub.ContentID).
			LockForUpdate().
			First[models.Content](ctx)
		if err != nil {
			return err
		}
		if content.ArchivedAt != nil {
			return api.NewError(
				http.StatusConflict,
				"CONTENT_ARCHIVED",
				"Pulihkan konten dari arsip terlebih dahulu sebelum mengubah publikasi.",
			)
		}

		now := date.Now(ctx).UTC()
		values := db.Values{
			"version":    db.Raw("version + ?", 1),
			"updated_at": now,
		}

		nextStatus := pub.Status
		nextScheduledAt := pub.ScheduledAt
		nextCaption := pub.Caption
		nextNotes := pub.Notes
		rescheduled := false

		if input.HasCaption && input.Caption != nil {
			values["caption"] = *input.Caption
			nextCaption = *input.Caption
		}
		if input.HasNotes {
			trimmedNotes := trimOptionalPublicationNotes(input.Notes)
			values["notes"] = trimmedNotes
			nextNotes = trimmedNotes
		}

		if input.HasScheduledAt {
			if input.ScheduledAt == nil {
				if pub.Status == models.PubStatusScheduled {
					return &api.Error{
						Status:  http.StatusUnprocessableEntity,
						Code:    "VALIDATION_ERROR",
						Message: "Data yang dikirim tidak valid.",
						Fields: map[string][]string{
							"scheduled_at": {"Publikasi terjadwal memerlukan waktu jadwal. Batalkan publikasi bila ingin membatalkan jadwal."},
						},
					}
				}
				values["scheduled_at"] = nil
				nextScheduledAt = nil
			} else {
				if content.Stage != models.StageReady && content.Stage != models.StageCompleted {
					return api.NewError(
						http.StatusUnprocessableEntity,
						"CONTENT_NOT_READY",
						"Konten harus berada di tahap Siap sebelum menjadwalkan publikasi.",
					)
				}
				ts := input.ScheduledAt.UTC()
				if !ts.After(now) {
					return &api.Error{
						Status:  http.StatusUnprocessableEntity,
						Code:    "VALIDATION_ERROR",
						Message: "Data yang dikirim tidak valid.",
						Fields: map[string][]string{
							"scheduled_at": {"Waktu jadwal publikasi harus berada di masa mendatang."},
						},
					}
				}
				if pub.Status != models.PubStatusScheduled {
					dupCount, err := db.Table("publications").
						WhereEq("workspace_id", workspaceID).
						WhereEq("content_id", pub.ContentID).
						WhereEq("platform", string(pub.Platform)).
						WhereEq("status", string(models.PubStatusScheduled)).
						WhereNe("id", pub.ID).
						Count(ctx)
					if err != nil {
						return fmt.Errorf("checking duplicate scheduled publication: %w", err)
					}
					if dupCount > 0 {
						return api.NewError(
							http.StatusConflict,
							"DUPLICATE_SCHEDULE",
							fmt.Sprintf("Konten ini sudah memiliki jadwal aktif untuk %s. Ubah jadwal yang ada atau batalkan terlebih dahulu.", platformLabelID(pub.Platform)),
						)
					}
				}
				values["scheduled_at"] = ts
				values["status"] = models.PubStatusScheduled
				nextStatus = models.PubStatusScheduled
				nextScheduledAt = &ts
				rescheduled = true
			}
		}

		affected, err := db.Table("publications").
			WhereEq("id", pub.ID).
			WhereEq("workspace_id", workspaceID).
			WhereEq("version", input.ExpectedVersion).
			Update(ctx, values)
		if err != nil {
			return fmt.Errorf("updating publication: %w", err)
		}
		if affected == 0 {
			return api.NewError(
				http.StatusConflict,
				"VERSION_CONFLICT",
				"Publikasi diubah secara bersamaan. Muat ulang lalu coba lagi.",
			)
		}

		pub.Caption = nextCaption
		pub.Notes = nextNotes
		pub.Status = nextStatus
		pub.ScheduledAt = nextScheduledAt
		pub.Version = input.ExpectedVersion + 1
		pub.UpdatedAt = now

		actionName := "publication.updated"
		summary := fmt.Sprintf("Catatan publikasi %s diperbarui.", platformLabelID(pub.Platform))
		meta := map[string]any{
			"publication_id": pub.ID.String(),
			"platform":       string(pub.Platform),
		}
		if rescheduled && nextScheduledAt != nil {
			actionName = "publication.rescheduled"
			summary = fmt.Sprintf("Jadwal publikasi %s diubah.", platformLabelID(pub.Platform))
			meta["scheduled_at"] = nextScheduledAt.Format(time.RFC3339)
		}

		cid := pub.ContentID
		if err := RecordActivity(ctx, workspaceID, &cid, actorID, actionName, summary, meta); err != nil {
			return err
		}

		stage, err := SyncContentCompletion(ctx, workspaceID, pub.ContentID, actorID)
		if err != nil {
			return err
		}

		contentStage = stage
		updated = models.NewPublicationView(pub, now)
		return nil
	})
	if err != nil {
		return models.PublicationView{}, "", err
	}

	return updated, contentStage, nil
}

func SchedulePublication(
	ctx context.Context,
	workspaceID uuid.UUID,
	publicationID uuid.UUID,
	actorID uuid.UUID,
	input SchedulePublicationInput,
) (models.PublicationView, models.ContentStage, error) {
	ts := input.ScheduledAt.UTC()
	return UpdatePublication(ctx, workspaceID, publicationID, actorID, UpdatePublicationInput{
		Caption:         input.Caption,
		HasCaption:      input.HasCaption,
		Notes:           input.Notes,
		HasNotes:        input.HasNotes,
		ScheduledAt:     &ts,
		HasScheduledAt:  true,
		ExpectedVersion: input.ExpectedVersion,
	})
}

func BatchSchedulePublications(
	ctx context.Context,
	workspaceID uuid.UUID,
	contentID uuid.UUID,
	actorID uuid.UUID,
	inputs []CreatePublicationInput,
) ([]models.PublicationView, models.ContentStage, error) {
	var (
		created      []models.PublicationView
		contentStage models.ContentStage
	)

	err := db.Transaction(ctx, func(ctx context.Context) error {
		content, err := db.Table("contents").
			WhereEq("workspace_id", workspaceID).
			WhereEq("id", contentID).
			LockForUpdate().
			First[models.Content](ctx)
		if err != nil {
			return err
		}

		if content.ArchivedAt != nil {
			return api.NewError(
				http.StatusConflict,
				"CONTENT_ARCHIVED",
				"Pulihkan konten dari arsip terlebih dahulu sebelum menjadwalkan publikasi.",
			)
		}
		if content.Stage != models.StageReady && content.Stage != models.StageCompleted {
			return api.NewError(
				http.StatusUnprocessableEntity,
				"CONTENT_NOT_READY",
				"Konten harus berada di tahap Siap sebelum dapat dijadwalkan untuk publikasi.",
			)
		}

		now := date.Now(ctx).UTC()
		seenPlatforms := make(map[models.Platform]struct{}, len(inputs))
		for idx, item := range inputs {
			if _, dup := seenPlatforms[item.Platform]; dup {
				return &api.Error{
					Status:  http.StatusUnprocessableEntity,
					Code:    "VALIDATION_ERROR",
					Message: fmt.Sprintf("Platform %s dipilih lebih dari satu kali dalam satu permintaan.", platformLabelID(item.Platform)),
					Fields: map[string][]string{
						fmt.Sprintf("items.%d.platform", idx): {"Platform tidak boleh duplikat dalam satu penjadwalan."},
					},
				}
			}
			seenPlatforms[item.Platform] = struct{}{}

			if item.ScheduledAt == nil || !item.ScheduledAt.UTC().After(now) {
				return &api.Error{
					Status:  http.StatusUnprocessableEntity,
					Code:    "VALIDATION_ERROR",
					Message: fmt.Sprintf("Waktu jadwal untuk %s harus berada di masa mendatang.", platformLabelID(item.Platform)),
					Fields: map[string][]string{
						fmt.Sprintf("items.%d.scheduled_at", idx): {"Waktu jadwal publikasi harus berada di masa mendatang."},
					},
				}
			}
		}

		existingPlatforms, err := db.Table("publications").
			WhereEq("workspace_id", workspaceID).
			WhereEq("content_id", contentID).
			WhereEq("status", string(models.PubStatusScheduled)).
			Pluck[string](ctx, "platform")
		if err != nil {
			return fmt.Errorf("checking existing scheduled platforms: %w", err)
		}

		existingSet := make(map[string]struct{}, len(existingPlatforms))
		for _, p := range existingPlatforms {
			existingSet[p] = struct{}{}
		}

		for _, item := range inputs {
			if _, exists := existingSet[string(item.Platform)]; exists {
				return api.NewError(
					http.StatusConflict,
					"DUPLICATE_SCHEDULE",
					fmt.Sprintf("Konten ini sudah memiliki jadwal aktif untuk %s. Ubah jadwal yang ada atau batalkan terlebih dahulu.", platformLabelID(item.Platform)),
				)
			}
		}

		created = make([]models.PublicationView, 0, len(inputs))
		cid := contentID
		for _, item := range inputs {
			ts := item.ScheduledAt.UTC()
			pub := models.Publication{
				WorkspaceID: workspaceID,
				ContentID:   contentID,
				Platform:    item.Platform,
				Caption:     item.Caption,
				Notes:       trimOptionalPublicationNotes(item.Notes),
				Status:      models.PubStatusScheduled,
				ScheduledAt: &ts,
				Version:     1,
			}
			if err := model.Create(ctx, &pub); err != nil {
				return fmt.Errorf("creating batch publication for %s: %w", item.Platform, err)
			}

			if err := RecordActivity(
				ctx,
				workspaceID,
				&cid,
				actorID,
				"publication.scheduled",
				fmt.Sprintf("Publikasi %s dijadwalkan.", platformLabelID(pub.Platform)),
				map[string]any{
					"publication_id": pub.ID.String(),
					"platform":       string(pub.Platform),
					"scheduled_at":   ts.Format(time.RFC3339),
				},
			); err != nil {
				return err
			}

			created = append(created, models.NewPublicationView(pub, now))
		}

		stage, err := SyncContentCompletion(ctx, workspaceID, contentID, actorID)
		if err != nil {
			return err
		}
		contentStage = stage
		return nil
	})
	if err != nil {
		return nil, "", err
	}

	return created, contentStage, nil
}

func trimOptionalPublicationNotes(v *string) *string {
	if v == nil {
		return nil
	}
	trimmed := strings.TrimSpace(*v)
	if trimmed == "" {
		return nil
	}
	return &trimmed
}

func PublishPublication(
	ctx context.Context,
	workspaceID uuid.UUID,
	publicationID uuid.UUID,
	actorID uuid.UUID,
	input PublishPublicationInput,
) (models.PublicationView, models.ContentStage, error) {
	var (
		published    models.PublicationView
		contentStage models.ContentStage
	)

	err := db.Transaction(ctx, func(ctx context.Context) error {
		pub, err := model.Query[models.Publication]().
			WhereEq("workspace_id", workspaceID).
			WhereEq("id", publicationID).
			First(ctx)
		if err != nil {
			return err
		}

		if pub.Status == models.PubStatusPublished {
			return api.NewError(
				http.StatusConflict,
				"ALREADY_PUBLISHED",
				"Publikasi ini sudah tercatat terbit.",
			)
		}
		if pub.Status == models.PubStatusCanceled {
			return api.NewError(
				http.StatusConflict,
				"PUBLICATION_CANCELED",
				"Publikasi yang dibatalkan tidak dapat ditandai terbit.",
			)
		}
		if pub.Version != input.ExpectedVersion {
			return api.NewError(
				http.StatusConflict,
				"VERSION_CONFLICT",
				"Publikasi sudah diubah di sesi lain. Muat ulang data terbaru lalu coba lagi.",
			)
		}

		content, err := db.Table("contents").
			WhereEq("workspace_id", workspaceID).
			WhereEq("id", pub.ContentID).
			LockForUpdate().
			First[models.Content](ctx)
		if err != nil {
			return err
		}
		if content.ArchivedAt != nil {
			return api.NewError(
				http.StatusConflict,
				"CONTENT_ARCHIVED",
				"Pulihkan konten dari arsip terlebih dahulu sebelum mencatat publikasi terbit.",
			)
		}
		if content.Stage != models.StageReady && content.Stage != models.StageCompleted {
			return api.NewError(
				http.StatusUnprocessableEntity,
				"CONTENT_NOT_READY",
				"Konten harus berada di tahap Siap atau Selesai untuk mencatat publikasi manual.",
			)
		}

		now := date.Now(ctx).UTC()
		publishedAt := input.PublishedAt.UTC()
		if publishedAt.After(now) {
			return &api.Error{
				Status:  http.StatusUnprocessableEntity,
				Code:    "VALIDATION_ERROR",
				Message: "Data yang dikirim tidak valid.",
				Fields: map[string][]string{
					"published_at": {"Waktu terbit aktual tidak boleh berada di masa mendatang."},
				},
			}
		}

		trimmedURL := strings.TrimSpace(input.PublishedURL)
		values := db.Values{
			"status":        models.PubStatusPublished,
			"published_url": trimmedURL,
			"published_at":  publishedAt,
			"version":       db.Raw("version + ?", 1),
			"updated_at":    now,
		}
		nextCaption := pub.Caption
		if input.HasCaption && input.Caption != nil {
			values["caption"] = *input.Caption
			nextCaption = *input.Caption
		}

		affected, err := db.Table("publications").
			WhereEq("id", pub.ID).
			WhereEq("workspace_id", workspaceID).
			WhereEq("version", input.ExpectedVersion).
			Update(ctx, values)
		if err != nil {
			return fmt.Errorf("recording manual publication: %w", err)
		}
		if affected == 0 {
			return api.NewError(
				http.StatusConflict,
				"VERSION_CONFLICT",
				"Publikasi diubah secara bersamaan. Muat ulang lalu coba lagi.",
			)
		}

		pub.Status = models.PubStatusPublished
		pub.PublishedURL = &trimmedURL
		pub.PublishedAt = &publishedAt
		pub.Caption = nextCaption
		pub.Version = input.ExpectedVersion + 1
		pub.UpdatedAt = now

		cid := pub.ContentID
		if err := RecordActivity(
			ctx,
			workspaceID,
			&cid,
			actorID,
			"publication.published",
			fmt.Sprintf("Publikasi manual di %s dikonfirmasi terbit.", platformLabelID(pub.Platform)),
			map[string]any{
				"publication_id": pub.ID.String(),
				"platform":       string(pub.Platform),
				"published_url":  trimmedURL,
				"published_at":   publishedAt.Format(time.RFC3339),
			},
		); err != nil {
			return err
		}

		stage, err := SyncContentCompletion(ctx, workspaceID, pub.ContentID, actorID)
		if err != nil {
			return err
		}

		contentStage = stage
		published = models.NewPublicationView(pub, now)
		return nil
	})
	if err != nil {
		return models.PublicationView{}, "", err
	}

	return published, contentStage, nil
}

func CancelPublication(
	ctx context.Context,
	workspaceID uuid.UUID,
	publicationID uuid.UUID,
	actorID uuid.UUID,
	expectedVersion int,
) (models.PublicationView, models.ContentStage, error) {
	var (
		canceled     models.PublicationView
		contentStage models.ContentStage
	)

	err := db.Transaction(ctx, func(ctx context.Context) error {
		pub, err := model.Query[models.Publication]().
			WhereEq("workspace_id", workspaceID).
			WhereEq("id", publicationID).
			First(ctx)
		if err != nil {
			return err
		}

		if pub.Status == models.PubStatusPublished {
			return api.NewError(
				http.StatusConflict,
				"PUBLICATION_PUBLISHED",
				"Publikasi yang sudah terbit tidak dapat dibatalkan.",
			)
		}
		if pub.Version != expectedVersion {
			return api.NewError(
				http.StatusConflict,
				"VERSION_CONFLICT",
				"Publikasi sudah diubah di sesi lain. Muat ulang data terbaru lalu coba lagi.",
			)
		}

		now := date.Now(ctx).UTC()
		if pub.Status != models.PubStatusCanceled {
			affected, err := db.Table("publications").
				WhereEq("id", pub.ID).
				WhereEq("workspace_id", workspaceID).
				WhereEq("version", expectedVersion).
				Update(ctx, db.Values{
					"status":     models.PubStatusCanceled,
					"version":    db.Raw("version + ?", 1),
					"updated_at": now,
				})
			if err != nil {
				return fmt.Errorf("canceling publication: %w", err)
			}
			if affected == 0 {
				return api.NewError(
					http.StatusConflict,
					"VERSION_CONFLICT",
					"Publikasi diubah secara bersamaan. Muat ulang lalu coba lagi.",
				)
			}

			pub.Status = models.PubStatusCanceled
			pub.Version = expectedVersion + 1
			pub.UpdatedAt = now

			cid := pub.ContentID
			if err := RecordActivity(
				ctx,
				workspaceID,
				&cid,
				actorID,
				"publication.canceled",
				fmt.Sprintf("Jadwal publikasi %s dibatalkan.", platformLabelID(pub.Platform)),
				map[string]any{
					"publication_id": pub.ID.String(),
					"platform":       string(pub.Platform),
				},
			); err != nil {
				return err
			}
		}

		stage, err := SyncContentCompletion(ctx, workspaceID, pub.ContentID, actorID)
		if err != nil {
			return err
		}

		contentStage = stage
		canceled = models.NewPublicationView(pub, now)
		return nil
	})
	if err != nil {
		return models.PublicationView{}, "", err
	}

	return canceled, contentStage, nil
}

func CorrectPublication(
	ctx context.Context,
	workspaceID uuid.UUID,
	publicationID uuid.UUID,
	actorID uuid.UUID,
	input CorrectPublicationInput,
) (models.PublicationView, error) {
	var corrected models.PublicationView

	err := db.Transaction(ctx, func(ctx context.Context) error {
		pub, err := model.Query[models.Publication]().
			WhereEq("workspace_id", workspaceID).
			WhereEq("id", publicationID).
			First(ctx)
		if err != nil {
			return err
		}

		if pub.Status != models.PubStatusPublished {
			return api.NewError(
				http.StatusUnprocessableEntity,
				"NOT_PUBLISHED",
				"Koreksi metadata hanya berlaku untuk publikasi yang sudah terbit.",
			)
		}
		if pub.Version != input.ExpectedVersion {
			return api.NewError(
				http.StatusConflict,
				"VERSION_CONFLICT",
				"Publikasi sudah diubah di sesi lain. Muat ulang data terbaru lalu coba lagi.",
			)
		}

		now := date.Now(ctx).UTC()
		values := db.Values{
			"version":    db.Raw("version + ?", 1),
			"updated_at": now,
		}

		changes := map[string]any{}
		if input.HasPublishedURL && input.PublishedURL != nil {
			trimmed := strings.TrimSpace(*input.PublishedURL)
			var prev string
			if pub.PublishedURL != nil {
				prev = *pub.PublishedURL
			}
			changes["published_url"] = map[string]string{"before": prev, "after": trimmed}
			values["published_url"] = trimmed
			pub.PublishedURL = &trimmed
		}
		if input.HasPublishedAt && input.PublishedAt != nil {
			ts := input.PublishedAt.UTC()
			if ts.After(now) {
				return &api.Error{
					Status:  http.StatusUnprocessableEntity,
					Code:    "VALIDATION_ERROR",
					Message: "Data yang dikirim tidak valid.",
					Fields: map[string][]string{
						"published_at": {"Waktu terbit aktual tidak boleh berada di masa mendatang."},
					},
				}
			}
			var prev string
			if pub.PublishedAt != nil {
				prev = pub.PublishedAt.UTC().Format(time.RFC3339)
			}
			changes["published_at"] = map[string]string{"before": prev, "after": ts.Format(time.RFC3339)}
			values["published_at"] = ts
			pub.PublishedAt = &ts
		}
		if input.HasCaption && input.Caption != nil {
			changes["caption_updated"] = true
			values["caption"] = *input.Caption
			pub.Caption = *input.Caption
		}

		if len(changes) == 0 {
			return &api.Error{
				Status:  http.StatusUnprocessableEntity,
				Code:    "VALIDATION_ERROR",
				Message: "Pilih minimal satu metadata (URL terbit, waktu terbit, atau caption) untuk dikoreksi.",
			}
		}

		affected, err := db.Table("publications").
			WhereEq("id", pub.ID).
			WhereEq("workspace_id", workspaceID).
			WhereEq("version", input.ExpectedVersion).
			Update(ctx, values)
		if err != nil {
			return fmt.Errorf("correcting publication metadata: %w", err)
		}
		if affected == 0 {
			return api.NewError(
				http.StatusConflict,
				"VERSION_CONFLICT",
				"Publikasi diubah secara bersamaan. Muat ulang lalu coba lagi.",
			)
		}

		pub.Version = input.ExpectedVersion + 1
		pub.UpdatedAt = now

		cid := pub.ContentID
		reason := strings.TrimSpace(input.Reason)
		if err := RecordActivity(
			ctx,
			workspaceID,
			&cid,
			actorID,
			"publication.corrected",
			fmt.Sprintf("Koreksi metadata publikasi %s dicatat (%s).", platformLabelID(pub.Platform), truncateSummary(reason, 90)),
			map[string]any{
				"publication_id": pub.ID.String(),
				"platform":       string(pub.Platform),
				"reason":         reason,
				"changes":        changes,
			},
		); err != nil {
			return err
		}

		corrected = models.NewPublicationView(pub, now)
		return nil
	})
	if err != nil {
		return models.PublicationView{}, err
	}

	return corrected, nil
}

func platformLabelID(p models.Platform) string {
	switch p {
	case models.PlatformTikTok:
		return "TikTok"
	case models.PlatformYouTubeShorts:
		return "YouTube Shorts"
	case models.PlatformInstagramReels:
		return "Instagram Reels"
	default:
		return string(p)
	}
}

func truncateSummary(s string, maxLen int) string {
	runes := []rune(s)
	if len(runes) <= maxLen {
		return s
	}
	return string(runes[:maxLen-1]) + "…"
}
