package contentrestores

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
	contentID, ok := api.ParsePathUUID(r, "content")
	if !ok {
		return web.Abort(http.StatusNotFound)
	}

	access, _ := workspacectx.FromContext(r)
	user := models.CurrentUser(r)
	var restored models.ContentListItem

	err := db.Transaction(r, func(ctx context.Context) error {
		content, err := model.Query[models.Content]().
			WhereEq("workspace_id", access.Workspace.ID).
			WhereEq("id", contentID).
			First(ctx)
		if err != nil {
			return err
		}

		if content.ArchivedAt != nil {
			now := date.Now(ctx).UTC()
			if _, err := db.Table("contents").
				WhereEq("id", content.ID).
				WhereEq("workspace_id", access.Workspace.ID).
				Update(ctx, db.Values{
					"archived_at": nil,
					"version":     db.Raw("version + ?", 1),
					"updated_at":  now,
				}); err != nil {
				return fmt.Errorf("restoring content: %w", err)
			}

			cid := content.ID
			if err := actions.RecordActivity(
				ctx,
				access.Workspace.ID,
				&cid,
				user.ID,
				"content.restored",
				fmt.Sprintf("Konten \"%s\" dipulihkan kembali ke tahap %s.", content.Title, content.Stage),
				map[string]any{"stage": string(content.Stage)},
			); err != nil {
				return err
			}
		}

		restored, err = actions.LoadContentItem(ctx, access.Workspace.ID, content.ID)
		return err
	})
	if err != nil {
		return web.Fail(err)
	}

	return api.OK(restored).WithHeader("Cache-Control", "no-store")
}
