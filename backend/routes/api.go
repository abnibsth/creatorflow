package routes

import (
	"time"

	"go.laravel.com/auth"
	"go.laravel.com/config"
	"go.laravel.com/middleware"
	"go.laravel.com/routing"
	"go.laravel.com/web"

	"app/handlers/activities"
	"app/handlers/analytics"
	"app/handlers/assets"
	"app/handlers/calendar"
	"app/handlers/checklists"
	"app/handlers/contentassets"
	"app/handlers/contentreopens"
	"app/handlers/contentreorders"
	"app/handlers/contentrestores"
	"app/handlers/contents"
	"app/handlers/contenttransitions"
	"app/handlers/csrf"
	"app/handlers/health"
	"app/handlers/ideaconversions"
	"app/handlers/idearecommendations"
	"app/handlers/idearestores"
	"app/handlers/ideas"
	"app/handlers/me"
	"app/handlers/mediafolders"
	"app/handlers/overview"
	"app/handlers/publicationcancels"
	"app/handlers/publicationcorrections"
	"app/handlers/publicationmetrics"
	"app/handlers/publicationpublishes"
	"app/handlers/publications"
	"app/handlers/publicationschedules"
	"app/handlers/registrations"
	"app/handlers/scripts"
	"app/handlers/sessions"
	workspacehandlers "app/handlers/workspaces"
	"app/models"
	workspacectx "app/workspaces"
)

