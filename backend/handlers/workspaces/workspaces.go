package workspaces

import (
	"strings"

	"go.laravel.com/db"
	"go.laravel.com/model"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/actions"
	"app/models"
	"app/support/api"
	workspacectx "app/workspaces"
)

type UpdateRequest struct {
	Name     validation.Sometimes[string] `json:"name"`
	Timezone validation.Sometimes[string] `json:"timezone"`
}

func (f *UpdateRequest) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.Name, rule.Bail, rule.Required, rule.Min(2), rule.Max(120)),
		rule.Field(&f.Timezone, rule.Bail, rule.Required, rule.Max(64), rule.Timezone),
	)
}

func Index(r *web.Request) *web.Response {
	user := models.CurrentUser(r)

	list, err := actions.ListUserWorkspaces(r, user.ID)
	if err != nil {
		return web.Fail(err)
	}

	return api.OK(list).WithHeader("Cache-Control", "no-store")
}

func Show(r *web.Request) *web.Response {
	access, _ := workspacectx.FromContext(r)

	return api.OK(models.NewWorkspaceSummary(access.Workspace, access.Member.Role)).
		WithHeader("Cache-Control", "no-store")
}

func Update(r *web.Request) *web.Response {
	form, err := r.Validate[UpdateRequest]()
	if err != nil {
		return web.Fail(err)
	}

	access, _ := workspacectx.FromContext(r)
	workspace := access.Workspace

	values := db.Values{}
	if name, ok := form.Name.Get(); ok {
		values["name"] = strings.TrimSpace(name)
	}
	if tz, ok := form.Timezone.Get(); ok {
		values["timezone"] = strings.TrimSpace(tz)
	}

	if len(values) > 0 {
		if err := model.Update(r, &workspace, values); err != nil {
			return web.Fail(err)
		}
	}

	return api.OK(models.NewWorkspaceSummary(workspace, access.Member.Role)).
		WithHeader("Cache-Control", "no-store")
}
