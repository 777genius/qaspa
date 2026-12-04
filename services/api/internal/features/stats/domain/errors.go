package domain

import "errors"

var (
	// ErrInvalidDateFormat indicates invalid date format.
	ErrInvalidDateFormat = errors.New("invalid date format, expected YYYY-MM-DD")

	// ErrInvalidDateRange indicates that 'from' is after 'to'.
	ErrInvalidDateRange = errors.New("invalid date range: 'from' must be before or equal to 'to'")

	// ErrDateRangeTooLong indicates date range exceeds maximum.
	ErrDateRangeTooLong = errors.New("date range exceeds maximum of 90 days")

	// ErrInvalidMetric indicates invalid metric type.
	ErrInvalidMetric = errors.New("invalid metric, allowed: tps, volume, active_addresses")

	// ErrMissingDateParams indicates missing required date parameters.
	ErrMissingDateParams = errors.New("both 'from' and 'to' parameters are required")

	// ErrInvalidPeriod indicates invalid period shortcut.
	ErrInvalidPeriod = errors.New("invalid period, allowed: 24h, 7d, 30d, 90d")
)
