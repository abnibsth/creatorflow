package migrations

import (
	"context"

	"go.laravel.com/schema"
)

func createProductionTables(ctx context.Context) error {
	err := schema.Create(ctx, "ideas", func(table *schema.Blueprint) {
		table.UUID("id").Primary()
		table.ForeignUUID("workspace_id").References("workspaces").CascadeOnDelete()
		table.String("title").Length(160)
		table.Text("description").Nullable()
		table.String("format").Length(40).Default("short_video")
		table.JSONB("tags").Default("[]")
		table.String("reference_url").Length(2048).Nullable()
		table.Text("notes").Nullable()
		table.Timestamp("archived_at").Nullable()
		table.Integer("version").Default(1)
		table.Timestamps()

		table.Index("workspace_id", "archived_at", "updated_at")
		table.Check("ideas_version_check", "version >= 1")
	})
	if err != nil {
		return err
	}

	err = schema.Create(ctx, "contents", func(table *schema.Blueprint) {
		table.UUID("id").Primary()
		table.ForeignUUID("workspace_id").References("workspaces").CascadeOnDelete()
		table.ForeignUUID("idea_id").Nullable().References("ideas").NullOnDelete()
		table.String("title").Length(160)
		table.String("format").Length(40).Default("short_video")
		table.String("stage").Length(32).Default("draft")
		table.JSONB("tags").Default("[]")
		table.JSONB("platforms").Default("[]")
		table.Text("notes").Nullable()
		table.String("source_reference_url").Length(2048).Nullable()
		table.Timestamp("due_at").Nullable()
		table.Timestamp("archived_at").Nullable()
		table.Integer("version").Default(1)
		table.Timestamps()

		table.Unique("workspace_id", "idea_id")
		table.Index("workspace_id", "stage", "updated_at")
		table.Index("workspace_id", "archived_at", "updated_at")
		table.Check("contents_stage_check", "stage in ('draft', 'scripting', 'production', 'review', 'ready', 'completed')")
		table.Check("contents_version_check", "version >= 1")
	})
	if err != nil {
		return err
	}

	err = schema.Create(ctx, "scripts", func(table *schema.Blueprint) {
		table.UUID("id").Primary()
		table.ForeignUUID("workspace_id").References("workspaces").CascadeOnDelete()
		table.ForeignUUID("content_id").References("contents").CascadeOnDelete()
		table.Text("hook").Default("")
		table.Text("body").Default("")
		table.Text("cta").Default("")
		table.Integer("version").Default(1)
		table.Timestamps()

		table.Unique("content_id")
		table.Index("workspace_id", "content_id")
		table.Check("scripts_version_check", "version >= 1")
	})
	if err != nil {
		return err
	}

	err = schema.Create(ctx, "script_scenes", func(table *schema.Blueprint) {
		table.UUID("id").Primary()
		table.ForeignUUID("script_id").References("scripts").CascadeOnDelete()
		table.Integer("position")
		table.Text("narration").Default("")
		table.Text("visual").Default("")
		table.Integer("duration_seconds").Nullable()
		table.Timestamps()

		table.Unique("script_id", "position")
		table.Check("script_scenes_position_check", "position >= 1")
		table.Check("script_scenes_duration_check", "duration_seconds is null or duration_seconds >= 0")
	})
	if err != nil {
		return err
	}

	err = schema.Create(ctx, "checklist_items", func(table *schema.Blueprint) {
		table.UUID("id").Primary()
		table.ForeignUUID("workspace_id").References("workspaces").CascadeOnDelete()
		table.ForeignUUID("content_id").References("contents").CascadeOnDelete()
		table.String("title").Length(160)
		table.Integer("position").Default(1)
		table.Timestamp("completed_at").Nullable()
		table.Timestamps()

		table.Index("content_id", "position")
		table.Index("workspace_id", "content_id")
	})
	if err != nil {
		return err
	}

	return schema.Create(ctx, "activity_events", func(table *schema.Blueprint) {
		table.UUID("id").Primary()
		table.ForeignUUID("workspace_id").References("workspaces").CascadeOnDelete()
		table.ForeignUUID("content_id").Nullable().References("contents").CascadeOnDelete()
		table.ForeignUUID("actor_id").References("users").RestrictOnDelete()
		table.String("action").Length(64)
		table.String("summary").Length(240)
		table.JSONB("metadata").Default("{}")
		table.Timestamp("created_at")

		table.Index("workspace_id", "created_at")
		table.Index("content_id", "created_at")
	})
}
