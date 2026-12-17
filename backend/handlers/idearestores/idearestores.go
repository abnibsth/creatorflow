package idearestores

import (
	"context"
	"fmt"
	"net/http"

	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/model"
	"go.laravel.com/web"

	"app/actions"
	"app/models"
	"app/support/api"
	workspacectx "app/workspaces"
)

func Store(r *web.Request) *web.Response {
	ideaID, ok := api.ParsePathUUID(r, "idea")
	if !ok {
		return web.Abort(http.StatusNotFound)
	}

	access, _ := workspacectx.FromContext(r)
	user := models.CurrentUser(r)
	var restored models.IdeaListItem

	err := db.Transaction(r, func(ctx context.Context) error {
		idea, err := model.Query[models.Idea]().
			WhereEq("workspace_id", access.Workspace.ID).
			WhereEq("id", ideaID).
			First(ctx)
		if err != nil {
			return err
		}

		if idea.ArchivedAt != nil {
			now := date.Now(ctx).UTC()
			if _, err := db.Table("ideas").
				WhereEq("id", idea.ID).
				WhereEq("workspace_id", access.Workspace.ID).
				Update(ctx, db.Values{
					"archived_at": nil,
					"version":     db.Raw("version + ?", 1),
					"updated_at":  now,
				}); err != nil {
				return fmt.Errorf("restoring idea: %w", err)
			}

			if err := actions.RecordActivity(
				ctx,
				access.Workspace.ID,
				nil,
				user.ID,
				"idea.restored",
				fmt.Sprintf("Ide \"%s\" dipulihkan dari arsip.", idea.Title),
				map[string]any{"idea_id": idea.ID.String()},
			); err != nil {
				return err
			}
		}

		restored, err = actions.LoadIdeaItem(ctx, access.Workspace.ID, idea.ID)
		return err
	})
	if err != nil {
		return web.Fail(err)
	}

	return api.OK(restored).WithHeader("Cache-Control", "no-store")
}
