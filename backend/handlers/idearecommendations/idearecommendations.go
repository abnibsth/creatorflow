package idearecommendations

import (
	"slices"
	"strings"

	"go.laravel.com/web"

	"app/actions"
	"app/models"
	"app/support/api"
	workspacectx "app/workspaces"
)

type queryParams struct {
	Category string `json:"category"`
	Niche    string `json:"niche"`
	Platform string `json:"platform"`
	Style    string `json:"style"`
	Duration string `json:"duration"`
	Topic    string `json:"topic"`
	Audience string `json:"audience"`
	Exclude  string `json:"exclude"`
	Limit    int    `json:"limit"`
}

var validDurationBuckets = []string{"short", "medium", "long"}

func Index(r *web.Request) *web.Response {
	var params queryParams
	if err := r.QueryInto(&params); err != nil {
		return web.Fail(err)
	}

	category := strings.ToLower(strings.TrimSpace(params.Category))
	if category == "" {
		category = strings.ToLower(strings.TrimSpace(params.Niche))
	}
	if category != "" && category != "all" && !slices.Contains(models.ValidIdeaCategories, category) {
		return web.Invalid("category", "Kategori atau niche ide tidak valid.")
	}

	platform := strings.ToLower(strings.TrimSpace(params.Platform))
	if platform != "" && platform != "all" && !slices.Contains(models.ValidIdeaPlatforms, platform) {
		return web.Invalid("platform", "Platform ide tidak valid.")
	}

	style := strings.ToLower(strings.TrimSpace(params.Style))
	if style != "" && style != "all" && !slices.Contains(models.ValidContentFormats, style) {
		return web.Invalid("style", "Gaya konten tidak valid.")
	}

	duration := strings.ToLower(strings.TrimSpace(params.Duration))
	if duration != "" && duration != "all" && !slices.Contains(validDurationBuckets, duration) {
		return web.Invalid("duration", "Rentang durasi tidak valid.")
	}

	var excludeKeys []string
	if rawExclude := strings.TrimSpace(params.Exclude); rawExclude != "" {
		for _, part := range strings.Split(rawExclude, ",") {
			if cleaned := strings.TrimSpace(part); cleaned != "" {
				excludeKeys = append(excludeKeys, cleaned)
			}
		}
	}

	topic := strings.TrimSpace(params.Topic)
	if len(topic) > 120 {
		topic = topic[:120]
	}
	audience := strings.TrimSpace(params.Audience)
	if len(audience) > 100 {
		audience = audience[:100]
	}

	access, _ := workspacectx.FromContext(r)

	result, err := actions.RecommendIdeas(r, access.Workspace.ID, actions.IdeaRecommendationFilter{
		Category:       category,
		Platform:       platform,
		Style:          style,
		DurationBucket: duration,
		Topic:          topic,
		Audience:       audience,
		ExcludeKeys:    excludeKeys,
		Limit:          params.Limit,
	})
	if err != nil {
		return web.Fail(err)
	}

	return api.OK(result).WithHeader("Cache-Control", "no-store")
}
