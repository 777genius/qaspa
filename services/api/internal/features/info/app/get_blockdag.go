package app

import (
	"context"

	"github.com/qaspa-org/qaspa/services/api/internal/features/info/domain"
)

// GetBlockDAGUseCase handles getting block DAG info.
type GetBlockDAGUseCase struct {
	repo InfoRepository
}

// NewGetBlockDAGUseCase creates a new GetBlockDAGUseCase.
func NewGetBlockDAGUseCase(repo InfoRepository) *GetBlockDAGUseCase {
	return &GetBlockDAGUseCase{repo: repo}
}

// Execute gets block DAG info.
func (uc *GetBlockDAGUseCase) Execute(ctx context.Context) (*domain.BlockDAGInfo, error) {
	return uc.repo.GetBlockDAGInfo(ctx)
}
