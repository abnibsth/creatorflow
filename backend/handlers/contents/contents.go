package contents

import (
	"context"
	"fmt"
	"net/http"
	"slices"
	"strings"
	"time"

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
	Stage    string `json:"stage"`
	Category string `json:"category"`
	Format   string `json:"format"`
	Platform string `json:"platform"`
	Priority string `json:"priority"`
	Deadline string `json:"deadline"`
	Sort     string `json:"sort"`
	Archived string `json:"archived"`
	Page     int    `json:"page"`
	PerPage  int    `json:"per_page"`
}

type StoreRequest struct {
	Title              string     `json:"title"`
	Category           string     `json:"category"`
	Format             string     `json:"format"`
	Priority           string     `json:"priority"`
	Tags               []string   `json:"tags"`
	Platforms          []string   `json:"platforms"`
	Notes              *string    `json:"notes"`
	SourceReferenceURL *string    `json:"source_reference_url"`
	DueAt              *time.Time `json:"due_at"`
	ChecklistItems     []string   `json:"checklist_items"`
}

func (f *StoreRequest) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.Title, rule.Bail, rule.Required, rule.Min(1), rule.Max(160)),
		rule.Field(&f.Category, rule.In(models.ValidIdeaCategories...)),
		rule.Field(&f.Format, rule.In(models.ValidContentFormats...)),
		rule.Field(&f.Priority, rule.In(models.ValidIdeaPriorities...)),
		rule.Field(&f.Tags, rule.Max(10), rule.Each(rule.Required, rule.Max(32))),
		rule.Field(&f.Platforms, rule.Max(3), rule.Each(rule.Required, rule.In(models.ValidPlatforms...))),
		rule.Field(&f.Notes, rule.Max(5000)),
		rule.Field(&f.SourceReferenceURL, rule.Bail, rule.Max(2048), rule.URLSchemes("http", "https")),
		rule.Field(&f.ChecklistItems, rule.Max(20), rule.Each(rule.Required, rule.Max(160))),
	)
}

type UpdateRequest struct {
	Title              validation.Sometimes[string]     `json:"title"`
	Category           validation.Sometimes[string]     `json:"category"`
	Format             validation.Sometimes[string]     `json:"format"`
	Priority           validation.Sometimes[string]     `json:"priority"`
	Tags               validation.Sometimes[[]string]   `json:"tags"`
	Platforms          validation.Sometimes[[]string]   `json:"platforms"`
	Notes              validation.Sometimes[*string]    `json:"notes"`
	SourceReferenceURL validation.Sometimes[*string]    `json:"source_reference_url"`
	DueAt              validation.Sometimes[*time.Time] `json:"due_at"`
	Version            int                              `json:"version"`
}

