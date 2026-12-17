package bootstrap

import (
	"strings"
	"time"

	laravel "go.laravel.com"
	"go.laravel.com/auth"
	"go.laravel.com/config"
	"go.laravel.com/db"
	"go.laravel.com/db/postgres"
	"go.laravel.com/inertia"
	"go.laravel.com/middleware"
	"go.laravel.com/web"

	"app/commands"
	"app/database/migrations"
	"app/database/schema"
	"app/database/seeders"
	"app/jobs"
	"app/listeners"
	appmiddleware "app/middleware"
	"app/models"
	"app/resources"
	"app/routes"
	"app/services"
	"app/support/api"
)

func Options() laravel.Options {
	var allowedOrigins []string

	return laravel.Options{
		Configure: func(cfg *config.Config, env *config.Env) {
			allowedOrigins = resolveAllowedOrigins(env)
		},
		Routes: laravel.Routes{
			Web:       routes.Web,
			API:       routes.API,
			APIPrefix: "/api/v1",
			Channels:  routes.Channels,
			Health:    "/up",
		},
		Middleware: func(m *laravel.Middleware, cfg *config.Config) {
			m.Replace(middleware.HandleCORS{
				Paths:            []string{"api/*"},
				AllowedOrigins:   allowedOrigins,
				AllowCredentials: true,
				MaxAge:           time.Hour,
			})

			m.API.Append(appmiddleware.SecurityHeaders{})
			m.API.Append(webSessionMiddleware(m.Web)...)
			m.API.Append(auth.Session[models.User]{})

			m.Web.Append(auth.Session[models.User]{})
			m.Web.Append(inertia.Middleware{
				Share:     share,
				ErrorPage: "Error",
			})
		},
		Errors: web.Errors{
			Render: api.RenderError,
		},
		Views: resources.Views,

		Drivers:    []db.Driver{postgres.Driver},
		Migrations: migrations.All,
		Schema:     schema.Dumps,
		Seeders:    seeders.All,

		Commands:  commands.All,
		Schedule:  commands.Schedule,
		Listeners: listeners.All,
		Jobs:      jobs.All,

		Services: laravel.BuildServices(services.New),
	}
}

func resolveAllowedOrigins(env *config.Env) []string {
	origins := env.List("CORS_ALLOWED_ORIGINS")
	if len(origins) > 0 {
		cleaned := make([]string, 0, len(origins))
		for _, origin := range origins {
			trimmed := strings.TrimRight(strings.TrimSpace(origin), "/")
			if trimmed != "" {
				cleaned = append(cleaned, trimmed)
			}
		}
		if len(cleaned) > 0 {
			return cleaned
		}
	}

	frontendURL := strings.TrimRight(strings.TrimSpace(env.String("FRONTEND_URL", "http://localhost:3000")), "/")
	if frontendURL == "" {
		frontendURL = "http://localhost:3000"
	}

	defaults := []string{frontendURL}
	if frontendURL == "http://localhost:3000" {
		defaults = append(defaults, "http://127.0.0.1:3000")
	}

	return defaults
}

// webSessionMiddleware copies Laravel's preconfigured cookie, session, and CSRF
// middleware from the web stack so API routes share the active session store...
func webSessionMiddleware(webStack web.Stack) []web.Middleware {
	var stack []web.Middleware
	for _, mw := range webStack {
		switch mw.(type) {
		case middleware.EncryptCookies, middleware.StartSession, middleware.ValidateCSRFToken:
			stack = append(stack, mw)
		}
	}

	return stack
}

func share(r *web.Request) (inertia.Props, error) {
	return inertia.Props{
		"name":   config.From(r).App.Name,
		"status": r.Session().Get("status"),
	}, nil
}
