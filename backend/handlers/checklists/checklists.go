package checklists

import (
	"context"
	"fmt"
	"net/http"
	"strings"
	"uuid"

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

type StoreRequest struct {
	Title string `json:"title"`
}

func (f *StoreRequest) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.Title, rule.Bail, rule.Required, rule.Min(1), rule.Max(160)),
	)
}

type UpdateRequest struct {
	Title     validation.Sometimes[string] `json:"title"`
	Completed validation.Sometimes[bool]   `json:"completed"`
	Position  validation.Sometimes[int]    `json:"position"`
}

func (f *UpdateRequest) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.Title, rule.Bail, rule.Required, rule.Min(1), rule.Max(160)),
		rule.Field(&f.Position, rule.Min(0), rule.Max(10000)),
	)
}

type BatchStoreRequest struct {
	Titles []string `json:"titles"`
}

func (f *BatchStoreRequest) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.Titles, rule.Bail, rule.Required, rule.Min(1), rule.Max(20), rule.Each(rule.Required, rule.Max(160))),
	)
}

type ReorderRequest struct {
	ItemIDs []string `json:"item_ids"`
}

func (f *ReorderRequest) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.ItemIDs, rule.Bail, rule.Required, rule.Min(1), rule.Max(100), rule.Each(rule.Required, rule.UUID)),
	)
}

func Index(r *web.Request) *web.Response {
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

	items, err := model.Query[models.ChecklistItem]().
		WhereEq("workspace_id", access.Workspace.ID).
		WhereEq("content_id", contentID).
		OrderBy("position").
		OrderBy("created_at").
		OrderBy("id").
		Get(r)
	if err != nil {
		return web.Fail(err)
	}

	return api.OK(items).WithHeader("Cache-Control", "no-store")
}

func Store(r *web.Request) *web.Response {
	contentID, ok := api.ParsePathUUID(r, "content")
	if !ok {
		return web.Abort(http.StatusNotFound)
	}

	form, err := r.Validate[StoreRequest]()
	if err != nil {
		return web.Fail(err)
	}

	access, _ := workspacectx.FromContext(r)
	user := models.CurrentUser(r)

	var item models.ChecklistItem
	err = db.Transaction(r, func(ctx context.Context) error {
		if _, err := model.Query[models.Content]().
			WhereEq("workspace_id", access.Workspace.ID).
			WhereEq("id", contentID).
			First(ctx); err != nil {
			return err
		}

		maxPos, err := db.Table("checklist_items").
			WhereEq("workspace_id", access.Workspace.ID).
			WhereEq("content_id", contentID).
			Max[*int64](ctx, "position")
		if err != nil {
			return fmt.Errorf("calculating checklist position: %w", err)
		}

		position := 1
		if maxPos != nil {
			position = int(*maxPos) + 1
		}

		item = models.ChecklistItem{
			WorkspaceID: access.Workspace.ID,
			ContentID:   contentID,
			Title:       strings.TrimSpace(form.Title),
			Position:    position,
		}
		if err := model.Create(ctx, &item); err != nil {
			return fmt.Errorf("creating checklist item: %w", err)
		}

		cid := contentID
		return actions.RecordActivity(
			ctx,
			access.Workspace.ID,
			&cid,
			user.ID,
			"checklist.added",
			fmt.Sprintf("Checklist \"%s\" ditambahkan.", item.Title),
			map[string]any{"checklist_item_id": item.ID.String()},
		)
	})
	if err != nil {
		return web.Fail(err)
	}

	return api.Created(item).WithHeader("Cache-Control", "no-store")
}

