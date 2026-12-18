package scripts

import (
	"cmp"
	"net/http"
	"slices"
	"strings"
	"time"
	"uuid"

	"go.laravel.com/db"
	"go.laravel.com/model"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/actions"
	"app/models"
	"app/support/api"
	workspacectx "app/workspaces"
)

type listQuery struct {
	Q        string `json:"q"`
	Status   string `json:"status"`
	Platform string `json:"platform"`
	Sort     string `json:"sort"`
	Page     int    `json:"page"`
	PerPage  int    `json:"per_page"`
}

type joinedScriptRow struct {
	ContentID        uuid.UUID            `json:"content_id"`
	WorkspaceID      uuid.UUID            `json:"workspace_id"`
	IdeaID           *uuid.UUID           `json:"idea_id"`
	Title            string               `json:"title"`
	Format           models.ContentFormat `json:"format"`
	Category         models.IdeaCategory  `json:"category"`
	Stage            models.ContentStage  `json:"stage"`
	Platforms        db.JSON[[]string]    `json:"platforms"`
	ContentVersion   int                  `json:"content_version"`
	ContentCreatedAt time.Time            `json:"content_created_at"`
	ContentUpdatedAt time.Time            `json:"content_updated_at"`
	ScriptID         *uuid.UUID           `json:"script_id"`
	ScriptHook       *string              `json:"script_hook"`
	ScriptBody       *string              `json:"script_body"`
	ScriptCTA        *string              `json:"script_cta"`
	ScriptVersion    *int                 `json:"script_version"`
	ScriptUpdatedAt  *time.Time           `json:"script_updated_at"`
}

type sceneSummaryRow struct {
	ScriptID        uuid.UUID `json:"script_id"`
	Narration       string    `json:"narration"`
	DurationSeconds *int      `json:"duration_seconds"`
}

type SceneInput struct {
	Title           string  `json:"title"`
	Narration       string  `json:"narration"`
	Visual          string  `json:"visual"`
	SFXNotes        string  `json:"sfx_notes"`
	DurationSeconds *int    `json:"duration_seconds"`
	AssetID         *string `json:"asset_id"`
}

func (s *SceneInput) Rules() validation.Rules {
	return validation.For(s,
		rule.Field(&s.Title, rule.Max(160)),
		rule.Field(&s.Narration, rule.Max(5000)),
		rule.Field(&s.Visual, rule.Max(5000)),
		rule.Field(&s.SFXNotes, rule.Max(1000)),
		rule.Field(&s.DurationSeconds, rule.Min(0), rule.Max(36000)),
		rule.Field(&s.AssetID, rule.UUID),
	)
}

type UpdateRequest struct {
	Hook    string       `json:"hook"`
	Body    string       `json:"body"`
	CTA     string       `json:"cta"`
	Version int          `json:"version"`
	Scenes  []SceneInput `json:"scenes"`
}

func (f *UpdateRequest) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.Hook, rule.Max(2000)),
		rule.Field(&f.Body, rule.Max(50000)),
		rule.Field(&f.CTA, rule.Max(1000)),
		rule.Field(&f.Version, rule.Bail, rule.Required, rule.Min(0)),
		rule.Field(&f.Scenes, rule.Max(100)),
	)
}

func countWords(parts ...string) int {
	total := 0
	for _, part := range parts {
		total += len(strings.Fields(part))
	}
	return total
}

func makeHookPreview(hook, body string) string {
	src := strings.TrimSpace(hook)
	if src == "" {
		src = strings.TrimSpace(body)
	}
	if src == "" {
		return ""
	}
	// Normalize newlines/tabs into single spaces for clean single-line previews.
	normalized := strings.Join(strings.Fields(src), " ")
	runes := []rune(normalized)
	if len(runes) > 160 {
		return string(runes[:157]) + "..."
	}
	return normalized
}

func deriveScriptStatus(hasScript bool, stage models.ContentStage) models.ScriptStatus {
	if !hasScript {
		return models.ScriptStatusEmpty
	}
	switch stage {
	case models.StageReady, models.StageCompleted:
		return models.ScriptStatusReady
	case models.StageProduction, models.StageReview:
		return models.ScriptStatusInProduction
	default:
		return models.ScriptStatusDrafting
	}
}

