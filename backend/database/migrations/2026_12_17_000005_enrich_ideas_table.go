package migrations

import (
	"context"

	"go.laravel.com/schema"
)

func enrichIdeasTable(ctx context.Context) error {
	return schema.Alter(ctx, "ideas", func(table *schema.Blueprint) {
		table.Text("hook").Nullable()
		table.String("category").Length(48).Default("umum")
		table.String("platform").Length(32).Default("tiktok")
		table.String("priority").Length(16).Default("medium")
		table.String("estimated_duration").Length(40).Nullable()
		table.String("source_key").Length(80).Nullable()

		table.Index("workspace_id", "category")
		table.Index("workspace_id", "platform")
		table.Index("workspace_id", "priority")
		table.Index("workspace_id", "source_key")

		table.Check("ideas_platform_check", "platform in ('tiktok', 'youtube_shorts', 'instagram_reels', 'youtube')")
		table.Check("ideas_priority_check", "priority in ('low', 'medium', 'high')")
	})
}