func Update(r *web.Request) *web.Response {
	contentID, ok := api.ParsePathUUID(r, "content")
	if !ok {
		return web.Abort(http.StatusNotFound)
	}
	itemID, ok := api.ParsePathUUID(r, "item")
	if !ok {
		return web.Abort(http.StatusNotFound)
	}

	form, err := r.Validate[UpdateRequest]()
	if err != nil {
		return web.Fail(err)
	}

	access, _ := workspacectx.FromContext(r)
	var item models.ChecklistItem

	err = db.Transaction(r, func(ctx context.Context) error {
		loaded, err := model.Query[models.ChecklistItem]().
			WhereEq("workspace_id", access.Workspace.ID).
			WhereEq("content_id", contentID).
			WhereEq("id", itemID).
			First(ctx)
		if err != nil {
			return err
		}
		item = loaded

		values := db.Values{}
		if title, ok := form.Title.Get(); ok {
			values["title"] = strings.TrimSpace(title)
		}
		if position, ok := form.Position.Get(); ok {
			values["position"] = position
		}
		if completed, ok := form.Completed.Get(); ok {
			if completed {
				if item.CompletedAt == nil {
					values["completed_at"] = date.Now(ctx).UTC()
				}
			} else {
				values["completed_at"] = nil
			}
		}

		if len(values) > 0 {
			if err := model.Update(ctx, &item, values); err != nil {
				return fmt.Errorf("updating checklist item: %w", err)
			}
		}

		return nil
	})
	if err != nil {
		return web.Fail(err)
	}

	return api.OK(item).WithHeader("Cache-Control", "no-store")
}

func Destroy(r *web.Request) *web.Response {
	contentID, ok := api.ParsePathUUID(r, "content")
	if !ok {
		return web.Abort(http.StatusNotFound)
	}
	itemID, ok := api.ParsePathUUID(r, "item")
	if !ok {
		return web.Abort(http.StatusNotFound)
	}

	access, _ := workspacectx.FromContext(r)

	affected, err := db.Table("checklist_items").
		WhereEq("workspace_id", access.Workspace.ID).
		WhereEq("content_id", contentID).
		WhereEq("id", itemID).
		Delete(r)
	if err != nil {
		return web.Fail(err)
	}
	if affected == 0 {
		return web.Abort(http.StatusNotFound)
	}

	return web.NoContent().WithHeader("Cache-Control", "no-store")
}

func BatchStore(r *web.Request) *web.Response {
	contentID, ok := api.ParsePathUUID(r, "content")
	if !ok {
		return web.Abort(http.StatusNotFound)
	}

	form, err := r.Validate[BatchStoreRequest]()
	if err != nil {
		return web.Fail(err)
	}

	access, _ := workspacectx.FromContext(r)
	user := models.CurrentUser(r)

	var items []models.ChecklistItem
	err = db.Transaction(r, func(ctx context.Context) error {
		if _, err := model.Query[models.Content]().
			WhereEq("workspace_id", access.Workspace.ID).
			WhereEq("id", contentID).
			First(ctx); err != nil {
			return err
		}

		existing, err := model.Query[models.ChecklistItem]().
			WhereEq("workspace_id", access.Workspace.ID).
			WhereEq("content_id", contentID).
			OrderBy("position").
			OrderBy("created_at").
			OrderBy("id").
			Get(ctx)
		if err != nil {
			return fmt.Errorf("loading existing checklist items: %w", err)
		}

		seen := make(map[string]struct{}, len(existing)+len(form.Titles))
		nextPos := 1
		for _, row := range existing {
			seen[strings.ToLower(strings.TrimSpace(row.Title))] = struct{}{}
			if row.Position >= nextPos {
				nextPos = row.Position + 1
			}
		}

		addedCount := 0
		for _, rawTitle := range form.Titles {
			cleaned := strings.TrimSpace(rawTitle)
			key := strings.ToLower(cleaned)
			if cleaned == "" {
				continue
			}
			if _, exists := seen[key]; exists {
				continue
			}
			seen[key] = struct{}{}

			item := models.ChecklistItem{
				WorkspaceID: access.Workspace.ID,
				ContentID:   contentID,
				Title:       cleaned,
				Position:    nextPos,
			}
			if err := model.Create(ctx, &item); err != nil {
				return fmt.Errorf("creating batch checklist item: %w", err)
			}
			nextPos++
			addedCount++
		}

		if addedCount > 0 {
			cid := contentID
			if err := actions.RecordActivity(
				ctx,
				access.Workspace.ID,
				&cid,
				user.ID,
				"checklist.template_applied",
				fmt.Sprintf("%d tugas checklist ditambahkan.", addedCount),
				map[string]any{"added_count": addedCount},
			); err != nil {
				return err
			}
		}

		items, err = model.Query[models.ChecklistItem]().
			WhereEq("workspace_id", access.Workspace.ID).
			WhereEq("content_id", contentID).
			OrderBy("position").
			OrderBy("created_at").
			OrderBy("id").
			Get(ctx)
		return err
	})
	if err != nil {
		return web.Fail(err)
	}

	return api.Created(items).WithHeader("Cache-Control", "no-store")
}

