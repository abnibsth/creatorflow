package workspaces

import (
	"context"
	"net/http"
	"uuid"

	"go.laravel.com/auth"
	"go.laravel.com/db"
	"go.laravel.com/log"
	"go.laravel.com/model"
	"go.laravel.com/web"

	"app/models"
	"app/support/api"
)

type Access struct {
	Workspace models.Workspace
	Member    models.WorkspaceMember
}

type contextKey struct{}

// Resolve scopes every workspace route to the authenticated member, returning
// 404 for unknown or cross-tenant IDs so tenant existence is never leaked...
type Resolve struct{}

func (Resolve) Handle(r *web.Request, next web.Next) *web.Response {
	user := models.CurrentUser(r)
	if user == nil {
		return web.Fail(auth.ErrUnauthenticated)
	}

	var workspaceID uuid.UUID
	if err := workspaceID.UnmarshalText([]byte(r.PathValue("workspace"))); err != nil {
		return web.Abort(http.StatusNotFound)
	}

	member, err := model.Query[models.WorkspaceMember]().
		WhereEq("workspace_id", workspaceID).
		WhereEq("user_id", user.ID).
		With("workspace").
		First(r)
	if db.IsNotFound(err) {
		return web.Abort(http.StatusNotFound)
	}
	if err != nil {
		return web.Fail(err)
	}
	if member.Workspace == nil {
		return web.Abort(http.StatusNotFound)
	}

	access := Access{
		Workspace: *member.Workspace,
		Member:    member,
	}
	ctx := context.WithValue(r.Context(), contextKey{}, access)
	ctx = log.With(ctx, "workspace_id", access.Workspace.ID.String())

	return next(r.WithContext(ctx))
}

type RequireOwner struct{}

func (RequireOwner) Handle(r *web.Request, next web.Next) *web.Response {
	access, ok := FromContext(r)
	if !ok {
		return web.Abort(http.StatusNotFound)
	}
	if !access.Member.Role.IsOwner() {
		return web.Fail(api.NewError(
			http.StatusForbidden,
			"FORBIDDEN",
			"Hanya pemilik workspace yang dapat melakukan aksi ini.",
		))
	}

	return next(r)
}

type RequireEditor struct{}

func (RequireEditor) Handle(r *web.Request, next web.Next) *web.Response {
	access, ok := FromContext(r)
	if !ok {
		return web.Abort(http.StatusNotFound)
	}
	if !access.Member.Role.CanEdit() {
		return web.Fail(api.NewError(
			http.StatusForbidden,
			"FORBIDDEN",
			"Anda tidak memiliki izin untuk mengubah data di workspace ini.",
		))
	}

	return next(r)
}

func FromContext(ctx context.Context) (Access, bool) {
	access, ok := ctx.Value(contextKey{}).(Access)

	return access, ok
}
