package publications

import (
	"net/http"
	"time"

	"go.laravel.com/date"
	"go.laravel.com/model"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/actions"
	"app/models"
	"app/support/api"
	workspacectx "app/workspaces"
)

type StoreRequest struct {
	Platform    string     `json:"platform"`
	Caption     string     `json:"caption"`
	Notes       *string    `json:"notes"`
	ScheduledAt *time.Time `json:"scheduled_at"`
}

func (f *StoreRequest) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.Platform, rule.Bail, rule.Required, rule.In(models.ValidPlatforms...)),
		rule.Field(&f.Caption, rule.Max(5000)),
		rule.Field(&f.Notes, rule.Max(2000)),
	)
}

type BatchScheduleItemRequest struct {
	Platform    string    `json:"platform"`
	Caption     string    `json:"caption"`
	Notes       *string   `json:"notes"`
	ScheduledAt time.Time `json:"scheduled_at"`
}

func (f *BatchScheduleItemRequest) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.Platform, rule.Bail, rule.Required, rule.In(models.ValidPlatforms...)),
		rule.Field(&f.Caption, rule.Max(5000)),
		rule.Field(&f.Notes, rule.Max(2000)),
		rule.Field(&f.ScheduledAt, rule.Required),
	)
}

type BatchStoreRequest struct {
	Items []BatchScheduleItemRequest `json:"items"`
}

func (f *BatchStoreRequest) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.Items, rule.Bail, rule.Required, rule.Min(1), rule.Max(3)),
	)
}

type UpdateRequest struct {
	Caption     validation.Sometimes[string]     `json:"caption"`
	Notes       validation.Sometimes[*string]    `json:"notes"`
	ScheduledAt validation.Sometimes[*time.Time] `json:"scheduled_at"`
	Version     int                              `json:"version"`
}

func (f *UpdateRequest) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.Caption, rule.Max(5000)),
		rule.Field(&f.Notes, rule.Max(2000)),
		rule.Field(&f.Version, rule.Bail, rule.Required, rule.Min(1)),
	)
}

type mutationPayload struct {
	Publication  models.PublicationView `json:"publication"`
	ContentStage models.ContentStage    `json:"content_stage"`
}

type batchMutationPayload struct {
	Publications []models.PublicationView `json:"publications"`
	ContentStage models.ContentStage      `json:"content_stage"`
}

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

	rows, err := model.Query[models.Publication]().
		WhereEq("workspace_id", access.Workspace.ID).
		WhereEq("content_id", contentID).
		OrderBy("created_at").
		OrderBy("id").
		Get(r)
	if err != nil {
		return web.Fail(err)
	}

	now := date.Now(r).UTC()
	views := make([]models.PublicationView, 0, len(rows))
	for _, row := range rows {
		views = append(views, models.NewPublicationView(row, now))
	}

	return api.OK(views).WithHeader("Cache-Control", "no-store")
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

	view, stage, err := actions.CreatePublication(
		r,
		access.Workspace.ID,
		contentID,
		user.ID,
		actions.CreatePublicationInput{
			Platform:    models.Platform(form.Platform),
			Caption:     form.Caption,
			Notes:       form.Notes,
			ScheduledAt: form.ScheduledAt,
		},
	)
	if err != nil {
		return web.Fail(err)
	}

	return api.Created(mutationPayload{
		Publication:  view,
		ContentStage: stage,
	}).WithHeader("Cache-Control", "no-store")
}

func BatchStore(r *web.Request) *web.Response {
	contentID, ok := api.ParsePathUUID(r, "content")
	if !ok {
		return web.Abort(http.StatusNotFound)
	}

	form, err := r.Validate[BatchStoreRequest]()
	if err != nil {
		return web.Fail(err)
	}

	access, _ := workspacectx.FromContext(r)
	user := models.CurrentUser(r)

	inputs := make([]actions.CreatePublicationInput, 0, len(form.Items))
	for _, item := range form.Items {
		ts := item.ScheduledAt
		inputs = append(inputs, actions.CreatePublicationInput{
			Platform:    models.Platform(item.Platform),
			Caption:     item.Caption,
			Notes:       item.Notes,
			ScheduledAt: &ts,
		})
	}

	views, stage, err := actions.BatchSchedulePublications(
		r,
		access.Workspace.ID,
		contentID,
		user.ID,
		inputs,
	)
	if err != nil {
		return web.Fail(err)
	}

	return api.Created(batchMutationPayload{
		Publications: views,
		ContentStage: stage,
	}).WithHeader("Cache-Control", "no-store")
}

func Update(r *web.Request) *web.Response {
	publicationID, ok := api.ParsePathUUID(r, "publication")
	if !ok {
		return web.Abort(http.StatusNotFound)
	}

	form, err := r.Validate[UpdateRequest]()
	if err != nil {
		return web.Fail(err)
	}

	access, _ := workspacectx.FromContext(r)
	user := models.CurrentUser(r)

	input := actions.UpdatePublicationInput{
		ExpectedVersion: form.Version,
	}
	if caption, ok := form.Caption.Get(); ok {
		c := caption
		input.Caption = &c
		input.HasCaption = true
	}
	if notes, ok := form.Notes.Get(); ok {
		input.Notes = notes
		input.HasNotes = true
	}
	if scheduledAt, ok := form.ScheduledAt.Get(); ok {
		input.ScheduledAt = scheduledAt
		input.HasScheduledAt = true
	}

	view, stage, err := actions.UpdatePublication(
		r,
		access.Workspace.ID,
		publicationID,
		user.ID,
		input,
	)
	if err != nil {
		return web.Fail(err)
	}

	return api.OK(mutationPayload{
		Publication:  view,
		ContentStage: stage,
	}).WithHeader("Cache-Control", "no-store")
}