func Index(r *web.Request) *web.Response {
	var params listQuery
	if err := r.QueryInto(&params); err != nil {
		return web.Fail(err)
	}

	access, _ := workspacectx.FromContext(r)
	page, perPage := api.NormalizePagination(params.Page, params.PerPage)

	q := strings.ToLower(strings.TrimSpace(params.Q))
	if len(q) > 120 {
		q = q[:120]
	}

	statusFilter := strings.ToLower(strings.TrimSpace(params.Status))
	if statusFilter != "" && statusFilter != "all" && !slices.Contains(models.ValidScriptStatuses, statusFilter) {
		return web.Invalid("status", "Filter status naskah tidak valid.")
	}

	platformFilter := strings.ToLower(strings.TrimSpace(params.Platform))
	if platformFilter != "" && !slices.Contains(models.ValidPlatforms, platformFilter) {
		return web.Invalid("platform", "Filter platform tidak valid.")
	}

	sortBy := strings.ToLower(strings.TrimSpace(params.Sort))
	switch sortBy {
	case "", "updated_desc", "created_desc", "title_asc", "duration_desc":
	default:
		return web.Invalid("sort", "Pilihan urutan naskah tidak valid.")
	}

	base := db.Table("contents as c").
		LeftJoinOn("scripts as s", func(qb *db.Query) *db.Query {
			return qb.WhereColumn("s.content_id", "=", "c.id").
				WhereColumn("s.workspace_id", "=", "c.workspace_id")
		}).
		WhereEq("c.workspace_id", access.Workspace.ID).
		WhereNull("c.archived_at")

	if platformFilter != "" {
		base = base.WhereJSONContains("c.platforms", []string{platformFilter})
	}

	rows, err := base.
		Select(
			"c.id as content_id",
			"c.workspace_id",
			"c.idea_id",
			"c.title",
			"c.format",
			"c.category",
			"c.stage",
			"c.platforms",
			"c.version as content_version",
			"c.created_at as content_created_at",
			"c.updated_at as content_updated_at",
			"s.id as script_id",
			"s.hook as script_hook",
			"s.body as script_body",
			"s.cta as script_cta",
			"s.version as script_version",
			"s.updated_at as script_updated_at",
		).
		Get[joinedScriptRow](r)
	if err != nil {
		return web.Fail(err)
	}

	// Batch-load scenes for all scripts in one query (no N+1).
	scriptIDs := make([]uuid.UUID, 0, len(rows))
	for _, row := range rows {
		if row.ScriptID != nil {
			scriptIDs = append(scriptIDs, *row.ScriptID)
		}
	}

	type sceneAgg struct {
		count     int
		duration  int
		wordCount int
	}
	scenesByScript := make(map[uuid.UUID]sceneAgg, len(scriptIDs))
	if len(scriptIDs) > 0 {
		sceneRows, err := db.Table("script_scenes").
			WhereIn("script_id", scriptIDs).
			Select("script_id", "narration", "duration_seconds").
			Get[sceneSummaryRow](r)
		if err != nil {
			return web.Fail(err)
		}
		for _, sc := range sceneRows {
			agg := scenesByScript[sc.ScriptID]
			agg.count++
			if sc.DurationSeconds != nil && *sc.DurationSeconds > 0 {
				agg.duration += *sc.DurationSeconds
			}
			agg.wordCount += countWords(sc.Narration)
			scenesByScript[sc.ScriptID] = agg
		}
	}

	filtered := make([]models.ScriptListItem, 0, len(rows))
	for _, row := range rows {
		hook := ""
		body := ""
		cta := ""
		if row.ScriptHook != nil {
			hook = *row.ScriptHook
		}
		if row.ScriptBody != nil {
			body = *row.ScriptBody
		}
		if row.ScriptCTA != nil {
			cta = *row.ScriptCTA
		}

		if q != "" {
			matches := strings.Contains(strings.ToLower(row.Title), q) ||
				strings.Contains(strings.ToLower(hook), q) ||
				strings.Contains(strings.ToLower(body), q) ||
				strings.Contains(strings.ToLower(cta), q)
			if !matches {
				continue
			}
		}

		var agg sceneAgg
		if row.ScriptID != nil {
			agg = scenesByScript[*row.ScriptID]
		}

		scriptWords := countWords(hook, body, cta)
		wordCount := scriptWords
		if wordCount == 0 {
			wordCount = agg.wordCount
		}

		hasScript := row.ScriptID != nil &&
			(wordCount > 0 || agg.count > 0 || strings.TrimSpace(hook) != "" || strings.TrimSpace(body) != "" || strings.TrimSpace(cta) != "")

		scriptStatus := deriveScriptStatus(hasScript, row.Stage)
		if statusFilter != "" && statusFilter != "all" && string(scriptStatus) != statusFilter {
			continue
		}

		scriptVersion := 0
		if row.ScriptVersion != nil {
			scriptVersion = *row.ScriptVersion
		}
		lastModified := row.ContentUpdatedAt
		if row.ScriptUpdatedAt != nil && row.ScriptUpdatedAt.After(lastModified) {
			lastModified = *row.ScriptUpdatedAt
		}

		filtered = append(filtered, models.ScriptListItem{
			ContentID:                 row.ContentID,
			WorkspaceID:               row.WorkspaceID,
			IdeaID:                    row.IdeaID,
			Title:                     row.Title,
			Format:                    row.Format,
			Category:                  row.Category,
			Stage:                     row.Stage,
			Platforms:                 row.Platforms,
			ContentVersion:            row.ContentVersion,
			ContentCreatedAt:          row.ContentCreatedAt,
			ContentUpdatedAt:          row.ContentUpdatedAt,
			ScriptID:                  row.ScriptID,
			ScriptVersion:             scriptVersion,
			ScriptUpdatedAt:           row.ScriptUpdatedAt,
			LastModifiedAt:            lastModified,
			HasScript:                 hasScript,
			ScriptStatus:              scriptStatus,
			HookPreview:               makeHookPreview(hook, body),
			WordCount:                 wordCount,
			SceneCount:                agg.count,
			StoryboardDurationSeconds: agg.duration,
		})
	}

	slices.SortFunc(filtered, func(a, b models.ScriptListItem) int {
		switch sortBy {
		case "created_desc":
			if !a.ContentCreatedAt.Equal(b.ContentCreatedAt) {
				if a.ContentCreatedAt.After(b.ContentCreatedAt) {
					return -1
				}
				return 1
			}
		case "title_asc":
			if c := cmp.Compare(strings.ToLower(a.Title), strings.ToLower(b.Title)); c != 0 {
				return c
			}
		case "duration_desc":
			durA := a.StoryboardDurationSeconds
			if durA == 0 && a.WordCount > 0 {
				durA = int((float64(a.WordCount) / 130.0) * 60.0)
			}
			durB := b.StoryboardDurationSeconds
			if durB == 0 && b.WordCount > 0 {
				durB = int((float64(b.WordCount) / 130.0) * 60.0)
			}
			if c := cmp.Compare(durB, durA); c != 0 {
				return c
			}
		default: // updated_desc
			if !a.LastModifiedAt.Equal(b.LastModifiedAt) {
				if a.LastModifiedAt.After(b.LastModifiedAt) {
					return -1
				}
				return 1
			}
		}
		return cmp.Compare(b.ContentID.String(), a.ContentID.String())
	})

	total := len(filtered)
	start := (page - 1) * perPage
	if start > total {
		start = total
	}
	end := start + perPage
	if end > total {
		end = total
	}
	pageItems := filtered[start:end]
	if pageItems == nil {
		pageItems = []models.ScriptListItem{}
	}

	return api.List(pageItems, api.Meta{
		Page:    page,
		PerPage: perPage,
		Total:   total,
	}).WithHeader("Cache-Control", "no-store")
}

