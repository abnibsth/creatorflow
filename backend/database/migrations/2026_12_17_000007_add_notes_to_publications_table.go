package migrations

import (
	"context"

	"go.laravel.com/schema"
)

func addNotesToPublicationsTable(ctx context.Context) error {
	return schema.Alter(ctx, "publications", func(table *schema.Blueprint) {
		table.Text("notes").Nullable()
	})
}