func (f *UpdateRequest) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.Title, rule.Bail, rule.Required, rule.Min(1), rule.Max(160)),
		rule.Field(&f.Category, rule.Bail, rule.Required, rule.In(models.ValidIdeaCategories...)),
		rule.Field(&f.Format, rule.Bail, rule.Required, rule.In(models.ValidContentFormats...)),
		rule.Field(&f.Priority, rule.Bail, rule.Required, rule.In(models.ValidIdeaPriorities...)),
		rule.Field(&f.Tags, rule.Max(10), rule.Each(rule.Required, rule.Max(32))),
		rule.Field(&f.Platforms, rule.Max(3), rule.Each(rule.Required, rule.In(models.ValidPlatforms...))),
		rule.Field(&f.Notes, rule.Max(5000)),
		rule.Field(&f.SourceReferenceURL, rule.Bail, rule.Max(2048), rule.URLSchemes("http", "https")),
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
	stage := strings.ToLower(strings.TrimSpace(params.Stage))
	category := strings.ToLower(strings.TrimSpace(params.Category))
	format := strings.ToLower(strings.TrimSpace(params.Format))
	platform := strings.ToLower(strings.TrimSpace(params.Platform))
	priority := strings.ToLower(strings.TrimSpace(params.Priority))
	deadline := strings.ToLower(strings.TrimSpace(params.Deadline))
	sortBy := strings.ToLower(strings.TrimSpace(params.Sort))
	archived := strings.ToLower(strings.TrimSpace(params.Archived))

	base := db.Table("contents").WhereEq("contents.workspace_id", access.Workspace.ID)

	switch archived {
	case "", "false":
		base = base.WhereNull("contents.archived_at")
	case "true":
		base = base.WhereNotNull("contents.archived_at")
	case "all":
	default:
		return web.Invalid("archived", "Parameter archived harus true, false, atau all.")
	}

	if stage != "" {
		if !slices.Contains(models.ValidContentStages, stage) {
			return web.Invalid("stage", "Tahap produksi tidak valid.")
		}
		base = base.WhereEq("contents.stage", stage)
	}

	if category != "" {
		if !slices.Contains(models.ValidIdeaCategories, category) {
			return web.Invalid("category", "Kategori konten tidak valid.")
		}
		base = base.WhereEq("contents.category", category)
	}

	if format != "" {
		if !slices.Contains(models.ValidContentFormats, format) {
			return web.Invalid("format", "Format konten tidak valid.")
		}
		base = base.WhereEq("contents.format", format)
	}

	if platform != "" {
		if !slices.Contains(models.ValidPlatforms, platform) {
			return web.Invalid("platform", "Platform target tidak valid.")
		}
		base = base.WhereJSONContains("contents.platforms", []string{platform})
	}

	if priority != "" {
		if !slices.Contains(models.ValidIdeaPriorities, priority) {
			return web.Invalid("priority", "Prioritas konten tidak valid.")
		}
		base = base.WhereEq("contents.priority", priority)
	}

	if deadline != "" {
		now := date.Now(r).UTC()
		loc, locErr := time.LoadLocation(access.Workspace.Timezone)
		if locErr != nil {
			loc = time.UTC
		}
		localNow := now.In(loc)
		startOfToday := time.Date(localNow.Year(), localNow.Month(), localNow.Day(), 0, 0, 0, 0, loc).UTC()
		endOfToday := startOfToday.Add(24 * time.Hour)

		switch deadline {
		case "overdue":
			base = base.WhereNotNull("contents.due_at").
				WhereLt("contents.due_at", now).
				WhereNe("contents.stage", string(models.StageCompleted))
		case "today":
			base = base.WhereNotNull("contents.due_at").
				WhereGe("contents.due_at", startOfToday).
				WhereLt("contents.due_at", endOfToday)
		case "upcoming":
			base = base.WhereNotNull("contents.due_at").
				WhereGe("contents.due_at", startOfToday).
				WhereLe("contents.due_at", endOfToday.Add(6*24*time.Hour))
		case "none":
			base = base.WhereNull("contents.due_at")
		default:
			return web.Invalid("deadline", "Filter tenggat tidak valid.")
		}
	}

	if q != "" {
		pattern := "%" + q + "%"
		base = base.WhereGroup(func(qb *db.Query) *db.Query {
			return qb.WhereLike("contents.title", pattern, false).
				OrWhereLike("contents.notes", pattern, false)
		})
	}

	total, err := base.Count(r)
	if err != nil {
		return web.Fail(err)
	}

	query := actions.SelectContentListColumns(base)
	switch sortBy {
	case "", "board":
		query = query.OrderBy("contents.position").OrderByDesc("contents.updated_at").OrderByDesc("contents.id")
	case "updated_desc":
		query = query.OrderByDesc("contents.updated_at").OrderByDesc("contents.id")
	case "due_asc":
		query = query.OrderByRaw("contents.due_at asc nulls last").OrderByDesc("contents.updated_at").OrderByDesc("contents.id")
	case "priority_desc":
		query = query.InOrderOf("contents.priority", "high", "medium", "low").OrderBy("contents.position").OrderByDesc("contents.updated_at")
	case "title_asc":
		query = query.OrderBy("contents.title").OrderBy("contents.id")
	default:
		return web.Invalid("sort", "Opsi urutan konten tidak valid.")
	}

	items, err := query.
		ForPage(page, perPage).
		Get[models.ContentListItem](r)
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

	format := models.FormatShortVideo
	if trimmed := strings.TrimSpace(form.Format); trimmed != "" {
		format = models.ContentFormat(trimmed)
	}
	category := models.CategoryGeneral
	if trimmed := strings.ToLower(strings.TrimSpace(form.Category)); trimmed != "" {
		category = models.IdeaCategory(trimmed)
	}
	priority := models.PriorityMedium
	if trimmed := strings.ToLower(strings.TrimSpace(form.Priority)); trimmed != "" {
		priority = models.IdeaPriority(trimmed)
	}

	var dueAt *time.Time
	if form.DueAt != nil {
		t := form.DueAt.UTC()
		dueAt = &t
	}

	var createdItem models.ContentListItem
	err = db.Transaction(r, func(ctx context.Context) error {
		nextPos, err := actions.NextContentPosition(ctx, access.Workspace.ID, models.StageDraft)
		if err != nil {
			return err
		}

		content := models.Content{
			WorkspaceID:        access.Workspace.ID,
			Title:              strings.TrimSpace(form.Title),
			Category:           category,
			Format:             format,
			Stage:              models.StageDraft,
			Priority:           priority,
			Position:           nextPos,
			Tags:               db.NewJSON(models.NormalizeTags(form.Tags)),
			Platforms:          db.NewJSON(models.NormalizePlatforms(form.Platforms)),
			Notes:              trimOptionalString(form.Notes),
			SourceReferenceURL: trimOptionalString(form.SourceReferenceURL),
			DueAt:              dueAt,
			Version:            1,
		}
		if err := model.Create(ctx, &content); err != nil {
			return fmt.Errorf("creating content: %w", err)
		}

		if len(form.ChecklistItems) > 0 {
			seen := make(map[string]struct{}, len(form.ChecklistItems))
			pos := 1
			for _, rawTitle := range form.ChecklistItems {
				cleaned := strings.TrimSpace(rawTitle)
				key := strings.ToLower(cleaned)
				if cleaned == "" {
					continue
				}
				if _, exists := seen[key]; exists {
					continue
				}
				seen[key] = struct{}{}
				task := models.ChecklistItem{
					WorkspaceID: access.Workspace.ID,
					ContentID:   content.ID,
					Title:       cleaned,
					Position:    pos,
				}
				if err := model.Create(ctx, &task); err != nil {
					return fmt.Errorf("creating initial checklist item: %w", err)
				}
				pos++
			}
		}

		cid := content.ID
		if err := actions.RecordActivity(
			ctx,
			access.Workspace.ID,
			&cid,
			user.ID,
			"content.created",
			fmt.Sprintf("Konten \"%s\" dibuat pada tahap draft.", content.Title),
			map[string]any{
				"format":   string(content.Format),
				"stage":    string(content.Stage),
				"category": string(content.Category),
				"priority": string(content.Priority),
			},
		); err != nil {
			return err
		}

		createdItem, err = actions.LoadContentItem(ctx, access.Workspace.ID, content.ID)
		return err
	})
	if err != nil {
		return web.Fail(err)
	}

	return api.Created(createdItem).
		WithHeader("Cache-Control", "no-store")
}

