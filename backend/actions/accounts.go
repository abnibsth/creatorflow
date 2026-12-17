package actions

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"uuid"

	"go.laravel.com/db"
	"go.laravel.com/hash"
	"go.laravel.com/model"

	"app/models"
)

var ErrEmailAlreadyTaken = errors.New("email sudah terdaftar")

type RegisterAccountInput struct {
	Name          string
	Email         string
	Password      string
	WorkspaceName *string
}

func RegisterAccount(ctx context.Context, input RegisterAccountInput) (models.User, models.WorkspaceSummary, error) {
	name := strings.TrimSpace(input.Name)
	email := strings.ToLower(strings.TrimSpace(input.Email))

	hashed, err := hash.Make(ctx, input.Password)
	if err != nil {
		return models.User{}, models.WorkspaceSummary{}, fmt.Errorf("hashing registration password: %w", err)
	}

	workspaceName := defaultWorkspaceName(name, input.WorkspaceName)

	var (
		user      models.User
		workspace models.Workspace
		member    models.WorkspaceMember
	)

	err = db.Transaction(ctx, func(ctx context.Context) error {
		user = models.User{
			Name:     name,
			Email:    email,
			Password: hashed,
		}
		if err := model.Create(ctx, &user); err != nil {
			if db.IsUniqueViolation(err) {
				return ErrEmailAlreadyTaken
			}

			return fmt.Errorf("creating user: %w", err)
		}

		workspace = models.Workspace{
			Name:     workspaceName,
			Timezone: models.DefaultWorkspaceTimezone,
			OwnerID:  user.ID,
		}
		if err := model.Create(ctx, &workspace); err != nil {
			return fmt.Errorf("creating default workspace: %w", err)
		}

		member = models.WorkspaceMember{
			WorkspaceID: workspace.ID,
			UserID:      user.ID,
			Role:        models.RoleOwner,
		}
		if err := model.Create(ctx, &member); err != nil {
			return fmt.Errorf("creating owner membership: %w", err)
		}

		return nil
	})
	if err != nil {
		return models.User{}, models.WorkspaceSummary{}, err
	}

	return user, models.NewWorkspaceSummary(workspace, member.Role), nil
}

func ListUserWorkspaces(ctx context.Context, userID uuid.UUID) ([]models.WorkspaceSummary, error) {
	list, err := db.Select[models.WorkspaceSummary](
		ctx,
		`select w.id, w.name, w.timezone, w.owner_id, wm.role, w.created_at, w.updated_at
		from workspaces w
		inner join workspace_members wm on wm.workspace_id = w.id
		where wm.user_id = ?
		order by w.created_at asc, w.id asc`,
		userID,
	)
	if err != nil {
		return nil, fmt.Errorf("listing workspaces for user: %w", err)
	}
	if list == nil {
		return []models.WorkspaceSummary{}, nil
	}

	return list, nil
}

func defaultWorkspaceName(userName string, requested *string) string {
	if requested != nil {
		if trimmed := strings.TrimSpace(*requested); trimmed != "" {
			return trimmed
		}
	}

	first, _, _ := strings.Cut(userName, " ")
	if first == "" {
		return "Workspace Kreator"
	}

	return "Workspace " + first
}
