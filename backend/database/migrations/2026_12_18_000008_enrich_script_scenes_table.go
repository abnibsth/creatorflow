package migrations

import (
	"context"

	"go.laravel.com/schema"
)

func enrichScriptScenesTable(ctx context.Context) error {
	return schema.Alter(ctx, "script_scenes", func(table *schema.Blueprint) {
		table.String("title").Length(160).Default("")
		table.Text("sfx_notes").Default("")
		table.ForeignUUID("asset_id").Nullable().References("assets").NullOnDelete()
		table.Index("asset_id")
	})
}