func Show(r *web.Request) *web.Response {
	contentID, ok := api.ParsePathUUID(r, "content")
	if !ok {
		return web.Abort(http.StatusNotFound)
	}

	access, _ := workspacectx.FromContext(r)
	item, err := actions.LoadContentItem(r, access.Workspace.ID, contentID)
	if err != nil {
		return web.Fail(err)
	}

	return api.OK(item).WithHeader("Cache-Control", "no-store")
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
	var updated models.ContentListItem

	err = db.Transaction(r, func(ctx context.Context) error {
		content, err := model.Query[models.Content]().
			WhereEq("workspace_id", access.Workspace.ID).
			WhereEq("id", contentID).
			First(ctx)
		if err != nil {
			return err
		}

		if content.Version != form.Version {
			return api.NewError(
				http.StatusConflict,
				"VERSION_CONFLICT",
				"Konten sudah diubah di sesi lain. Muat ulang data terbaru lalu coba lagi.",
			)
		}

		values := db.Values{
			"version":    db.Raw("version + ?", 1),
			"updated_at": date.Now(ctx).UTC(),
		}

		if title, ok := form.Title.Get(); ok {
			values["title"] = strings.TrimSpace(title)
		}
		if category, ok := form.Category.Get(); ok {
			values["category"] = strings.ToLower(strings.TrimSpace(category))
		}
		if format, ok := form.Format.Get(); ok {
			values["format"] = strings.TrimSpace(format)
		}
		if priority, ok := form.Priority.Get(); ok {
			values["priority"] = strings.ToLower(strings.TrimSpace(priority))
		}
		if tags, ok := form.Tags.Get(); ok {
			values["tags"] = db.NewJSON(models.NormalizeTags(tags))
		}
		if platforms, ok := form.Platforms.Get(); ok {
			values["platforms"] = db.NewJSON(models.NormalizePlatforms(platforms))
		}
		if notes, ok := form.Notes.Get(); ok {
			values["notes"] = trimOptionalString(notes)
		}
		if refURL, ok := form.SourceReferenceURL.Get(); ok {
			values["source_reference_url"] = trimOptionalString(refURL)
		}
		if due, ok := form.DueAt.Get(); ok {
			if due == nil {
				values["due_at"] = nil
			} else {
				values["due_at"] = due.UTC()
			}
		}

		affected, err := db.Table("contents").
			WhereEq("id", content.ID).
			WhereEq("workspace_id", access.Workspace.ID).
			WhereEq("version", form.Version).
			Update(ctx, values)
		if err != nil {
			return fmt.Errorf("updating content: %w", err)
		}
		if affected == 0 {
			return api.NewError(
				http.StatusConflict,
				"VERSION_CONFLICT",
				"Konten sudah diubah secara bersamaan. Muat ulang lalu coba lagi.",
			)
		}

		updated, err = actions.LoadContentItem(ctx, access.Workspace.ID, content.ID)
		return err
	})
	if err != nil {
		return web.Fail(err)
	}

	return api.OK(updated).WithHeader("Cache-Control", "no-store")
}

