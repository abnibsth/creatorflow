package migrations

import (
	"context"

	"go.laravel.com/schema"
)

func createPublicationsTable(ctx context.Context) error {
	return schema.Create(ctx, "publications", func(table *schema.Blueprint) {
		table.UUID("id").Primary()
		table.ForeignUUID("workspace_id").References("workspaces").CascadeOnDelete()
		table.ForeignUUID("content_id").References("contents").CascadeOnDelete()
		table.String("platform").Length(32)
		table.Text("caption").Default("")
		table.String("status").Length(24).Default("draft")
		table.Timestamp("scheduled_at").Nullable()
		table.Timestamp("published_at").Nullable()
		table.String("published_url").Length(2048).Nullable()
		table.Integer("version").Default(1)
		table.Timestamps()

		table.Index("workspace_id", "scheduled_at")
		table.Index("workspace_id", "content_id", "status")
		table.Index("workspace_id", "status", "scheduled_at")
		table.Check("publications_platform_check", "platform in ('tiktok', 'youtube_shorts', 'instagram_reels')")
		table.Check("publications_status_check", "status in ('draft', 'scheduled', 'published', 'canceled')")
		table.Check("publications_version_check", "version >= 1")
		table.Check("publications_scheduled_check", "status <> 'scheduled' or scheduled_at is not null")
		table.Check("publications_published_check", "status <> 'published' or (published_at is not null and published_url is not null)")
	})
}
