package app

import (
	"context"

	"github.com/qaspa-org/qaspa/services/api/internal/features/info/domain"
)

// GetCoinSupplyUseCase handles getting coin supply info.
type GetCoinSupplyUseCase struct {
	repo InfoRepository
}

// NewGetCoinSupplyUseCase creates a new GetCoinSupplyUseCase.
func NewGetCoinSupplyUseCase(repo InfoRepository) *GetCoinSupplyUseCase {
	return &GetCoinSupplyUseCase{repo: repo}
}

// Execute gets coin supply info.
func (uc *GetCoinSupplyUseCase) Execute(ctx context.Context) (*domain.CoinSupply, error) {
	return uc.repo.GetCoinSupply(ctx)
}
