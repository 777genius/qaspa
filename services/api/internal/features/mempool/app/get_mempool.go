package app

import (
	"context"

	"github.com/qaspa-org/qaspa/services/api/internal/features/mempool/domain"
)

// GetMempoolUseCase handles getting mempool transactions.
type GetMempoolUseCase struct {
	repo MempoolRepository
}

// NewGetMempoolUseCase creates a new GetMempoolUseCase.
func NewGetMempoolUseCase(repo MempoolRepository) *GetMempoolUseCase {
	return &GetMempoolUseCase{repo: repo}
}

// Execute retrieves mempool transactions.
func (uc *GetMempoolUseCase) Execute(ctx context.Context, limit int, sortBy, order string) (*domain.MempoolInfo, error) {
	if limit <= 0 || limit > 1000 {
		limit = 100
	}
	if sortBy == "" {
		sortBy = "fee_rate"
	}
	if order == "" {
		order = "desc"
	}

	return uc.repo.GetMempoolInfo(ctx, limit, sortBy, order)
}
