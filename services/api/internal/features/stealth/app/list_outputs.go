package app

import (
	"context"
)

// ListOutputsUseCase handles listing stealth outputs.
type ListOutputsUseCase struct {
	repo StealthRepository
}

// NewListOutputsUseCase creates a new ListOutputsUseCase.
func NewListOutputsUseCase(repo StealthRepository) *ListOutputsUseCase {
	return &ListOutputsUseCase{repo: repo}
}

// ListOutputsInput represents input for ListOutputs use case.
type ListOutputsInput struct {
	Limit       int
	Cursor      string
	UnspentOnly bool
	AnchorHint  string // Optional: filter by anchor hint
}

// Execute lists stealth outputs with cursor-based pagination.
func (uc *ListOutputsUseCase) Execute(ctx context.Context, input ListOutputsInput) (*ListResult, error) {
	if input.Limit <= 0 {
		input.Limit = 100
	}
	if input.Limit > 1000 {
		input.Limit = 1000
	}

	return uc.repo.ListOutputs(ctx, input.Limit, input.Cursor, input.UnspentOnly, input.AnchorHint)
}
