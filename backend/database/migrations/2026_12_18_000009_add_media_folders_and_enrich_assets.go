package migrations

import (
	"context"

	"go.laravel.com/schema"
)

func addMediaFoldersAndEnrichAssets(ctx context.Context) error {
	err := schema.Create(ctx, "media_folders", func(table *schema.Blueprint) {
		table.UUID("id").Primary()
		table.ForeignUUID("workspace_id").References("workspaces").CascadeOnDelete()
		table.ForeignUUID("parent_id").Nullable()
		table.String("name").Length(120)
		table.ForeignUUID("created_by").References("users").RestrictOnDelete()
		table.Timestamps()

		table.Index("workspace_id", "parent_id", "name")
	})
	if err != nil {
		return err
	}

	// Add self-referencing FK after media_folders creation so PostgreSQL creates the PK first.
	err = schema.Alter(ctx, "media_folders", func(table *schema.Blueprint) {
		table.Foreign("parent_id").References("media_folders").NullOnDelete()
	})
	if err != nil {
		return err
	}

	return schema.Alter(ctx, "assets", func(table *schema.Blueprint) {
		table.ForeignUUID("folder_id").Nullable().References("media_folders").NullOnDelete()
		table.Boolean("is_favorite").Default(false)
		table.Timestamp("trashed_at").Nullable()
		table.Integer("width").Nullable()
		table.Integer("height").Nullable()
		table.Integer("duration_seconds").Nullable()

		table.Index("workspace_id", "deleted_at", "trashed_at", "folder_id")
		table.Index("workspace_id", "deleted_at", "is_favorite")
		table.Check("assets_width_check", "width is null or width > 0")
		table.Check("assets_height_check", "height is null or height > 0")
		table.Check("assets_duration_check", "duration_seconds is null or duration_seconds >= 0")
	})
}
