package sessions

import (
	"errors"
	"strings"

	"go.laravel.com/auth"
	"go.laravel.com/rate"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/actions"
	"app/models"
	"app/support/api"
)

type StoreRequest struct {
	Email    string `json:"email" transform:"lowercase"`
	Password string `json:"password"`
	Remember bool   `json:"remember"`
}

func (f *StoreRequest) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.Email, rule.Bail, rule.Required, rule.Email),
		rule.Field(&f.Password, rule.Required),
	)
}

type sessionPayload struct {
	User       models.User               `json:"user"`
	Workspaces []models.WorkspaceSummary `json:"workspaces"`
}

func Store(r *web.Request) *web.Response {
	form, err := r.Validate[StoreRequest]()
	if err != nil {
		return web.Fail(err)
	}

	limit := rate.PerMinute(5)
	key := "login:" + strings.ToLower(strings.TrimSpace(form.Email)) + "|" + r.IP()

	if _, err := rate.Check(r, key, limit); err != nil {
		if tooMany, ok := errors.AsType[*rate.TooManyAttemptsError](err); ok {
			return web.Fail(tooMany)
		}

		return web.Fail(err)
	}

	user, err := auth.Validate[models.User](r, form.Email, form.Password)
	if err != nil {
		return web.Fail(err)
	}
	if user == nil {
		_ = rate.Hit(r, key, limit)

		return web.Invalid("email", "Email atau kata sandi tidak cocok.")
	}

	_ = rate.Clear(r, key)

	if err := auth.Login(r, user, form.Remember); err != nil {
		return web.Fail(err)
	}

	workspaces, err := actions.ListUserWorkspaces(r, user.ID)
	if err != nil {
		return web.Fail(err)
	}

	return api.OK(sessionPayload{
		User:       *user,
		Workspaces: workspaces,
	}).WithHeader("Cache-Control", "no-store")
}

func Destroy(r *web.Request) *web.Response {
	if err := auth.Logout(r); err != nil {
		return web.Fail(err)
	}

	return web.NoContent().WithHeader("Cache-Control", "no-store")
}