func Reorder(r *web.Request) *web.Response {
	contentID, ok := api.ParsePathUUID(r, "content")
	if !ok {
		return web.Abort(http.StatusNotFound)
	}

	form, err := r.Validate[ReorderRequest]()
	if err != nil {
		return web.Fail(err)
	}

	access, _ := workspacectx.FromContext(r)
	parsedIDs := make([]uuid.UUID, 0, len(form.ItemIDs))
	seen := make(map[uuid.UUID]struct{}, len(form.ItemIDs))
	for _, raw := range form.ItemIDs {
		var id uuid.UUID
		if parseErr := id.UnmarshalText([]byte(strings.TrimSpace(raw))); parseErr != nil {
			return web.Invalid("item_ids", "Format ID tugas checklist tidak valid.")
		}
		if _, dup := seen[id]; dup {
			continue
		}
		seen[id] = struct{}{}
		parsedIDs = append(parsedIDs, id)
	}

	var items []models.ChecklistItem
	err = db.Transaction(r, func(ctx context.Context) error {
		if _, err := model.Query[models.Content]().
			WhereEq("workspace_id", access.Workspace.ID).
			WhereEq("id", contentID).
			First(ctx); err != nil {
			return err
		}

		existing, err := model.Query[models.ChecklistItem]().
			WhereEq("workspace_id", access.Workspace.ID).
			WhereEq("content_id", contentID).
			OrderBy("position").
			OrderBy("created_at").
			OrderBy("id").
			Get(ctx)
		if err != nil {
			return err
		}

		existingMap := make(map[uuid.UUID]models.ChecklistItem, len(existing))
		for _, row := range existing {
			existingMap[row.ID] = row
		}

		ordered := make([]uuid.UUID, 0, len(existing))
		placed := make(map[uuid.UUID]struct{}, len(existing))
		for _, id := range parsedIDs {
			if _, ok := existingMap[id]; !ok {
				return api.NewError(
					http.StatusUnprocessableEntity,
					"INVALID_CHECKLIST_ORDER",
					"Sebagian item checklist tidak ditemukan pada konten ini.",
				)
			}
			ordered = append(ordered, id)
			placed[id] = struct{}{}
		}
		for _, row := range existing {
			if _, ok := placed[row.ID]; !ok {
				ordered = append(ordered, row.ID)
			}
		}

		for idx, id := range ordered {
			desired := idx + 1
			if existingMap[id].Position == desired {
				continue
			}
			if _, err := db.Table("checklist_items").
				WhereEq("workspace_id", access.Workspace.ID).
				WhereEq("content_id", contentID).
				WhereEq("id", id).
				Update(ctx, db.Values{"position": desired}); err != nil {
				return fmt.Errorf("updating checklist order: %w", err)
			}
		}

		items, err = model.Query[models.ChecklistItem]().
			WhereEq("workspace_id", access.Workspace.ID).
			WhereEq("content_id", contentID).
			OrderBy("position").
			OrderBy("created_at").
			OrderBy("id").
			Get(ctx)
		return err
	})
	if err != nil {
		return web.Fail(err)
	}

	return api.OK(items).WithHeader("Cache-Control", "no-store")
}
