package migrations

import (
	"context"

	"go.laravel.com/schema"
)

func createMediaAndAnalyticsTables(ctx context.Context) error {
	err := schema.Create(ctx, "assets", func(table *schema.Blueprint) {
		table.UUID("id").Primary()
		table.ForeignUUID("workspace_id").References("workspaces").CascadeOnDelete()
		table.String("object_key").Length(255).Unique()
		table.String("filename").Length(255)
		table.String("mime").Length(120)
		table.BigInteger("bytes")
		table.ForeignUUID("created_by").References("users").RestrictOnDelete()
		table.Timestamp("deleted_at").Nullable()
		table.Timestamps()

		table.Index("workspace_id", "deleted_at", "created_at")
		table.Check("assets_bytes_check", "bytes > 0")
	})
	if err != nil {
		return err
	}

	err = schema.Create(ctx, "content_assets", func(table *schema.Blueprint) {
		table.UUID("id").Primary()
		table.ForeignUUID("workspace_id").References("workspaces").CascadeOnDelete()
		table.ForeignUUID("content_id").References("contents").CascadeOnDelete()
		table.ForeignUUID("asset_id").References("assets").CascadeOnDelete()
		table.Timestamps()

		table.Unique("content_id", "asset_id")
		table.Index("workspace_id", "content_id")
		table.Index("workspace_id", "asset_id")
	})
	if err != nil {
		return err
	}

	return schema.Create(ctx, "metric_snapshots", func(table *schema.Blueprint) {
		table.UUID("id").Primary()
		table.ForeignUUID("workspace_id").References("workspaces").CascadeOnDelete()
		table.ForeignUUID("publication_id").References("publications").CascadeOnDelete()
		table.String("source").Length(24).Default("manual")
		table.Timestamp("observed_at")
		table.BigInteger("views").Nullable()
		table.BigInteger("likes").Nullable()
		table.BigInteger("comments").Nullable()
		table.BigInteger("shares").Nullable()
		table.BigInteger("watch_time_seconds").Nullable()
		table.Text("notes").Nullable()
		table.ForeignUUID("created_by").References("users").RestrictOnDelete()
		table.Timestamps()

		table.Unique("publication_id", "source", "observed_at")
		table.Index("publication_id", "observed_at")
		table.Index("workspace_id", "observed_at")
		table.Check("metric_snapshots_source_check", "source in ('manual')")
		table.Check("metric_snapshots_views_check", "views is null or views >= 0")
		table.Check("metric_snapshots_likes_check", "likes is null or likes >= 0")
		table.Check("metric_snapshots_comments_check", "comments is null or comments >= 0")
		table.Check("metric_snapshots_shares_check", "shares is null or shares >= 0")
		table.Check("metric_snapshots_watch_time_check", "watch_time_seconds is null or watch_time_seconds >= 0")
	})
}
