package app

import (
	"context"
)

// GetStatsUseCase handles getting stealth statistics.
type GetStatsUseCase struct {
	repo StealthRepository
}

// NewGetStatsUseCase creates a new GetStatsUseCase.
func NewGetStatsUseCase(repo StealthRepository) *GetStatsUseCase {
	return &GetStatsUseCase{repo: repo}
}

// Execute retrieves aggregated stealth statistics.
func (uc *GetStatsUseCase) Execute(ctx context.Context) (*StatsResult, error) {
	return uc.repo.GetStats(ctx)
}
