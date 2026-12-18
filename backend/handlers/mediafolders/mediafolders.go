package mediafolders

import (
	"net/http"
	"strings"
	"uuid"

	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/actions"
	"app/models"
	"app/support/api"
	workspacectx "app/workspaces"
)

type StoreRequest struct {
	Name     string  `json:"name"`
	ParentID *string `json:"parent_id"`
}

func (f *StoreRequest) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.Name, rule.Bail, rule.Required, rule.Min(1), rule.Max(120)),
		rule.Field(&f.ParentID, rule.UUID),
	)
}

type UpdateRequest struct {
	Name     validation.Sometimes[string]  `json:"name"`
	ParentID validation.Sometimes[*string] `json:"parent_id"`
}

func (f *UpdateRequest) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.Name, rule.Min(1), rule.Max(120)),
	)
}

func Index(r *web.Request) *web.Response {
	access, _ := workspacectx.FromContext(r)

	folders, err := actions.ListMediaFolders(r, access.Workspace.ID)
	if err != nil {
		return web.Fail(err)
	}

	return api.OK(folders).WithHeader("Cache-Control", "no-store")
}

func Store(r *web.Request) *web.Response {
	form, err := r.Validate[StoreRequest]()
	if err != nil {
		return web.Fail(err)
	}

	var parentID *uuid.UUID
	if form.ParentID != nil && strings.TrimSpace(*form.ParentID) != "" {
		var parsed uuid.UUID
		if err := parsed.UnmarshalText([]byte(strings.TrimSpace(*form.ParentID))); err != nil {
			return web.Invalid("parent_id", "ID folder induk tidak valid.")
		}
		parentID = &parsed
	}

	access, _ := workspacectx.FromContext(r)
	user := models.CurrentUser(r)

	folder, err := actions.CreateMediaFolder(r, access.Workspace.ID, user.ID, form.Name, parentID)
	if err != nil {
		return web.Fail(err)
	}

	return api.Created(folder).WithHeader("Cache-Control", "no-store")
}

func Update(r *web.Request) *web.Response {
	folderID, ok := api.ParsePathUUID(r, "folder")
	if !ok {
		return web.Abort(http.StatusNotFound)
	}

	form, err := r.Validate[UpdateRequest]()
	if err != nil {
		return web.Fail(err)
	}

	var name *string
	if form.Name.Present {
		v := form.Name.Value
		name = &v
	}

	var parentID *uuid.UUID
	if form.ParentID.Present && form.ParentID.Value != nil && strings.TrimSpace(*form.ParentID.Value) != "" {
		var parsed uuid.UUID
		if err := parsed.UnmarshalText([]byte(strings.TrimSpace(*form.ParentID.Value))); err != nil {
			return web.Invalid("parent_id", "ID folder induk tidak valid.")
		}
		parentID = &parsed
	}

	access, _ := workspacectx.FromContext(r)
	user := models.CurrentUser(r)

	folder, err := actions.UpdateMediaFolder(
		r,
		access.Workspace.ID,
		folderID,
		user.ID,
		name,
		form.ParentID.Present,
		parentID,
	)
	if err != nil {
		return web.Fail(err)
	}

	return api.OK(folder).WithHeader("Cache-Control", "no-store")
}

func Destroy(r *web.Request) *web.Response {
	folderID, ok := api.ParsePathUUID(r, "folder")
	if !ok {
		return web.Abort(http.StatusNotFound)
	}

	access, _ := workspacectx.FromContext(r)
	user := models.CurrentUser(r)

	if err := actions.DeleteMediaFolder(r, access.Workspace.ID, folderID, user.ID); err != nil {
		return web.Fail(err)
	}

	return web.NoContent().WithHeader("Cache-Control", "no-store")
}
