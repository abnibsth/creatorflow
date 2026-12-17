package ideas

import (
	"context"
	"fmt"
	"net/http"
	"slices"
	"strings"

	"go.laravel.com/date"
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
	Tag      string `json:"tag"`
	Status   string `json:"status"`
	Category string `json:"category"`
	Platform string `json:"platform"`
	Priority string `json:"priority"`
	Sort     string `json:"sort"`
	Page     int    `json:"page"`
	PerPage  int    `json:"per_page"`
}

type StoreRequest struct {
	Title             string   `json:"title"`
	Hook              *string  `json:"hook"`
	Description       *string  `json:"description"`
	Category          string   `json:"category"`
	Format            string   `json:"format"`
	Platform          string   `json:"platform"`
	Priority          string   `json:"priority"`
	EstimatedDuration *string  `json:"estimated_duration"`
	SourceKey         *string  `json:"source_key"`
	Tags              []string `json:"tags"`
	ReferenceURL      *string  `json:"reference_url"`
	Notes             *string  `json:"notes"`
}

func (f *StoreRequest) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.Title, rule.Bail, rule.Required, rule.Min(1), rule.Max(160)),
		rule.Field(&f.Hook, rule.Max(500)),
		rule.Field(&f.Description, rule.Max(5000)),
		rule.Field(&f.Category, rule.In(models.ValidIdeaCategories...)),
		rule.Field(&f.Format, rule.In(models.ValidContentFormats...)),
		rule.Field(&f.Platform, rule.In(models.ValidIdeaPlatforms...)),
		rule.Field(&f.Priority, rule.In(models.ValidIdeaPriorities...)),
		rule.Field(&f.EstimatedDuration, rule.Max(40)),
		rule.Field(&f.SourceKey, rule.Max(80)),
		rule.Field(&f.Tags, rule.Max(10), rule.Each(rule.Required, rule.Max(32))),
		rule.Field(&f.ReferenceURL, rule.Bail, rule.Max(2048), rule.URLSchemes("http", "https")),
		rule.Field(&f.Notes, rule.Max(5000)),
	)
}

type UpdateRequest struct {
	Title             validation.Sometimes[string]   `json:"title"`
	Hook              validation.Sometimes[*string]  `json:"hook"`
	Description       validation.Sometimes[*string]  `json:"description"`
	Category          validation.Sometimes[string]   `json:"category"`
	Format            validation.Sometimes[string]   `json:"format"`
	Platform          validation.Sometimes[string]   `json:"platform"`
	Priority          validation.Sometimes[string]   `json:"priority"`
	EstimatedDuration validation.Sometimes[*string]  `json:"estimated_duration"`
	Tags              validation.Sometimes[[]string] `json:"tags"`
	ReferenceURL      validation.Sometimes[*string]  `json:"reference_url"`
	Notes             validation.Sometimes[*string]  `json:"notes"`
	Version           int                            `json:"version"`
}

func (f *UpdateRequest) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.Title, rule.Bail, rule.Required, rule.Min(1), rule.Max(160)),
		rule.Field(&f.Hook, rule.Max(500)),
		rule.Field(&f.Description, rule.Max(5000)),
		rule.Field(&f.Category, rule.Bail, rule.Required, rule.In(models.ValidIdeaCategories...)),
		rule.Field(&f.Format, rule.Bail, rule.Required, rule.In(models.ValidContentFormats...)),
		rule.Field(&f.Platform, rule.Bail, rule.Required, rule.In(models.ValidIdeaPlatforms...)),
		rule.Field(&f.Priority, rule.Bail, rule.Required, rule.In(models.ValidIdeaPriorities...)),
		rule.Field(&f.EstimatedDuration, rule.Max(40)),
		rule.Field(&f.Tags, rule.Max(10), rule.Each(rule.Required, rule.Max(32))),
		rule.Field(&f.ReferenceURL, rule.Bail, rule.Max(2048), rule.URLSchemes("http", "https")),
		rule.Field(&f.Notes, rule.Max(5000)),
		rule.Field(&f.Version, rule.Bail, rule.Required, rule.Min(1)),
	)
}

