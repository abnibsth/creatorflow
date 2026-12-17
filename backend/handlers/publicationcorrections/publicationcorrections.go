package publicationcorrections

import (
	"net/http"
	"time"

	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/actions"
	"app/models"
	"app/support/api"
	workspacectx "app/workspaces"
)

type StoreRequest struct {
	PublishedURL validation.Sometimes[string]    `json:"published_url"`
	PublishedAt  validation.Sometimes[time.Time] `json:"published_at"`
	Caption      validation.Sometimes[string]    `json:"caption"`
	Reason       string                          `json:"reason"`
	Version      int                             `json:"version"`
}

func (f *StoreRequest) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.PublishedURL, rule.Bail, rule.Required, rule.Max(2048), rule.URLSchemes("http", "https")),
		rule.Field(&f.PublishedAt, rule.Required),
		rule.Field(&f.Caption, rule.Max(5000)),
		rule.Field(&f.Reason, rule.Bail, rule.Required, rule.Min(3), rule.Max(500)),
		rule.Field(&f.Version, rule.Bail, rule.Required, rule.Min(1)),
	)
}

type responsePayload struct {
	Publication models.PublicationView `json:"publication"`
}

func Store(r *web.Request) *web.Response {
	publicationID, ok := api.ParsePathUUID(r, "publication")
	if !ok {
		return web.Abort(http.StatusNotFound)
	}

	form, err := r.Validate[StoreRequest]()
	if err != nil {
		return web.Fail(err)
	}

	access, _ := workspacectx.FromContext(r)
	user := models.CurrentUser(r)

	input := actions.CorrectPublicationInput{
		Reason:          form.Reason,
		ExpectedVersion: form.Version,
	}
	if url, ok := form.PublishedURL.Get(); ok {
		u := url
		input.PublishedURL = &u
		input.HasPublishedURL = true
	}
	if at, ok := form.PublishedAt.Get(); ok {
		t := at
		input.PublishedAt = &t
		input.HasPublishedAt = true
	}
	if caption, ok := form.Caption.Get(); ok {
		c := caption
		input.Caption = &c
		input.HasCaption = true
	}

	view, err := actions.CorrectPublication(
		r,
		access.Workspace.ID,
		publicationID,
		user.ID,
		input,
	)
	if err != nil {
		return web.Fail(err)
	}

	return api.OK(responsePayload{
		Publication: view,
	}).WithHeader("Cache-Control", "no-store")
}
