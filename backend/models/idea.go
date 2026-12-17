package models

import (
	"slices"
	"strings"
	"time"
	"uuid"

	"go.laravel.com/db"
)

type ContentFormat string

const (
	FormatShortVideo   ContentFormat = "short_video"
	FormatStickman     ContentFormat = "stickman_animation"
	FormatEducation    ContentFormat = "education"
	FormatStorytelling ContentFormat = "storytelling"
	FormatOther        ContentFormat = "other"
)

var ValidContentFormats = []string{
	string(FormatShortVideo),
	string(FormatStickman),
	string(FormatEducation),
	string(FormatStorytelling),
	string(FormatOther),
}

type Platform string

const (
	PlatformTikTok         Platform = "tiktok"
	PlatformYouTubeShorts  Platform = "youtube_shorts"
	PlatformInstagramReels Platform = "instagram_reels"
	PlatformYouTube        Platform = "youtube"
)

// ValidPlatforms are the publishing platforms supported by production & calendar.
var ValidPlatforms = []string{
	string(PlatformTikTok),
	string(PlatformYouTubeShorts),
	string(PlatformInstagramReels),
}

// ValidIdeaPlatforms includes long-form YouTube for idea capture & discovery.
var ValidIdeaPlatforms = []string{
	string(PlatformTikTok),
	string(PlatformYouTubeShorts),
	string(PlatformInstagramReels),
	string(PlatformYouTube),
}

type IdeaPriority string

const (
	PriorityLow    IdeaPriority = "low"
	PriorityMedium IdeaPriority = "medium"
	PriorityHigh   IdeaPriority = "high"
)

var ValidIdeaPriorities = []string{
	string(PriorityLow),
	string(PriorityMedium),
	string(PriorityHigh),
}

type IdeaCategory string

const (
	CategoryGeneral      IdeaCategory = "umum"
	CategoryEducation    IdeaCategory = "edukasi"
	CategoryProductivity IdeaCategory = "produktivitas"
	CategoryStorytelling IdeaCategory = "storytelling"
	CategoryAnimation    IdeaCategory = "animasi"
	CategoryTechnology   IdeaCategory = "teknologi"
	CategoryBusiness     IdeaCategory = "bisnis"
	CategoryCreativity   IdeaCategory = "kreativitas"
	CategoryLifestyle    IdeaCategory = "gaya_hidup"
)

var ValidIdeaCategories = []string{
	string(CategoryGeneral),
	string(CategoryEducation),
	string(CategoryProductivity),
	string(CategoryStorytelling),
	string(CategoryAnimation),
	string(CategoryTechnology),
	string(CategoryBusiness),
	string(CategoryCreativity),
	string(CategoryLifestyle),
}

type Idea struct {
	ID                uuid.UUID         `json:"id"`
	WorkspaceID       uuid.UUID         `json:"workspace_id"`
	Title             string            `json:"title"`
	Hook              *string           `json:"hook"`
	Description       *string           `json:"description"`
	Category          IdeaCategory      `json:"category" db:",default"`
	Format            ContentFormat     `json:"format"`
	Platform          Platform          `json:"platform" db:",default"`
	Priority          IdeaPriority      `json:"priority" db:",default"`
	EstimatedDuration *string           `json:"estimated_duration"`
	SourceKey         *string           `json:"source_key"`
	Tags              db.JSON[[]string] `json:"tags"`
	ReferenceURL      *string           `json:"reference_url"`
	Notes             *string           `json:"notes"`
	ArchivedAt        *time.Time        `json:"archived_at"`
	Version           int               `json:"version" db:",default"`
	CreatedAt         time.Time         `json:"created_at"`
	UpdatedAt         time.Time         `json:"updated_at"`
}

type IdeaListItem struct {
	Idea
	ConvertedContentID *uuid.UUID `json:"converted_content_id"`
}

func NormalizeTags(raw []string) []string {
	if len(raw) == 0 {
		return []string{}
	}

	seen := make(map[string]struct{}, len(raw))
	out := make([]string, 0, len(raw))
	for _, item := range raw {
		trimmed := strings.TrimSpace(item)
		if trimmed == "" {
			continue
		}
		key := strings.ToLower(trimmed)
		if _, exists := seen[key]; exists {
			continue
		}
		seen[key] = struct{}{}
		out = append(out, key)
	}

	return out
}

func NormalizePlatforms(raw []string) []string {
	if len(raw) == 0 {
		return []string{}
	}

	out := make([]string, 0, len(raw))
	for _, item := range raw {
		trimmed := strings.ToLower(strings.TrimSpace(item))
		if trimmed == "" || !slices.Contains(ValidPlatforms, trimmed) || slices.Contains(out, trimmed) {
			continue
		}
		out = append(out, trimmed)
	}

	return out
}
