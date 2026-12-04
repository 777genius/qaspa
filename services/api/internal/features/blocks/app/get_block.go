package app

import (
	"context"
	"regexp"

	"github.com/qaspa-org/qaspa/services/api/internal/features/blocks/domain"
)

// hashRegex validates that hash is exactly 64 hex characters
var hashRegex = regexp.MustCompile(`^[a-fA-F0-9]{64}$`)

// GetBlockUseCase handles getting a single block.
type GetBlockUseCase struct {
	repo BlockRepository
}

// NewGetBlockUseCase creates a new GetBlockUseCase.
func NewGetBlockUseCase(repo BlockRepository) *GetBlockUseCase {
	return &GetBlockUseCase{repo: repo}
}

// GetBlockInput represents input for GetBlock use case.
type GetBlockInput struct {
	Hash         string
	IncludeColor bool
}

// Execute gets a block by hash.
func (uc *GetBlockUseCase) Execute(ctx context.Context, input GetBlockInput) (*domain.Block, error) {
	if !hashRegex.MatchString(input.Hash) {
		return nil, domain.ErrInvalidHash
	}

	block, err := uc.repo.GetByHash(ctx, input.Hash)
	if err != nil {
		return nil, err
	}
	if block == nil {
		return nil, domain.ErrBlockNotFound
	}

	// Fetch parent hashes
	parents, err := uc.repo.GetParentHashes(ctx, input.Hash)
	if err != nil {
		return nil, err
	}
	block.ParentHashes = parents

	// Fetch transaction IDs
	txIDs, err := uc.repo.GetTransactionIDs(ctx, input.Hash)
	if err != nil {
		return nil, err
	}
	block.TransactionIDs = txIDs

	return block, nil
}
