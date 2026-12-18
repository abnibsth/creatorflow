package overview

import (
	"time"
	"uuid"

	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/web"

	"app/actions"
	"app/models"
	"app/services"
	"app/support/api"
	workspacectx "app/workspaces"
)

type overviewCounts struct {
	TotalIdeas       int `json:"total_ideas"`
	IdeasUnconverted int `json:"ideas_unconverted"`
	ActiveProduction int `json:"active_production"`
	Scheduled        int `json:"scheduled"`
	Published        int `json:"published"`
	ScriptsCount     int `json:"scripts_count"`
}

type storageUsage struct {
	UsedBytes    int64 `json:"used_bytes"`
	QuotaBytes   int64 `json:"quota_bytes"`
	MaxFileBytes int64 `json:"max_file_bytes"`
	AssetsCount  int   `json:"assets_count"`
}

type pipelineSummary struct {
	Draft      int `json:"draft"`
	Scripting  int `json:"scripting"`
	Production int `json:"production"`
	Review     int `json:"review"`
	Ready      int `json:"ready"`
	Completed  int `json:"completed"`
	Total      int `json:"total"`
}

type stageCountRow struct {
	Stage models.ContentStage `json:"stage"`
	Total int                 `json:"total"`
}

type onboardingProgress struct {
	HasIdea        bool `json:"has_idea"`
	HasScript      bool `json:"has_script"`
	HasContent     bool `json:"has_content"`
	HasScheduled   bool `json:"has_scheduled"`
	HasPublished   bool `json:"has_published"`
	CompletedSteps int  `json:"completed_steps"`
	TotalSteps     int  `json:"total_steps"`
}

type upcomingPublication struct {
	ID          string `json:"id"`
	ContentID   string `json:"content_id"`
	Title       string `json:"title"`
	Platform    string `json:"platform"`
	Status      string `json:"status"`
	ScheduledAt string `json:"scheduled_at"`
	IsOverdue   bool   `json:"is_overdue"`
}

type upcomingRow struct {
	ID          uuid.UUID                `json:"id"`
	ContentID   uuid.UUID                `json:"content_id"`
	Title       string                   `json:"title"`
	Platform    models.Platform          `json:"platform"`
	Status      models.PublicationStatus `json:"status"`
	ScheduledAt time.Time                `json:"scheduled_at"`
}

type activityEntry struct {
	ID        string  `json:"id"`
	ContentID *string `json:"content_id"`
	ActorName string  `json:"actor_name"`
	Action    string  `json:"action"`
	Summary   string  `json:"summary"`
	CreatedAt string  `json:"created_at"`
}

type activityRow struct {
	ID        uuid.UUID  `json:"id"`
	ContentID *uuid.UUID `json:"content_id"`
	ActorName string     `json:"actor_name"`
	Action    string     `json:"action"`
	Summary   string     `json:"summary"`
	CreatedAt time.Time  `json:"created_at"`
}

type overviewPayload struct {
	Workspace            models.WorkspaceSummary  `json:"workspace"`
	Counts               overviewCounts           `json:"counts"`
	Pipeline             pipelineSummary          `json:"pipeline"`
	Onboarding           onboardingProgress       `json:"onboarding"`
	Storage              storageUsage             `json:"storage"`
	UpcomingPublications []upcomingPublication    `json:"upcoming_publications"`
	RecentContents       []models.ContentListItem `json:"recent_contents"`
	RecentActivity       []activityEntry          `json:"recent_activity"`
	IsEmpty              bool                     `json:"is_empty"`
}

