package app

import (
	"context"

	"github.com/qaspa-org/qaspa/services/api/internal/features/mempool/domain"
)

// GetFeeEstimateUseCase handles getting fee estimates.
type GetFeeEstimateUseCase struct {
	repo MempoolRepository
}

// NewGetFeeEstimateUseCase creates a new GetFeeEstimateUseCase.
func NewGetFeeEstimateUseCase(repo MempoolRepository) *GetFeeEstimateUseCase {
	return &GetFeeEstimateUseCase{repo: repo}
}

// Execute retrieves fee estimates based on mempool analysis.
func (uc *GetFeeEstimateUseCase) Execute(ctx context.Context) (*domain.FeeEstimate, error) {
	return uc.repo.GetFeeEstimate(ctx)
}
