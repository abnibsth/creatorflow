package registrations

import (
	"errors"

	"go.laravel.com/auth"
	"go.laravel.com/hash"
	"go.laravel.com/model"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/actions"
	"app/models"
	"app/support/api"
)

type StoreRequest struct {
	Name          string  `json:"name"`
	Email         string  `json:"email" transform:"lowercase"`
	Password      string  `json:"password"`
	WorkspaceName *string `json:"workspace_name"`
}

func (f *StoreRequest) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.Name, rule.Bail, rule.Required, rule.Min(2), rule.Max(120)),
		rule.Field(
			&f.Email,
			rule.Bail,
			rule.Required,
			rule.Email,
			rule.Max(255),
			rule.Message(model.Unique[models.User](), "Email ini sudah terdaftar."),
		),
		rule.Field(&f.Password, rule.Bail, rule.Required, rule.Min(8), hash.Password, rule.Confirmed),
		rule.Field(&f.WorkspaceName, rule.Max(120)),
	)
}

type registerPayload struct {
	User      models.User             `json:"user"`
	Workspace models.WorkspaceSummary `json:"workspace"`
}

func Store(r *web.Request) *web.Response {
	form, err := r.Validate[StoreRequest]()
	if err != nil {
		return web.Fail(err)
	}

	user, workspace, err := actions.RegisterAccount(r, actions.RegisterAccountInput{
		Name:          form.Name,
		Email:         form.Email,
		Password:      form.Password,
		WorkspaceName: form.WorkspaceName,
	})
	if errors.Is(err, actions.ErrEmailAlreadyTaken) {
		return web.Invalid("email", "Email ini sudah terdaftar.")
	}
	if err != nil {
		return web.Fail(err)
	}

	if err := auth.Login(r, &user, false); err != nil {
		return web.Fail(err)
	}

	return api.Created(registerPayload{
		User:      user,
		Workspace: workspace,
	}).WithHeader("Cache-Control", "no-store")
}
