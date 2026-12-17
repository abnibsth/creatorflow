package models

import (
	"time"
	"uuid"
)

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
	ID              uuid.UUID `json:"id"`
	ScriptID        uuid.UUID `json:"script_id"`
	Position        int       `json:"position"`
	Narration       string    `json:"narration"`
	Visual          string    `json:"visual"`
	DurationSeconds *int      `json:"duration_seconds"`
	CreatedAt       time.Time `json:"created_at"`
	UpdatedAt       time.Time `json:"updated_at"`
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
