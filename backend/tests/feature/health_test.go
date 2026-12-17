package feature_test

import (
	"net/http"
	"testing"

	"go.laravel.com/laraveltest"

	"app/bootstrap"
	"app/tests"
)

func TestHealthLiveReturnsOKWithoutSensitiveDetails(t *testing.T) {
	client := tests.New(t)

	res := client.GetJSON("/api/v1/health/live").
		AssertOK().
		AssertHeader("Cache-Control", "no-store").
		AssertJSONPath("data.status", "ok").
		AssertJSONPath("data.service", "creatorflow-api").
		AssertJSONPathWhere("data.timestamp", func(ts string) bool { return ts != "" }).
		AssertJSONMissingPath("data.database_url")

	if res.Header.Get("X-Request-Id") == "" {
		t.Error("expected X-Request-Id header on health live response")
	}
}

func TestHealthReadyVerifiesDatabaseConnection(t *testing.T) {
	client := tests.New(t)

	client.GetJSON("/api/v1/health/ready").
		AssertOK().
		AssertHeader("Cache-Control", "no-store").
		AssertJSONPath("data.status", "ready").
		AssertJSONPath("data.service", "creatorflow-api").
		AssertJSONPath("data.checks.database", "ok")
}

func TestHealthReadyReturnsRedactedServiceUnavailableWithoutDatabase(t *testing.T) {
	client := laraveltest.New(t, bootstrap.Options(), laraveltest.Env(map[string]string{
		"APP_ENV":              "testing",
		"APP_DEBUG":            "true",
		"DATABASE_URL":         "",
		"BROADCAST_CONNECTION": "discard",
		"CACHE_STORE":          "memory",
		"FEATURE_STORE":        "memory",
		"INERTIA_SSR":          "false",
		"MAIL_MAILER":          "log",
		"OTEL_SDK_DISABLED":    "true",
		"QUEUE_CONNECTION":     "sync",
		"SEARCH_ENGINE":        "discard",
		"SESSION_DRIVER":       "memory",
		"SMS_SENDER":           "log",
		"WORKFLOW_STORE":       "memory",
	}))

	client.GetJSON("/api/v1/health/live").
		AssertOK().
		AssertJSONPath("data.status", "ok")

	client.GetJSON("/api/v1/health/ready").
		AssertStatus(http.StatusServiceUnavailable).
		AssertHeader("Cache-Control", "no-store").
		AssertJSONPath("error.code", "SERVICE_UNAVAILABLE").
		AssertJSONPath("error.message", "Layanan database belum siap.").
		AssertJSONPathWhere("error.request_id", func(id string) bool { return id != "" }).
		AssertDontSee("DATABASE_URL")
}

func TestUnknownAPIRouteReturnsStandardErrorEnvelope(t *testing.T) {
	client := tests.New(t)

	client.GetJSON("/api/v1/does-not-exist").
		AssertStatus(http.StatusNotFound).
		AssertHeader("Cache-Control", "no-store").
		AssertJSONPath("error.code", "NOT_FOUND").
		AssertJSONPathWhere("error.request_id", func(id string) bool { return id != "" })
}

func TestAuthCSRFEndpointSetsSessionAndXSRFCookies(t *testing.T) {
	client := tests.New(t)

	client.GetJSON("/api/v1/auth/csrf").
		AssertOK().
		AssertHeader("Cache-Control", "no-store").
		AssertJSONPath("data.csrf_ready", true).
		AssertCookiePresent("XSRF-TOKEN")
}

func TestAPICORSRestrictsUnknownOrigins(t *testing.T) {
	client := tests.New(t, laraveltest.Env(map[string]string{
		"CORS_ALLOWED_ORIGINS": "http://localhost:3000",
	}))

	client.WithHeader("Origin", "http://localhost:3000").
		GetJSON("/api/v1/health/live").
		AssertOK().
		AssertHeader("Access-Control-Allow-Origin", "http://localhost:3000").
		AssertHeader("Access-Control-Allow-Credentials", "true")

	blocked := client.WithHeader("Origin", "https://evil.example").
		GetJSON("/api/v1/health/live").
		AssertOK()

	if got := blocked.Header.Get("Access-Control-Allow-Origin"); got != "" {
		t.Errorf("expected disallowed origin to receive no Access-Control-Allow-Origin header, got %q", got)
	}
}
