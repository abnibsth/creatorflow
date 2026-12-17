package migrations

import (
	"context"

	"go.laravel.com/schema"
)

func createWorkspacesTables(ctx context.Context) error {
	err := schema.Create(ctx, "workspaces", func(table *schema.Blueprint) {
		table.UUID("id").Primary()
		table.String("name").Length(120)
		table.String("timezone").Length(64).Default("Asia/Jakarta")
		table.ForeignUUID("owner_id").References("users").RestrictOnDelete()
		table.Timestamps()

		table.Index("owner_id")
	})
	if err != nil {
		return err
	}

	return schema.Create(ctx, "workspace_members", func(table *schema.Blueprint) {
		table.UUID("id").Primary()
		table.ForeignUUID("workspace_id").References("workspaces").CascadeOnDelete()
		table.ForeignUUID("user_id").References("users").CascadeOnDelete()
		table.String("role").Length(20)
		table.Timestamps()

		table.Unique("workspace_id", "user_id")
		table.Index("user_id")
		table.Check("workspace_members_role_check", "role in ('owner', 'editor', 'viewer')")
	})
}
