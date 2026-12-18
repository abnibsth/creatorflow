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

type UpdateMetricSnapshotInput struct {
	Views            *int64
	Likes            *int64
	Comments         *int64
	Shares           *int64
	WatchTimeSeconds *int64
	Notes            *string
	ViewsSet         bool
	LikesSet         bool
	CommentsSet      bool
	SharesSet        bool
	WatchTimeSet     bool
	NotesSet         bool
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

func UpdateMetricSnapshot(
	ctx context.Context,
	workspaceID uuid.UUID,
	publicationID uuid.UUID,
	snapshotID uuid.UUID,
	actorID uuid.UUID,
	input UpdateMetricSnapshotInput,
) (models.MetricSnapshot, error) {
	var updated models.MetricSnapshot

	err := db.Transaction(ctx, func(ctx context.Context) error {
		pub, err := model.Query[models.Publication]().
			WhereEq("workspace_id", workspaceID).
			WhereEq("id", publicationID).
			First(ctx)
		if err != nil {
			return err
		}

		existing, err := model.Query[models.MetricSnapshot]().
			WhereEq("workspace_id", workspaceID).
			WhereEq("publication_id", pub.ID).
			WhereEq("id", snapshotID).
			First(ctx)
		if err != nil {
			return err
		}

		nextViews := existing.Views
		nextLikes := existing.Likes
		nextComments := existing.Comments
		nextShares := existing.Shares
		nextWatch := existing.WatchTimeSeconds
		nextNotes := existing.Notes

		changes := db.Values{}
		if input.ViewsSet {
			nextViews = input.Views
			changes["views"] = nullableInt64Arg(input.Views)
		}
		if input.LikesSet {
			nextLikes = input.Likes
			changes["likes"] = nullableInt64Arg(input.Likes)
		}
		if input.CommentsSet {
			nextComments = input.Comments
			changes["comments"] = nullableInt64Arg(input.Comments)
		}
		if input.SharesSet {
			nextShares = input.Shares
			changes["shares"] = nullableInt64Arg(input.Shares)
		}
		if input.WatchTimeSet {
			nextWatch = input.WatchTimeSeconds
			changes["watch_time_seconds"] = nullableInt64Arg(input.WatchTimeSeconds)
		}
		if input.NotesSet {
			if input.Notes != nil {
				trimmed := strings.TrimSpace(*input.Notes)
				if trimmed == "" {
					nextNotes = nil
					changes["notes"] = nil
				} else {
					nextNotes = &trimmed
					changes["notes"] = trimmed
				}
			} else {
				nextNotes = nil
				changes["notes"] = nil
			}
		}

		if nextViews == nil &&
			nextLikes == nil &&
			nextComments == nil &&
			nextShares == nil &&
			nextWatch == nil {
			return &api.Error{
				Status:  http.StatusUnprocessableEntity,
				Code:    "VALIDATION_ERROR",
				Message: "Minimal satu angka metrik harus tetap terisi pada snapshot.",
				Fields: map[string][]string{
					"views": {"Tidak boleh mengosongkan seluruh angka metrik sekaligus."},
				},
			}
		}

		if len(changes) > 0 {
			now := date.Now(ctx).UTC()
			changes["updated_at"] = now
			if _, err := db.Table("metric_snapshots").
				WhereEq("workspace_id", workspaceID).
				WhereEq("publication_id", pub.ID).
				WhereEq("id", existing.ID).
				Update(ctx, changes); err != nil {
				return fmt.Errorf("updating metric snapshot: %w", err)
			}

			cid := pub.ContentID
			if err := RecordActivity(
				ctx,
				workspaceID,
				&cid,
				actorID,
				"metrics.updated",
				fmt.Sprintf("Koreksi snapshot metrik manual untuk %s disimpan.", platformLabelID(pub.Platform)),
				map[string]any{
					"publication_id": pub.ID.String(),
					"snapshot_id":    existing.ID.String(),
					"platform":       string(pub.Platform),
					"observed_at":    existing.ObservedAt.Format(time.RFC3339),
				},
			); err != nil {
				return err
			}

			existing.Views = nextViews
			existing.Likes = nextLikes
			existing.Comments = nextComments
			existing.Shares = nextShares
			existing.WatchTimeSeconds = nextWatch
			existing.Notes = nextNotes
			existing.UpdatedAt = now
		}

		updated = existing
		return nil
	})
	if err != nil {
		return models.MetricSnapshot{}, err
	}

	return updated, nil
}

func nullableInt64Arg(v *int64) any {
	if v == nil {
		return nil
	}
	return *v
}