func API(route *routing.Router, cfg *config.Config) {
	stateless := route.Without(
		middleware.EncryptCookies{},
		middleware.StartSession{},
		middleware.ValidateCSRFToken{},
		auth.Session[models.User]{},
	)

	stateless.Get("/health/live", health.Live).Name("api.health.live")
	stateless.Get("/health/ready", health.Ready).Name("api.health.ready")

	route.Get("/auth/csrf", csrf.Show).Name("api.auth.csrf")
	route.Post("/auth/register", registrations.Store).
		Middleware(middleware.ThrottlePerMinute(10).WithBucket("auth-register")).
		Name("api.auth.register")
	route.Post("/auth/login", sessions.Store).
		Middleware(middleware.ThrottlePerMinute(20).WithBucket("auth-login")).
		Name("api.auth.login")

	authed := route.Middleware(auth.Authenticate{})

	authed.Post("/auth/logout", sessions.Destroy).Name("api.auth.logout")
	authed.Get("/me", me.Show).Name("api.me.show")
	authed.Patch("/me", me.Update).Name("api.me.update")
	authed.Get("/workspaces", workspacehandlers.Index).Name("api.workspaces.index")

	authed.Prefix("/workspaces/{workspace}").
		Where("workspace", routing.UUID).
		Middleware(workspacectx.Resolve{}).
		Group(func(route *routing.Router) {
			route.Get("/", workspacehandlers.Show).Name("api.workspaces.show")
			route.Patch("/", workspacehandlers.Update).
				Middleware(workspacectx.RequireOwner{}).
				Name("api.workspaces.update")
			route.Get("/overview", overview.Show).Name("api.workspaces.overview")

			// Ideas bank & curated recommendations
			route.Get("/ideas", ideas.Index).Name("api.ideas.index")
			route.Get("/ideas/recommendations", idearecommendations.Index).Name("api.ideas.recommendations")
			route.Post("/ideas", ideas.Store).
				Middleware(workspacectx.RequireEditor{}).
				Name("api.ideas.store")
			route.Get("/ideas/{idea}", ideas.Show).
				Where("idea", routing.UUID).
				Name("api.ideas.show")
			route.Patch("/ideas/{idea}", ideas.Update).
				Where("idea", routing.UUID).
				Middleware(workspacectx.RequireEditor{}).
				Name("api.ideas.update")
			route.Delete("/ideas/{idea}", ideas.Destroy).
				Where("idea", routing.UUID).
				Middleware(workspacectx.RequireEditor{}).
				Name("api.ideas.destroy")
			route.Post("/ideas/{idea}/restore", idearestores.Store).
				Where("idea", routing.UUID).
				Middleware(workspacectx.RequireEditor{}).
				Name("api.ideas.restore")
			route.Post("/ideas/{idea}/convert", ideaconversions.Store).
				Where("idea", routing.UUID).
				Middleware(workspacectx.RequireEditor{}).
				Name("api.ideas.convert")

			// Production contents
			route.Get("/contents", contents.Index).Name("api.contents.index")
			route.Post("/contents", contents.Store).
				Middleware(workspacectx.RequireEditor{}).
				Name("api.contents.store")
			route.Get("/contents/{content}", contents.Show).
				Where("content", routing.UUID).
				Name("api.contents.show")
			route.Patch("/contents/{content}", contents.Update).
				Where("content", routing.UUID).
				Middleware(workspacectx.RequireEditor{}).
				Name("api.contents.update")
			route.Delete("/contents/{content}", contents.Destroy).
				Where("content", routing.UUID).
				Middleware(workspacectx.RequireEditor{}).
				Name("api.contents.destroy")
			route.Post("/contents/{content}/restore", contentrestores.Store).
				Where("content", routing.UUID).
				Middleware(workspacectx.RequireEditor{}).
				Name("api.contents.restore")
			route.Post("/contents/{content}/transition", contenttransitions.Store).
				Where("content", routing.UUID).
				Middleware(workspacectx.RequireEditor{}).
				Name("api.contents.transition")
			route.Post("/contents/{content}/reorder", contentreorders.Store).
				Where("content", routing.UUID).
				Middleware(workspacectx.RequireEditor{}).
				Name("api.contents.reorder")
			route.Post("/contents/{content}/reopen", contentreopens.Store).
				Where("content", routing.UUID).
				Middleware(workspacectx.RequireEditor{}).
				Name("api.contents.reopen")

			// Script, checklist, and content activity
			route.Get("/scripts", scripts.Index).Name("api.scripts.index")
			route.Get("/contents/{content}/script", scripts.Show).
				Where("content", routing.UUID).
				Name("api.scripts.show")
			route.Put("/contents/{content}/script", scripts.Update).
				Where("content", routing.UUID).
				Middleware(workspacectx.RequireEditor{}).
				Name("api.scripts.update")
			route.Get("/contents/{content}/checklist", checklists.Index).
				Where("content", routing.UUID).
				Name("api.checklists.index")
			route.Post("/contents/{content}/checklist", checklists.Store).
				Where("content", routing.UUID).
				Middleware(workspacectx.RequireEditor{}).
				Name("api.checklists.store")
			route.Post("/contents/{content}/checklist/batch", checklists.BatchStore).
				Where("content", routing.UUID).
				Middleware(workspacectx.RequireEditor{}).
				Name("api.checklists.batch")
			route.Post("/contents/{content}/checklist/reorder", checklists.Reorder).
				Where("content", routing.UUID).
				Middleware(workspacectx.RequireEditor{}).
				Name("api.checklists.reorder")
			route.Patch("/contents/{content}/checklist/{item}", checklists.Update).
				Where("content", routing.UUID).
				Where("item", routing.UUID).
				Middleware(workspacectx.RequireEditor{}).
				Name("api.checklists.update")
			route.Delete("/contents/{content}/checklist/{item}", checklists.Destroy).
				Where("content", routing.UUID).
				Where("item", routing.UUID).
				Middleware(workspacectx.RequireEditor{}).
				Name("api.checklists.destroy")
			route.Get("/contents/{content}/activity", activities.Index).
				Where("content", routing.UUID).
				Name("api.activities.index")

			// Publications and calendar (Phase 3)
			route.Get("/contents/{content}/publications", publications.Index).
				Where("content", routing.UUID).
				Name("api.publications.index")
			route.Post("/contents/{content}/publications", publications.Store).
				Where("content", routing.UUID).
				Middleware(workspacectx.RequireEditor{}).
				Name("api.publications.store")
			route.Post("/contents/{content}/publications/batch", publications.BatchStore).
				Where("content", routing.UUID).
				Middleware(workspacectx.RequireEditor{}).
				Name("api.publications.batch")
			route.Patch("/publications/{publication}", publications.Update).
				Where("publication", routing.UUID).
				Middleware(workspacectx.RequireEditor{}).
				Name("api.publications.update")
			route.Post("/publications/{publication}/schedule", publicationschedules.Store).
				Where("publication", routing.UUID).
				Middleware(workspacectx.RequireEditor{}).
				Name("api.publications.schedule")
			route.Post("/publications/{publication}/publish", publicationpublishes.Store).
				Where("publication", routing.UUID).
				Middleware(workspacectx.RequireEditor{}).
				Name("api.publications.publish")
			route.Post("/publications/{publication}/cancel", publicationcancels.Store).
				Where("publication", routing.UUID).
				Middleware(workspacectx.RequireEditor{}).
				Name("api.publications.cancel")
			route.Post("/publications/{publication}/correct", publicationcorrections.Store).
				Where("publication", routing.UUID).
				Middleware(workspacectx.RequireEditor{}).
				Name("api.publications.correct")
			route.Get("/calendar", calendar.Index).Name("api.calendar.index")

			// Private media library, folders & attachments (Phase 4)
			route.Get("/media-folders", mediafolders.Index).Name("api.media_folders.index")
			route.Post("/media-folders", mediafolders.Store).
				Middleware(workspacectx.RequireEditor{}).
				Name("api.media_folders.store")
			route.Patch("/media-folders/{folder}", mediafolders.Update).
				Where("folder", routing.UUID).
				Middleware(workspacectx.RequireEditor{}).
				Name("api.media_folders.update")
			route.Delete("/media-folders/{folder}", mediafolders.Destroy).
				Where("folder", routing.UUID).
				Middleware(workspacectx.RequireEditor{}).
				Name("api.media_folders.destroy")

			route.Get("/assets", assets.Index).Name("api.assets.index")
			route.Post("/assets", assets.Store).
				Middleware(
					workspacectx.RequireEditor{},
					middleware.ThrottlePerMinute(30).WithBucket("media-upload"),
				).
				Limits(web.Limits{Uploads: 105 << 20, Files: 1}).
				Timeout(2 * time.Minute).
				Name("api.assets.store")
			route.Post("/assets/bulk", assets.Bulk).
				Middleware(workspacectx.RequireEditor{}).
				Name("api.assets.bulk")
			route.Get("/assets/{asset}", assets.Show).
				Where("asset", routing.UUID).
				Name("api.assets.show")
			route.Patch("/assets/{asset}", assets.Update).
				Where("asset", routing.UUID).
				Middleware(workspacectx.RequireEditor{}).
				Name("api.assets.update")
			route.Post("/assets/{asset}/trash", assets.Trash).
				Where("asset", routing.UUID).
				Middleware(workspacectx.RequireEditor{}).
				Name("api.assets.trash")
			route.Post("/assets/{asset}/restore", assets.Restore).
				Where("asset", routing.UUID).
				Middleware(workspacectx.RequireEditor{}).
				Name("api.assets.restore")
			route.Get("/assets/{asset}/file", assets.File).
				Where("asset", routing.UUID).
				Name("api.assets.file")
			route.Delete("/assets/{asset}", assets.Destroy).
				Where("asset", routing.UUID).
				Middleware(workspacectx.RequireEditor{}).
				Name("api.assets.destroy")
			route.Get("/contents/{content}/assets", contentassets.Index).
				Where("content", routing.UUID).
				Name("api.content_assets.index")
			route.Post("/contents/{content}/assets/{asset}", contentassets.Store).
				Where("content", routing.UUID).
				Where("asset", routing.UUID).
				Middleware(workspacectx.RequireEditor{}).
				Name("api.content_assets.store")
			route.Delete("/contents/{content}/assets/{asset}", contentassets.Destroy).
				Where("content", routing.UUID).
				Where("asset", routing.UUID).
				Middleware(workspacectx.RequireEditor{}).
				Name("api.content_assets.destroy")

			// Manual analytics & metric snapshots (Phase 4)
			route.Get("/publications/{publication}/metrics", publicationmetrics.Index).
				Where("publication", routing.UUID).
				Name("api.publications.metrics.index")
			route.Post("/publications/{publication}/metrics", publicationmetrics.Store).
				Where("publication", routing.UUID).
				Middleware(workspacectx.RequireEditor{}).
				Name("api.publications.metrics.store")
			route.Patch("/publications/{publication}/metrics/{snapshot}", publicationmetrics.Update).
				Where("publication", routing.UUID).
				Where("snapshot", routing.UUID).
				Middleware(workspacectx.RequireEditor{}).
				Name("api.publications.metrics.update")
			route.Get("/analytics", analytics.Index).Name("api.analytics.index")
			route.Get("/analytics/history", analytics.History).Name("api.analytics.history")
		})
}