func Index(r *web.Request) *web.Response {
	var params listQuery
	if err := r.QueryInto(&params); err != nil {
		return web.Fail(err)
	}

	access, _ := workspacectx.FromContext(r)
	page, perPage := api.NormalizePagination(params.Page, params.PerPage)

	q := strings.TrimSpace(params.Q)
	if len(q) > 120 {
		q = q[:120]
	}
	tag := strings.ToLower(strings.TrimSpace(params.Tag))
	status := strings.ToLower(strings.TrimSpace(params.Status))
	category := strings.ToLower(strings.TrimSpace(params.Category))
	platform := strings.ToLower(strings.TrimSpace(params.Platform))
	priority := strings.ToLower(strings.TrimSpace(params.Priority))
	sortBy := strings.ToLower(strings.TrimSpace(params.Sort))

	convertedExists := db.Table("contents").
		SelectRaw("1").
		WhereColumn("contents.workspace_id", "=", "ideas.workspace_id").
		WhereColumn("contents.idea_id", "=", "ideas.id")

	base := db.Table("ideas").WhereEq("ideas.workspace_id", access.Workspace.ID)

	switch status {
	case "", "active":
		base = base.WhereNull("ideas.archived_at")
	case "archived":
		base = base.WhereNotNull("ideas.archived_at")
	case "converted":
		base = base.WhereNull("ideas.archived_at").WhereExists(convertedExists)
	case "unconverted":
		base = base.WhereNull("ideas.archived_at").WhereNotExists(convertedExists)
	case "all":
	default:
		return web.Invalid("status", "Status filter ide tidak valid.")
	}

	if category != "" {
		if !slices.Contains(models.ValidIdeaCategories, category) {
			return web.Invalid("category", "Kategori ide tidak valid.")
		}
		base = base.WhereEq("ideas.category", category)
	}

	if platform != "" {
		if !slices.Contains(models.ValidIdeaPlatforms, platform) {
			return web.Invalid("platform", "Platform ide tidak valid.")
		}
		base = base.WhereEq("ideas.platform", platform)
	}

	if priority != "" {
		if !slices.Contains(models.ValidIdeaPriorities, priority) {
			return web.Invalid("priority", "Prioritas ide tidak valid.")
		}
		base = base.WhereEq("ideas.priority", priority)
	}

	if q != "" {
		pattern := "%" + q + "%"
		base = base.WhereGroup(func(qb *db.Query) *db.Query {
			return qb.WhereLike("ideas.title", pattern, false).
				OrWhereLike("ideas.hook", pattern, false).
				OrWhereLike("ideas.description", pattern, false).
				OrWhereLike("ideas.notes", pattern, false)
		})
	}

	if tag != "" {
		base = base.WhereJSONContains("ideas.tags", []string{tag})
	}

	total, err := base.Count(r)
	if err != nil {
		return web.Fail(err)
	}

	convertedSub := db.Table("contents").
		Select("contents.id").
		WhereColumn("contents.workspace_id", "=", "ideas.workspace_id").
		WhereColumn("contents.idea_id", "=", "ideas.id").
		Limit(1)

	query := base.
		Select("ideas.*").
		SelectSub(convertedSub, "converted_content_id")

	switch sortBy {
	case "", "updated_desc":
		query = query.OrderByDesc("ideas.updated_at").OrderByDesc("ideas.id")
	case "created_desc":
		query = query.OrderByDesc("ideas.created_at").OrderByDesc("ideas.id")
	case "priority_desc":
		query = query.InOrderOf("ideas.priority", "high", "medium", "low").
			OrderByDesc("ideas.updated_at").
			OrderByDesc("ideas.id")
	case "title_asc":
		query = query.OrderBy("ideas.title").OrderBy("ideas.id")
	default:
		return web.Invalid("sort", "Opsi urutan ide tidak valid.")
	}

	items, err := query.
		ForPage(page, perPage).
		Get[models.IdeaListItem](r)
	if err != nil {
		return web.Fail(err)
	}

	return api.List(items, api.Meta{
		Page:    page,
		PerPage: perPage,
		Total:   total,
	}).WithHeader("Cache-Control", "no-store")
}

