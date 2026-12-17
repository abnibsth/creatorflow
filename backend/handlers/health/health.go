package health

import (
	"context"
	"log/slog"
	"net/http"
	"time"

	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/web"

	"app/services"
	"app/support/api"
)

type liveResponse struct {
	Status    string `json:"status"`
	Service   string `json:"service"`
	Timestamp string `json:"timestamp"`
}

type readyChecks struct {
	Database string `json:"database"`
}

type readyResponse struct {
	Status    string      `json:"status"`
	Service   string      `json:"service"`
	Checks    readyChecks `json:"checks"`
	Timestamp string      `json:"timestamp"`
}

func Live(r *web.Request) *web.Response {
	return api.OK(liveResponse{
		Status:    "ok",
		Service:   "creatorflow-api",
		Timestamp: date.Now(r).UTC().Format(time.RFC3339),
	}).WithHeader("Cache-Control", "no-store")
}

func Ready(r *web.Request) *web.Response {
	ctx, cancel := context.WithTimeout(r, services.From(r).HealthDBTimeout)
	defer cancel()

	if _, err := db.SelectOne[int](ctx, "select 1"); err != nil {
		slog.WarnContext(r, "readiness database check failed", "component", "database", "failure", db.FailureOf(err))

		return web.Abortf(http.StatusServiceUnavailable, "Layanan database belum siap.")
	}

	return api.OK(readyResponse{
		Status:  "ready",
		Service: "creatorflow-api",
		Checks: readyChecks{
			Database: "ok",
		},
		Timestamp: date.Now(r).UTC().Format(time.RFC3339),
	}).WithHeader("Cache-Control", "no-store")
}
