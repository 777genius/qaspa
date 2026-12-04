package app

import (
	"context"

	"github.com/qaspa-org/qaspa/services/api/internal/features/blocks/domain"
)

// ListBlocksUseCase handles listing recent blocks.
type ListBlocksUseCase struct {
	repo BlockRepository
}

// NewListBlocksUseCase creates a new ListBlocksUseCase.
func NewListBlocksUseCase(repo BlockRepository) *ListBlocksUseCase {
	return &ListBlocksUseCase{repo: repo}
}

// ListBlocksInput represents input for ListBlocks use case.
type ListBlocksInput struct {
	Limit   int
	Offset  int
	LowHash string
}

// ListBlocksOutput represents output for ListBlocks use case.
type ListBlocksOutput struct {
	Blocks []*domain.Block
}

// Execute lists recent blocks with pagination.
func (uc *ListBlocksUseCase) Execute(ctx context.Context, input ListBlocksInput) (*ListBlocksOutput, error) {
	if input.Limit <= 0 {
		input.Limit = 20
	}
	if input.Limit > 100 {
		input.Limit = 100
	}

	var blocks []*domain.Block
	var err error

	if input.LowHash != "" {
		blocks, err = uc.repo.ListAfterHash(ctx, input.LowHash, input.Limit)
	} else {
		blocks, err = uc.repo.ListRecent(ctx, input.Limit, input.Offset)
	}

	if err != nil {
		return nil, err
	}

	return &ListBlocksOutput{
		Blocks: blocks,
	}, nil
}
