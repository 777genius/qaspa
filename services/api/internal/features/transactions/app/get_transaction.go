package app

import (
	"context"

	"github.com/qaspa-org/qaspa/services/api/internal/features/transactions/domain"
)

// ResolveMode specifies how to resolve previous outpoints.
type ResolveMode int

const (
	// ResolveModeNone - don't resolve previous outpoints.
	ResolveModeNone ResolveMode = iota
	// ResolveModeLight - resolve only address and amount.
	ResolveModeLight
	// ResolveModeFull - resolve full output details (falls back to light).
	ResolveModeFull
)

// GetTransactionUseCase handles getting a single transaction.
type GetTransactionUseCase struct {
	repo TransactionRepository
}

// NewGetTransactionUseCase creates a new GetTransactionUseCase.
func NewGetTransactionUseCase(repo TransactionRepository) *GetTransactionUseCase {
	return &GetTransactionUseCase{repo: repo}
}

// GetTransactionInput represents input for GetTransaction use case.
type GetTransactionInput struct {
	TransactionID string
	ResolveMode   ResolveMode
}

// Execute gets a transaction by ID.
func (uc *GetTransactionUseCase) Execute(ctx context.Context, input GetTransactionInput) (*domain.Transaction, error) {
	if len(input.TransactionID) != 64 {
		return nil, domain.ErrInvalidTransactionID
	}

	resolveInputs := input.ResolveMode != ResolveModeNone
	tx, err := uc.repo.GetByID(ctx, input.TransactionID, resolveInputs)
	if err != nil {
		return nil, err
	}
	if tx == nil {
		return nil, domain.ErrTransactionNotFound
	}

	return tx, nil
}
