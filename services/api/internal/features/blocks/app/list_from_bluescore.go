package app

import (
	"context"

	"github.com/qaspa-org/qaspa/services/api/internal/features/blocks/domain"
)

// ListFromBlueScoreUseCase handles listing blocks starting from a blue score.
type ListFromBlueScoreUseCase struct {
	repo BlockRepository
}

// NewListFromBlueScoreUseCase creates a new ListFromBlueScoreUseCase.
func NewListFromBlueScoreUseCase(repo BlockRepository) *ListFromBlueScoreUseCase {
	return &ListFromBlueScoreUseCase{repo: repo}
}

// ListFromBlueScoreInput represents input for ListFromBlueScore use case.
type ListFromBlueScoreInput struct {
	BlueScore uint64
	Limit     int
}

// ListFromBlueScoreOutput represents output for ListFromBlueScore use case.
type ListFromBlueScoreOutput struct {
	Blocks []*domain.Block
}

// Execute lists blocks starting from a specific blue score.
func (uc *ListFromBlueScoreUseCase) Execute(ctx context.Context, input ListFromBlueScoreInput) (*ListFromBlueScoreOutput, error) {
	if input.Limit <= 0 {
		input.Limit = 20
	}
	if input.Limit > 100 {
		input.Limit = 100
	}

	blocks, err := uc.repo.ListFromBlueScore(ctx, input.BlueScore, input.Limit)
	if err != nil {
		return nil, err
	}

	return &ListFromBlueScoreOutput{
		Blocks: blocks,
	}, nil
}
