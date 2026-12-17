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

type RecordMetricSnapshotInput struct {
	ObservedAt       time.Time
	Views            *int64
	Likes            *int64
	Comments         *int64
	Shares           *int64
	WatchTimeSeconds *int64
	Notes            *string
}

func RecordMetricSnapshot(
	ctx context.Context,
	workspaceID uuid.UUID,
	publicationID uuid.UUID,
	actorID uuid.UUID,
	input RecordMetricSnapshotInput,
) (models.MetricSnapshot, error) {
	if input.Views == nil &&
		input.Likes == nil &&
		input.Comments == nil &&
		input.Shares == nil &&
		input.WatchTimeSeconds == nil {
		return models.MetricSnapshot{}, &api.Error{
			Status:  http.StatusUnprocessableEntity,
			Code:    "VALIDATION_ERROR",
			Message: "Isi minimal satu angka metrik (views, likes, comments, shares, atau watch time).",
			Fields: map[string][]string{
				"views": {"Isi minimal satu angka metrik sebelum menyimpan snapshot."},
			},
		}
	}

	now := date.Now(ctx).UTC()
	observedAt := input.ObservedAt.UTC()
	if observedAt.After(now) {
		return models.MetricSnapshot{}, &api.Error{
			Status:  http.StatusUnprocessableEntity,
			Code:    "VALIDATION_ERROR",
			Message: "Data yang dikirim tidak valid.",
			Fields: map[string][]string{
				"observed_at": {"Waktu observasi metrik tidak boleh berada di masa mendatang."},
			},
		}
	}

	var notes *string
	if input.Notes != nil {
		if trimmed := strings.TrimSpace(*input.Notes); trimmed != "" {
			notes = &trimmed
		}
	}

	var snapshot models.MetricSnapshot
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
				"PUBLICATION_NOT_PUBLISHED",
				"Metrik manual hanya dapat dicatat untuk publikasi yang sudah berstatus terbit.",
			)
		}

		snapshot = models.MetricSnapshot{
			WorkspaceID:      workspaceID,
			PublicationID:    pub.ID,
			Source:           models.MetricSourceManual,
			ObservedAt:       observedAt,
			Views:            input.Views,
			Likes:            input.Likes,
			Comments:         input.Comments,
			Shares:           input.Shares,
			WatchTimeSeconds: input.WatchTimeSeconds,
			Notes:            notes,
			CreatedBy:        actorID,
		}
		if err := model.Create(ctx, &snapshot); err != nil {
			if db.IsUniqueViolation(err) {
				return api.NewError(
					http.StatusConflict,
					"DUPLICATE_SNAPSHOT",
					"Snapshot metrik manual pada waktu observasi tersebut sudah tercatat untuk publikasi ini.",
				)
			}
			return fmt.Errorf("recording metric snapshot: %w", err)
		}

		cid := pub.ContentID
		return RecordActivity(
			ctx,
			workspaceID,
			&cid,
			actorID,
			"metrics.recorded",
			fmt.Sprintf("Snapshot metrik manual untuk %s dicatat.", platformLabelID(pub.Platform)),
			map[string]any{
				"publication_id": pub.ID.String(),
				"snapshot_id":    snapshot.ID.String(),
				"platform":       string(pub.Platform),
				"observed_at":    observedAt.Format(time.RFC3339),
			},
		)
	})
	if err != nil {
		return models.MetricSnapshot{}, err
	}

	return snapshot, nil
}
