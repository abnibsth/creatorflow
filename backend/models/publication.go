package models

import (
	"time"
	"uuid"
)

type PublicationStatus string

const (
	PubStatusDraft     PublicationStatus = "draft"
	PubStatusScheduled PublicationStatus = "scheduled"
	PubStatusPublished PublicationStatus = "published"
	PubStatusCanceled  PublicationStatus = "canceled"
)

var ValidPublicationStatuses = []string{
	string(PubStatusDraft),
	string(PubStatusScheduled),
	string(PubStatusPublished),
	string(PubStatusCanceled),
}

type Publication struct {
	ID           uuid.UUID         `json:"id"`
	WorkspaceID  uuid.UUID         `json:"workspace_id"`
	ContentID    uuid.UUID         `json:"content_id"`
	Platform     Platform          `json:"platform"`
	Caption      string            `json:"caption"`
	Notes        *string           `json:"notes"`
	Status       PublicationStatus `json:"status"`
	ScheduledAt  *time.Time        `json:"scheduled_at"`
	PublishedAt  *time.Time        `json:"published_at"`
	PublishedURL *string           `json:"published_url"`
	Version      int               `json:"version" db:",default"`
	CreatedAt    time.Time         `json:"created_at"`
	UpdatedAt    time.Time         `json:"updated_at"`
}

func (p Publication) IsOverdueAt(now time.Time) bool {
	return p.Status == PubStatusScheduled && p.ScheduledAt != nil && p.ScheduledAt.UTC().Before(now.UTC())
}

type PublicationView struct {
	Publication
	IsOverdue bool `json:"is_overdue" db:"-"`
}

func NewPublicationView(p Publication, now time.Time) PublicationView {
	return PublicationView{
		Publication: p,
		IsOverdue:   p.IsOverdueAt(now),
	}
}

type CalendarPublicationRow struct {
	ID                uuid.UUID         `json:"id"`
	WorkspaceID       uuid.UUID         `json:"workspace_id"`
	ContentID         uuid.UUID         `json:"content_id"`
	ContentTitle      string            `json:"content_title"`
	ContentFormat     ContentFormat     `json:"content_format"`
	ContentStage      ContentStage      `json:"content_stage"`
	ContentArchivedAt *time.Time        `json:"content_archived_at"`
	ThumbnailAssetID  *uuid.UUID        `json:"thumbnail_asset_id"`
	Platform          Platform          `json:"platform"`
	Caption           string            `json:"caption"`
	Notes             *string           `json:"notes"`
	Status            PublicationStatus `json:"status"`
	ScheduledAt       *time.Time        `json:"scheduled_at"`
	PublishedAt       *time.Time        `json:"published_at"`
	PublishedURL      *string           `json:"published_url"`
	Version           int               `json:"version"`
	CreatedAt         time.Time         `json:"created_at"`
	UpdatedAt         time.Time         `json:"updated_at"`
	IsOverdue         bool              `json:"is_overdue" db:"-"`
}
