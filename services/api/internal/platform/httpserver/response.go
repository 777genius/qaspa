package httpserver

import (
	"encoding/json"
	"net/http"
	"strconv"

	"go.uber.org/zap"
)

// ErrorResponse represents JSON error response.
type ErrorResponse struct {
	Error string `json:"error"`
	Code  string `json:"code,omitempty"`
}

// JSON writes JSON response.
func JSON(w http.ResponseWriter, status int, data interface{}) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)

	if data != nil {
		if err := json.NewEncoder(w).Encode(data); err != nil {
			zap.L().Error("Failed to encode JSON response", zap.Error(err))
		}
	}
}

// JSONError writes JSON error response.
func JSONError(w http.ResponseWriter, status int, message string, code string) {
	JSON(w, status, ErrorResponse{
		Error: message,
		Code:  code,
	})
}

// NotFound writes 404 response.
func NotFound(w http.ResponseWriter, message string) {
	JSONError(w, http.StatusNotFound, message, "NOT_FOUND")
}

// BadRequest writes 400 response.
func BadRequest(w http.ResponseWriter, message string) {
	JSONError(w, http.StatusBadRequest, message, "BAD_REQUEST")
}

// Forbidden writes 403 response.
func Forbidden(w http.ResponseWriter, message string) {
	JSONError(w, http.StatusForbidden, message, "FORBIDDEN")
}

// InternalError writes 500 response.
func InternalError(w http.ResponseWriter, err error) {
	zap.L().Error("Internal error", zap.Error(err))
	JSONError(w, http.StatusInternalServerError, "Internal server error", "INTERNAL_ERROR")
}

// TooManyRequests writes 429 response.
func TooManyRequests(w http.ResponseWriter) {
	JSONError(w, http.StatusTooManyRequests, "Too many requests", "RATE_LIMITED")
}

// PlainText writes plain text response.
func PlainText(w http.ResponseWriter, status int, text string) {
	w.Header().Set("Content-Type", "text/plain; charset=utf-8")
	w.WriteHeader(status)
	if _, err := w.Write([]byte(text)); err != nil {
		zap.L().Debug("Failed to write response", zap.Error(err))
	}
}

// MaxLimit is the maximum allowed limit for pagination queries.
const MaxLimit = 500

// MaxOffset is the maximum allowed offset for pagination queries.
const MaxOffset = 100000

// ParsePagination extracts limit and offset from request query params.
// Enforces max limits to prevent resource exhaustion.
func ParsePagination(r *http.Request, defaultLimit, defaultOffset int) (limit, offset int) {
	limit = defaultLimit
	offset = defaultOffset

	if l := r.URL.Query().Get("limit"); l != "" {
		if parsed, err := strconv.Atoi(l); err == nil && parsed > 0 {
			limit = parsed
			if limit > MaxLimit {
				limit = MaxLimit
			}
		}
	}

	if o := r.URL.Query().Get("offset"); o != "" {
		if parsed, err := strconv.Atoi(o); err == nil && parsed >= 0 {
			offset = parsed
			if offset > MaxOffset {
				offset = MaxOffset
			}
		}
	}

	return limit, offset
}

// MaxRequestBodySize is the maximum allowed request body size (1MB).
const MaxRequestBodySize = 1 * 1024 * 1024

// DecodeJSON decodes JSON request body with size limit.
func DecodeJSON(r *http.Request, v interface{}) error {
	// Note: MaxBytesReader with nil writer still limits body size,
	// but won't send 413 response if exceeded. This is acceptable
	// as the decoder will fail with an error instead.
	r.Body = http.MaxBytesReader(nil, r.Body, MaxRequestBodySize)
	return json.NewDecoder(r.Body).Decode(v)
}

// DecodeJSONWithWriter decodes JSON request body with size limit and proper 413 response.
func DecodeJSONWithWriter(w http.ResponseWriter, r *http.Request, v interface{}) error {
	r.Body = http.MaxBytesReader(w, r.Body, MaxRequestBodySize)
	return json.NewDecoder(r.Body).Decode(v)
}
