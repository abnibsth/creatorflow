package csrf

import (
	"go.laravel.com/web"

	"app/support/api"
)

type csrfPayload struct {
	CSRFReady bool `json:"csrf_ready"`
}

func Show(r *web.Request) *web.Response {
	return api.OK(csrfPayload{
		CSRFReady: true,
	}).WithHeader("Cache-Control", "no-store")
}
