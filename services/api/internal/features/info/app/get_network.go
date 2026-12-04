package app

import (
	"context"

	"github.com/qaspa-org/qaspa/services/api/internal/features/info/domain"
)

// GetNetworkUseCase handles getting network info.
type GetNetworkUseCase struct {
	repo InfoRepository
}

// NewGetNetworkUseCase creates a new GetNetworkUseCase.
func NewGetNetworkUseCase(repo InfoRepository) *GetNetworkUseCase {
	return &GetNetworkUseCase{repo: repo}
}

// Execute gets network info.
func (uc *GetNetworkUseCase) Execute(ctx context.Context) (*domain.NetworkInfo, error) {
	return uc.repo.GetNetworkInfo(ctx)
}