func Show(r *web.Request) *web.Response {
	access, _ := workspacectx.FromContext(r)
	workspaceID := access.Workspace.ID
	now := date.Now(r).UTC()

	convertedExists := db.Table("contents").
		SelectRaw("1").
		WhereColumn("contents.workspace_id", "=", "ideas.workspace_id").
		WhereColumn("contents.idea_id", "=", "ideas.id")

	ideasUnconverted, err := db.Table("ideas").
		WhereEq("ideas.workspace_id", workspaceID).
		WhereNull("ideas.archived_at").
		WhereNotExists(convertedExists).
		Count(r)
	if err != nil {
		return web.Fail(err)
	}

	activeProduction, err := db.Table("contents").
		WhereEq("workspace_id", workspaceID).
		WhereNull("archived_at").
		WhereNe("stage", string(models.StageCompleted)).
		Count(r)
	if err != nil {
		return web.Fail(err)
	}

	scheduledCount, err := db.Table("publications").
		WhereEq("workspace_id", workspaceID).
		WhereEq("status", string(models.PubStatusScheduled)).
		Count(r)
	if err != nil {
		return web.Fail(err)
	}

	publishedCount, err := db.Table("publications").
		WhereEq("workspace_id", workspaceID).
		WhereEq("status", string(models.PubStatusPublished)).
		Count(r)
	if err != nil {
		return web.Fail(err)
	}

	activeIdeasCount, err := db.Table("ideas").
		WhereEq("workspace_id", workspaceID).
		WhereNull("archived_at").
		Count(r)
	if err != nil {
		return web.Fail(err)
	}

	totalIdeas, err := db.Table("ideas").
		WhereEq("workspace_id", workspaceID).
		Count(r)
	if err != nil {
		return web.Fail(err)
	}

	totalContents, err := db.Table("contents").
		WhereEq("workspace_id", workspaceID).
		Count(r)
	if err != nil {
		return web.Fail(err)
	}

	scriptsCount, err := db.SelectOne[int](
		r,
		`select count(*)
		from scripts s
		where s.workspace_id = ?
			and (
				trim(s.hook) <> ''
				or trim(s.body) <> ''
				or trim(s.cta) <> ''
				or exists (select 1 from script_scenes ss where ss.script_id = s.id)
			)`,
		workspaceID,
	)
	if err != nil {
		return web.Fail(err)
	}

	scheduledEverCount, err := db.SelectOne[int](
		r,
		`select count(*)
		from publications
		where workspace_id = ?
			and (status = ? or scheduled_at is not null)`,
		workspaceID,
		string(models.PubStatusScheduled),
	)
	if err != nil {
		return web.Fail(err)
	}

	stageRows, err := db.Select[stageCountRow](
		r,
		`select stage, count(*) as total
		from contents
		where workspace_id = ? and archived_at is null
		group by stage`,
		workspaceID,
	)
	if err != nil {
		return web.Fail(err)
	}

	pipeline := pipelineSummary{}
	for _, row := range stageRows {
		switch row.Stage {
		case models.StageDraft:
			pipeline.Draft = row.Total
		case models.StageScripting:
			pipeline.Scripting = row.Total
		case models.StageProduction:
			pipeline.Production = row.Total
		case models.StageReview:
			pipeline.Review = row.Total
		case models.StageReady:
			pipeline.Ready = row.Total
		case models.StageCompleted:
			pipeline.Completed = row.Total
		}
		pipeline.Total += row.Total
	}

	upcomingRows, err := db.Table("publications as p").
		JoinOn("contents as c", func(q *db.Query) *db.Query {
			return q.WhereColumn("c.id", "=", "p.content_id").
				WhereColumn("c.workspace_id", "=", "p.workspace_id")
		}).
		WhereEq("p.workspace_id", workspaceID).
		WhereEq("p.status", string(models.PubStatusScheduled)).
		WhereNotNull("p.scheduled_at").
		Select(
			"p.id",
			"p.content_id",
			"c.title as title",
			"p.platform",
			"p.status",
			"p.scheduled_at",
		).
		OrderBy("p.scheduled_at").
		OrderBy("p.id").
		Limit(12).
		Get[upcomingRow](r)
	if err != nil {
		return web.Fail(err)
	}

	upcoming := make([]upcomingPublication, 0, len(upcomingRows))
	for _, row := range upcomingRows {
		upcoming = append(upcoming, upcomingPublication{
			ID:          row.ID.String(),
			ContentID:   row.ContentID.String(),
			Title:       row.Title,
			Platform:    string(row.Platform),
			Status:      string(row.Status),
			ScheduledAt: row.ScheduledAt.UTC().Format(time.RFC3339),
			IsOverdue:   row.ScheduledAt.UTC().Before(now),
		})
	}

	checklistTotalSub := db.Table("checklist_items").
		SelectRaw("count(*)").
		WhereColumn("checklist_items.workspace_id", "=", "contents.workspace_id").
		WhereColumn("checklist_items.content_id", "=", "contents.id")

	checklistDoneSub := db.Table("checklist_items").
		SelectRaw("count(*)").
		WhereColumn("checklist_items.workspace_id", "=", "contents.workspace_id").
		WhereColumn("checklist_items.content_id", "=", "contents.id").
		WhereNotNull("checklist_items.completed_at")

	recentContents, err := db.Table("contents").
		WhereEq("contents.workspace_id", workspaceID).
		WhereNull("contents.archived_at").
		Select("contents.*").
		SelectSub(checklistTotalSub, "checklist_total").
		SelectSub(checklistDoneSub, "checklist_done").
		OrderByDesc("contents.updated_at").
		OrderByDesc("contents.id").
		Limit(6).
		Get[models.ContentListItem](r)
	if err != nil {
		return web.Fail(err)
	}
	if recentContents == nil {
		recentContents = []models.ContentListItem{}
	}

	rows, err := db.Table("activity_events as ae").
		Join("users as u", "u.id", "=", "ae.actor_id").
		WhereEq("ae.workspace_id", workspaceID).
		Select(
			"ae.id",
			"ae.content_id",
			"u.name as actor_name",
			"ae.action",
			"ae.summary",
			"ae.created_at",
		).
		OrderByDesc("ae.created_at").
		OrderByDesc("ae.id").
		Limit(8).
		Get[activityRow](r)
	if err != nil {
		return web.Fail(err)
	}

	recent := make([]activityEntry, 0, len(rows))
	for _, row := range rows {
		var contentID *string
		if row.ContentID != nil {
			s := row.ContentID.String()
			contentID = &s
		}

		recent = append(recent, activityEntry{
			ID:        row.ID.String(),
			ContentID: contentID,
			ActorName: row.ActorName,
			Action:    row.Action,
			Summary:   row.Summary,
			CreatedAt: row.CreatedAt.UTC().Format(time.RFC3339),
		})
	}

	usedBytes, err := actions.WorkspaceStorageUsage(r, workspaceID)
	if err != nil {
		return web.Fail(err)
	}

	assetsCount, err := db.Table("assets").
		WhereEq("workspace_id", workspaceID).
		WhereNull("deleted_at").
		WhereNull("trashed_at").
		Count(r)
	if err != nil {
		return web.Fail(err)
	}

	svc := services.From(r)

	counts := overviewCounts{
		TotalIdeas:       activeIdeasCount,
		IdeasUnconverted: ideasUnconverted,
		ActiveProduction: activeProduction,
		Scheduled:        scheduledCount,
		Published:        publishedCount,
		ScriptsCount:     scriptsCount,
	}

	onboarding := onboardingProgress{
		HasIdea:      totalIdeas > 0,
		HasScript:    scriptsCount > 0,
		HasContent:   totalContents > 0,
		HasScheduled: scheduledEverCount > 0,
		HasPublished: publishedCount > 0,
		TotalSteps:   5,
	}
	for _, done := range []bool{
		onboarding.HasIdea,
		onboarding.HasScript,
		onboarding.HasContent,
		onboarding.HasScheduled,
		onboarding.HasPublished,
	} {
		if done {
			onboarding.CompletedSteps++
		}
	}

	isEmpty := totalIdeas == 0 && totalContents == 0

	return api.OK(overviewPayload{
		Workspace:  models.NewWorkspaceSummary(access.Workspace, access.Member.Role),
		Counts:     counts,
		Pipeline:   pipeline,
		Onboarding: onboarding,
		Storage: storageUsage{
			UsedBytes:    usedBytes,
			QuotaBytes:   svc.MediaWorkspaceQuotaBytes,
			MaxFileBytes: svc.MediaMaxFileBytes,
			AssetsCount:  assetsCount,
		},
		UpcomingPublications: upcoming,
		RecentContents:       recentContents,
		RecentActivity:       recent,
		IsEmpty:              isEmpty,
	}).WithHeader("Cache-Control", "no-store")
}