func Store(r *web.Request) *web.Response {
	form, err := r.Validate[StoreRequest]()
	if err != nil {
		return web.Fail(err)
	}

	access, _ := workspacectx.FromContext(r)
	user := models.CurrentUser(r)

	title := strings.TrimSpace(form.Title)
	format := models.FormatShortVideo
	if trimmed := strings.TrimSpace(form.Format); trimmed != "" {
		format = models.ContentFormat(trimmed)
	}
	category := models.CategoryGeneral
	if trimmed := strings.ToLower(strings.TrimSpace(form.Category)); trimmed != "" {
		category = models.IdeaCategory(trimmed)
	}
	platform := models.PlatformTikTok
	if trimmed := strings.ToLower(strings.TrimSpace(form.Platform)); trimmed != "" {
		platform = models.Platform(trimmed)
	}
	priority := models.PriorityMedium
	if trimmed := strings.ToLower(strings.TrimSpace(form.Priority)); trimmed != "" {
		priority = models.IdeaPriority(trimmed)
	}
	sourceKey := trimOptionalLowerString(form.SourceKey)

	var idea models.Idea
	err = db.Transaction(r, func(ctx context.Context) error {
		if sourceKey != nil {
			duplicateCount, err := db.Table("ideas").
				WhereEq("workspace_id", access.Workspace.ID).
				WhereNull("archived_at").
				WhereGroup(func(qb *db.Query) *db.Query {
					return qb.WhereEq("source_key", *sourceKey).
						OrWhereRaw("lower(trim(title)) = lower(?)", title)
				}).
				Count(ctx)
			if err != nil {
				return fmt.Errorf("checking duplicate idea: %w", err)
			}
			if duplicateCount > 0 {
				return api.NewError(
					http.StatusConflict,
					"DUPLICATE_IDEA",
					"Ide ini sudah tersimpan di Kotak Ide Anda.",
				)
			}
		}

		idea = models.Idea{
			WorkspaceID:       access.Workspace.ID,
			Title:             title,
			Hook:              trimOptionalString(form.Hook),
			Description:       trimOptionalString(form.Description),
			Category:          category,
			Format:            format,
			Platform:          platform,
			Priority:          priority,
			EstimatedDuration: trimOptionalString(form.EstimatedDuration),
			SourceKey:         sourceKey,
			Tags:              db.NewJSON(models.NormalizeTags(form.Tags)),
			ReferenceURL:      trimOptionalString(form.ReferenceURL),
			Notes:             trimOptionalString(form.Notes),
			Version:           1,
		}
		if err := model.Create(ctx, &idea); err != nil {
			return fmt.Errorf("creating idea: %w", err)
		}

		return actions.RecordActivity(
			ctx,
			access.Workspace.ID,
			nil,
			user.ID,
			"idea.created",
			fmt.Sprintf("Ide baru \"%s\" ditambahkan.", idea.Title),
			map[string]any{
				"idea_id":  idea.ID.String(),
				"format":   string(idea.Format),
				"category": string(idea.Category),
				"platform": string(idea.Platform),
			},
		)
	})
	if err != nil {
		return web.Fail(err)
	}

	return api.Created(models.IdeaListItem{Idea: idea}).
		WithHeader("Cache-Control", "no-store")
}

func Show(r *web.Request) *web.Response {
	ideaID, ok := api.ParsePathUUID(r, "idea")
	if !ok {
		return web.Abort(http.StatusNotFound)
	}

	access, _ := workspacectx.FromContext(r)
	item, err := actions.LoadIdeaItem(r, access.Workspace.ID, ideaID)
	if err != nil {
		return web.Fail(err)
	}

	return api.OK(item).WithHeader("Cache-Control", "no-store")
}

func Update(r *web.Request) *web.Response {
	ideaID, ok := api.ParsePathUUID(r, "idea")
	if !ok {
		return web.Abort(http.StatusNotFound)
	}

	form, err := r.Validate[UpdateRequest]()
	if err != nil {
		return web.Fail(err)
	}

	access, _ := workspacectx.FromContext(r)
	var updated models.IdeaListItem

	err = db.Transaction(r, func(ctx context.Context) error {
		idea, err := model.Query[models.Idea]().
			WhereEq("workspace_id", access.Workspace.ID).
			WhereEq("id", ideaID).
			First(ctx)
		if err != nil {
			return err
		}

		if idea.Version != form.Version {
			return api.NewError(
				http.StatusConflict,
				"VERSION_CONFLICT",
				"Ide sudah diperbarui di sesi lain. Muat ulang data terbaru lalu coba lagi.",
			)
		}

		values := db.Values{
			"version":    db.Raw("version + ?", 1),
			"updated_at": date.Now(ctx).UTC(),
		}

		if title, ok := form.Title.Get(); ok {
			values["title"] = strings.TrimSpace(title)
		}
		if hook, ok := form.Hook.Get(); ok {
			values["hook"] = trimOptionalString(hook)
		}
		if desc, ok := form.Description.Get(); ok {
			values["description"] = trimOptionalString(desc)
		}
		if category, ok := form.Category.Get(); ok {
			values["category"] = strings.ToLower(strings.TrimSpace(category))
		}
		if format, ok := form.Format.Get(); ok {
			values["format"] = strings.TrimSpace(format)
		}
		if platform, ok := form.Platform.Get(); ok {
			values["platform"] = strings.ToLower(strings.TrimSpace(platform))
		}
		if priority, ok := form.Priority.Get(); ok {
			values["priority"] = strings.ToLower(strings.TrimSpace(priority))
		}
		if duration, ok := form.EstimatedDuration.Get(); ok {
			values["estimated_duration"] = trimOptionalString(duration)
		}
		if tags, ok := form.Tags.Get(); ok {
			values["tags"] = db.NewJSON(models.NormalizeTags(tags))
		}
		if refURL, ok := form.ReferenceURL.Get(); ok {
			values["reference_url"] = trimOptionalString(refURL)
		}
		if notes, ok := form.Notes.Get(); ok {
			values["notes"] = trimOptionalString(notes)
		}

		affected, err := db.Table("ideas").
			WhereEq("id", idea.ID).
			WhereEq("workspace_id", access.Workspace.ID).
			WhereEq("version", form.Version).
			Update(ctx, values)
		if err != nil {
			return fmt.Errorf("updating idea: %w", err)
		}
		if affected == 0 {
			return api.NewError(
				http.StatusConflict,
				"VERSION_CONFLICT",
				"Ide sudah diperbarui secara bersamaan. Muat ulang lalu coba lagi.",
			)
		}

		updated, err = actions.LoadIdeaItem(ctx, access.Workspace.ID, idea.ID)
		return err
	})
	if err != nil {
		return web.Fail(err)
	}

	return api.OK(updated).WithHeader("Cache-Control", "no-store")
}

