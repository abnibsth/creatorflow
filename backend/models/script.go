package models

import (
	"time"
	"uuid"

	"go.laravel.com/db"
)

type ScriptStatus string

const (
	ScriptStatusEmpty        ScriptStatus = "empty"
	ScriptStatusDrafting     ScriptStatus = "drafting"
	ScriptStatusInProduction ScriptStatus = "in_production"
	ScriptStatusReady        ScriptStatus = "ready"
)

var ValidScriptStatuses = []string{
	string(ScriptStatusEmpty),
	string(ScriptStatusDrafting),
	string(ScriptStatusInProduction),
	string(ScriptStatusReady),
}

type Script struct {
	ID          uuid.UUID `json:"id"`
	WorkspaceID uuid.UUID `json:"workspace_id"`
	ContentID   uuid.UUID `json:"content_id"`
	Hook        string    `json:"hook"`
	Body        string    `json:"body"`
	CTA         string    `json:"cta"`
	Version     int       `json:"version" db:",default"`
	CreatedAt   time.Time `json:"created_at"`
	UpdatedAt   time.Time `json:"updated_at"`
}

type ScriptScene struct {
	ID              uuid.UUID  `json:"id"`
	ScriptID        uuid.UUID  `json:"script_id"`
	Position        int        `json:"position"`
	Title           string     `json:"title"`
	Narration       string     `json:"narration"`
	Visual          string     `json:"visual"`
	SFXNotes        string     `json:"sfx_notes"`
	DurationSeconds *int       `json:"duration_seconds"`
	AssetID         *uuid.UUID `json:"asset_id"`
	CreatedAt       time.Time  `json:"created_at"`
	UpdatedAt       time.Time  `json:"updated_at"`
}

type ScriptDetail struct {
	ID        *uuid.UUID    `json:"id"`
	ContentID uuid.UUID     `json:"content_id"`
	Hook      string        `json:"hook"`
	Body      string        `json:"body"`
	CTA       string        `json:"cta"`
	Version   int           `json:"version"`
	UpdatedAt *time.Time    `json:"updated_at"`
	Scenes    []ScriptScene `json:"scenes"`
}

// ScriptListItem represents one content/script entry in the dedicated Studio Naskah list.
type ScriptListItem struct {
	ContentID                 uuid.UUID         `json:"content_id"`
	WorkspaceID               uuid.UUID         `json:"workspace_id"`
	IdeaID                    *uuid.UUID        `json:"idea_id"`
	Title                     string            `json:"title"`
	Format                    ContentFormat     `json:"format"`
	Category                  IdeaCategory      `json:"category"`
	Stage                     ContentStage      `json:"stage"`
	Platforms                 db.JSON[[]string] `json:"platforms"`
	ContentVersion            int               `json:"content_version"`
	ContentCreatedAt          time.Time         `json:"content_created_at"`
	ContentUpdatedAt          time.Time         `json:"content_updated_at"`
	ScriptID                  *uuid.UUID        `json:"script_id"`
	ScriptVersion             int               `json:"script_version"`
	ScriptUpdatedAt           *time.Time        `json:"script_updated_at"`
	LastModifiedAt            time.Time         `json:"last_modified_at"`
	HasScript                 bool              `json:"has_script"`
	ScriptStatus              ScriptStatus      `json:"script_status"`
	HookPreview               string            `json:"hook_preview"`
	WordCount                 int               `json:"word_count"`
	SceneCount                int               `json:"scene_count"`
	StoryboardDurationSeconds int               `json:"storyboard_duration_seconds"`
}
