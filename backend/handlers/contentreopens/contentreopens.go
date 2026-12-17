package contentreopens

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
	Version int `json:"version"`
}

func (f *StoreRequest) Rules() validation.Rules {
	return validation.For(f,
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

	content, err := actions.ReopenContent(r, access.Workspace.ID, contentID, user.ID, form.Version)
	if err != nil {
		return web.Fail(err)
	}

	item, err := actions.LoadContentItem(r, access.Workspace.ID, content.ID)
	if err != nil {
		return web.Fail(err)
	}

	return api.OK(item).WithHeader("Cache-Control", "no-store")
}
