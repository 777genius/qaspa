package app

import (
	"context"

	"github.com/qaspa-org/qaspa/services/api/internal/features/stats/domain"
)

// GetHistoryUseCase handles metric history retrieval.
type GetHistoryUseCase struct {
	repo  StatsRepository
	cache *StatsCache
}

// NewGetHistoryUseCase creates a new GetHistoryUseCase.
func NewGetHistoryUseCase(repo StatsRepository, cache *StatsCache) *GetHistoryUseCase {
	return &GetHistoryUseCase{repo: repo, cache: cache}
}

// GetHistoryInput represents input for the use case.
type GetHistoryInput struct {
	Metric string // tps, volume, active_addresses
	From   string // YYYY-MM-DD
	To     string // YYYY-MM-DD
}

// Execute retrieves historical data for a metric.
func (uc *GetHistoryUseCase) Execute(ctx context.Context, input GetHistoryInput) (*domain.MetricHistory, error) {
	// Validate metric
	metric := domain.MetricType(input.Metric)
	if !metric.IsValid() {
		return nil, domain.ErrInvalidMetric
	}

	// Validate dates
	from, to, err := parseDateRange(input.From, input.To)
	if err != nil {
		return nil, err
	}

	// Check cache
	cacheKey := CacheKey("history:"+input.Metric, input.From, input.To)
	if uc.cache != nil {
		if cached, ok := uc.cache.Get(cacheKey); ok {
			if history, ok := cached.(*domain.MetricHistory); ok {
				return history, nil
			}
		}
	}

	// Get data based on metric type
	var data []domain.MetricPoint

	switch metric {
	case domain.MetricTPS:
		data, err = uc.repo.GetTPSHistory(ctx, from, to)
	case domain.MetricVolume:
		data, err = uc.repo.GetVolumeHistory(ctx, from, to)
	case domain.MetricActiveAddresses:
		data, err = uc.repo.GetActiveAddressesHistory(ctx, from, to)
	}

	if err != nil {
		return nil, err
	}

	history := &domain.MetricHistory{
		Metric: metric,
		From:   input.From,
		To:     input.To,
		Data:   data,
	}

	// Cache result
	if uc.cache != nil {
		uc.cache.Set(cacheKey, history)
	}

	return history, nil
}