func Destroy(r *web.Request) *web.Response {
	ideaID, ok := api.ParsePathUUID(r, "idea")
	if !ok {
		return web.Abort(http.StatusNotFound)
	}

	permanentParam := strings.ToLower(strings.TrimSpace(r.URL.Query().Get("permanent")))
	permanent := permanentParam == "1" || permanentParam == "true"

	access, _ := workspacectx.FromContext(r)
	user := models.CurrentUser(r)

	if permanent {
		err := db.Transaction(r, func(ctx context.Context) error {
			idea, err := model.Query[models.Idea]().
				WhereEq("workspace_id", access.Workspace.ID).
				WhereEq("id", ideaID).
				First(ctx)
			if err != nil {
				return err
			}

			linkedCount, err := db.Table("contents").
				WhereEq("workspace_id", access.Workspace.ID).
				WhereEq("idea_id", idea.ID).
				Count(ctx)
			if err != nil {
				return fmt.Errorf("checking linked content for idea delete: %w", err)
			}
			if linkedCount > 0 {
				return api.NewError(
					http.StatusConflict,
					"IDEA_CONVERTED",
					"Ide yang sudah masuk produksi tidak dapat dihapus permanen agar jejak konten tetap terjaga. Gunakan arsip.",
				)
			}

			if _, err := db.Table("ideas").
				WhereEq("id", idea.ID).
				WhereEq("workspace_id", access.Workspace.ID).
				Delete(ctx); err != nil {
				return fmt.Errorf("deleting idea permanently: %w", err)
			}

			return actions.RecordActivity(
				ctx,
				access.Workspace.ID,
				nil,
				user.ID,
				"idea.deleted",
				fmt.Sprintf("Ide \"%s\" dihapus permanen.", idea.Title),
				map[string]any{"idea_id": idea.ID.String()},
			)
		})
		if err != nil {
			return web.Fail(err)
		}

		return web.NoContent().WithHeader("Cache-Control", "no-store")
	}

	var archived models.IdeaListItem

	err := db.Transaction(r, func(ctx context.Context) error {
		idea, err := model.Query[models.Idea]().
			WhereEq("workspace_id", access.Workspace.ID).
			WhereEq("id", ideaID).
			First(ctx)
		if err != nil {
			return err
		}

		if idea.ArchivedAt == nil {
			now := date.Now(ctx).UTC()
			if _, err := db.Table("ideas").
				WhereEq("id", idea.ID).
				WhereEq("workspace_id", access.Workspace.ID).
				Update(ctx, db.Values{
					"archived_at": now,
					"version":     db.Raw("version + ?", 1),
					"updated_at":  now,
				}); err != nil {
				return fmt.Errorf("archiving idea: %w", err)
			}

			if err := actions.RecordActivity(
				ctx,
				access.Workspace.ID,
				nil,
				user.ID,
				"idea.archived",
				fmt.Sprintf("Ide \"%s\" diarsipkan.", idea.Title),
				map[string]any{"idea_id": idea.ID.String()},
			); err != nil {
				return err
			}
		}

		archived, err = actions.LoadIdeaItem(ctx, access.Workspace.ID, idea.ID)
		return err
	})
	if err != nil {
		return web.Fail(err)
	}

	return api.OK(archived).WithHeader("Cache-Control", "no-store")
}

func trimOptionalString(v *string) *string {
	if v == nil {
		return nil
	}
	trimmed := strings.TrimSpace(*v)
	if trimmed == "" {
		return nil
	}

	return &trimmed
}

func trimOptionalLowerString(v *string) *string {
	if v == nil {
		return nil
	}
	trimmed := strings.ToLower(strings.TrimSpace(*v))
	if trimmed == "" {
		return nil
	}

	return &trimmed
}
