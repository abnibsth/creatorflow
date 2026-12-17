package migrations

import (
	"context"

	"go.laravel.com/schema"
)

func enrichContentsTable(ctx context.Context) error {
	return schema.Alter(ctx, "contents", func(table *schema.Blueprint) {
		table.String("category").Length(48).Default("umum")
		table.String("priority").Length(16).Default("medium")
		table.Integer("position").Default(0)

		table.Index("workspace_id", "stage", "position")
		table.Index("workspace_id", "priority")
		table.Index("workspace_id", "due_at")

		table.Check("contents_priority_check", "priority in ('low', 'medium', 'high')")
		table.Check("contents_position_check", "position >= 0")
	})
}