func Show(r *web.Request) *web.Response {
	contentID, ok := api.ParsePathUUID(r, "content")
	if !ok {
		return web.Abort(http.StatusNotFound)
	}

	access, _ := workspacectx.FromContext(r)

	if _, err := model.Query[models.Content]().
		WhereEq("workspace_id", access.Workspace.ID).
		WhereEq("id", contentID).
		First(r); err != nil {
		return web.Fail(err)
	}

	script, err := model.Query[models.Script]().
		WhereEq("workspace_id", access.Workspace.ID).
		WhereEq("content_id", contentID).
		First(r)
	if db.IsNotFound(err) {
		return api.OK(models.ScriptDetail{
			ID:        nil,
			ContentID: contentID,
			Hook:      "",
			Body:      "",
			CTA:       "",
			Version:   0,
			UpdatedAt: nil,
			Scenes:    []models.ScriptScene{},
		}).WithHeader("Cache-Control", "no-store")
	}
	if err != nil {
		return web.Fail(err)
	}

	scenes, err := model.Query[models.ScriptScene]().
		WhereEq("script_id", script.ID).
		OrderBy("position").
		OrderBy("id").
		Get(r)
	if err != nil {
		return web.Fail(err)
	}

	scriptID := script.ID
	updatedAt := script.UpdatedAt

	return api.OK(models.ScriptDetail{
		ID:        &scriptID,
		ContentID: contentID,
		Hook:      script.Hook,
		Body:      script.Body,
		CTA:       script.CTA,
		Version:   script.Version,
		UpdatedAt: &updatedAt,
		Scenes:    scenes,
	}).WithHeader("Cache-Control", "no-store")
}

func Update(r *web.Request) *web.Response {
	contentID, ok := api.ParsePathUUID(r, "content")
	if !ok {
		return web.Abort(http.StatusNotFound)
	}

	form, err := r.Validate[UpdateRequest]()
	if err != nil {
		return web.Fail(err)
	}

	access, _ := workspacectx.FromContext(r)
	user := models.CurrentUser(r)

	scenes := make([]actions.ScriptSceneInput, 0, len(form.Scenes))
	for _, scene := range form.Scenes {
		var parsedAssetID *uuid.UUID
		if scene.AssetID != nil && strings.TrimSpace(*scene.AssetID) != "" {
			var id uuid.UUID
			if err := id.UnmarshalText([]byte(strings.TrimSpace(*scene.AssetID))); err != nil {
				return web.Invalid("scenes", "Format UUID aset media pada scene tidak valid.")
			}
			parsedAssetID = &id
		}
		scenes = append(scenes, actions.ScriptSceneInput{
			Title:           scene.Title,
			Narration:       scene.Narration,
			Visual:          scene.Visual,
			SFXNotes:        scene.SFXNotes,
			DurationSeconds: scene.DurationSeconds,
			AssetID:         parsedAssetID,
		})
	}

	detail, err := actions.SaveScript(r, access.Workspace.ID, contentID, user.ID, actions.SaveScriptInput{
		Hook:    form.Hook,
		Body:    form.Body,
		CTA:     form.CTA,
		Version: form.Version,
		Scenes:  scenes,
	})
	if err != nil {
		return web.Fail(err)
	}

	return api.OK(detail).WithHeader("Cache-Control", "no-store")
}