func Destroy(r *web.Request) *web.Response {
	contentID, ok := api.ParsePathUUID(r, "content")
	if !ok {
		return web.Abort(http.StatusNotFound)
	}

	access, _ := workspacectx.FromContext(r)
	user := models.CurrentUser(r)
	var archived models.ContentListItem

	err := db.Transaction(r, func(ctx context.Context) error {
		content, err := model.Query[models.Content]().
			WhereEq("workspace_id", access.Workspace.ID).
			WhereEq("id", contentID).
			First(ctx)
		if err != nil {
			return err
		}

		if content.ArchivedAt == nil {
			now := date.Now(ctx).UTC()
			if _, err := db.Table("contents").
				WhereEq("id", content.ID).
				WhereEq("workspace_id", access.Workspace.ID).
				Update(ctx, db.Values{
					"archived_at": now,
					"version":     db.Raw("version + ?", 1),
					"updated_at":  now,
				}); err != nil {
				return fmt.Errorf("archiving content: %w", err)
			}

			cid := content.ID
			if err := actions.RecordActivity(
				ctx,
				access.Workspace.ID,
				&cid,
				user.ID,
				"content.archived",
				fmt.Sprintf("Konten \"%s\" diarsipkan pada tahap %s.", content.Title, content.Stage),
				map[string]any{"stage": string(content.Stage)},
			); err != nil {
				return err
			}
		}

		archived, err = actions.LoadContentItem(ctx, access.Workspace.ID, content.ID)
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
