package pagination

import (
	"net/http"
	"strconv"
)

const (
	DefaultLimit  = 20
	MaxLimit      = 500
	DefaultOffset = 0
)

type Params struct {
	Limit  int
	Offset int
}

// ParseFromRequest extracts pagination params from HTTP request
func ParseFromRequest(r *http.Request) Params {
	limit := parseIntParam(r, "limit", DefaultLimit)
	if limit < 1 {
		limit = 1
	}
	if limit > MaxLimit {
		limit = MaxLimit
	}

	offset := parseIntParam(r, "offset", DefaultOffset)
	if offset < 0 {
		offset = 0
	}

	return Params{
		Limit:  limit,
		Offset: offset,
	}
}

func parseIntParam(r *http.Request, key string, defaultValue int) int {
	value := r.URL.Query().Get(key)
	if value == "" {
		return defaultValue
	}
	i, err := strconv.Atoi(value)
	if err != nil {
		return defaultValue
	}
	return i
}

// SetHeaders sets pagination headers on response
func SetHeaders(w http.ResponseWriter, totalCount int, params Params) {
	w.Header().Set("X-Page-Count", strconv.Itoa(totalCount))

	// Calculate next/previous page cursors
	if params.Offset > 0 {
		prevOffset := params.Offset - params.Limit
		if prevOffset < 0 {
			prevOffset = 0
		}
		w.Header().Set("X-Next-Page-Before", strconv.Itoa(prevOffset))
	}

	if params.Offset+params.Limit < totalCount {
		w.Header().Set("X-Next-Page-After", strconv.Itoa(params.Offset+params.Limit))
	}
}
