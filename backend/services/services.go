package services

import (
	"context"
	"time"

	laravel "go.laravel.com"
	"go.laravel.com/config"
)

const (
	DefaultMediaMaxFileBytes        int64 = 100 << 20 // 100 MiB
	DefaultMediaWorkspaceQuotaBytes int64 = 1 << 30   // 1 GiB
)

type Services struct {
	HealthDBTimeout          time.Duration
	MediaMaxFileBytes        int64
	MediaWorkspaceQuotaBytes int64
}

func New(env *config.Env, app *laravel.App) Services {
	timeoutMS := env.Int("HEALTH_DB_TIMEOUT_MS", 2000)
	if timeoutMS <= 0 {
		timeoutMS = 2000
	}

	maxFile := int64(env.Int("MEDIA_MAX_FILE_BYTES", int(DefaultMediaMaxFileBytes)))
	if maxFile <= 0 {
		maxFile = DefaultMediaMaxFileBytes
	}

	quota := int64(env.Int("MEDIA_WORKSPACE_QUOTA_BYTES", int(DefaultMediaWorkspaceQuotaBytes)))
	if quota <= 0 {
		quota = DefaultMediaWorkspaceQuotaBytes
	}

	return Services{
		HealthDBTimeout:          time.Duration(timeoutMS) * time.Millisecond,
		MediaMaxFileBytes:        maxFile,
		MediaWorkspaceQuotaBytes: quota,
	}
}

func From(ctx context.Context) *Services {
	return laravel.ServicesOf[*Services](ctx)
}
