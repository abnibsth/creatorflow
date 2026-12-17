package models

import (
	"time"
	"uuid"

	"go.laravel.com/db"
)

type ContentStage string

const (
	StageDraft      ContentStage = "draft"
	StageScripting  ContentStage = "scripting"
	StageProduction ContentStage = "production"
	StageReview     ContentStage = "review"
	StageReady      ContentStage = "ready"
	StageCompleted  ContentStage = "completed"
)

var ValidContentStages = []string{
	string(StageDraft),
	string(StageScripting),
	string(StageProduction),
	string(StageReview),
	string(StageReady),
	string(StageCompleted),
}

var preCompletedOrder = map[ContentStage]int{
	StageDraft:      0,
	StageScripting:  1,
	StageProduction: 2,
	StageReview:     3,
	StageReady:      4,
}

// CanTransitionStage enforces the PRD lifecycle: before completed, content may
// move backward to any earlier stage or forward only to the adjacent stage.
// Completed is derived by the backend from published publications...
func CanTransitionStage(from, to ContentStage) bool {
	if from == StageCompleted || to == StageCompleted || from == to {
		return false
	}

	fromRank, fromOK := preCompletedOrder[from]
	toRank, toOK := preCompletedOrder[to]
	if !fromOK || !toOK {
		return false
	}

	return toRank < fromRank || toRank == fromRank+1
}

type Content struct {
	ID                 uuid.UUID         `json:"id"`
	WorkspaceID        uuid.UUID         `json:"workspace_id"`
	IdeaID             *uuid.UUID        `json:"idea_id"`
	Title              string            `json:"title"`
	Category           IdeaCategory      `json:"category" db:",default"`
	Format             ContentFormat     `json:"format"`
	Stage              ContentStage      `json:"stage"`
	Priority           IdeaPriority      `json:"priority" db:",default"`
	Position           int               `json:"position" db:",default"`
	Tags               db.JSON[[]string] `json:"tags"`
	Platforms          db.JSON[[]string] `json:"platforms"`
	Notes              *string           `json:"notes"`
	SourceReferenceURL *string           `json:"source_reference_url"`
	DueAt              *time.Time        `json:"due_at"`
	ArchivedAt         *time.Time        `json:"archived_at"`
	Version            int               `json:"version" db:",default"`
	CreatedAt          time.Time         `json:"created_at"`
	UpdatedAt          time.Time         `json:"updated_at"`
}

type ContentListItem struct {
	Content
	ChecklistTotal        int        `json:"checklist_total"`
	ChecklistDone         int        `json:"checklist_done"`
	AssetsCount           int        `json:"assets_count"`
	ThumbnailAssetID      *uuid.UUID `json:"thumbnail_asset_id"`
	ScriptDurationSeconds int        `json:"script_duration_seconds"`
}

type ChecklistItem struct {
	ID          uuid.UUID  `json:"id"`
	WorkspaceID uuid.UUID  `json:"workspace_id"`
	ContentID   uuid.UUID  `json:"content_id"`
	Title       string     `json:"title"`
	Position    int        `json:"position" db:",default"`
	CompletedAt *time.Time `json:"completed_at"`
	CreatedAt   time.Time  `json:"created_at"`
	UpdatedAt   time.Time  `json:"updated_at"`
}
