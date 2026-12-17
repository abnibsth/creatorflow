package activities

import (
	"net/http"

	"go.laravel.com/db"
	"go.laravel.com/model"
	"go.laravel.com/web"

	"app/models"
	"app/support/api"
	workspacectx "app/workspaces"
)

func Index(r *web.Request) *web.Response {
	contentID, ok := api.ParsePathUUID(r, "content")
	if !ok {
		return web.Abort(http.StatusNotFound)
	}

	access, _ := workspacectx.FromContext(r)

	if _, err := model.Query[models.Content]().
		WhereEq("workspace_id", access.Workspace.ID).
		WhereEq("id", contentID).
		First(r); err != nil {
		return web.Fail(err)
	}

	events, err := db.Table("activity_events as ae").
		Join("users as u", "u.id", "=", "ae.actor_id").
		WhereEq("ae.workspace_id", access.Workspace.ID).
		WhereEq("ae.content_id", contentID).
		Select(
			"ae.id",
			"ae.content_id",
			"ae.actor_id",
			"u.name as actor_name",
			"ae.action",
			"ae.summary",
			"ae.metadata",
			"ae.created_at",
		).
		OrderByDesc("ae.created_at").
		OrderByDesc("ae.id").
		Limit(50).
		Get[models.ActivityEventView](r)
	if err != nil {
		return web.Fail(err)
	}

	return api.OK(events).WithHeader("Cache-Control", "no-store")
}
