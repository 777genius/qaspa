package app

import (
	"context"
	"time"

	"github.com/qaspa-org/qaspa/services/api/internal/features/stats/domain"
)

const maxDays = 90

// GetNetworkStatsUseCase handles network statistics retrieval.
type GetNetworkStatsUseCase struct {
	repo  StatsRepository
	cache *StatsCache
}

// NewGetNetworkStatsUseCase creates a new GetNetworkStatsUseCase.
func NewGetNetworkStatsUseCase(repo StatsRepository, cache *StatsCache) *GetNetworkStatsUseCase {
	return &GetNetworkStatsUseCase{repo: repo, cache: cache}
}

// GetNetworkStatsInput represents input for the use case.
type GetNetworkStatsInput struct {
	From string // YYYY-MM-DD
	To   string // YYYY-MM-DD
}

// Execute retrieves network statistics for a date range.
func (uc *GetNetworkStatsUseCase) Execute(ctx context.Context, input GetNetworkStatsInput) (*domain.NetworkStats, error) {
	from, to, err := parseDateRange(input.From, input.To)
	if err != nil {
		return nil, err
	}

	// Check cache
	cacheKey := CacheKey("network_stats", input.From, input.To)
	if uc.cache != nil {
		if cached, ok := uc.cache.Get(cacheKey); ok {
			if stats, ok := cached.(*domain.NetworkStats); ok {
				return stats, nil
			}
		}
	}

	// Query database
	stats, err := uc.repo.GetNetworkStats(ctx, from, to)
	if err != nil {
		return nil, err
	}

	// Cache result
	if uc.cache != nil {
		uc.cache.Set(cacheKey, stats)
	}

	return stats, nil
}

func parseDateRange(fromStr, toStr string) (time.Time, time.Time, error) {
	from, err := time.Parse("2006-01-02", fromStr)
	if err != nil {
		return time.Time{}, time.Time{}, domain.ErrInvalidDateFormat
	}

	to, err := time.Parse("2006-01-02", toStr)
	if err != nil {
		return time.Time{}, time.Time{}, domain.ErrInvalidDateFormat
	}

	if from.After(to) {
		return time.Time{}, time.Time{}, domain.ErrInvalidDateRange
	}

	if to.Sub(from).Hours()/24 > maxDays {
		return time.Time{}, time.Time{}, domain.ErrDateRangeTooLong
	}

	// Set time to beginning/end of day (UTC)
	from = time.Date(from.Year(), from.Month(), from.Day(), 0, 0, 0, 0, time.UTC)
	to = time.Date(to.Year(), to.Month(), to.Day(), 23, 59, 59, 999999999, time.UTC)

	return from, to, nil
}
