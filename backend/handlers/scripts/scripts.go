package scripts

import (
	"net/http"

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

type SceneInput struct {
	Narration       string `json:"narration"`
	Visual          string `json:"visual"`
	DurationSeconds *int   `json:"duration_seconds"`
}

func (s *SceneInput) Rules() validation.Rules {
	return validation.For(s,
		rule.Field(&s.Narration, rule.Max(5000)),
		rule.Field(&s.Visual, rule.Max(5000)),
		rule.Field(&s.DurationSeconds, rule.Min(0), rule.Max(36000)),
	)
}

type UpdateRequest struct {
	Hook    string       `json:"hook"`
	Body    string       `json:"body"`
	CTA     string       `json:"cta"`
	Version int          `json:"version"`
	Scenes  []SceneInput `json:"scenes"`
}

func (f *UpdateRequest) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.Hook, rule.Max(2000)),
		rule.Field(&f.Body, rule.Max(50000)),
		rule.Field(&f.CTA, rule.Max(1000)),
		rule.Field(&f.Version, rule.Bail, rule.Required, rule.Min(0)),
		rule.Field(&f.Scenes, rule.Max(100)),
	)
}

func Show(r *web.Request) *web.Response {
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

	script, err := model.Query[models.Script]().
		WhereEq("workspace_id", access.Workspace.ID).
		WhereEq("content_id", contentID).
		First(r)
	if db.IsNotFound(err) {
		return api.OK(models.ScriptDetail{
			ID:        nil,
			ContentID: contentID,
			Hook:      "",
			Body:      "",
			CTA:       "",
			Version:   0,
			UpdatedAt: nil,
			Scenes:    []models.ScriptScene{},
		}).WithHeader("Cache-Control", "no-store")
	}
	if err != nil {
		return web.Fail(err)
	}

	scenes, err := model.Query[models.ScriptScene]().
		WhereEq("script_id", script.ID).
		OrderBy("position").
		OrderBy("id").
		Get(r)
	if err != nil {
		return web.Fail(err)
	}

	scriptID := script.ID
	updatedAt := script.UpdatedAt

	return api.OK(models.ScriptDetail{
		ID:        &scriptID,
		ContentID: contentID,
		Hook:      script.Hook,
		Body:      script.Body,
		CTA:       script.CTA,
		Version:   script.Version,
		UpdatedAt: &updatedAt,
		Scenes:    scenes,
	}).WithHeader("Cache-Control", "no-store")
}

func Update(r *web.Request) *web.Response {
	contentID, ok := api.ParsePathUUID(r, "content")
	if !ok {
		return web.Abort(http.StatusNotFound)
	}

	form, err := r.Validate[UpdateRequest]()
	if err != nil {
		return web.Fail(err)
	}

	access, _ := workspacectx.FromContext(r)
	user := models.CurrentUser(r)

	scenes := make([]actions.ScriptSceneInput, 0, len(form.Scenes))
	for _, scene := range form.Scenes {
		scenes = append(scenes, actions.ScriptSceneInput{
			Narration:       scene.Narration,
			Visual:          scene.Visual,
			DurationSeconds: scene.DurationSeconds,
		})
	}

	detail, err := actions.SaveScript(r, access.Workspace.ID, contentID, user.ID, actions.SaveScriptInput{
		Hook:    form.Hook,
		Body:    form.Body,
		CTA:     form.CTA,
		Version: form.Version,
		Scenes:  scenes,
	})
	if err != nil {
		return web.Fail(err)
	}

	return api.OK(detail).WithHeader("Cache-Control", "no-store")
}
