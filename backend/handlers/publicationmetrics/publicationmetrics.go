package publicationmetrics

import (
	"net/http"
	"time"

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
	ObservedAt       time.Time `json:"observed_at"`
	Views            *int64    `json:"views"`
	Likes            *int64    `json:"likes"`
	Comments         *int64    `json:"comments"`
	Shares           *int64    `json:"shares"`
	WatchTimeSeconds *int64    `json:"watch_time_seconds"`
	Notes            *string   `json:"notes"`
}

func (f *StoreRequest) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.ObservedAt, rule.Required),
		rule.Field(&f.Views, rule.Min(0)),
		rule.Field(&f.Likes, rule.Min(0)),
		rule.Field(&f.Comments, rule.Min(0)),
		rule.Field(&f.Shares, rule.Min(0)),
		rule.Field(&f.WatchTimeSeconds, rule.Min(0)),
		rule.Field(&f.Notes, rule.Max(1000)),
	)
}

type UpdateRequest struct {
	Views            validation.Sometimes[*int64]  `json:"views"`
	Likes            validation.Sometimes[*int64]  `json:"likes"`
	Comments         validation.Sometimes[*int64]  `json:"comments"`
	Shares           validation.Sometimes[*int64]  `json:"shares"`
	WatchTimeSeconds validation.Sometimes[*int64]  `json:"watch_time_seconds"`
	Notes            validation.Sometimes[*string] `json:"notes"`
}

func (f *UpdateRequest) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.Views, rule.Min(0)),
		rule.Field(&f.Likes, rule.Min(0)),
		rule.Field(&f.Comments, rule.Min(0)),
		rule.Field(&f.Shares, rule.Min(0)),
		rule.Field(&f.WatchTimeSeconds, rule.Min(0)),
		rule.Field(&f.Notes, rule.Max(1000)),
	)
}

func Index(r *web.Request) *web.Response {
	publicationID, ok := api.ParsePathUUID(r, "publication")
	if !ok {
		return web.Abort(http.StatusNotFound)
	}

	access, _ := workspacectx.FromContext(r)

	if _, err := model.Query[models.Publication]().
		WhereEq("workspace_id", access.Workspace.ID).
		WhereEq("id", publicationID).
		First(r); err != nil {
		return web.Fail(err)
	}

	snapshots, err := model.Query[models.MetricSnapshot]().
		WhereEq("workspace_id", access.Workspace.ID).
		WhereEq("publication_id", publicationID).
		OrderByDesc("observed_at").
		OrderByDesc("created_at").
		OrderByDesc("id").
		Get(r)
	if err != nil {
		return web.Fail(err)
	}

	return api.OK(snapshots).WithHeader("Cache-Control", "no-store")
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

	snapshot, err := actions.RecordMetricSnapshot(
		r,
		access.Workspace.ID,
		publicationID,
		user.ID,
		actions.RecordMetricSnapshotInput{
			ObservedAt:       form.ObservedAt,
			Views:            form.Views,
			Likes:            form.Likes,
			Comments:         form.Comments,
			Shares:           form.Shares,
			WatchTimeSeconds: form.WatchTimeSeconds,
			Notes:            form.Notes,
		},
	)
	if err != nil {
		return web.Fail(err)
	}

	return api.Created(snapshot).WithHeader("Cache-Control", "no-store")
}

func Update(r *web.Request) *web.Response {
	publicationID, ok := api.ParsePathUUID(r, "publication")
	if !ok {
		return web.Abort(http.StatusNotFound)
	}
	snapshotID, ok := api.ParsePathUUID(r, "snapshot")
	if !ok {
		return web.Abort(http.StatusNotFound)
	}

	form, err := r.Validate[UpdateRequest]()
	if err != nil {
		return web.Fail(err)
	}

	access, _ := workspacectx.FromContext(r)
	user := models.CurrentUser(r)

	snapshot, err := actions.UpdateMetricSnapshot(
		r,
		access.Workspace.ID,
		publicationID,
		snapshotID,
		user.ID,
		actions.UpdateMetricSnapshotInput{
			Views:            form.Views.Value,
			Likes:            form.Likes.Value,
			Comments:         form.Comments.Value,
			Shares:           form.Shares.Value,
			WatchTimeSeconds: form.WatchTimeSeconds.Value,
			Notes:            form.Notes.Value,
			ViewsSet:         form.Views.Present,
			LikesSet:         form.Likes.Present,
			CommentsSet:      form.Comments.Present,
			SharesSet:        form.Shares.Present,
			WatchTimeSet:     form.WatchTimeSeconds.Present,
			NotesSet:         form.Notes.Present,
		},
	)
	if err != nil {
		return web.Fail(err)
	}

	return api.OK(snapshot).WithHeader("Cache-Control", "no-store")
}
