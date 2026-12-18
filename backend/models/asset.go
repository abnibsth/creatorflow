package models

import (
	"path/filepath"
	"strings"
	"time"
	"uuid"
)

type AssetKind string

const (
	AssetKindImage AssetKind = "image"
	AssetKindAudio AssetKind = "audio"
	AssetKindVideo AssetKind = "video"
)

// AllowedAssetMIMEs maps sniffed MIME types to safe canonical extensions.
// Active web content (HTML, SVG, JS, executables) is explicitly excluded.
var AllowedAssetMIMEs = map[string]string{
	"image/jpeg":      "jpg",
	"image/png":       "png",
	"image/webp":      "webp",
	"image/gif":       "gif",
	"audio/mpeg":      "mp3",
	"audio/wav":       "wav",
	"audio/x-wav":     "wav",
	"audio/mp4":       "m4a",
	"audio/x-m4a":     "m4a",
	"audio/aac":       "aac",
	"audio/ogg":       "ogg",
	"audio/webm":      "weba",
	"audio/flac":      "flac",
	"video/mp4":       "mp4",
	"video/webm":      "webm",
	"video/quicktime": "mov",
}

func AssetKindFromMIME(mime string) AssetKind {
	switch {
	case strings.HasPrefix(mime, "image/"):
		return AssetKindImage
	case strings.HasPrefix(mime, "audio/"):
		return AssetKindAudio
	case strings.HasPrefix(mime, "video/"):
		return AssetKindVideo
	default:
		return ""
	}
}

func SanitizeFilename(raw, fallbackExt string) string {
	base := filepath.Base(strings.TrimSpace(raw))
	base = strings.ReplaceAll(base, "\x00", "")
	base = strings.ReplaceAll(base, "/", "_")
	base = strings.ReplaceAll(base, "\\", "_")
	base = strings.ReplaceAll(base, "\"", "")
	base = strings.TrimSpace(base)
	if base == "" || base == "." || base == ".." {
		if fallbackExt != "" {
			return "media." + fallbackExt
		}
		return "media"
	}

	runes := []rune(base)
	if len(runes) > 200 {
		base = string(runes[:200])
	}

	return base
}

type MediaFolder struct {
	ID          uuid.UUID  `json:"id"`
	WorkspaceID uuid.UUID  `json:"workspace_id"`
	ParentID    *uuid.UUID `json:"parent_id"`
	Name        string     `json:"name"`
	CreatedBy   uuid.UUID  `json:"created_by"`
	CreatedAt   time.Time  `json:"created_at"`
	UpdatedAt   time.Time  `json:"updated_at"`
}

type MediaFolderListItem struct {
	MediaFolder
	AssetCount       int `json:"asset_count"`
	ChildFolderCount int `json:"child_folder_count"`
}

type Asset struct {
	ID              uuid.UUID  `json:"id"`
	WorkspaceID     uuid.UUID  `json:"workspace_id"`
	FolderID        *uuid.UUID `json:"folder_id"`
	ObjectKey       string     `json:"-"`
	Filename        string     `json:"filename"`
	Mime            string     `json:"mime"`
	Bytes           int64      `json:"bytes"`
	IsFavorite      bool       `json:"is_favorite"`
	Width           *int       `json:"width"`
	Height          *int       `json:"height"`
	DurationSeconds *int       `json:"duration_seconds"`
	CreatedBy       uuid.UUID  `json:"created_by"`
	TrashedAt       *time.Time `json:"trashed_at"`
	DeletedAt       *time.Time `json:"deleted_at"`
	CreatedAt       time.Time  `json:"created_at"`
	UpdatedAt       time.Time  `json:"updated_at"`
}

type AssetListItem struct {
	Asset
	AttachedCount int       `json:"attached_count"`
	Kind          AssetKind `json:"kind" db:"-"`
}

type AssetUsageContent struct {
	ContentID  uuid.UUID     `json:"content_id"`
	Title      string        `json:"title"`
	Stage      ContentStage  `json:"stage"`
	Format     ContentFormat `json:"format"`
	UsageType  string        `json:"usage_type"`
	AttachedAt time.Time     `json:"attached_at"`
}

type ContentAsset struct {
	ID          uuid.UUID `json:"id"`
	WorkspaceID uuid.UUID `json:"workspace_id"`
	ContentID   uuid.UUID `json:"content_id"`
	AssetID     uuid.UUID `json:"asset_id"`
	CreatedAt   time.Time `json:"created_at"`
	UpdatedAt   time.Time `json:"updated_at"`
}
