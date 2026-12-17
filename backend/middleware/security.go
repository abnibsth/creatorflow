package middleware

import (
	"net/http"

	"go.laravel.com/web"
)

// SecurityHeaders attaches baseline defensive HTTP headers to API responses
// without clobbering handler-specific overrides.
type SecurityHeaders struct{}

func (SecurityHeaders) Handle(r *web.Request, next web.Next) *web.Response {
	res := next(r)
	if res == nil {
		return nil
	}
	if res.Header == nil {
		res.Header = http.Header{}
	}

	if res.Header.Get("X-Content-Type-Options") == "" {
		res = res.WithHeader("X-Content-Type-Options", "nosniff")
	}
	if res.Header.Get("X-Frame-Options") == "" {
		res = res.WithHeader("X-Frame-Options", "DENY")
	}
	if res.Header.Get("Referrer-Policy") == "" {
		res = res.WithHeader("Referrer-Policy", "strict-origin-when-cross-origin")
	}
	if res.Header.Get("Cross-Origin-Resource-Policy") == "" {
		res = res.WithHeader("Cross-Origin-Resource-Policy", "same-origin")
	}

	return res
}
