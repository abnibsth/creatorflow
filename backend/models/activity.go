package models

import (
	"time"
	"uuid"

	"go.laravel.com/db"
)

type ActivityEvent struct {
	ID          uuid.UUID               `json:"id"`
	WorkspaceID uuid.UUID               `json:"workspace_id"`
	ContentID   *uuid.UUID              `json:"content_id"`
	ActorID     uuid.UUID               `json:"actor_id"`
	Action      string                  `json:"action"`
	Summary     string                  `json:"summary"`
	Metadata    db.JSON[map[string]any] `json:"metadata"`
	CreatedAt   time.Time               `json:"created_at"`
}

type ActivityEventView struct {
	ID        uuid.UUID               `json:"id"`
	ContentID *uuid.UUID              `json:"content_id"`
	ActorID   uuid.UUID               `json:"actor_id"`
	ActorName string                  `json:"actor_name"`
	Action    string                  `json:"action"`
	Summary   string                  `json:"summary"`
	Metadata  db.JSON[map[string]any] `json:"metadata"`
	CreatedAt time.Time               `json:"created_at"`
}
