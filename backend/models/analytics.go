package models

import (
	"time"
	"uuid"
)

type MetricSource string

const (
	MetricSourceManual MetricSource = "manual"
)

type MetricSnapshot struct {
	ID               uuid.UUID    `json:"id"`
	WorkspaceID      uuid.UUID    `json:"workspace_id"`
	PublicationID    uuid.UUID    `json:"publication_id"`
	Source           MetricSource `json:"source"`
	ObservedAt       time.Time    `json:"observed_at"`
	Views            *int64       `json:"views"`
	Likes            *int64       `json:"likes"`
	Comments         *int64       `json:"comments"`
	Shares           *int64       `json:"shares"`
	WatchTimeSeconds *int64       `json:"watch_time_seconds"`
	Notes            *string      `json:"notes"`
	CreatedBy        uuid.UUID    `json:"created_by"`
	CreatedAt        time.Time    `json:"created_at"`
	UpdatedAt        time.Time    `json:"updated_at"`
}
