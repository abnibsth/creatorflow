package api

import (
	"errors"
	"net/http"
	"strings"
	"uuid"

	"go.laravel.com/middleware"
	"go.laravel.com/web"
)

const (
	DefaultPerPage = 25
	MaxPerPage     = 100
)

type Meta struct {
	Page    int `json:"page"`
	PerPage int `json:"per_page"`
	Total   int `json:"total"`
}

func NormalizePagination(page, perPage int) (int, int) {
	if page < 1 {
		page = 1
	}
	if perPage < 1 {
		perPage = DefaultPerPage
	}
	if perPage > MaxPerPage {
		perPage = MaxPerPage
	}

	return page, perPage
}

func ParsePathUUID(r *web.Request, name string) (uuid.UUID, bool) {
	var id uuid.UUID
	if err := id.UnmarshalText([]byte(r.PathValue(name))); err != nil {
		return uuid.UUID{}, false
	}

	return id, true
}

type SuccessResponse struct {
	Data any   `json:"data"`
	Meta *Meta `json:"meta,omitempty"`
}

type ErrorBody struct {
	Code      string              `json:"code"`
	Message   string              `json:"message"`
	Fields    map[string][]string `json:"fields,omitempty"`
	RequestID string              `json:"request_id"`
}

type ErrorResponse struct {
	Error ErrorBody `json:"error"`
}

type Error struct {
	Status  int
	Code    string
	Message string
	Fields  map[string][]string
}

func (e *Error) Error() string {
	return e.Message
}

func (e *Error) StatusCode() int {
	return e.Status
}

func NewError(status int, code, message string) *Error {
	return &Error{
		Status:  status,
		Code:    code,
		Message: message,
	}
}

func OK(data any) *web.Response {
	return web.JSON(SuccessResponse{Data: data})
}

func Created(data any) *web.Response {
	return web.Created(SuccessResponse{Data: data})
}

func List(data any, meta Meta) *web.Response {
	return web.JSON(SuccessResponse{
		Data: data,
		Meta: &meta,
	})
}

func RenderError(r *web.Request, err error) *web.Response {
	if !isAPIPath(r.URL.Path) {
		return nil
	}

	if apiErr, ok := errors.AsType[*Error](err); ok {
		return errorJSON(apiErr.Status, ErrorBody{
			Code:      apiErr.Code,
			Message:   apiErr.Message,
			Fields:    apiErr.Fields,
			RequestID: r.ID(),
		})
	}

	if invalid, ok := errors.AsType[*web.InputError](err); ok {
		fields := make(map[string][]string, len(invalid.Fields))
		for field, messages := range invalid.Fields.All() {
			fields[field] = messages
		}

		return errorJSON(http.StatusUnprocessableEntity, ErrorBody{
			Code:      "VALIDATION_ERROR",
			Message:   "Data yang dikirim tidak valid.",
			Fields:    fields,
			RequestID: r.ID(),
		})
	}

	status := web.StatusOf(err)

	return errorJSON(status, ErrorBody{
		Code:      errorCode(status, err),
		Message:   publicMessage(status, err),
		RequestID: r.ID(),
	})
}

func isAPIPath(path string) bool {
	return path == "/api" || strings.HasPrefix(path, "/api/")
}

func errorJSON(status int, body ErrorBody) *web.Response {
	return web.JSON(ErrorResponse{Error: body}).
		WithStatus(status).
		WithHeader("Cache-Control", "no-store").
		WithHeader("X-Content-Type-Options", "nosniff").
		WithHeader("X-Frame-Options", "DENY").
		WithHeader("Referrer-Policy", "strict-origin-when-cross-origin").
		WithHeader("Cross-Origin-Resource-Policy", "same-origin")
}

func errorCode(status int, err error) string {
	if errors.Is(err, middleware.ErrCSRFTokenMismatch) {
		return "CSRF_TOKEN_MISMATCH"
	}

	switch status {
	case http.StatusBadRequest:
		return "BAD_REQUEST"
	case http.StatusUnauthorized:
		return "UNAUTHENTICATED"
	case http.StatusForbidden:
		return "FORBIDDEN"
	case http.StatusNotFound:
		return "NOT_FOUND"
	case http.StatusMethodNotAllowed:
		return "METHOD_NOT_ALLOWED"
	case http.StatusConflict:
		return "CONFLICT"
	case http.StatusRequestEntityTooLarge:
		return "PAYLOAD_TOO_LARGE"
	case http.StatusUnprocessableEntity:
		return "VALIDATION_ERROR"
	case http.StatusTooManyRequests:
		return "TOO_MANY_REQUESTS"
	case http.StatusServiceUnavailable:
		return "SERVICE_UNAVAILABLE"
	default:
		if status >= 500 {
			return "INTERNAL_ERROR"
		}

		return "REQUEST_ERROR"
	}
}

func publicMessage(status int, err error) string {
	if chosen, ok := errors.AsType[*web.Error](err); ok && chosen.Message != "" && (status < 500 || chosen.Err == nil) {
		return chosen.Message
	}

	if errors.Is(err, middleware.ErrCSRFTokenMismatch) {
		return "Sesi keamanan tidak cocok. Muat ulang halaman lalu coba lagi."
	}

	switch status {
	case http.StatusBadRequest:
		return "Permintaan tidak valid."
	case http.StatusUnauthorized:
		return "Anda harus masuk terlebih dahulu."
	case http.StatusForbidden:
		return "Anda tidak memiliki izin untuk aksi ini."
	case http.StatusNotFound:
		return "Resource tidak ditemukan."
	case http.StatusMethodNotAllowed:
		return "Metode HTTP tidak diizinkan."
	case http.StatusConflict:
		return "Terjadi konflik data. Muat ulang lalu coba lagi."
	case http.StatusRequestEntityTooLarge:
		return "Ukuran data melebihi batas yang diizinkan."
	case http.StatusUnprocessableEntity:
		return "Data yang dikirim tidak valid."
	case http.StatusTooManyRequests:
		return "Terlalu banyak permintaan. Coba lagi sebentar lagi."
	case http.StatusServiceUnavailable:
		return "Layanan sedang tidak tersedia."
	default:
		if status >= 500 {
			return "Terjadi kesalahan pada server."
		}

		return http.StatusText(status)
	}
}
