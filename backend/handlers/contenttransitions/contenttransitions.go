package contenttransitions

import (
	"net/http"

	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/actions"
	"app/models"
	"app/support/api"
	workspacectx "app/workspaces"
)

type StoreRequest struct {
	Stage    string `json:"stage"`
	Position *int   `json:"position"`
	Version  int    `json:"version"`
}

func (f *StoreRequest) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.Stage, rule.Bail, rule.Required, rule.In(models.ValidContentStages...)),
		rule.Field(&f.Position, rule.Min(0), rule.Max(10000)),
		rule.Field(&f.Version, rule.Bail, rule.Required, rule.Min(1)),
	)
}

func Store(r *web.Request) *web.Response {
	contentID, ok := api.ParsePathUUID(r, "content")
	if !ok {
		return web.Abort(http.StatusNotFound)
	}

	form, err := r.Validate[StoreRequest]()
	if err != nil {
		return web.Fail(err)
	}

	access, _ := workspacectx.FromContext(r)
	user := models.CurrentUser(r)

	content, err := actions.TransitionContentStageAt(
		r,
		access.Workspace.ID,
		contentID,
		user.ID,
		models.ContentStage(form.Stage),
		form.Position,
		form.Version,
	)
	if err != nil {
		return web.Fail(err)
	}

	item, err := actions.LoadContentItem(r, access.Workspace.ID, content.ID)
	if err != nil {
		return web.Fail(err)
	}

	return api.OK(item).WithHeader("Cache-Control", "no-store")
}
