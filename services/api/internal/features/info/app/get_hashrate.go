package app

import (
	"context"

	"github.com/qaspa-org/qaspa/services/api/internal/features/info/domain"
)

// DefaultHashRateWindowSize is the default number of blocks to analyze for hash rate estimation.
const DefaultHashRateWindowSize uint32 = 1000

// GetHashRateUseCase handles hash rate retrieval.
type GetHashRateUseCase struct {
	repo     HashRateRepository
	infoRepo InfoRepository
}

// NewGetHashRateUseCase creates a new GetHashRateUseCase.
func NewGetHashRateUseCase(repo HashRateRepository, infoRepo InfoRepository) *GetHashRateUseCase {
	return &GetHashRateUseCase{
		repo:     repo,
		infoRepo: infoRepo,
	}
}

// Execute retrieves the network hash rate.
func (uc *GetHashRateUseCase) Execute(ctx context.Context) (*domain.HashRate, error) {
	hashRate, err := uc.repo.GetNetworkHashRate(ctx, DefaultHashRateWindowSize)
	if err != nil {
		return nil, err
	}

	// Get difficulty from blockdag for additional context
	var difficulty float64
	if blockdag, err := uc.infoRepo.GetBlockDAGInfo(ctx); err == nil {
		difficulty = blockdag.Difficulty
	}

	return &domain.HashRate{
		HashRate:   hashRate,
		Difficulty: difficulty,
		WindowSize: DefaultHashRateWindowSize,
	}, nil
}
