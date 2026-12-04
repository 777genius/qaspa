package app

import (
	"context"

	"github.com/qaspa-org/qaspa/services/api/internal/features/stealth/domain"
)

// GetViewTagsUseCase handles getting view tags for a block.
type GetViewTagsUseCase struct {
	repo StealthRepository
}

// NewGetViewTagsUseCase creates a new GetViewTagsUseCase.
func NewGetViewTagsUseCase(repo StealthRepository) *GetViewTagsUseCase {
	return &GetViewTagsUseCase{repo: repo}
}

// GetViewTagsInput represents input for GetViewTags use case.
type GetViewTagsInput struct {
	BlockHash string
}

// Execute gets view tags for a block.
func (uc *GetViewTagsUseCase) Execute(ctx context.Context, input GetViewTagsInput) (*domain.ViewTagsResult, error) {
	if len(input.BlockHash) != 64 {
		return nil, domain.ErrInvalidBlockHash
	}

	return uc.repo.GetBlockViewTags(ctx, input.BlockHash)
}
