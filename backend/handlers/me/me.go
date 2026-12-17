package me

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
)

type showPayload struct {
	User       models.User               `json:"user"`
	Workspaces []models.WorkspaceSummary `json:"workspaces"`
}

type updatePayload struct {
	User models.User `json:"user"`
}

type UpdateRequest struct {
	Name validation.Sometimes[string] `json:"name"`
}

func (f *UpdateRequest) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.Name, rule.Bail, rule.Required, rule.Min(2), rule.Max(120)),
	)
}

func Show(r *web.Request) *web.Response {
	user := models.CurrentUser(r)

	workspaces, err := actions.ListUserWorkspaces(r, user.ID)
	if err != nil {
		return web.Fail(err)
	}

	return api.OK(showPayload{
		User:       *user,
		Workspaces: workspaces,
	}).WithHeader("Cache-Control", "no-store")
}

func Update(r *web.Request) *web.Response {
	form, err := r.Validate[UpdateRequest]()
	if err != nil {
		return web.Fail(err)
	}

	user := models.CurrentUser(r)
	if name, ok := form.Name.Get(); ok {
		if err := model.Update(r, user, db.Values{
			"name": strings.TrimSpace(name),
		}); err != nil {
			return web.Fail(err)
		}
	}

	return api.OK(updatePayload{
		User: *user,
	}).WithHeader("Cache-Control", "no-store")
}
