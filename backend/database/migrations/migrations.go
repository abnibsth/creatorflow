package migrations

import "go.laravel.com/db"

var All = []db.Migration{
	{Name: "0001_01_01_000000_create_users_table", Run: createUsersTable},
	{Name: "0001_01_01_000001_create_cache_table", Run: createCacheTable},
	{Name: "0001_01_01_000002_create_jobs_table", Run: createJobsTable},
	{Name: "2026_12_16_000001_create_workspaces_tables", Run: createWorkspacesTables},
	{Name: "2026_12_16_000002_create_production_tables", Run: createProductionTables},
	{Name: "2026_12_16_000003_create_publications_table", Run: createPublicationsTable},
	{Name: "2026_12_16_000004_create_media_and_analytics_tables", Run: createMediaAndAnalyticsTables},
	{Name: "2026_12_17_000005_enrich_ideas_table", Run: enrichIdeasTable},
	{Name: "2026_12_17_000006_enrich_contents_table", Run: enrichContentsTable},
	{Name: "2026_12_17_000007_add_notes_to_publications_table", Run: addNotesToPublicationsTable},
	{Name: "2026_12_18_000008_enrich_script_scenes_table", Run: enrichScriptScenesTable},
	{Name: "2026_12_18_000009_add_media_folders_and_enrich_assets", Run: addMediaFoldersAndEnrichAssets},
}
